'use strict';

// Plugins - scripts that are run at moments of Consensus (plan Plugins, Step 1). A plugin is one folder that holds
// plugin.json ({ Name, Description, Version }) and BASIC scripts (.bas, in the folder and the folders under it). Its
// scripts are compiled into one program by the BasicScript engine (the package @mchiver/basic-script) and run inside this
// process: a script reaches nothing but what it is handed, and what it is handed it can read and not change.
//
// Where a plugin is kept says whose it is, and a plugin runs only when a list names it:
//   the project's   <project>/.consensus/plugins/<name>/   named in Plugins of the project's project.json
//   the machine's   <machine>/plugins/<name>/              named in Plugins of <machine>/plugins.json
// A project's plugins run first, each list in its order. The same name in both places is two plugins, and both run.
//
// A moment has a procedure that is run before it, which may refuse it, and one that is run after it, which is told
// of it. A procedure is found by its name; a plugin has the ones it wants:
//   StateChange       Plan_BeforeStateChange( Plan, FromState, ToState, By )     Plan_StateChanged( the same )
//   Resolve           Thread_BeforeResolve( Plan, Thread, By )                   Thread_Resolved( the same )
//   WaitingOnPerson                                                              Thread_WaitingOnPerson( Plan, Thread, Person )
// A procedure run before a moment is a Function: the sentence it returns refuses the moment, and returning nothing
// lets it go on. One that fails, runs too long or returns anything else refuses the moment too, with a sentence that
// names the plugin and says how to turn it off; so does a named plugin that cannot be loaded (no folder, no
// plugin.json, a script that does not compile). A procedure run after a moment cannot undo it: its fault is recorded
// and nothing else happens.
//
// A script is limited in the statements it runs and in time (MAX_STEPS, MAX_MS), for each procedure. A changed file
// is seen at the next moment: the plugin is loaded again.
//
// Reaching outside (Step 2): given a Gate (PluginGate.js), each plugin's scripts are handed Files, Programs and Web
// (the package @mchiver/basic-script-access), with the project's folder as the place of names that are no whole path. Before
// each act the engine asks, and the gate answers: a project's plugin is asked about, by kind and fence; a machine's
// plugin is not, since the person placed it. An act of code that stands outside any procedure is refused: it is
// run when the plugin is loaded, at no moment. A procedure run before a moment whose question has no answer yet
// refuses the moment with a sentence that says so. Without a Gate the three objects are not there.
//
//   Plugins( { MachineFolder, Engine?, Gate?, Access?, MaxSteps?, MaxMs?, OnFault?, OnBuilt?, Log? } ) -> {
//     List( Project ) -> [ view ] (async): the plugins named for the project and for the machine, in the order they run
//     Unnamed( Project ) -> [ view ]: the project's plugin folders that its list does not name, in the order of their
//                           names: each as its plugin.json describes it, with no Procedures; nothing of them is run
//     Before( Moment, Project, Arguments, Cause? ) -> null | { Plugin, Place, Sentence, Fault } (async): the first refusal
//     After( Moment, Project, Arguments, Cause? ) -> (async) when every procedure has run; never throws
//     Listen( Events, Names? ): the plugins listen to the model's events (plan The Model's Events; model/Events.js):
//                           every event is answered by the procedure of its name, a before event as Before answers
//                           and an after event as After does. This is how Consensus reaches the plugins; Before and
//                           After by a moment's name stay for the three moments. A requested event (Instructions_Requested) is
//                           answered by what each plugin's Function of that name returned as text:
//                           [ { Plugin, Place, Text } ], in the order they run
//     Faults() -> [ fault ]: the newest first }
//   MachineFolder: the folder of the machine's plugins and their list; null for none
//   OnBuilt( { Name, Place, Folder, Project, Runtime, World } ): a plugin's program was built, when it is new and when
//            its files changed (plan Debugging Plugins, Step 2: PluginDebug.js follows it); Project is the project's
//            folder, Runtime null when the plugin cannot run, World what its scripts are handed as the Studio takes
//            it (Step 3, PluginWorld.js)
//
// What a procedure is handed has types a script may name (Step 3): "Plan As PlanInfo", "Thread As ThreadInfo",
// and ProjectInfo for a plan's project. A script that names none runs as before.
//   Project: { Id, Name, Path, Plugins: [ name ] }, as the store reads it
//   Arguments: the values the procedure is called with, plain objects and values; they are handed as data; the first
//              is the plan ({ Id, Title, ... }), which a question names
//   Cause: { By, Agent }: who set the moment going, and whether that was an agent; a question carries both
//   view = { Name, Place: 'project' | 'machine', Folder, Title, Description, Version, Scripts: [ file ],
//            Procedures: [ name ], Problem: null | sentence, Faults: [ fault ] }
//   fault = { At, Plugin, Place, Moment, Procedure, Message, Script, Line }

