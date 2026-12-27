'use strict';

// PluginDebug - one plugin offered to the Studio, the editor and debugger of the BasicScript engine (plan Debugging
// Plugins, Step 2). The person presses Debug on a plugin; this component opens a pipe for the plugin's running
// program (the engine's adapter), starts the Studio on it, and keeps the two together until the debugging ends. The
// Studio then sees every procedure the plugin runs at a moment and can hold one at a line; a moment whose procedure
// is held waits with it, since Plugins.js waits for the procedure as it always does. It runs no script and decides
// nothing about a moment: Plugins.js tells it of each program it builds (Built), the operations tell it when to
// start and stop.
//
// One plugin at a time, with one Studio. The pipe's name is new for each debugging and kept nowhere. When a
// plugin's files change, Plugins.js builds it again at the next moment and the debugging follows the new program.
// Debugging ends when the Studio is closed or Stop is called: a script held at that time is stopped, so a
// procedure run before a moment refuses it as one that fails does. Nothing is kept across a restart.
//
// The Studio is told what the plugin's scripts are handed (Step 3): the World that Plugins.js gives with each
// program goes to the Studio when it connects, and again when a program built later has another.
//
// The Studio has no installer: it is started from a folder the machine's settings name, Studio of
// <MachineFolder>/plugins.json, which is a copy of the engine's repository in which the Studio has been set up
// (npm install and npm run build in its editor folder).
//
//   Debug( { MachineFolder, Name?, Version?, Adapter?, Launch?, OnChange?, Log? } ) -> {
//     Built( { Name, Place, Folder, Project, Runtime, World? } ): a plugin's program was built; Runtime null when it
//            cannot run; World: the definitions of what its scripts are handed, as the Studio takes them
//     Studio() -> { File, Folder, Editor, Program, Problem }: where the Studio is; Problem says why it cannot be started
//     Start( { Name, Place, Folder, Project, Title? } ) -> state (async); throws an Error whose message is a sentence
//     Stop() -> whether a plugin was being debugged (async)
//     State() -> null | { Name, Place, Title, Folder, Started, Connected: whether the Studio has reached the pipe } }
//   MachineFolder: where plugins.json is; null means no Studio can be named
//   Name, Version: what the Studio is told the application is
//   Adapter: the engine's adapter ({ listen, pipeName }); the tests' way of standing in for it
//   Launch( { Program, Editor, Pipe } ) -> a child process ('exit' and 'error' events, kill()); the tests' way of
//           standing in for the Studio
//   OnChange(): debugging started, ended, or the Studio reached the pipe
//   Project: the project's folder, as Plugins.js keys a plugin's program

const FS = require( 'fs' );
const PATH = require( 'path' );
const CHILD_PROCESS = require( 'child_process' );

const MACHINE_FILE = 'plugins.json';
const EDITOR_FOLDER = 'editor';
const CONNECT_CHECK_MS = 500;


//---------------------------------------------------------------------
// FindStudio: where the Studio is, as the machine's settings name it.

