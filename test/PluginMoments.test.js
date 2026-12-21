'use strict';

// The moments of plugins (plan Plugins, Step 1) through the API of a one-project server started on port 0 over a
// temporary folder: a plugin named in the project's settings refuses a state change and a resolve with its sentence,
// is told after each moment and when a thread comes to wait on a person, and a broken one refuses with how to turn it
// off. What a procedure run after a moment was told is read from the faults it raises on purpose: a script has no
// other way out, and the faults are served by GET /api/plugins.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );

const GUARD = [
	'Option Explicit',
	'',
	'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)',
	'    If FromState = "Draft" And Plan.Contested > 0 Then',
	'        Plan_BeforeStateChange = Plan.Title & " has contested threads. Settle them first."',
	'    End If',
	'End Function',
	'',
	'Function Thread_BeforeResolve(Plan, Thread, By)',
	'    If InStr(Thread.LastText, "hold") > 0 Then Thread_BeforeResolve = "The last reply asks to hold."',
	'End Function',
].join( '\n' );

const TELLER = [
	'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
	'    Err.Raise 1000, , "state " & Plan.Title & " " & FromState & ">" & ToState & " now " & Plan.State & " in " & Plan.Project.Name & " by " & By',
	'End Sub',
	'Sub Thread_Resolved(Plan, Thread, By)',
	'    Err.Raise 1000, , "resolved " & Thread.Status & " " & Thread.Replies & " replies, plan resolved " & Plan.Resolved & " by " & By',
	'End Sub',
	'Sub Thread_WaitingOnPerson(Plan, Thread, Person)',
	'    Err.Raise 1000, , "waiting on " & Person & " after " & Thread.LastBy & ": " & Thread.LastText',
	'End Sub',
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


// A one-project server over a temporary folder, with the plugins given written into the project and named in its
// settings. Returns { Server, Project, Folder, Me, Told(): what the procedures run after a moment said, newest last }.
async function scene( t, plugins )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-moments-' ) );
	let folder = PATH.join( root, 'project' );
	FS.mkdirSync( folder );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true } );
	} );
	let project = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
	for ( let name of Object.keys( plugins ) )
	{
		let home = PATH.join( folder, '.consensus', 'plugins', name );
		FS.mkdirSync( home, { recursive: true } );
		FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
		FS.writeFileSync( PATH.join( home, 'Script.bas' ), plugins[ name ] );
	}
	let named = await call( server, 'PUT', '/api/projects/' + project.Id, { Plugins: Object.keys( plugins ) } );
	ASSERT.equal( named.Status, 200, JSON.stringify( named.Body ) );
	let me = ( await call( server, 'GET', '/api/me' ) ).Body;
	async function told( count )
	{
		let messages = [];
		for ( let attempt = 0; attempt < 100; attempt++ )
		{
			let listed = ( await call( server, 'GET', '/api/plugins' ) ).Body;
			messages = [];
			for ( let plugin of listed.Plugins )
			{
				for ( let fault of plugin.Faults )
				{
					messages.unshift( fault.Message.replace( /^error 1000: /, '' ) );
				}
			}
			if ( messages.length >= count )
			{
				break;
			}
			await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
		}
		return messages;
	}
	return { Server: server, Project: project, Folder: folder, Me: me, Told: told };
}


async function plan_of( made, title )
{
	let created = await call( made.Server, 'POST', '/api/plans', { Title: title, Text: 'One paragraph to talk about.\n', Project: made.Project.Id } );
	ASSERT.equal( created.Status, 201, JSON.stringify( created.Body ) );
	return created.Body.Plan;
}


//---------------------------------------------------------------------

TEST( 'the project\'s settings name its plugins, GET /api/plugins shows them, and a name that is no plain word is refused', async function ( t )
{
	let made = await scene( t, { 'house-rules': GUARD } );
	let listed = await call( made.Server, 'GET', '/api/plugins' );
	ASSERT.equal( listed.Status, 200 );
	ASSERT.deepEqual( listed.Body.Named, [ 'house-rules' ] );
	ASSERT.equal( listed.Body.Plugins.length, 1 );
	let plugin = listed.Body.Plugins[ 0 ];
	ASSERT.deepEqual( [ plugin.Name, plugin.Place, plugin.Description, plugin.Version, plugin.Scripts, plugin.Procedures, plugin.Problem, plugin.Faults ], [ 'house-rules', 'project', 'for the test', '0.0.1', [ 'Script.bas' ], [ 'Plan_BeforeStateChange', 'Thread_BeforeResolve' ], null, [] ] );
	ASSERT.deepEqual( listed.Body.Moments.StateChange, { Before: 'Plan_BeforeStateChange', After: 'Plan_StateChanged' } );
	ASSERT.deepEqual( JSON.parse( FS.readFileSync( PATH.join( made.Folder, '.consensus', 'project.json' ), 'utf8' ) ).Plugins, [ 'house-rules' ] );
	for ( let wrong of [ [ '../outside' ], [ 'a', 'a' ], 'house-rules', [ 'with space' ] ] )
	{
		let refused = await call( made.Server, 'PUT', '/api/projects/' + made.Project.Id, { Plugins: wrong } );
		ASSERT.equal( refused.Status, 400, JSON.stringify( wrong ) );
		ASSERT.match( refused.Body.Error, /^Plugins must be a list of plugin names/ );
	}
	let cleared = await call( made.Server, 'PUT', '/api/projects/' + made.Project.Id, { Plugins: [] } );
	ASSERT.equal( cleared.Status, 200 );
	ASSERT.equal( JSON.parse( FS.readFileSync( PATH.join( made.Folder, '.consensus', 'project.json' ), 'utf8' ) ).Plugins, undefined );
	ASSERT.deepEqual( ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Plugins, [] );
} );


