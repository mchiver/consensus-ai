'use strict';

// Plugins reaching outside (plan Plugins, Step 2) through the API of a one-project server on port 0 over temporary
// folders: a project's plugin that writes a file or runs a program is asked about first; told after a moment it
// waits for the answer, asked before a moment it refuses with a sentence that says a question waits; an answer is a
// person's and never an agent's; a kept answer is listed and taken back; the machine's plugin is not asked about.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );

const WRITER = [
	'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
	'    Files.Write "states.txt", Plan.Title & " is " & ToState',
	'End Sub',
].join( '\n' );

const CHECKER = [
	'Function Thread_BeforeResolve(Plan, Thread, By)',
	'    Dim Printed',
	'    Printed = Programs.Run("node -e ""console.log(40+2)""")',
	'    If InStr(Printed, "42") = 0 Then Thread_BeforeResolve = "The check did not print 42."',
	'End Function',
].join( '\n' );

const MACHINE_WRITER = [
	'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
	'    Files.Write "machine.txt", "the machine saw " & ToState',
	'End Sub',
].join( '\n' );


async function call( server, method, path, body, as_agent )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	if ( as_agent )
	{
		headers[ 'X-Consensus-Service' ] = 'llm';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


function write_plugin( home, name, script )
{
	FS.mkdirSync( home, { recursive: true } );
	FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name } ) );
	FS.writeFileSync( PATH.join( home, 'Script.bas' ), script );
}


// A one-project server with the project's plugins given, and the machine's. Returns { Server, Project, Folder,
// Machine, Questions( count ): the open questions once there are that many }.
async function scene( t, plugins, machine_plugins, waits )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-reach-' ) );
	let folder = PATH.join( root, 'project' );
	let machine = PATH.join( root, 'machine' );
	FS.mkdirSync( folder );
	FS.mkdirSync( machine );
	for ( let name of Object.keys( machine_plugins || {} ) )
	{
		write_plugin( PATH.join( machine, 'plugins', name ), name, machine_plugins[ name ] );
	}
	FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( { Plugins: Object.keys( machine_plugins || {} ) } ) );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder, MachineFolder: machine, PluginsWait: waits !== false } );
	t.after( async function ()
	{
		for ( let question of server.PluginGate.Questions() )
		{
			server.PluginGate.Answer( question.Id, { Allow: false, Scope: 'once' } );
		}
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true } );
	} );
	let project = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
	for ( let name of Object.keys( plugins ) )
	{
		write_plugin( PATH.join( folder, '.consensus', 'plugins', name ), name, plugins[ name ] );
	}
	ASSERT.equal( ( await call( server, 'PUT', '/api/projects/' + project.Id, { Plugins: Object.keys( plugins ) } ) ).Status, 200 );
	async function questions( count )
	{
		let open = [];
		for ( let attempt = 0; attempt < 150; attempt++ )
		{
			open = ( await call( server, 'GET', '/api/plugins/questions' ) ).Body.Questions;
			if ( open.length >= count )
			{
				break;
			}
			await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
		}
		return open;
	}
	return { Server: server, Project: project, Folder: folder, Machine: machine, Questions: questions };
}


async function plan_of( made, title )
{
	let created = await call( made.Server, 'POST', '/api/plans', { Title: title, Text: 'One paragraph.\n', Project: made.Project.Id } );
	ASSERT.equal( created.Status, 201, JSON.stringify( created.Body ) );
	return created.Body.Plan;
}


// A file's text once it is the text wanted; what it is after three seconds otherwise (null when it is not there).
async function file_text( file, wanted )
{
	let text = null;
	for ( let attempt = 0; attempt < 150; attempt++ )
	{
		text = FS.existsSync( file ) ? FS.readFileSync( file, 'utf8' ) : null;
		if ( text === wanted )
		{
			break;
		}
		await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	}
	return text;
}


// The faults of the first plugin once there is one.
async function faults_of( made )
{
	let faults = [];
	for ( let attempt = 0; attempt < 150 && !faults.length; attempt++ )
	{
		faults = ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Plugins[ 0 ].Faults;
		if ( !faults.length )
		{
			await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
		}
	}
	return faults;
}


//---------------------------------------------------------------------

