'use strict';

// The events of a folder, a run, a project and the trash (plan The Model's Events, Step 3) through the API of a
// server started on port 0 over a temporary data folder, with a project in a folder of its own that holds the
// plugins, and a stand-in for a hosted model for the runs. As in PlanThreadEvents.test.js: a procedure told after an
// act says what it was handed by a fault it raises on purpose, a procedure asked before an act says it in the
// sentence it refuses with, and what is kept is then compared with what it was.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );
const SERVICE = require( './support/Service.js' );

const KEY = 'sk-test-key-of-the-stand-in-0123456789';

// Told after: each procedure raises what it was handed.
const TELLER = [
	'Option Explicit',
	'',
	'Sub Folder_Created(Folder, By)',
	'    Err.Raise 1000, , "folder created " & Folder.Name & " in " & Folder.Project.Name & " holding " & Folder.Items',
	'End Sub',
	'Sub Folder_Renamed(Folder, OldName, By)',
	'    Err.Raise 1000, , "folder renamed " & Folder.Name & " from " & OldName',
	'End Sub',
	'Sub Folder_Deleted(Folder, By)',
	'    Err.Raise 1000, , "folder deleted " & Folder.Name',
	'End Sub',
	'Sub Folder_Moved(Folder, FromPlace, By)',
	'    Err.Raise 1000, , "folder moved " & Folder.Name & " from the " & FromPlace.Kind & " " & FromPlace.Name',
	'End Sub',
	'Sub Folder_Copied(Folder, Copy, By)',
	'    Dim Same',
	'    Same = "another id"',
	'    If Copy.Id = Folder.Id Then Same = "the same id"',
	'    Err.Raise 1000, , "folder copied " & Folder.Name & " as " & Copy.Name & " holding " & Copy.Items & " with " & Same',
	'End Sub',
	'Sub Run_Started(Run, By)',
	'    Err.Raise 1000, , "run started " & Run.Task & " through " & Run.Llm & " on " & Run.PlanTitle & " by " & By & ", " & Run.Status',
	'End Sub',
	'Sub Run_Ended(Run)',
	'    Err.Raise 1000, , "run ended " & Run.Task & " " & Run.Status',
	'End Sub',
	'Sub Run_Deleted(Run, By)',
	'    Err.Raise 1000, , "run deleted " & Run.Task & " in " & Run.Project.Name',
	'End Sub',
	'Sub Project_Changed(Project, By)',
	'    Err.Raise 1000, , "project changed, now " & Project.Name',
	'End Sub',
	'Sub Trash_Emptied(Project, By)',
	'    Err.Raise 1000, , "trash emptied in " & Project.Name',
	'End Sub',
].join( '\n' );

// Asked before: each function refuses with what it was handed.
const REFUSER = [
	'Option Explicit',
	'',
	'Function Folder_BeforeCreate(Project, Name, Place, By)',
	'    Folder_BeforeCreate = "no folder " & Name & " in the " & Place.Kind & " " & Place.Name & " of " & Project.Name',
	'End Function',
	'Function Folder_BeforeRename(Folder, NewName, By)',
	'    Folder_BeforeRename = "no rename of " & Folder.Name & " to " & NewName',
	'End Function',
	'Function Folder_BeforeDelete(Folder, By)',
	'    Folder_BeforeDelete = "no delete of " & Folder.Name',
	'End Function',
	'Function Folder_BeforeMove(Folder, Place, By)',
	'    Folder_BeforeMove = "no move of " & Folder.Name & " to the " & Place.Kind & " " & Place.Name',
	'End Function',
	'Function Folder_BeforeCopy(Folder, Place, By)',
	'    Folder_BeforeCopy = "no copy of " & Folder.Name & " to the " & Place.Kind & " " & Place.Name',
	'End Function',
	'Function Run_BeforeStart(Plan, Task, Llm, By)',
	'    Run_BeforeStart = "no run of " & Task & " through " & Llm & " on [" & Plan.Title & "] in " & Plan.Project.Name',
	'End Function',
	'Function Run_BeforeDelete(Run, By)',
	'    Run_BeforeDelete = "no delete of the run " & Run.Task & " " & Run.Status',
	'End Function',
	'Function Project_BeforeChange(Project, Changes, By)',
	'    Project_BeforeChange = "no change of " & Changes & " in " & Project.Name',
	'End Function',
	'Function Trash_BeforeEmpty(Project, By)',
	'    Trash_BeforeEmpty = "no emptying in " & Project.Name',
	'End Function',
].join( '\n' );


async function call( server, method, path, body )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