TEST( 'guarded states: a plan does not leave Draft while a thread is contested, and does once it is settled', async function ( t )
{
	let made = await scene( t, { 'house-rules': GUARD } );
	let plan = await plan_of( made, 'Guarded' );
	let thread = ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Is this right?' } ) ).Body.Thread;
	let refused = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( refused.Status, 409 );
	ASSERT.equal( refused.Body.Error, 'Guarded has contested threads. Settle them first.' );
	ASSERT.equal( refused.Body.Plugin, 'house-rules' );
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plans/' + plan.Id ) ).Body.Plan.State, 'Draft' );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Draft' } ) ).Status, 200, 'the state it has already is no change' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'Yes.', Resolve: true } ) ).Status, 201 );
	let moved = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( moved.Status, 200, JSON.stringify( moved.Body ) );
	ASSERT.equal( moved.Body.Plan.State, 'Plan' );
} );


TEST( 'a resolve is refused before it is made, by each of the three ways a thread is resolved, and the thread stays contested', async function ( t )
{
	let made = await scene( t, { 'house-rules': GUARD } );
	let plan = await plan_of( made, 'Held' );
	let posted = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Please hold this one.', Resolve: true } );
	ASSERT.equal( posted.Status, 409 );
	ASSERT.equal( posted.Body.Error, 'The last reply asks to hold.' );
	ASSERT.equal( ( await call( made.Server, 'GET', '/api/plans/' + plan.Id ) ).Body.Threads.length, 0, 'a thread posted resolved and refused is not posted' );
	let thread = ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'A question.' } ) ).Body.Thread;
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'Let us hold.' }, true ) ).Status, 201 );
	let resolved = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve' );
	ASSERT.equal( resolved.Status, 409 );
	ASSERT.equal( resolved.Body.Error, 'The last reply asks to hold.' );
	let replied = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'I say hold too.', Resolve: true } );
	ASSERT.equal( replied.Status, 409 );
	let read = ( await call( made.Server, 'GET', '/api/plans/' + plan.Id ) ).Body.Threads[ 0 ];
	ASSERT.deepEqual( [ read.Status, read.Replies.length ], [ 'contested', 2 ], 'the reply that came with the refused resolve is not kept' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'Go on then.' }, true ) ).Status, 201 );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve' ) ).Status, 200 );
} );


TEST( 'after a moment the plugins are told: the state that changed, the thread that was resolved, and each time a thread comes to wait on a person', async function ( t )
{
	let made = await scene( t, { teller: TELLER } );
	let owner = made.Me.Name || made.Me.Me.Name;
	let plan = await plan_of( made, 'Told' );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) ).Status, 200 );
	ASSERT.deepEqual( await made.Told( 1 ), [ 'state Told Draft>Plan now Plan in ' + made.Project.Name + ' by ' + owner ] );

	// The LLM opens a thread: it comes to wait on the owner. The owner answers: it waits on no person. The LLM again.
	let thread = ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'A question for you.' }, true ) ).Body.Thread;
	let told = await made.Told( 2 );
	ASSERT.equal( told[ 1 ], 'waiting on ' + owner + ' after llm by ' + owner + ': A question for you.' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'My answer.' } ) ).Status, 201 );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'Then this.' }, true ) ).Status, 201 );
	told = await made.Told( 3 );
	ASSERT.deepEqual( told.slice( 2 ), [ 'waiting on ' + owner + ' after llm by ' + owner + ': Then this.' ], 'the owner\'s own reply made nobody wait on a person' );

	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve' ) ).Status, 200 );
	told = await made.Told( 4 );
	ASSERT.deepEqual( told.slice( 3 ), [ 'resolved resolved 3 replies, plan resolved 1 by ' + owner ] );
	let listed = ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Plugins[ 0 ];
	ASSERT.deepEqual( [ listed.Faults[ 0 ].Moment, listed.Faults[ 0 ].Procedure, listed.Faults[ 0 ].Script, listed.Faults[ 0 ].Line ], [ 'Resolve', 'Thread_Resolved', 'Script.bas', 5 ] );
} );


TEST( 'a plugin that fails or cannot be loaded refuses the moment and says how to turn it off; taken out of the list, the moment goes on', async function ( t )
{
	let made = await scene( t, { broken: 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    Plan_BeforeStateChange = Plan.NoSuchThing\nEnd Function' } );
	let plan = await plan_of( made, 'Stuck' );
	let refused = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( refused.Status, 409 );
	ASSERT.match( refused.Body.Error, /^The plugin "broken" failed \(error 438: .+\), so it refuses this\. To turn it off, take "broken" out of Plugins in the project's \.consensus\/project\.json\.$/ );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/projects/' + made.Project.Id, { Plugins: [ 'broken', 'absent' ] } ) ).Status, 200 );
	FS.writeFileSync( PATH.join( made.Folder, '.consensus', 'plugins', 'broken', 'Script.bas' ), 'Sub Plan_StateChanged(Plan, FromState, ToState, By)\nEnd Sub' );
	let absent = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( absent.Status, 409 );
	ASSERT.match( absent.Body.Error, /^The plugin "absent" could not be loaded \(its folder is not there\)/ );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/projects/' + made.Project.Id, { Plugins: [ 'broken' ] } ) ).Status, 200 );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) ).Status, 200 );
} );