function FindStudio( MachineFolder )
{
	let found = { File: null, Folder: null, Editor: null, Program: null, Problem: null };
	if ( !MachineFolder )
	{
		found.Problem = 'This Consensus has no place to name the Studio in.';
		return found;
	}
	found.File = PATH.join( PATH.resolve( String( MachineFolder ) ), MACHINE_FILE );
	let how = 'Name the folder of the BasicScript engine\'s repository as "Studio" in ' + found.File + '.';
	let named = null;
	try
	{
		let file = JSON.parse( FS.readFileSync( found.File, 'utf8' ) );
		named = ( file && typeof file.Studio === 'string' && file.Studio.trim() ) ? file.Studio.trim() : null;
	}
	catch ( error )
	{
		named = null;
	}
	if ( !named )
	{
		found.Problem = 'No Studio is named on this machine. ' + how;
		return found;
	}
	found.Folder = PATH.resolve( named );
	let editor = PATH.join( found.Folder, EDITOR_FOLDER );
	if ( !FS.existsSync( PATH.join( editor, 'main.js' ) ) )
	{
		found.Problem = 'The folder ' + found.Folder + ' holds no Studio (no ' + EDITOR_FOLDER + '/main.js). ' + how;
		return found;
	}
	found.Editor = editor;
	let electron = PATH.join( editor, 'node_modules', 'electron' );
	let program = null;
	try
	{
		program = PATH.join( electron, 'dist', FS.readFileSync( PATH.join( electron, 'path.txt' ), 'utf8' ).trim() );
	}
	catch ( error )
	{
		program = null;
	}
	if ( ( !program || !FS.existsSync( program ) ) && FS.existsSync( PATH.join( electron, 'install.js' ) ) )
	{
		// npm installed the Electron package and did not run its install script, which fetches the program.
		found.Problem = 'The Studio in ' + found.Folder + ' has no Electron program: run "node install.js" in its '
			+ EDITOR_FOLDER + '/node_modules/electron folder.';
		return found;
	}
	if ( !program || !FS.existsSync( program ) )
	{
		found.Problem ='The Studio in ' + found.Folder + ' has not been set up: run "npm install" in its ' + EDITOR_FOLDER + ' folder.';
		return found;
	}
	if ( !FS.existsSync( PATH.join( editor, 'renderer', 'dist', 'renderer.js' ) ) )
	{
		found.Problem = 'The Studio in ' + found.Folder + ' has not been built: run "npm run build" in its ' + EDITOR_FOLDER + ' folder.';
		return found;
	}
	found.Program = program;
	return found;
}


// The Studio started on a pipe: its own program, in its own process, with nothing of this one's.
function launch_studio( Start )
{
	let args = [ Start.Editor, '--pipe', Start.Pipe ];
	if ( process.platform === 'linux' )
	{
		// Electron refuses to start unless its chrome-sandbox helper is root's with mode 4755 (the Studio's own start says the same).
		let ready = false;
		try
		{
			let stat = FS.statSync( PATH.join( PATH.dirname( Start.Program ), 'chrome-sandbox' ) );
			ready = ( stat.uid === 0 && ( stat.mode & 0o4755 ) === 0o4755 );
		}
		catch ( error )
		{
			ready = false;
		}
		if ( !ready )
		{
			args.push( '--no-sandbox' );
		}
	}
	let environment = Object.assign( {}, process.env );
	delete environment.ELECTRON_RUN_AS_NODE;
	return CHILD_PROCESS.spawn( Start.Program, args, { stdio: 'ignore', env: environment, cwd: Start.Editor } );
}


function key_of( Plugin )
{
	return [ Plugin.Place, PATH.resolve( String( Plugin.Folder ) ), Plugin.Project ? PATH.resolve( String( Plugin.Project ) ) : '' ].join( '|' );
}


//---------------------------------------------------------------------