// A server over a temporary data folder, a project in a folder of its own with the plugins given written into it,
// and a connection to a stand-in model that answers "Done." to whatever it is asked. Name( names ) says which
// plugins run; Told( count ) is what the procedures run after an act said, the oldest first. Delay is how long the
// model takes to answer, for a run that is to be stopped.
async function scene( t, plugins, delay )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-events3-' ) );
	let data = PATH.join( root, 'data' );
	let folder = PATH.join( root, 'project' );
	FS.mkdirSync( data );
	FS.mkdirSync( folder );
	FS.writeFileSync( PATH.join( folder, 'readme.md' ), '# Readme\n' );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( { Name: 'test', Port: 0, Scope: 'Local', States: [ 'Draft', 'Working', 'Finished' ], Owner: { Name: 'user', Display: 'User' } } ) );
	let server = await SERVER.Start( { Data: data, Port: 0 } );
	let service = await SERVICE.Start( { Format: 'anthropic', Key: KEY, Models: [ 'claude-test' ], Script: [], Default: 'Done.', Delay: delay || 0 } );
	t.after( async function ()
	{
		await service.Close();
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	let created = await call( server, 'POST', '/api/projects', { Name: 'Yard', Path: folder } );
	ASSERT.equal( created.Status, 201, JSON.stringify( created.Body ) );
	let project = created.Body.Project;
	for ( let name of Object.keys( plugins ) )
	{
		let home = PATH.join( folder, '.consensus', 'plugins', name );
		FS.mkdirSync( home, { recursive: true } );
		FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
		FS.writeFileSync( PATH.join( home, 'Script.bas' ), plugins[ name ] );
	}
	let llm = await call( server, 'POST', '/api/llms', { Name: 'claude', Kind: 'claude', Url: service.Url, Model: 'claude-test', Key: KEY, Timeout: 30 } );
	ASSERT.equal( llm.Status, 201, JSON.stringify( llm.Body ) );
	async function name( names )
	{
		let named = await call( server, 'PUT', '/api/projects/' + project.Id, { Plugins: names } );
		ASSERT.equal( named.Status, 200, JSON.stringify( named.Body ) );
	}
	async function told( count )
	{
		let messages = [];
		for ( let attempt = 0; attempt < 250; attempt++ )
		{
			let listed = ( await call( server, 'GET', '/api/plugins?Project=' + project.Id ) ).Body;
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
	return { Server: server, Project: project, Folder: folder, Llm: llm.Body.Llm, Name: name, Told: told };
}


// An act that is expected to go through: its body.
async function done( made, method, path, body )
{
	let answer = await call( made.Server, method, path, body );
	ASSERT.ok( answer.Status === 200 || answer.Status === 201, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	return answer.Body;
}


// An act that a plugin is expected to refuse: 409 with the plugin's sentence.
async function refused( made, sentence, method, path, body )
{
	let answer = await call( made.Server, method, path, body );
	ASSERT.equal( answer.Status, 409, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	ASSERT.equal( answer.Body.Error, sentence );
}


// A run started and waited for until it is over: its record.
async function ran( made, body )
{
	let started = ( await done( made, 'POST', '/api/runs', body ) ).Run;
	let record = null;
	for ( let attempt = 0; attempt < 200 && ( !record || record.Status === 'running' || record.Status === 'queued' ); attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 50 ); } );
		record = ( await done( made, 'GET', '/api/runs/' + started.Id ) ).Run;
	}
	return record;
}


// What is kept, for comparing before and after a refusal: the project, the trash and the run records.
async function kept( made )
{
	let projects = ( await done( made, 'GET', '/api/projects' ) ).Projects;
	let state = {
		Project: projects.find( function ( project ) { return project.Id === made.Project.Id; } ),
		Trash: ( await done( made, 'GET', '/api/trash' ) ).Plans.map( function ( plan ) { return plan.Id; } ),
		Runs: ( await done( made, 'GET', '/api/runs?Project=' + made.Project.Id ) ).Runs.map( function ( run ) { return run.Id + ' ' + run.Status; } ),
	};
	return JSON.parse( JSON.stringify( state ) );
}


//---------------------------------------------------------------------

TEST( 'every change of a folder, a run, a project and the trash is told after it, with what the tables say it is handed', async function ( t )
{
	let made = await scene( t, { teller: TELLER } );
	let expected = [];
	async function heard( lines )
	{
		expected = expected.concat( lines );
		ASSERT.deepEqual( await made.Told( expected.length ), expected );
	}
	let home = made.Project.Id;

	// The list of plugins is a change of the project: the plugin it switches on is the first to hear of it.
	await made.Name( [ 'teller' ] );
	await heard( [ 'project changed, now Yard' ] );

	// A folder: made, renamed, moved, copied, deleted. The name it has raises nothing.
	let shelf = ( await done( made, 'POST', '/api/projects/' + home + '/folders', { Name: 'Shelf' } ) ).Folder;
	await heard( [ 'folder created Shelf in Yard holding 0' ] );
	await done( made, 'PUT', '/api/projects/' + home + '/folders/' + shelf.Id, { Name: 'Rack' } );
	await heard( [ 'folder renamed Rack from Shelf' ] );
	await done( made, 'PUT', '/api/projects/' + home + '/folders/' + shelf.Id, { Name: 'Rack' } );
	let box = ( await done( made, 'POST', '/api/projects/' + home + '/folders', { Name: 'Box' } ) ).Folder;
	await heard( [ 'folder created Box in Yard holding 0' ] );
	await done( made, 'POST', '/api/items/' + box.Id + '/move', { Project: home, Parent: shelf.Id } );
	await heard( [ 'folder moved Box from the project Yard' ] );
	let copy = ( await done( made, 'POST', '/api/items/' + shelf.Id + '/copy', { Project: home } ) ).Node;
	await heard( [ 'folder copied Rack as Rack holding 1 with another id' ] );
	await done( made, 'DELETE', '/api/projects/' + home + '/folders/' + copy.Items[ 0 ].Id );
	await heard( [ 'folder deleted Box' ] );

	// The project: its name, its lists, its switches of interaction, its role folders. What it has raises nothing.
	await done( made, 'PUT', '/api/projects/' + home, { Name: 'Garden' } );
	await heard( [ 'project changed, now Garden' ] );
	await done( made, 'PUT', '/api/projects/' + home, { Name: 'Garden' } );
	await done( made, 'PUT', '/api/projects/' + home, { Exclude: [ 'node_modules' ] } );
	await heard( [ 'project changed, now Garden' ] );
	await done( made, 'PUT', '/api/interaction', { Project: home, Interaction: { Structure: false } } );
	await heard( [ 'project changed, now Garden' ] );
	await done( made, 'PUT', '/api/interaction', { Project: home, Interaction: { Structure: false } } );
	let ann = ( await done( made, 'POST', '/api/users', { Type: 'user', Login: 'ann', Display: 'Ann', Email: 'ann@example.com' } ) ).User;
	await done( made, 'PUT', '/api/projects/' + home + '/roles', { Members: [ ann.Id ] } );
	await heard( [ 'project changed, now Garden' ] );
	await done( made, 'PUT', '/api/projects/' + home + '/roles', { Members: [ ann.Id ] } );

	// The trash: emptied where there is something in it, and not told of where there is nothing.
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: home } ) ).Plan;
	let gone = ( await done( made, 'POST', '/api/plans', { Title: 'Gone', Text: 'Words.\n', Project: home } ) ).Plan;
	await done( made, 'DELETE', '/api/plans/' + gone.Id );
	ASSERT.equal( ( await done( made, 'DELETE', '/api/trash' ) ).Emptied, 1 );
	await heard( [ 'trash emptied in Garden' ] );
	ASSERT.equal( ( await done( made, 'DELETE', '/api/trash' ) ).Emptied, 0 );

	// A run: started and ended in its own time, its record deleted.
	let record = await ran( made, { Llm: made.Llm.Id, Task: 'enhance', Project: home, Plan: plan.Id, Text: 'Make it better.' } );
	ASSERT.equal( record.Status, 'done', JSON.stringify( record.Error ) );
	await heard( [ 'run started Enhance through claude on Alpha by user, running', 'run ended Enhance done' ] );
	await done( made, 'DELETE', '/api/runs/' + record.Id );
	await heard( [ 'run deleted Enhance in Garden' ] );
} );


