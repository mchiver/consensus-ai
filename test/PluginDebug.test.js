'use strict';

// Debugging a plugin (plan Debugging Plugins, Step 2) through the API of a one-project server started on port 0 over
// a temporary folder, with the option the Sidecar gives (PluginsDebug). The Studio is stood in for twice: its
// starting by a function that keeps the pipe's name (StudioLaunch), and the Studio itself by this test, which
// connects to the pipe and speaks the engine's protocol as a front end does. The engine's adapter is the real one.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const NET = require( 'net' );
const EVENTS = require( 'events' );
const SERVER = require( '../src/Server.js' );

const GUARD = [
	'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)',
	'    Dim Sentence',
	'    Sentence = "Not from " & FromState & "."',
	'    Plan_BeforeStateChange = Sentence',
	'End Function',
].join( '\n' );


async function call( server, method, path, body, as_llm )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	if ( as_llm )
	{
		headers[ 'X-Consensus-Service' ] = 'llm';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


function wait( ms )
{
	return new Promise( function ( resolve ) { setTimeout( resolve, ms ); } );
}


// A folder that looks like the engine's repository with the Studio set up, as far as Consensus looks.
function fake_studio( root )
{
	let folder = PATH.join( root, 'engine' );
	let editor = PATH.join( folder, 'editor' );
	FS.mkdirSync( PATH.join( editor, 'node_modules', 'electron', 'dist' ), { recursive: true } );
	FS.mkdirSync( PATH.join( editor, 'renderer', 'dist' ), { recursive: true } );
	FS.writeFileSync( PATH.join( editor, 'main.js' ), '' );
	FS.writeFileSync( PATH.join( editor, 'node_modules', 'electron', 'path.txt' ), 'studio-program' );
	FS.writeFileSync( PATH.join( editor, 'node_modules', 'electron', 'dist', 'studio-program' ), '' );
	FS.writeFileSync( PATH.join( editor, 'renderer', 'dist', 'renderer.js' ), '' );
	return folder;
}


// A one-project server with one plugin named, as the Sidecar starts it. Options: Studio (false names none),
// Debug (false: a Server, which offers no debugging). Returns { Server, Project, Folder, Script, Launched: [ start ],
// Children: [ child ] }.
async function scene( t, options )
{
	let given = options || {};
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-debug-' ) );
	let folder = PATH.join( root, 'project' );
	let machine = PATH.join( root, 'machine' );
	FS.mkdirSync( folder );
	FS.mkdirSync( machine );
	if ( given.Studio !== false )
	{
		FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( { Studio: fake_studio( root ) } ) );
	}
	let launched = [];
	let children = [];
	let server = await SERVER.Start( {
		Config: PATH.join( root, 'config' ),
		Port: 0,
		Project: folder,
		MachineFolder: machine,
		PluginsDebug: given.Debug !== false,
		StudioLaunch: function ( start )
		{
			let child = new EVENTS.EventEmitter();
			child.exitCode = null;
			child.killed = false;
			child.kill = function () { child.killed = true; };
			launched.push( start );
			children.push( child );
			return child;
		},
	} );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true } );
	} );
	let project = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
	let home = PATH.join( folder, '.consensus', 'plugins', 'house-rules' );
	FS.mkdirSync( home, { recursive: true } );
	FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: 'House rules' } ) );
	FS.writeFileSync( PATH.join( home, 'Script.bas' ), GUARD );
	FS.mkdirSync( PATH.join( folder, '.consensus', 'plugins', 'resting' ) );
	FS.writeFileSync( PATH.join( folder, '.consensus', 'plugins', 'resting', 'plugin.json' ), JSON.stringify( { Name: 'Resting' } ) );
	let named = await call( server, 'PUT', '/api/projects/' + project.Id, { Plugins: [ 'house-rules' ] } );
	ASSERT.equal( named.Status, 200, JSON.stringify( named.Body ) );
	return { Server: server, Project: project, Folder: folder, Home: home, Script: PATH.join( home, 'Script.bas' ), Launched: launched, Children: children };
}