function Debug( Options )
{
	let options = Options || {};
	let machine_folder = options.MachineFolder || null;
	let adapter = options.Adapter || null;		// required when first needed: a Server that never debugs never loads it
	let launch = ( typeof options.Launch === 'function' ) ? options.Launch : launch_studio;
	let on_change = ( typeof options.OnChange === 'function' ) ? options.OnChange : function () {};
	let log = ( typeof options.Log === 'function' ) ? options.Log : function () {};
	let built = new Map();		// a plugin's key -> its program as Plugins.js last built it, or null
	let worlds = new Map();		// a plugin's key -> what its scripts are handed, as the Studio takes it
	let current = null;			// { Key, View, Link, Child, Watch, Connected }
	let starting = false;


	function Studio()
	{
		return FindStudio( machine_folder );
	}


	function State()
	{
		if ( !current )
		{
			return null;
		}
		return Object.assign( {}, current.View, { Connected: !!current.Link.front } );
	}


	function Built( Plugin )
	{
		if ( !Plugin || !Plugin.Folder )
		{
			return;
		}
		let key = key_of( Plugin );
		built.set( key, Plugin.Runtime || null );
		worlds.set( key, Plugin.World || {} );
		if ( current && current.Key === key && Plugin.Runtime )
		{
			// the debugging follows the new program; runs of the old one finish on it
			current.Link.setRuntime( Plugin.Runtime );
			tell_world( current );
		}
	}


	// The Studio is told what the scripts are handed when that is not what it was last told.
	function tell_world( entry )
	{
		let world = worlds.get( entry.Key ) || {};
		let told = JSON.stringify( world );
		if ( told !== entry.World )
		{
			entry.World = told;
			entry.Link.setWorld( world );
		}
	}


	// The debugging ended: the pipe closed (a held script is stopped), the Studio let go.
	async function end( why )
	{
		let ended = current;
		if ( !ended )
		{
			return false;
		}
		current = null;
		clearInterval( ended.Watch );
		try
		{
			await ended.Link.close();
		}
		catch ( error )
		{
			log( 'plugin debugging: ' + String( ( error && error.message ) || error ) );
		}
		if ( ended.Child && ended.Child.exitCode === null && !ended.Child.killed )
		{
			try
			{
				ended.Child.kill();
			}
			catch ( error )
			{
				// it has gone already
			}
		}
		log( 'plugin ' + ended.View.Name + ' (' + ended.View.Place + ') is no longer debugged: ' + why );
		on_change();
		return true;
	}


	async function Start( Plugin )
	{
		if ( current || starting )
		{
			throw new Error( current ? ( 'The plugin "' + current.View.Name + '" is being debugged. Stop that first: one plugin is debugged at a time.' ) : 'A debugging is being started.' );
		}
		let studio = Studio();
		if ( studio.Problem )
		{
			throw new Error( studio.Problem );
		}
		let key = key_of( Plugin );
		let runtime = built.get( key );
		if ( !runtime )
		{
			throw new Error( 'The plugin "' + Plugin.Name + '" has no program to hold: it could not be loaded.' );
		}
		starting = true;
		try
		{
			if ( !adapter )
			{
				adapter = require( '@mchiver/basic-script/adapter' );
			}
			let link = await adapter.listen( {
				path: adapter.pipeName(),
				runtime: runtime,
				name: options.Name || 'Consensus',
				version: options.Version || '',
				folder: PATH.resolve( String( Plugin.Folder ) ),
				world: worlds.get( key ) || {},
				onError: function ( error ) { log( 'plugin debugging: ' + String( ( error && error.message ) || error ) ); },
			} );
			let entry = {
				Key: key,
				View: { Name: Plugin.Name, Place: Plugin.Place, Title: Plugin.Title || Plugin.Name, Folder: PATH.resolve( String( Plugin.Folder ) ), Started: new Date().toISOString() },
				Link: link,
				Child: null,
				Watch: null,
				Connected: false,
				World: JSON.stringify( worlds.get( key ) || {} ),
			};
			current = entry;
			// A program built while the pipe was being opened is the one to follow.
			let newest = built.get( key );
			if ( newest && newest !== runtime )
			{
				link.setRuntime( newest );
			}
			tell_world( entry );
			try
			{
				entry.Child = launch( { Program: studio.Program, Editor: studio.Editor, Pipe: link.path } );
			}
			catch ( error )
			{
				await end( 'the Studio could not be started' );
				throw new Error( 'The Studio could not be started: ' + String( ( error && error.message ) || error ) );
			}
			entry.Child.on( 'error', function ( error )
			{
				log( 'the Studio: ' + String( ( error && error.message ) || error ) );
				if ( current === entry )
				{
					end( 'the Studio could not be started' );
				}
			} );
			entry.Child.on( 'exit', function ()
			{
				if ( current === entry )
				{
					end( 'the Studio was closed' );
				}
			} );
			// The page is told when the Studio has reached the pipe; the link itself tells nobody.
			entry.Watch = setInterval( function ()
			{
				let connected = !!link.front;
				if ( connected !== entry.Connected )
				{
					entry.Connected = connected;
					on_change();
				}
			}, CONNECT_CHECK_MS );
			if ( typeof entry.Watch.unref === 'function' )
			{
				entry.Watch.unref();
			}
			log( 'plugin ' + Plugin.Name + ' (' + Plugin.Place + ') is being debugged' );
			on_change();
			return State();
		}
		finally
		{
			starting = false;
		}
	}


	async function Stop()
	{
		return await end( 'debugging was stopped' );
	}


	return {
		Built: Built,
		Studio: Studio,
		Start: Start,
		Stop: Stop,
		State: State,
	};
}


module.exports = {
	MACHINE_FILE: MACHINE_FILE,
	FindStudio: FindStudio,
	Debug: Debug,
};
