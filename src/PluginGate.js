'use strict';

// PluginGate - the question a plugin's script is held at before it reaches outside (plan Plugins, Step 2). The
// engine asks before each act, every time, and remembers nothing; this component decides: by an answer that is kept,
// or by asking the person. It runs no script and reads no plugin: Plugins.js hands it each act with where it came from.
//
// The question is asked by kind of act, with a fence for each (Subject):
//   files inside the project's folder   one question for reading and one for writing; its .git and .consensus
//                                       folders are outside the fence, asked by path
//   a file outside it                   by its whole path, for reading and for writing each
//   a program                           by the program's name (git), not the whole command; a command that chains
//                                       others (& | ; < > `) is asked whole
//   the internet                        by the site (chat.example.com), not the whole address
//
// An answer is Allow or Deny, and holds as far as its Scope says: 'once' (this time only), 'plan', 'project' or
// 'always' (every project on the machine holding a plugin of that name with the same scripts). Every answer is for
// the scripts as they were when it was given (Scripts, their hash): a changed script is asked about again. Answers
// that are kept are kept on the machine, in Answers of <MachineFolder>/plugins.json, never in the project.
//
// While a question has no answer: an act of a procedure run before a moment is refused at once, and the answer
// counts from the next time on; an act of a procedure run after a moment waits for the answer when there is somebody
// to ask (Waits), and is refused when there is not.
//
//   Gate( { MachineFolder, Waits?, OnChange?, Log? } ) -> {
//     Allow( Context, Request ) -> true | false (async)
//     Questions() -> [ question ]: the open ones, the oldest first
//     Answer( Id, { Allow, Scope } ) -> question | null: null when there is no such question; throws on a wrong Scope
//     Answers() -> [ answer ]: the kept ones, the newest first
//     Forget( Id ) -> whether a kept answer was taken back }
//   Subject( Kind, Target, ProjectPath ) -> { Subject, Words }: the fence an act falls under, and it in plain words
//   MachineFolder: where plugins.json is; null keeps the answers in memory alone
//   Waits: whether an act of a procedure run after a moment waits for its answer (a window is there to ask in)
//   OnChange( question | null ): the questions or the kept answers changed; the question when a new one was opened
//   Context = { Plugin, Title, Folder, Scripts, Project: { Id, Name, Path }, Plan: { Id, Title } | null,
//               Side: 'before' | 'after', By, Agent, Opened: [ words ] }: Opened gets each question this call opened
//   Request = { kind, target, script, line }, as the engine's gate is told
//   question = { Id, Plugin, Title, Kind, Subject, Words, Target, Script, Line, Project: { Id, Name }, Plan, Side,
//                By, Agent, Asked, Waiting: whether a script waits on it }
//   answer = { Id, Plugin, Title, Kind, Subject, Words, Allow, Scope, Project: { Name, Path } | null, Plan, At }

const FS = require( 'fs' );
const PATH = require( 'path' );
const CRYPTO = require( 'crypto' );