// The Studio's side of the pipe: says hello, and keeps what it is sent. Next( type ) is the next message of a type.
async function front_end( t, pipe )
{
	let socket = NET.connect( pipe );
	let messages = [];
	let waiters = [];
	let buffered = '';
	socket.setEncoding( 'utf8' );
	socket.on( 'error', function () {} );
	socket.on( 'data', function ( text )
	{
		let lines = ( buffered + text ).split( '\n' );
		buffered = lines.pop();
		for ( let line of lines )
		{
			messages.push( JSON.parse( line ) );
		}
		for ( let waiter of waiters.splice( 0 ) )
		{
			waiter();
		}
	} );
	t.after( function () { socket.destroy(); } );
	function send( message )
	{
		socket.write( JSON.stringify( message ) + '\n' );
	}
	async function next( type )
	{
		let deadline = Date.now() + 10000;
		for ( ;; )
		{
			let at = messages.findIndex( function ( message ) { return message.type === type; } );
			if ( at >= 0 )
			{
				return messages.splice( at, 1 )[ 0 ];
			}
			if ( Date.now() > deadline )
			{
				throw new Error( 'no message of type ' + type + ' came; there were: ' + messages.map( function ( message ) { return message.type; } ).join( ', ' ) );
			}
			await Promise.race( [ new Promise( function ( resolve ) { waiters.push( resolve ); } ), wait( 200 ) ] );
		}
	}
	await new Promise( function ( resolve, reject ) { socket.once( 'connect', resolve ); socket.once( 'error', reject ); } );
	send( { type: 'hello', protocol: 1, role: 'studio', pauseOnError: false } );
	return { Send: send, Next: next, Close: function () { socket.destroy(); } };
}


async function plan_of( made, title )
{
	let created = await call( made.Server, 'POST', '/api/plans', { Title: title, Text: 'One paragraph.\n', Project: made.Project.Id } );
	ASSERT.equal( created.Status, 201, JSON.stringify( created.Body ) );
	return created.Body.Plan;
}


// A request that may wait: Done says whether it has been answered.
function pending( promise )
{
	let state = { Done: false, Answer: null };
	state.Promise = promise.then( function ( answer ) { state.Done = true; state.Answer = answer; return answer; } );
	return state;
}


//---------------------------------------------------------------------

TEST( 'who may debug, and where: a Server offers none, an agent is refused, a plugin that is off has no program, and no Studio named says how to name one', async function ( t )
{
	let server_only = await scene( t, { Debug: false } );
	ASSERT.deepEqual( ( await call( server_only.Server, 'GET', '/api/plugins' ) ).Body.Debug, { Offered: false, Problem: null, Debugging: null } );
	let on_server = await call( server_only.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } );
	ASSERT.equal( on_server.Status, 409 );
	ASSERT.match( on_server.Body.Error, /in a Sidecar/ );

	let unnamed = await scene( t, { Studio: false } );
	let listed = ( await call( unnamed.Server, 'GET', '/api/plugins' ) ).Body.Debug;
	ASSERT.equal( listed.Offered, true );
	ASSERT.match( listed.Problem, /^No Studio is named on this machine\. Name the folder of the BasicScript engine's repository as "Studio" in .+plugins\.json\.$/ );
	let no_studio = await call( unnamed.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } );
	ASSERT.equal( no_studio.Status, 409 );
	ASSERT.equal( no_studio.Body.Error, listed.Problem );
	ASSERT.equal( unnamed.Launched.length, 0, 'nothing is started' );

	let made = await scene( t );
	ASSERT.deepEqual( ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Debug, { Offered: true, Problem: null, Debugging: null } );
	let agent = await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' }, true );
	ASSERT.equal( agent.Status, 403 );
	ASSERT.match( agent.Body.Error, /debugged by a person/ );
	ASSERT.equal( ( await call( made.Server, 'DELETE', '/api/plugins/debug', undefined, true ) ).Status, 403 );
	let off = await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'resting' } );
	ASSERT.equal( off.Status, 404 );
	ASSERT.match( off.Body.Error, /off has no program to hold/ );
	ASSERT.equal( made.Launched.length, 0 );
} );