TEST( 'every change of a folder, a run, a project and the trash is asked about before it: a refusal leaves what is kept as it was', async function ( t )
{
	let made = await scene( t, { refuser: REFUSER } );
	let home = made.Project.Id;
	// What there is to act on, made while no plugin runs.
	let rack = ( await done( made, 'POST', '/api/projects/' + home + '/folders', { Name: 'Rack' } ) ).Folder;
	let box = ( await done( made, 'POST', '/api/projects/' + home + '/folders', { Name: 'Box' } ) ).Folder;
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: home } ) ).Plan;
	let gone = ( await done( made, 'POST', '/api/plans', { Title: 'Gone', Text: 'Words.\n', Project: home } ) ).Plan;
	await done( made, 'DELETE', '/api/plans/' + gone.Id );
	let ann = ( await done( made, 'POST', '/api/users', { Type: 'user', Login: 'ann', Display: 'Ann', Email: 'ann@example.com' } ) ).User;
	let record = await ran( made, { Llm: made.Llm.Id, Task: 'enhance', Project: home, Plan: plan.Id, Text: 'Make it better.' } );
	ASSERT.equal( record.Status, 'done', JSON.stringify( record.Error ) );
	await made.Name( [ 'refuser' ] );
	let before = await kept( made );

	await refused( made, 'no folder Shelf in the project Yard of Yard', 'POST', '/api/projects/' + home + '/folders', { Name: 'Shelf' } );
	await refused( made, 'no folder Shelf in the folder Rack of Yard', 'POST', '/api/projects/' + home + '/folders', { Name: 'Shelf', Parent: rack.Id } );
	await refused( made, 'no rename of Rack to Stand', 'PUT', '/api/projects/' + home + '/folders/' + rack.Id, { Name: 'Stand' } );
	await refused( made, 'no delete of Box', 'DELETE', '/api/projects/' + home + '/folders/' + box.Id );
	await refused( made, 'no move of Box to the folder Rack', 'POST', '/api/items/' + box.Id + '/move', { Project: home, Parent: rack.Id } );
	await refused( made, 'no copy of Rack to the project Yard', 'POST', '/api/items/' + rack.Id + '/copy', { Project: home } );
	await refused( made, 'no change of Name in Yard', 'PUT', '/api/projects/' + home, { Name: 'Garden' } );
	await refused( made, 'no change of Name, Exclude in Yard', 'PUT', '/api/projects/' + home, { Name: 'Garden', Exclude: [ 'node_modules' ] } );
	await refused( made, 'no change of Interaction in Yard', 'PUT', '/api/interaction', { Project: home, Interaction: { Structure: false } } );
	await refused( made, 'no change of Roles in Yard', 'PUT', '/api/projects/' + home + '/roles', { Members: [ ann.Id ] } );
	await refused( made, 'no emptying in Yard', 'DELETE', '/api/trash' );
	await refused( made, 'no run of Enhance through claude on [Alpha] in Yard', 'POST', '/api/runs', { Llm: made.Llm.Id, Task: 'enhance', Project: home, Plan: plan.Id, Text: 'Again.' } );
	await refused( made, 'no run of Explain through claude on [] in Yard', 'POST', '/api/runs', { Llm: made.Llm.Id, Task: 'explain', Project: home, Text: 'What is this?' } );
	await refused( made, 'no delete of the run Enhance done', 'DELETE', '/api/runs/' + record.Id );
	ASSERT.deepEqual( await kept( made ), before );

	// A request that is wrong is refused for what is wrong with it, and no plugin is asked.
	let wrong = await call( made.Server, 'POST', '/api/projects/' + home + '/folders', { Name: 'Shelf', Parent: 'fld-none' } );
	ASSERT.deepEqual( [ wrong.Status, /Parent is not a folder/.test( wrong.Body.Error ) ], [ 400, true ] );
	let no_task = await call( made.Server, 'POST', '/api/runs', { Llm: made.Llm.Id, Task: 'none', Project: home } );
	ASSERT.deepEqual( [ no_task.Status, /no task with the id none/.test( no_task.Body.Error ) ], [ 400, true ] );

	// The list of plugins is not asked about: a plugin that refuses every change of the project is still switched off.
	await made.Name( [] );
	await done( made, 'PUT', '/api/projects/' + home, { Name: 'Garden' } );
} );