const MACHINE_FILE = 'plugins.json';
const SCOPES = [ 'once', 'plan', 'project', 'always' ];
const KINDS = [ 'file.read', 'file.write', 'program.run', 'web.send' ];
const FENCED_FOLDERS = [ '.git', '.consensus' ];
const CHAINED = /[&|;<>`\r\n]|\$\(/;
const PROGRAM_ENDINGS = /\.(exe|cmd|bat|com)$/;


//---------------------------------------------------------------------
// Subject: the fence an act falls under.

function same_path( left, right )
{
	if ( process.platform === 'win32' )
	{
		return String( left ).toLowerCase() === String( right ).toLowerCase();
	}
	return left === right;
}


function file_subject( Kind, Target, ProjectPath )
{
	let verb = ( Kind === 'file.read' ) ? 'read' : 'write';
	let full = PATH.resolve( String( Target ) );
	if ( ProjectPath )
	{
		let relative = PATH.relative( PATH.resolve( ProjectPath ), full );
		let inside = !!relative && !relative.startsWith( '..' ) && !PATH.isAbsolute( relative );
		let first = relative.split( /[\\/]/ )[ 0 ].toLowerCase();
		if ( inside && !FENCED_FOLDERS.includes( first ) )
		{
			return { Subject: 'project', Words: verb + ' files in the project\'s folder' };
		}
	}
	return { Subject: full, Words: verb + ' the file ' + full };
}


function program_subject( Target )
{
	let command = String( Target ).trim();
	if ( CHAINED.test( command ) )
	{
		return { Subject: command, Words: 'run the command: ' + command };
	}
	let quoted = /^"([^"]+)"/.exec( command );
	let word = quoted ? quoted[ 1 ] : command.split( /\s+/ )[ 0 ];
	let name = word.split( /[\\/]/ ).pop().toLowerCase().replace( PROGRAM_ENDINGS, '' );
	if ( !name )
	{
		return { Subject: command, Words: 'run the command: ' + command };
	}
	return { Subject: name, Words: 'run the program ' + name };
}


function web_subject( Target )
{
	let site = null;
	try
	{
		site = new URL( String( Target ) ).host.toLowerCase();
	}
	catch ( error )
	{
		site = null;
	}
	if ( !site )
	{
		return { Subject: String( Target ), Words: 'send to and read from ' + String( Target ) };
	}
	return { Subject: site, Words: 'send to and read from the site ' + site };
}


function Subject( Kind, Target, ProjectPath )
{
	if ( Kind === 'file.read' || Kind === 'file.write' )
	{
		return file_subject( Kind, Target, ProjectPath );
	}
	if ( Kind === 'program.run' )
	{
		return program_subject( Target );
	}
	return web_subject( Target );
}


//---------------------------------------------------------------------

function Gate( Options )
{
	let options = Options || {};
	let machine_folder = options.MachineFolder ? PATH.resolve( String( options.MachineFolder ) ) : null;
	let waits = ( options.Waits === true );
	let on_change = ( typeof options.OnChange === 'function' ) ? options.OnChange : function () {};
	let log = ( typeof options.Log === 'function' ) ? options.Log : function () {};
	let questions = [];		// { View, Key, Folder, Scripts, ProjectPath, Waiters: [ resolve ] }
	let once = [];			// answers for this time only that no script was waiting for: { Key }
	let memory = [];		// the kept answers when there is no machine folder


	function new_id( prefix )
	{
		return prefix + '-' + CRYPTO.randomBytes( 6 ).toString( 'hex' );
	}


	// The machine's file as it is, or an empty one.
	function read_file()
	{
		try
		{
			let file = JSON.parse( FS.readFileSync( PATH.join( machine_folder, MACHINE_FILE ), 'utf8' ) );
			return ( file && typeof file === 'object' && !Array.isArray( file ) ) ? file : {};
		}
		catch ( error )
		{
			return {};
		}
	}


	function kept()
	{
		if ( !machine_folder )
		{
			return memory;
		}
		let answers = read_file().Answers;
		return Array.isArray( answers ) ? answers.filter( function ( answer ) { return answer && typeof answer === 'object' && SCOPES.includes( answer.Scope ); } ) : [];
	}


	// The kept answers written; the file's other fields (the machine's Plugins) stay as they are.
	function keep( answers )
	{
		if ( !machine_folder )
		{
			memory = answers;
			return;
		}
		let file = read_file();
		file.Answers = answers;
		FS.mkdirSync( machine_folder, { recursive: true } );
		FS.writeFileSync( PATH.join( machine_folder, MACHINE_FILE ), JSON.stringify( file, null, '\t' ) + '\n' );
	}


	// Whether a kept answer is for this act: the same plugin and scripts, the same fence, and as far as it holds.
	function covers( answer, act )
	{
		if ( answer.Plugin !== act.Plugin || answer.Scripts !== act.Scripts || answer.Kind !== act.Kind || answer.Subject !== act.Subject )
		{
			return false;
		}
		if ( answer.Scope === 'always' )
		{
			return true;
		}
		if ( !answer.ProjectPath || !same_path( answer.ProjectPath, act.ProjectPath ) )
		{
			return false;
		}
		if ( answer.Scope === 'project' )
		{
			return true;
		}
		return answer.Scope === 'plan' && !!act.PlanId && answer.PlanId === act.PlanId;
	}


	// The kept answer for an act, the narrowest first, or null.
	function answer_for( act )
	{
		let answers = kept();
		for ( let scope of [ 'plan', 'project', 'always' ] )
		{
			let found = answers.find( function ( answer ) { return answer.Scope === scope && covers( answer, act ); } );
			if ( found )
			{
				return found;
			}
		}
		return null;
	}


	function key_of( act )
	{
		return [ act.Plugin, act.Scripts, act.Kind, act.Subject, same_path( 'A', 'a' ) ? String( act.ProjectPath ).toLowerCase() : act.ProjectPath, act.PlanId || '' ].join( '\n' );
	}


	// Answers and questions about a plugin's scripts as they were before they changed are dropped.
	function drop_stale( act )
	{
		let answers = kept();
		let current = answers.filter( function ( answer ) { return !( answer.Folder && same_path( answer.Folder, act.Folder ) && answer.Scripts !== act.Scripts ); } );
		if ( current.length !== answers.length )
		{
			keep( current );
		}
		let stale = questions.filter( function ( question ) { return same_path( question.Folder, act.Folder ) && question.Scripts !== act.Scripts; } );
		for ( let question of stale )
		{
			close( question, false );
		}
		return ( current.length !== answers.length ) || stale.length > 0;
	}


	// A question taken off the list, and whoever waits on it answered.
	function close( question, allow )
	{
		questions = questions.filter( function ( other ) { return other !== question; } );
		for ( let resolve of question.Waiters )
		{
			resolve( allow );
		}
		question.Waiters = [];
	}


	function view_of( question )
	{
		return Object.assign( {}, question.View, { Waiting: question.Waiters.length > 0 } );
	}


	async function Allow( Context, Request )
	{
		if ( !Context || !Context.Project || !Request || !KINDS.includes( Request.kind ) )
		{
			return false;
		}
		let fence = Subject( Request.kind, Request.target, Context.Project.Path );
		let act = {
			Plugin: Context.Plugin,
			Folder: Context.Folder,
			Scripts: Context.Scripts,
			Kind: Request.kind,
			Subject: fence.Subject,
			ProjectPath: PATH.resolve( String( Context.Project.Path ) ),
			PlanId: Context.Plan ? Context.Plan.Id : null,
		};
		let changed = drop_stale( act );
		let key = key_of( act );
		let token = once.findIndex( function ( one ) { return one.Key === key; } );
		if ( token >= 0 )
		{
			once.splice( token, 1 );
			return true;
		}
		let answer = answer_for( act );
		if ( answer )
		{
			if ( changed )
			{
				on_change( null );
			}
			return answer.Allow === true;
		}
		let question = questions.find( function ( other ) { return other.Key === key; } );
		let opened = !question;
		if ( !question )
		{
			question = {
				Key: key,
				Folder: act.Folder,
				Scripts: act.Scripts,
				ProjectPath: act.ProjectPath,
				PlanId: act.PlanId,
				Waiters: [],
				View: {
					Id: new_id( 'qst' ),
					Plugin: Context.Plugin,
					Title: Context.Title || Context.Plugin,
					Kind: Request.kind,
					Subject: fence.Subject,
					Words: fence.Words,
					Target: String( Request.target ),
					Script: Request.script || null,
					Line: Request.line || null,
					Project: { Id: Context.Project.Id, Name: Context.Project.Name },
					Plan: Context.Plan ? { Id: Context.Plan.Id, Title: Context.Plan.Title } : null,
					Side: Context.Side,
					By: Context.By || '',
					Agent: Context.Agent === true,
					Asked: new Date().toISOString(),
				},
			};
			questions.push( question );
			log( 'plugin ' + Context.Plugin + ' asks to ' + fence.Words );
		}
		if ( Array.isArray( Context.Opened ) )
		{
			Context.Opened.push( fence.Words );
		}
		let waiting = null;
		if ( Context.Side === 'after' && waits )
		{
			waiting = new Promise( function ( resolve ) { question.Waiters.push( resolve ); } );
		}
		if ( opened || changed || waiting )
		{
			on_change( opened ? view_of( question ) : null );
		}
		return waiting ? await waiting : false;
	}


	function Questions()
	{
		return questions.map( view_of );
	}


	function Answer( Id, Given )
	{
		let given = Given || {};
		if ( typeof given.Allow !== 'boolean' || !SCOPES.includes( given.Scope ) )
		{
			throw new Error( 'an answer is Allow (true or false) and a Scope, one of ' + SCOPES.join( ', ' ) );
		}
		let question = questions.find( function ( other ) { return other.View.Id === Id; } );
		if ( !question )
		{
			return null;
		}
		if ( given.Scope === 'plan' && !question.PlanId )
		{
			throw new Error( 'this question came from no plan, so its answer cannot be for a plan' );
		}
		let view = view_of( question );
		if ( given.Scope === 'once' )
		{
			// This time only: whoever waits has the answer; when nobody waited, the act was refused already, and
			// an Allow counts for the next time it is tried, once.
			if ( given.Allow && !question.Waiters.length )
			{
				once.push( { Key: question.Key } );
			}
			close( question, given.Allow );
			on_change( null );
			return view;
		}
		let answer = {
			Id: new_id( 'ans' ),
			Plugin: view.Plugin,
			Title: view.Title,
			Folder: question.Folder,
			Scripts: question.Scripts,
			Kind: view.Kind,
			Subject: view.Subject,
			Words: view.Words,
			Allow: given.Allow,
			Scope: given.Scope,
			ProjectPath: ( given.Scope === 'always' ) ? null : question.ProjectPath,
			ProjectName: ( given.Scope === 'always' ) ? null : view.Project.Name,
			PlanId: ( given.Scope === 'plan' ) ? question.PlanId : null,
			PlanTitle: ( given.Scope === 'plan' && view.Plan ) ? view.Plan.Title : null,
			At: new Date().toISOString(),
		};
		keep( [ answer ].concat( kept() ) );
		// Every open question the answer covers is answered with it.
		for ( let other of questions.slice() )
		{
			let act = { Plugin: other.View.Plugin, Scripts: other.Scripts, Kind: other.View.Kind, Subject: other.View.Subject, ProjectPath: other.ProjectPath, PlanId: other.PlanId };
			if ( other === question || covers( answer, act ) )
			{
				close( other, given.Allow );
			}
		}
		on_change( null );
		return view;
	}


	function Answers()
	{
		return kept().map( function ( answer )
		{
			return {
				Id: answer.Id,
				Plugin: answer.Plugin,
				Title: answer.Title || answer.Plugin,
				Kind: answer.Kind,
				Subject: answer.Subject,
				Words: answer.Words,
				Allow: answer.Allow === true,
				Scope: answer.Scope,
				Project: answer.ProjectPath ? { Name: answer.ProjectName, Path: answer.ProjectPath } : null,
				Plan: answer.PlanId ? { Id: answer.PlanId, Title: answer.PlanTitle } : null,
				At: answer.At,
			};
		} );
	}


	function Forget( Id )
	{
		let answers = kept();
		let left = answers.filter( function ( answer ) { return answer.Id !== Id; } );
		if ( left.length === answers.length )
		{
			return false;
		}
		keep( left );
		on_change( null );
		return true;
	}


	return {
		Allow: Allow,
		Questions: Questions,
		Answer: Answer,
		Answers: Answers,
		Forget: Forget,
		Waits: waits,
		// what the model asks of the gate it is handed (plan The Model as a Package, Step 2)
		Scopes: SCOPES,
	};
}


module.exports = {
	MACHINE_FILE: MACHINE_FILE,
	SCOPES: SCOPES,
	KINDS: KINDS,
	Subject: Subject,
	Gate: Gate,
};