const FS = require( 'fs' );
const PATH = require( 'path' );
const CRYPTO = require( 'crypto' );
const ASYNC_HOOKS = require( 'async_hooks' );
const PLUGIN_WORLD = require( './PluginWorld.js' );

const HOME_FOLDER = '.consensus';
const PLUGINS_FOLDER = 'plugins';
const MACHINE_FILE = 'plugins.json';
const PLUGIN_FILE = 'plugin.json';
const SCRIPT_EXTENSION = '.bas';

const MAX_STEPS = 1000000;
const MAX_MS = 10000;
const FAULTS_KEPT = 50;

const MOMENTS = {
	StateChange: { Before: 'Plan_BeforeStateChange', After: 'Plan_StateChanged' },
	Resolve: { Before: 'Thread_BeforeResolve', After: 'Thread_Resolved' },
	WaitingOnPerson: { Before: null, After: 'Thread_WaitingOnPerson' },
};


//---------------------------------------------------------------------
// ValidName: a plugin's name is its folder's, one word of letters, digits, dots, dashes and underscores. The rule is
// the model's (model/Project.js, ValidPluginName), since a project's record names its plugins.

const ValidName = require( './model/Project.js' ).ValidPluginName;


// The names a list holds: the valid ones, each once, in order.
function clean_names( names )
{
	let clean = [];
	for ( let name of ( Array.isArray( names ) ? names : [] ) )
	{
		if ( ValidName( name ) && !clean.includes( name ) )
		{
			clean.push( name );
		}
	}
	return clean;
}


// The script files of a folder and the folders under it, each relative with forward slashes, in the order of their names.
function script_files( folder )
{
	let found = [];
	function walk( relative )
	{
		let entries = FS.readdirSync( PATH.join( folder, relative ), { withFileTypes: true } );
		for ( let entry of entries )
		{
			let inner = relative ? relative + '/' + entry.name : entry.name;
			if ( entry.isDirectory() )
			{
				walk( inner );
			}
			else if ( entry.isFile() && entry.name.toLowerCase().endsWith( SCRIPT_EXTENSION ) )
			{
				found.push( inner );
			}
		}
	}
	walk( '' );
	found.sort( function ( left, right )
	{
		let a = left.toLowerCase();
		let b = right.toLowerCase();
		return ( a < b ) ? -1 : ( ( a > b ) ? 1 : 0 );
	} );
	return found;
}


// The hash of a plugin's scripts, their names and their text: an answer to a question is for these scripts.
function hash_of( folder, files )
{
	let hash = CRYPTO.createHash( 'sha256' );
	for ( let file of files )
	{
		hash.update( file + '\n' );
		hash.update( FS.readFileSync( PATH.join( folder, file ) ) );
		hash.update( '\n' );
	}
	return hash.digest( 'hex' );
}


// What a folder's files are right now: a change of any is a change of this text.
function signature_of( folder, files )
{
	let parts = [];
	for ( let file of [ PLUGIN_FILE ].concat( files ) )
	{
		let stat = FS.statSync( PATH.join( folder, file ) );
		parts.push( file + ':' + stat.size + ':' + stat.mtimeMs );
	}
	return parts.join( '|' );
}


//---------------------------------------------------------------------