TEST( 'a run that is stopped ends, and is told of once', async function ( t )
{
	let made = await scene( t, { teller: TELLER }, 5000 );
	let home = made.Project.Id;
	await made.Name( [ 'teller' ] );
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: home } ) ).Plan;
	let started = ( await done( made, 'POST', '/api/runs', { Llm: made.Llm.Id, Task: 'enhance', Project: home, Plan: plan.Id, Text: 'Make it better.' } ) ).Run;
	ASSERT.deepEqual( await made.Told( 2 ), [ 'project changed, now Yard', 'run started Enhance through claude on Alpha by user, running' ] );
	// A second press on the same plan waits behind the first; stopped there, it ends without having started.
	let waiting = ( await done( made, 'POST', '/api/runs', { Llm: made.Llm.Id, Task: 'enhance', Project: home, Plan: plan.Id, Text: 'And again.' } ) ).Run;
	ASSERT.equal( waiting.Status, 'queued' );
	await done( made, 'POST', '/api/runs/' + waiting.Id + '/stop', {} );
	await done( made, 'POST', '/api/runs/' + started.Id + '/stop', {} );
	let expected = [ 'project changed, now Yard', 'run started Enhance through claude on Alpha by user, running', 'run ended Enhance stopped', 'run ended Enhance stopped' ];
	ASSERT.deepEqual( await made.Told( 4 ), expected );
	await new Promise( function ( resolve ) { setTimeout( resolve, 300 ); } );
	ASSERT.deepEqual( await made.Told( 4 ), expected );
} );