TEST( 'a plugin is debugged: the Studio is started on a pipe, a procedure is held at a breakpoint, the state change waits with it and then ends as the procedure says', async function ( t )
{
	let made = await scene( t );
	let plan = await plan_of( made, 'Held' );
	let started = await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } );
	ASSERT.equal( started.Status, 200, JSON.stringify( started.Body ) );
	ASSERT.equal( started.Body.Debug.Debugging.Name, 'house-rules' );
	ASSERT.equal( started.Body.Debug.Debugging.Title, 'House rules' );
	ASSERT.equal( made.Launched.length, 1 );
	ASSERT.match( made.Launched[ 0 ].Program, /studio-program$/ );
	ASSERT.match( made.Launched[ 0 ].Editor, /engine.editor$/ );
	let second = await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } );
	ASSERT.equal( second.Status, 409 );
	ASSERT.match( second.Body.Error, /one plugin is debugged at a time/ );

	let front = await front_end( t, made.Launched[ 0 ].Pipe );
	let welcome = await front.Next( 'welcome' );
	ASSERT.equal( welcome.host.name, 'Consensus' );
	ASSERT.equal( PATH.resolve( welcome.folder ), PATH.resolve( made.Home ), 'the Studio opens the plugin\'s folder' );
	front.Send( { type: 'breakpoints', script: 'Script.bas', lines: [ 4 ] } );
	ASSERT.deepEqual( ( await front.Next( 'breakpoints' ) ).used, [ 4 ] );

	let change = pending( call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) );
	let run = await front.Next( 'started' );
	ASSERT.equal( run.call, 'Plan_BeforeStateChange' );
	let paused = await front.Next( 'paused' );
	ASSERT.deepEqual( [ paused.run, paused.reason, paused.script, paused.line ], [ run.run, 'breakpoint', 'Script.bas', 4 ] );
	front.Send( { type: 'ask', run: run.run, id: 1, what: 'variables', frame: 0 } );
	let variables = JSON.stringify( ( await front.Next( 'answer' ) ).result );
	ASSERT.match( variables, /Not from Draft\./, 'the script\'s own variable is seen' );
	ASSERT.match( variables, /FromState/, 'and what it was handed' );
	await wait( 300 );
	ASSERT.equal( change.Done, false, 'the state change waits while the script is held' );
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plans/' + plan.Id ) ).Body.Plan.State, 'Draft' );
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Debug.Debugging.Connected, true );

	front.Send( { type: 'debug', run: run.run, action: 'resume' } );
	let answer = await change.Promise;
	ASSERT.equal( answer.Status, 409 );
	ASSERT.equal( answer.Body.Error, 'Not from Draft.' );
	await front.Next( 'done' );
} );


TEST( 'a changed script is built again at the next moment and the debugging follows it, breakpoints and all', async function ( t )
{
	let made = await scene( t );
	let plan = await plan_of( made, 'Followed' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } ) ).Status, 200 );
	let front = await front_end( t, made.Launched[ 0 ].Pipe );
	await front.Next( 'welcome' );
	front.Send( { type: 'breakpoints', script: 'Script.bas', lines: [ 4 ] } );
	await front.Next( 'breakpoints' );
	FS.writeFileSync( made.Script, GUARD.replace( 'Not from', 'Never from' ) );

	let change = pending( call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) );
	let paused = await front.Next( 'paused' );
	ASSERT.equal( paused.line, 4 );
	front.Send( { type: 'debug', run: paused.run, action: 'resume' } );
	ASSERT.equal( ( await change.Promise ).Body.Error, 'Never from Draft.' );
} );


TEST( 'debugging ends at Stop and when the Studio is closed: a held script is stopped, its moment refused, and nothing is held after', async function ( t )
{
	let made = await scene( t );
	let plan = await plan_of( made, 'Stopped' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } ) ).Status, 200 );
	let front = await front_end( t, made.Launched[ 0 ].Pipe );
	await front.Next( 'welcome' );
	front.Send( { type: 'breakpoints', script: 'Script.bas', lines: [ 4 ] } );
	await front.Next( 'breakpoints' );
	let change = pending( call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) );
	await front.Next( 'paused' );

	let stopped = await call( made.Server, 'DELETE', '/api/plugins/debug' );
	ASSERT.equal( stopped.Status, 200 );
	ASSERT.equal( stopped.Body.Debug.Debugging, null );
	ASSERT.equal( made.Children[ 0 ].killed, true, 'the Studio is closed' );
	let answer = await change.Promise;
	ASSERT.equal( answer.Status, 409 );
	ASSERT.match( answer.Body.Error, /^The plugin "house-rules" failed \(.+\), so it refuses this\./ );
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plans/' + plan.Id ) ).Body.Plan.State, 'Draft' );

	// with nobody debugging, the same moment is held by nothing
	let plain = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( plain.Body.Error, 'Not from Draft.' );

	// started again, and the Studio closed by the person
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } ) ).Status, 200 );
	ASSERT.notEqual( made.Launched[ 1 ].Pipe, made.Launched[ 0 ].Pipe, 'a pipe\'s name is new for each debugging' );
	made.Children[ 1 ].exitCode = 0;
	made.Children[ 1 ].emit( 'exit', 0 );
	for ( let attempt = 0; attempt < 100 && ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Debug.Debugging; attempt++ )
	{
		await wait( 20 );
	}
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Debug.Debugging, null );
} );


// Step 3: the Studio knows what a plugin is handed.
const TYPED = [
	'Option Explicit',
	'',
	'Function Plan_BeforeStateChange(Plan As PlanInfo, FromState As String, ToState As String, By As String)',
	'    Dim Owner As ProjectInfo',
	'    Set Owner = Plan.Project',
	'    Plan_BeforeStateChange = Plan.Title & " of " & Owner.Name & " stays " & FromState & "."',
	'End Function',
	'',
	'Function Thread_BeforeResolve(Plan As PlanInfo, Thread As ThreadInfo, By As String)',
	'    Thread_BeforeResolve = "A " & Thread.Status & " thread of " & Plan.Title & " stays."',
	'End Function',
].join( '\n' );