function Plugins( Options )
{
	let options = Options || {};
	let engine = options.Engine || require( '@mchiver/basic-script' );
	let machine_folder = options.MachineFolder ? PATH.resolve( String( options.MachineFolder ) ) : null;
	let max_steps = options.MaxSteps || MAX_STEPS;
	let max_ms = options.MaxMs || MAX_MS;
	let on_fault = ( typeof options.OnFault === 'function' ) ? options.OnFault : null;
	let on_built = ( typeof options.OnBuilt === 'function' ) ? options.OnBuilt : null;
	let log = ( typeof options.Log === 'function' ) ? options.Log : function () {};
	let gate = options.Gate || null;
	let access = gate ? ( options.Access || require( '@mchiver/basic-script-access' )( engine ) ) : null;
	let calls = new ASYNC_HOOKS.AsyncLocalStorage();	// the call a script's act came from: { Project, Plan, Side, By, Agent, Opened }
	let loaded = new Map();		// folder and project -> { Signature, Plugin }
	let event_names = [];		// the names of the model's events, once the plugins listen to them (Listen)
	let faults = [];


	// The names the machine's list holds; none when there is no machine folder, no file, or a file that cannot be read.
	function machine_names()
	{
		if ( !machine_folder )
		{
			return [];
		}
		try
		{
			let file = JSON.parse( FS.readFileSync( PATH.join( machine_folder, MACHINE_FILE ), 'utf8' ) );
			return clean_names( file ? file.Plugins : null );
		}
		catch ( error )
		{
			return [];
		}
	}


	// Where the plugins named for a project are, in the order they run: the project's, then the machine's.
	function places( Project )
	{
		let found = [];
		if ( Project && Project.Path )
		{
			for ( let name of clean_names( Project.Plugins ) )
			{
				found.push( { Name: name, Place: 'project', Folder: PATH.join( Project.Path, HOME_FOLDER, PLUGINS_FOLDER, name ), Project: Project } );
			}
		}
		for ( let name of machine_names() )
		{
			found.push( { Name: name, Place: 'machine', Folder: PATH.join( machine_folder, PLUGINS_FOLDER, name ), Project: Project || null } );
		}
		return found;
	}


	// How a plugin is turned off, for the sentence of a refusal.
	function turn_off( place )
	{
		if ( place.Place === 'project' )
		{
			return 'To turn it off, take "' + place.Name + '" out of Plugins in the project\'s ' + HOME_FOLDER + '/project.json.';
		}
		return 'To turn it off, take "' + place.Name + '" out of Plugins in ' + PATH.join( machine_folder, MACHINE_FILE ) + '.';
	}


	function record_fault( place, moment, procedure, message, script, line )
	{
		let fault = { At: new Date().toISOString(), Plugin: place.Name, Place: place.Place, Moment: moment, Procedure: procedure, Message: message, Script: script || null, Line: line || null };
		faults.unshift( fault );
		faults.length = Math.min( faults.length, FAULTS_KEPT );
		log( 'plugin ' + place.Name + ' (' + place.Place + '): ' + message + ( script ? ' (' + script + ( line ? ', line ' + line : '' ) + ')' : '' ) );
		if ( on_fault )
		{
			on_fault( fault );
		}
		return fault;
	}


	// What went wrong in a script, as one sentence and where.
	function describe( error )
	{
		if ( error instanceof engine.CompileError )
		{
			let first = ( error.errors && error.errors[ 0 ] ) || {};
			return { Message: 'does not compile: ' + ( first.message || error.message ), Script: error.script || first.script || null, Line: first.line || null };
		}
		if ( error instanceof engine.RuntimeError )
		{
			return { Message: 'error ' + error.number + ': ' + error.message, Script: error.script || null, Line: error.line || null };
		}
		return { Message: String( ( error && error.message ) || error ), Script: null, Line: null };
	}


	// The gate's answer to an act of a plugin's script. A machine's plugin is not asked about. An act that comes from
	// no call (code outside any procedure, run at loading) is refused.
	function allowed( plugin, request )
	{
		if ( plugin.Place === 'machine' )
		{
			return true;
		}
		let call = calls.getStore();
		if ( !call )
		{
			return false;
		}
		return gate.Allow( {
			Plugin: plugin.Name,
			Title: plugin.Title,
			Folder: plugin.Folder,
			Scripts: plugin.Hash,
			Project: call.Project,
			Plan: call.Plan,
			Side: call.Side,
			By: call.By,
			Agent: call.Agent,
			Opened: call.Opened,
		}, request );
	}


	// What a call into a script carries to the gate: where it came from, and the questions it opened.
	function call_of( side, Project, Arguments, Cause )
	{
		let first = Array.isArray( Arguments ) ? Arguments[ 0 ] : null;
		let plan = ( first && typeof first === 'object' && first.Id ) ? { Id: first.Id, Title: first.Title || '' } : null;
		let cause = Cause || {};
		return { Project: Project, Plan: plan, Side: side, By: cause.By || '', Agent: cause.Agent === true, Opened: [] };
	}


	// The sentence of a refusal made because a question of the plugin has no answer yet.
	function asks( place, call )
	{
		return 'The plugin "' + place.Name + '" asks to ' + call.Opened[ 0 ] + ' and has no answer yet';
	}


	// A plugin as its plugin.json describes it, with nothing compiled: Problem says why when the file cannot be used.
	function described( place )
	{
		let plugin = { Name: place.Name, Place: place.Place, Folder: place.Folder, Title: place.Name, Description: '', Version: '', Scripts: [], Hash: '', Runtime: null, Problem: null };
		let about = null;
		try
		{
			about = JSON.parse( FS.readFileSync( PATH.join( place.Folder, PLUGIN_FILE ), 'utf8' ) );
		}
		catch ( error )
		{
			plugin.Problem = FS.existsSync( place.Folder ) ? ( PLUGIN_FILE + ' is missing or cannot be read' ) : 'its folder is not there';
			return plugin;
		}
		if ( !about || typeof about !== 'object' || typeof about.Name !== 'string' || !about.Name.trim() )
		{
			plugin.Problem = PLUGIN_FILE + ' has no Name';
			return plugin;
		}
		plugin.Title = about.Name.trim();
		plugin.Description = ( typeof about.Description === 'string' ) ? about.Description : '';
		plugin.Version = ( typeof about.Version === 'string' ) ? about.Version : '';
		return plugin;
	}


	// One plugin read from its folder and compiled: { Name, Place, Folder, Title, Description, Version, Scripts,
	// Runtime, Problem }. Problem says why it cannot run; Runtime is then null.
	async function build( place )
	{
		let plugin = described( place );
		if ( plugin.Problem )
		{
			return plugin;
		}
		plugin.Scripts = script_files( place.Folder );
		plugin.Hash = hash_of( place.Folder, plugin.Scripts );
		let host = { print: function ( line ) { log( 'plugin ' + place.Name + ': ' + line ); } };
		if ( gate )
		{
			host.allow = function ( request ) { return allowed( plugin, request ); };
		}
		let runtime = new engine.Runtime( { maxSteps: max_steps, maxMs: max_ms, host: host, types: PLUGIN_WORLD.Types() } );
		if ( gate )
		{
			// Files, Programs and Web: a name that is no whole path is taken from the project's folder, and a program runs there.
			let where = ( place.Project && place.Project.Path ) ? { folder: place.Project.Path } : true;
			access.install( runtime, { files: where, programs: where, web: true } );
		}
		let current = null;
		try
		{
			for ( let file of plugin.Scripts )
			{
				current = file;
				runtime.load( engine.compile( FS.readFileSync( PATH.join( place.Folder, file ), 'utf8' ), { name: file } ) );
			}
			current = null;
			await runtime.run();
		}
		catch ( error )
		{
			let what = describe( error );
			plugin.Problem = ( what.Script || current || 'a script' ) + ( what.Line ? ', line ' + what.Line : '' ) + ' ' + what.Message;
			record_fault( place, 'load', null, what.Message, what.Script || current, what.Line );
			return plugin;
		}
		plugin.Runtime = runtime;
		return plugin;
	}


	// The plugin of a place, built when it is new or its files changed since it was built.
	async function load( place )
	{
		let signature = 'none';
		try
		{
			signature = signature_of( place.Folder, script_files( place.Folder ) );
		}
		catch ( error )
		{
			signature = 'unreadable';
		}
		let key = place.Folder + '|' + ( ( place.Project && place.Project.Path ) || '' );
		let held = loaded.get( key );
		if ( held && held.Signature === signature && held.Plugin.Place === place.Place )
		{
			return held.Plugin;
		}
		let plugin = await build( place );
		loaded.set( key, { Signature: signature, Plugin: plugin } );
		if ( on_built )
		{
			on_built( { Name: plugin.Name, Place: plugin.Place, Folder: plugin.Folder, Project: ( place.Project && place.Project.Path ) || '', Runtime: plugin.Runtime, World: PLUGIN_WORLD.World( { Reach: !!gate } ) } );
		}
		return plugin;
	}


	function procedures_of( plugin )
	{
		let names = [];
		if ( !plugin.Runtime )
		{
			return names;
		}
		for ( let name of procedure_names() )
		{
			if ( plugin.Runtime.has( name ) )
			{
				names.push( name );
			}
		}
		return names;
	}


	// The names a procedure of a plugin may have: the ones of the three moments first, in their order, then the
	// events the plugins were given when they began to listen (Listen), in theirs.
	function procedure_names()
	{
		let names = [];
		for ( let moment of Object.keys( MOMENTS ) )
		{
			for ( let side of [ 'Before', 'After' ] )
			{
				if ( MOMENTS[ moment ][ side ] )
				{
					names.push( MOMENTS[ moment ][ side ] );
				}
			}
		}
		for ( let name of event_names )
		{
			if ( !names.includes( name ) )
			{
				names.push( name );
			}
		}
		return names;
	}


	async function List( Project )
	{
		let views = [];
		for ( let place of places( Project ) )
		{
			let plugin = await load( place );
			views.push( {
				Name: plugin.Name,
				Place: plugin.Place,
				Folder: plugin.Folder,
				Title: plugin.Title,
				Description: plugin.Description,
				Version: plugin.Version,
				Scripts: plugin.Scripts.slice(),
				Procedures: procedures_of( plugin ),
				Problem: plugin.Problem,
				Faults: faults.filter( function ( fault ) { return fault.Plugin === plugin.Name && fault.Place === plugin.Place; } ),
			} );
		}
		return views;
	}


	// The project's plugin folders that its list does not name, in the order of their names. Each is described by its
	// plugin.json and nothing of it is compiled or run: a plugin that is off does nothing, also when it is listed.
	function Unnamed( Project )
	{
		let views = [];
		if ( !Project || !Project.Path )
		{
			return views;
		}
		let named = clean_names( Project.Plugins );
		let home = PATH.join( Project.Path, HOME_FOLDER, PLUGINS_FOLDER );
		let entries = [];
		try
		{
			entries = FS.readdirSync( home, { withFileTypes: true } );
		}
		catch ( error )
		{
			return views;
		}
		let names = [];
		for ( let entry of entries )
		{
			if ( entry.isDirectory() && ValidName( entry.name ) && !named.includes( entry.name ) )
			{
				names.push( entry.name );
			}
		}
		names.sort();
		for ( let name of names )
		{
			let plugin = described( { Name: name, Place: 'project', Folder: PATH.join( home, name ) } );
			let scripts = [];
			try
			{
				scripts = script_files( plugin.Folder );
			}
			catch ( error )
			{
				scripts = [];
			}
			views.push( { Name: plugin.Name, Place: plugin.Place, Folder: plugin.Folder, Title: plugin.Title, Description: plugin.Description, Version: plugin.Version, Scripts: scripts, Procedures: [], Problem: plugin.Problem, Faults: [] } );
		}
		return views;
	}


	// The values a procedure is called with, each handed as data: read, never changed, and nothing in it to call.
	function handed( Arguments )
	{
		return ( Array.isArray( Arguments ) ? Arguments : [] ).map( function ( value ) { return engine.data( value ); } );
	}


	// Before a moment: every plugin's procedure in order, until one refuses. Returns the refusal, or null.
	async function Before( Moment, Project, Arguments, Cause )
	{
		let procedure = MOMENTS[ Moment ] ? MOMENTS[ Moment ].Before : null;
		if ( !procedure )
		{
			return null;
		}
		return await run_before( procedure, Moment, Project, Arguments, Cause );
	}


	// Whether a plugin that cannot be loaded refuses what a procedure is asked: the before of one of the three moments.
	function refused_unloaded( procedure )
	{
		return Object.keys( MOMENTS ).some( function ( moment ) { return MOMENTS[ moment ].Before === procedure; } );
	}


	// The procedure of a name in every plugin, in order, until one refuses. Moment is what a fault is recorded under.
	async function run_before( procedure, Moment, Project, Arguments, Cause )
	{
		for ( let place of places( Project ) )
		{
			let plugin = await load( place );
			if ( !plugin.Runtime )
			{
				// A plugin that cannot be loaded refuses a state change and a resolve, the two it could always refuse,
				// and nothing else (the owner's decision, 2026-12-31): a script being written does not stop the project.
				if ( !refused_unloaded( procedure ) )
				{
					continue;
				}
				return { Plugin: place.Name, Place: place.Place, Fault: true, Sentence: 'The plugin "' + place.Name + '" could not be loaded (' + plugin.Problem + '), so it refuses this. ' + turn_off( place ) };
			}
			if ( !plugin.Runtime.has( procedure ) )
			{
				continue;
			}
			let answer;
			let call = call_of( 'before', Project, Arguments, Cause );
			try
			{
				answer = await calls.run( call, function () { return plugin.Runtime.call( procedure, handed( Arguments ) ); } );
			}
			catch ( error )
			{
				if ( call.Opened.length )
				{
					return { Plugin: place.Name, Place: place.Place, Fault: false, Asks: true, Sentence: asks( place, call ) + ', so it refuses this for now. Once its question is answered, try again.' };
				}
				let what = describe( error );
				record_fault( place, Moment, procedure, what.Message, what.Script, what.Line );
				return { Plugin: place.Name, Place: place.Place, Fault: true, Sentence: 'The plugin "' + place.Name + '" failed (' + what.Message + '), so it refuses this. ' + turn_off( place ) };
			}
			if ( typeof answer === 'string' && answer.trim() )
			{
				return { Plugin: place.Name, Place: place.Place, Fault: false, Asks: call.Opened.length > 0, Sentence: answer.trim() + ( call.Opened.length ? ' (' + asks( place, call ) + '.)' : '' ) };
			}
			if ( answer !== undefined && answer !== null && answer !== false && typeof answer !== 'string' )
			{
				let message = procedure + ' returned something that is not a sentence';
				record_fault( place, Moment, procedure, message, null, null );
				return { Plugin: place.Name, Place: place.Place, Fault: true, Sentence: 'The plugin "' + place.Name + '" failed (' + message + '), so it refuses this. ' + turn_off( place ) };
			}
		}
		return null;
	}


	// After a moment: every plugin's procedure in order. A fault is recorded and the next one still runs.
	async function After( Moment, Project, Arguments, Cause )
	{
		let procedure = MOMENTS[ Moment ] ? MOMENTS[ Moment ].After : null;
		if ( !procedure )
		{
			return;
		}
		await run_after( procedure, Moment, Project, Arguments, Cause );
	}


	// The procedure of a name in every plugin, in order. Moment is what a fault is recorded under.
	async function run_after( procedure, Moment, Project, Arguments, Cause )
	{
		try
		{
			for ( let place of places( Project ) )
			{
				let plugin = await load( place );
				if ( !plugin.Runtime || !plugin.Runtime.has( procedure ) )
				{
					continue;
				}
				try
				{
					let call = call_of( 'after', Project, Arguments, Cause );
					await calls.run( call, function () { return plugin.Runtime.call( procedure, handed( Arguments ) ); } );
				}
				catch ( error )
				{
					let what = describe( error );
					record_fault( place, Moment, procedure, what.Message, what.Script, what.Line );
				}
			}
		}
		catch ( error )
		{
			log( 'plugins: ' + String( ( error && error.message ) || error ) );
		}
	}


	// While something is made to be read (plan The Model's Events, Step 5): the Function of a name in every plugin, in
	// order, and the text each returned: [ { Plugin, Place, Text } ]. One that returns nothing adds nothing; one that
	// fails or returns no text has its fault recorded and adds nothing. A script that reaches outside here is asked
	// about as before a moment: nothing waits for the answer.
	async function run_requested( procedure, Project, Arguments, Cause )
	{
		let answers = [];
		try
		{
			for ( let place of places( Project ) )
			{
				let plugin = await load( place );
				if ( !plugin.Runtime || !plugin.Runtime.has( procedure ) )
				{
					continue;
				}
				try
				{
					let call = call_of( 'requested', Project, Arguments, Cause );
					let answer = await calls.run( call, function () { return plugin.Runtime.call( procedure, handed( Arguments ) ); } );
					if ( typeof answer === 'string' && answer.trim() )
					{
						answers.push( { Plugin: place.Name, Place: place.Place, Text: answer.trim() } );
					}
					else if ( answer !== undefined && answer !== null && answer !== false && answer !== '' && typeof answer !== 'string' )
					{
						record_fault( place, procedure, procedure, procedure + ' returned something that is not text', null, null );
					}
				}
				catch ( error )
				{
					let what = describe( error );
					record_fault( place, procedure, procedure, what.Message, what.Script, what.Line );
				}
			}
		}
		catch ( error )
		{
			log( 'plugins: ' + String( ( error && error.message ) || error ) );
		}
		return answers;
	}


	// What a fault of an event's procedure is recorded under: the moment for the events of the three moments, as
	// before; the event's own name for the others.
	function moment_of( Name )
	{
		for ( let moment of Object.keys( MOMENTS ) )
		{
			if ( MOMENTS[ moment ].Before === Name || MOMENTS[ moment ].After === Name )
			{
				return moment;
			}
		}
		return Name;
	}


	// Listen( Events, Names? ): the plugins become a listener of the model's events (plan The Model's Events;
	// model/Events.js). An event is answered by the procedure of its name, in every plugin that has one. Each event
	// is handed { Project, Values, Cause }: the project it happened in, the values the procedure is called with, and
	// who set it going. A before event answers the first refusal of a plugin; an after event runs the plugins. An
	// event of what belongs to no project is handed no Project, and is heard by the machine's plugins alone. Names
	// is the list of the events' names, which may still fill after this call: List shows the procedures a plugin
	// has of them.
	function Listen( Events, Names )
	{
		event_names = Array.isArray( Names ) ? Names : [];
		Events.Before( '*', async function ( Handed, Name )
		{
			if ( !Handed )
			{
				return null;
			}
			return await run_before( Name, moment_of( Name ), Handed.Project || null, Handed.Values, Handed.Cause );
		} );
		Events.On( '*', async function ( Handed, Name )
		{
			if ( !Handed )
			{
				return;
			}
			await run_after( Name, moment_of( Name ), Handed.Project || null, Handed.Values, Handed.Cause );
		} );
		Events.Requested( '*', async function ( Handed, Name )
		{
			if ( !Handed )
			{
				return [];
			}
			return await run_requested( Name, Handed.Project || null, Handed.Values, Handed.Cause );
		} );
	}


	function Faults()
	{
		return faults.slice();
	}


	return {
		List: List,
		Unnamed: Unnamed,
		Before: Before,
		After: After,
		Listen: Listen,
		Faults: Faults,
		// what the model asks of the plugins it is handed (plan The Model as a Package, Step 2)
		Moments: MOMENTS,
	};
}


module.exports = {
	MOMENTS: MOMENTS,
	MACHINE_FILE: MACHINE_FILE,
	PLUGIN_FILE: PLUGIN_FILE,
	PLUGINS_FOLDER: PLUGINS_FOLDER,
	MAX_STEPS: MAX_STEPS,
	MAX_MS: MAX_MS,
	ValidName: ValidName,
	Plugins: Plugins,
};