TEST( 'told after a moment, a plugin that writes a file waits for the answer; an agent cannot give it, a person can, and for the project it is kept', async function ( t )
{
	let made = await scene( t, { writer: WRITER } );
	let plan = await plan_of( made, 'Written' );
	let states = PATH.join( made.Folder, 'states.txt' );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) ).Status, 200, 'the state changes; nothing waits for the plugin' );
	let open = await made.Questions( 1 );
	ASSERT.equal( open.length, 1 );
	let question = open[ 0 ];
	ASSERT.deepEqual(
		[ question.Plugin, question.Kind, question.Subject, question.Words, question.Target, question.Script, question.Line, question.Project.Id, question.Plan, question.Side, question.Agent, question.Waiting ],
		[ 'writer', 'file.write', 'project', 'write files in the project\'s folder', states, 'Script.bas', 2, made.Project.Id, { Id: plan.Id, Title: 'Written' }, 'after', false, true ] );
	ASSERT.equal( FS.existsSync( states ), false, 'nothing is written while the question is open' );

	let by_agent = await call( made.Server, 'POST', '/api/plugins/questions/' + question.Id + '/answer', { Allow: true, Scope: 'always' }, true );
	ASSERT.equal( by_agent.Status, 403 );
	ASSERT.match( by_agent.Body.Error, /answered by a person/ );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/questions/' + question.Id + '/answer', { Allow: true, Scope: 'sometimes' } ) ).Status, 400 );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/questions/qst-none/answer', { Allow: true, Scope: 'once' } ) ).Status, 404 );

	let answered = await call( made.Server, 'POST', '/api/plugins/questions/' + question.Id + '/answer', { Allow: true, Scope: 'project' } );
	ASSERT.equal( answered.Status, 200, JSON.stringify( answered.Body ) );
	ASSERT.deepEqual( answered.Body.Questions, [] );
	ASSERT.equal( await file_text( states, 'Written is Plan' ), 'Written is Plan' );

	// Kept: the next state change writes with no question.
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Working' } ) ).Status, 200 );
	ASSERT.equal( await file_text( states, 'Written is Working' ), 'Written is Working' );
	ASSERT.deepEqual( ( await call( made.Server, 'GET', '/api/plugins/questions' ) ).Body.Questions, [] );
	let kept = ( await call( made.Server, 'GET', '/api/plugins/answers' ) ).Body.Answers;
	ASSERT.deepEqual( kept.map( function ( answer ) { return [ answer.Plugin, answer.Words, answer.Allow, answer.Scope, answer.Project.Name ]; } ), [ [ 'writer', 'write files in the project\'s folder', true, 'project', made.Project.Name ] ] );
	ASSERT.equal( JSON.parse( FS.readFileSync( PATH.join( made.Machine, 'plugins.json' ), 'utf8' ) ).Answers.length, 1, 'on the machine, not in the project' );

	// Taken back, by a person only: the plugin asks again. A changed script would ask again too.
	ASSERT.equal( ( await call( made.Server, 'DELETE', '/api/plugins/answers/' + kept[ 0 ].Id, undefined, true ) ).Status, 403 );
	ASSERT.equal( ( await call( made.Server, 'DELETE', '/api/plugins/answers/' + kept[ 0 ].Id ) ).Status, 200 );
	ASSERT.equal( ( await call( made.Server, 'DELETE', '/api/plugins/answers/' + kept[ 0 ].Id ) ).Status, 404 );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Finished' } ) ).Status, 200 );
	open = await made.Questions( 1 );
	ASSERT.equal( open.length, 1 );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/questions/' + open[ 0 ].Id + '/answer', { Allow: false, Scope: 'once' } ) ).Status, 200 );
	let faults = await faults_of( made );
	ASSERT.equal( FS.readFileSync( states, 'utf8' ), 'Written is Working', 'denied, nothing was written' );
	ASSERT.match( faults[ 0 ].Message, /^error 70: Permission denied/ );
} );


TEST( 'asked before a moment, a plugin that runs a program refuses at once and says that its question waits; answered, the next try goes on', async function ( t )
{
	let made = await scene( t, { checker: CHECKER } );
	let plan = await plan_of( made, 'Checked' );
	let thread = ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'A question.' }, true ) ).Body.Thread;
	let refused = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve', undefined, true );
	ASSERT.equal( refused.Status, 409 );
	ASSERT.equal( refused.Body.Error, 'The plugin "checker" asks to run the program node and has no answer yet, so it refuses this for now. Once its question is answered, try again.' );
	let open = await made.Questions( 1 );
	ASSERT.deepEqual( [ open[ 0 ].Kind, open[ 0 ].Subject, open[ 0 ].Side, open[ 0 ].Agent, open[ 0 ].Waiting ], [ 'program.run', 'node', 'before', true, false ] );
	ASSERT.deepEqual( ( await call( made.Server, 'GET', '/api/plugins' ) ).Body.Plugins[ 0 ].Faults, [], 'a question that waits is no fault' );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve' ) ).Status, 409, 'still refused, and still one question' );
	ASSERT.equal( ( await made.Questions( 1 ) ).length, 1 );

	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/questions/' + open[ 0 ].Id + '/answer', { Allow: true, Scope: 'plan' } ) ).Status, 200 );
	let resolved = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve' );
	ASSERT.equal( resolved.Status, 200, JSON.stringify( resolved.Body ) );

	// For this plan only: another plan's thread asks again.
	let other = await plan_of( made, 'Unchecked' );
	let posted = await call( made.Server, 'POST', '/api/plans/' + other.Id + '/threads', { Text: 'Settled as I post it.', Resolve: true } );
	ASSERT.equal( posted.Status, 409 );
	ASSERT.match( posted.Body.Error, /asks to run the program node and has no answer yet/ );
} );


TEST( 'the machine\'s plugin is not asked about, and on a server with no window a project\'s plugin is refused until the question is answered', async function ( t )
{
	let made = await scene( t, { writer: WRITER }, { 'machine-writer': MACHINE_WRITER }, false );
	let plan = await plan_of( made, 'Quiet' );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } ) ).Status, 200 );
	ASSERT.equal( await file_text( PATH.join( made.Folder, 'machine.txt' ), 'the machine saw Plan' ), 'the machine saw Plan', 'the machine\'s plugin wrote, unasked' );
	ASSERT.equal( FS.existsSync( PATH.join( made.Folder, 'states.txt' ) ), false, 'the project\'s plugin did not wait and did not write' );
	let listed = await call( made.Server, 'GET', '/api/plugins/questions' );
	ASSERT.equal( listed.Body.Waits, false );
	ASSERT.deepEqual( listed.Body.Questions.map( function ( question ) { return [ question.Plugin, question.Waiting ]; } ), [ [ 'writer', false ] ] );
	ASSERT.equal( ( await call( made.Server, 'POST', '/api/plugins/questions/' + listed.Body.Questions[ 0 ].Id + '/answer', { Allow: true, Scope: 'always' } ) ).Status, 200 );
	ASSERT.equal( ( await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Working' } ) ).Status, 200 );
	ASSERT.equal( await file_text( PATH.join( made.Folder, 'states.txt' ), 'Quiet is Working' ), 'Quiet is Working' );
} );