// The names of the members that the debugger shows of a variable held at a pause.
async function members_shown( front, run, name )
{
	front.Send( { type: 'ask', run: run, id: 10, what: 'variables', frame: 0 } );
	let scopes = ( await front.Next( 'answer' ) ).result;
	let found = null;
	for ( let scope of scopes )
	{
		for ( let item of scope.items )
		{
			if ( item.name === name && item.ref !== null )
			{
				found = item;
			}
		}
	}
	ASSERT.ok( found, 'the debugger shows ' + name + ': ' + JSON.stringify( scopes ).slice( 0, 400 ) );
	front.Send( { type: 'ask', run: run, id: 11, what: 'expand', ref: found.ref } );
	let inside = ( await front.Next( 'answer' ) ).result;
	return inside.map( function ( item ) { return item.name; } ).sort();
}


function members_told( world, type )
{
	let found = world.types.find( function ( entry ) { return entry.name === type; } );
	return found.members.map( function ( member ) { return member.name; } ).sort();
}


TEST( 'the Studio is told what a plugin is handed: the three objects for outside and the types of a plan and a thread, which a script may name and whose members are the ones handed', async function ( t )
{
	let made = await scene( t );
	FS.writeFileSync( made.Script, TYPED );
	let plan = await plan_of( made, 'Typed' );
	let thread = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'A question.' } );
	ASSERT.equal( thread.Status, 201, JSON.stringify( thread.Body ) );
	let listed = ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Plugins[ 0 ];
	ASSERT.equal( listed.Problem, null, 'a script that names the types is loaded' );

	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/debug', { Name: 'house-rules' } ) ).Status, 200 );
	let front = await front_end( t, made.Launched[ 0 ].Pipe );
	let world = ( await front.Next( 'welcome' ) ).world;
	ASSERT.deepEqual( world.globals.map( function ( entry ) { return [ entry.name, entry.type ]; } ), [ [ 'Files', 'FilesAccess' ], [ 'Programs', 'ProgramsAccess' ], [ 'Web', 'WebAccess' ] ] );
	ASSERT.deepEqual( world.types.map( function ( entry ) { return entry.name; } ), [ 'PlanInfo', 'ThreadInfo', 'ProjectInfo', 'PlaceInfo', 'ReplyInfo', 'PersonalityInfo', 'FolderInfo', 'RunInfo', 'UserInfo', 'LlmInfo', 'FilesAccess', 'ProgramsAccess', 'WebAccess' ] );
	ASSERT.deepEqual( members_told( world, 'FilesAccess' ), [ 'Read', 'Write' ] );
	ASSERT.deepEqual( members_told( world, 'ProgramsAccess' ), [ 'Run' ] );
	ASSERT.deepEqual( members_told( world, 'WebAccess' ), [ 'Get', 'Post' ] );

	// a plan, held at a state change
	front.Send( { type: 'breakpoints', script: 'Script.bas', lines: [ 6, 10 ] } );
	ASSERT.deepEqual( ( await front.Next( 'breakpoints' ) ).used, [ 6, 10 ] );
	let change = pending( call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) );
	let paused = await front.Next( 'paused' );
	ASSERT.equal( paused.line, 6 );
	ASSERT.deepEqual( await members_shown( front, paused.run, 'Plan' ), members_told( world, 'PlanInfo' ), 'the members told of a plan are the ones handed' );
	ASSERT.deepEqual( await members_shown( front, paused.run, 'Owner' ), members_told( world, 'ProjectInfo' ), 'and of its project' );
	front.Send( { type: 'debug', run: paused.run, action: 'resume' } );
	ASSERT.equal( ( await change.Promise ).Body.Error, 'Typed of ' + made.Project.Name + ' stays Draft.' );

	// a thread, held at a resolve
	let resolve = pending( call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Body.Thread.Id + '/resolve', {} ) );
	paused = await front.Next( 'paused' );
	ASSERT.equal( paused.line, 10 );
	ASSERT.deepEqual( await members_shown( front, paused.run, 'Thread' ), members_told( world, 'ThreadInfo' ), 'the members told of a thread are the ones handed' );
	front.Send( { type: 'debug', run: paused.run, action: 'resume' } );
	ASSERT.equal( ( await resolve.Promise ).Body.Error, 'A contested thread of Typed stays.' );
} );
