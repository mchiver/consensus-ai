'use strict';

// The Run and the tasks of the model (plan The Model's Objects, Step 5; src/model/Run.js), by themselves: over a
// store in a temporary folder, with the records of runs and the runner as the Server makes them, a stand-in for a
// hosted model, no server and no operation. Every member is called through a session, as someone: what it does, the
// object it answers, and what it leaves kept. Every refusal is asked from both sides, with its sentence.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const PATH = require( 'path' );
const WORLD = require( './support/Model.js' );
const SERVICE = require( './support/Service.js' );
const MODEL = require( '../src/model/Model.js' );
const RUNS = require( '../src/Runs.js' );
const RUNNER = require( '../src/Runner.js' );
const TASKS = require( '../src/model/Tasks.js' );
const LLMS = require( '../src/model/Llms.js' );

const refuses = WORLD.Refuses;

const LLM_ID = 'llm-aaa-bbb-ccc';
const NO_RUNS = 'this server runs no LLMs';


// What a test of the runs starts from: the world of the other model tests, with a model of its own that is handed
// the records of runs and the runner, a connection to a stand-in that answers "Done." (after Delay milliseconds),
// the owner's session, and a plan in the project's tree. Told is every after event that was told, in order.
async function started( t, delay )
{
	let world = await WORLD.Made();
	let service = await SERVICE.Start( { Format: 'anthropic', Models: [ 'claude-test' ], Script: [], Default: 'Done.', Delay: delay || 0 } );
	let settings = world.Settings;
	TASKS.Prepare( settings );
	settings.Llms = [ LLMS.Fill( { Id: LLM_ID, Name: 'claude', Kind: 'claude', Url: service.Url, Model: 'claude-test', Key: 'sk-test', Timeout: 30 } ) ];
	let records = RUNS.Runs( { Folder: PATH.join( world.Folder, 'runs' ) } );
	let runner = RUNNER.Runner( { Store: world.Store, Settings: settings, Runs: records } );
	let model = MODEL.Model( { Store: world.Store, Settings: settings, Runs: records, Runner: runner } );
	for ( let name of WORLD.EVENTS )
	{
		model.Names.push( name );
	}
	let told = [];
	model.Events.On( '*', function ( handed, name ) { told.push( name ); } );
	t.after( async function ()
	{
		await records.Close();
		await model.Runs.Settled();
		await service.Close();
	} );
	WORLD.Cleaned( t, world );
	let session = model.As( world.Owner );
	let plans = await session.Plans();
	let plan = await plans.Add( 'Alpha', { Project: world.Project.Id, Text: '# Alpha\n\nA sketch.\n' } );
	return { World: world, Model: model, Records: records, Session: session, Id: world.Project.Id, Plan: plan, Told: told };
}


// A run waited for until it is over: the Run, read whole.
async function over( start, run )
{
	let read = null;
	for ( let attempt = 0; attempt < 400; attempt++ )
	{
		read = await start.Session.Run( run.Id );
		if ( read.Status !== 'running' && read.Status !== 'queued' )
		{
			break;
		}
		await new Promise( function ( resolve ) { setTimeout( resolve, 25 ); } );
	}
	await start.Model.Runs.Settled();
	await start.Model.Events.Settled();
	return read;
}


function ids_of( collection )
{
	let ids = [];
	for ( let item of collection )
	{
		ids.push( item.Id );
	}
	return ids;
}


// One who manages the Server and holds no role in the project.
function manager_of( world )
{
	return Object.assign( {}, world.Stranger, { Manager: true } );
}


//---------------------------------------------------------------------

TEST( 'the tasks are read: the Server\'s, a project\'s, and what the API answers for them', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let tasks = await start.Session.Tasks();
	ASSERT.deepEqual( ids_of( tasks ), [ 'answer', 'enhance', 'work', 'explain', 'session' ] );
	ASSERT.equal( tasks.Count, 5 );
	let answer = tasks.Item( 'answer' );
	ASSERT.deepEqual( [ answer.Name, answer.Writes, answer.Package.Threads, answer.Package.Box ], [ 'Answer', 'consensus', true, false ] );
	ASSERT.equal( tasks.Item( 'Explain' ).Id, 'explain' );
	ASSERT.ok( tasks.Exists( 'work' ) && !tasks.Exists( 'play' ) );
	ASSERT.ok( Object.isFrozen( answer ) && Object.isFrozen( answer.Package ) );
	ASSERT.ok( answer.Prompt.length > 20 );
	await refuses( ( async function () { return tasks.Item( 'play' ); } )(), 404, 'no such task' );

	// The ones a project enables: all of them until it names some.
	let project = await start.Session.Project( start.Id );
	ASSERT.equal( ( await project.Tasks() ).Count, 5 );
	project = await project.Update( { Tasks: [ 'explain', 'answer' ] } );
	ASSERT.deepEqual( ids_of( await project.Tasks() ), [ 'answer', 'explain' ] );
	ASSERT.deepEqual( ids_of( await start.Session.Tasks( start.Id ) ), [ 'answer', 'explain' ] );
	await refuses( start.Session.Tasks( 'prj-not-one-her' ), 404, 'no project with the id prj-not-one-her' );

	// What the API answers.
	let view = start.Model.Runs.TasksView( await start.Session.Tasks( start.Id ) );
	ASSERT.deepEqual( Object.keys( view ), [ 'Tasks', 'Writes', 'Package', 'Off', 'Defaults' ] );
	ASSERT.deepEqual( view.Tasks.map( function ( task ) { return task.Id; } ), [ 'answer', 'explain' ] );
	ASSERT.deepEqual( view.Writes, [ 'none', 'consensus', 'files' ] );
	ASSERT.equal( view.Defaults.length, 5 );

	// A project's tasks are read by who may read it; the Server's by anyone.
	ASSERT.equal( ( await start.Model.As( world.Stranger ).Tasks() ).Count, 5 );
	ASSERT.equal( ( await ( await start.Model.As( world.Watcher ).Project( start.Id ) ).Tasks() ).Count, 2 );
	let managed = await start.Model.As( manager_of( world ) ).Project( start.Id, { For: 'settings' } );
	await refuses( managed.Tasks(), 403, 'no role in this project' );
	await refuses( managed.Runs(), 403, 'no role in this project' );
} );


TEST( 'what a run could be given, and the prompt it would get, of a project and of a plan', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let project = await start.Session.Project( start.Id );
	let document = await ( await project.Documents() ).Add( 'Notes', { Text: 'Some notes.\n' } );
	let threads = await start.Plan.Threads();
	let thread = await threads.Add( 'A sketch.', 'What of this?' );

	// The lists: the other documents of the Context folder, and the plan's threads that wait on the connection.
	let lists = await project.Packable( LLM_ID );
	ASSERT.deepEqual( lists.Documents.map( function ( one ) { return one.Id; } ), [ document.Id ] );
	ASSERT.deepEqual( lists.Threads, [] );
	ASSERT.ok( Object.isFrozen( lists ) && Object.isFrozen( lists.Documents ) );
	let plan = await start.Session.Plan( start.Plan.Id );
	let on_plan = await plan.Packable( LLM_ID );
	ASSERT.deepEqual( on_plan.Threads.map( function ( one ) { return one.Id + ' ' + one.Status + ' ' + one.Anchor; } ), [ thread.Id + ' contested A sketch.' ] );
	ASSERT.equal( typeof on_plan.Speaker, 'string' );
	ASSERT.deepEqual( ( await project.Packable( LLM_ID, plan ) ).Threads, on_plan.Threads );
	ASSERT.equal( ( await project.Packable() ).Speaker, null );
	await refuses( project.Packable( LLM_ID, 'pln-not-one-her' ), 400, 'no plan with the id pln-not-one-her' );

	// The package: the same from the plan and from its project.
	let packaged = await plan.Package( 'enhance', LLM_ID, { Text: '  Make it better.  ' } );
	ASSERT.deepEqual( Object.keys( packaged ), [ 'Prompt', 'Speaker', 'Task', 'Text', 'Project', 'Plan', 'Folder' ] );
	ASSERT.deepEqual( packaged.Task, { Id: 'enhance', Name: 'Enhance' } );
	ASSERT.equal( packaged.Text, 'Make it better.' );
	ASSERT.equal( packaged.Plan.Id, plan.Id );
	ASSERT.equal( packaged.Project.Id, start.Id );
	ASSERT.equal( packaged.Folder, null );
	ASSERT.match( packaged.Prompt, /Your task: Enhance/ );
	ASSERT.match( packaged.Prompt, /Make it better\./ );
	ASSERT.ok( Object.isFrozen( packaged ) );
	let tasks = await start.Session.Tasks();
	let again = await project.Package( tasks.Item( 'enhance' ), LLM_ID, { Plan: plan, Text: 'Make it better.' } );
	ASSERT.equal( again.Prompt, packaged.Prompt );
	ASSERT.equal( typeof ( await project.Package( 'explain', LLM_ID, { Text: 'What is this?' } ) ).Folder, 'string' );

	// What is wrong with what was handed.
	await refuses( project.Package( 'enhance', 'llm-not-one-her' ), 400, 'no LLM connection with the id llm-not-one-her' );
	await refuses( project.Package( 'play', LLM_ID ), 400, 'no task with the id play' );
	await refuses( project.Package( 'enhance', LLM_ID ), 400, 'a Enhance needs a plan: select one in the tree' );
	await refuses( project.Package( 'enhance', LLM_ID, { Plan: document } ), 400, 'no plan with the id ' + document.Id );
	await refuses( start.Model.Runs.Package( start.Session, { Llm: LLM_ID, Task: 'explain' } ), 400, 'no project with the id undefined' );
	project = await project.Update( { Tasks: [ 'answer' ] } );
	await refuses( project.Package( 'explain', LLM_ID ), 400, 'the task "Explain" is not enabled in the project "' + project.Name + '"' );
	await project.Update( { Tasks: null } );

	// Who may: anyone with a role in the project reads; the package names who asked.
	let request = { Project: start.Id, Plan: plan.Id, Llm: LLM_ID, Task: 'enhance' };
	for ( let account of [ world.ProjectOwner, world.Member, world.Service, world.Watcher ] )
	{
		let session = start.Model.As( account );
		ASSERT.equal( ( await start.Model.Runs.Packable( session, request ) ).Threads.length, 1 );
		ASSERT.match( ( await start.Model.Runs.Package( session, request ) ).Prompt, new RegExp( account.Name ) );
	}
	for ( let account of [ world.Stranger, manager_of( world ) ] )
	{
		let session = start.Model.As( account );
		await refuses( start.Model.Runs.Packable( session, request ), 403, 'no role in this project' );
		await refuses( start.Model.Runs.Package( session, request ), 403, 'no role in this project' );
		await refuses( start.Model.Runs.Start( session, request ), 403, 'no role in this project' );
	}
	let member = start.Model.As( world.Member );
	await refuses( start.Model.Runs.Packable( member, { Llm: LLM_ID } ), 404, 'a Project is needed' );
	await refuses( start.Model.Runs.Package( member, { Llm: LLM_ID, Task: 'enhance', Project: 'prj-not-one-her' } ), 404, 'a Project is needed' );
	await refuses( start.Model.Runs.Start( member, { Llm: LLM_ID, Task: 'enhance' } ), 404, 'a Project is needed' );
	ASSERT.deepEqual( start.Records.List(), [] );
} );


TEST( 'a run is asked for, runs, ends and is read: the Run, its collection, and its events', async function ( t )
{
	let start = await started( t );
	let plan = await start.Session.Plan( start.Plan.Id );
	let heard = [];
	start.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name + ' ' + JSON.stringify( [ handed.Values[ 0 ].Title, handed.Values[ 1 ], handed.Values[ 2 ], handed.Values[ 3 ], handed.Project.Id ] ) );
	} );
	let handed_runs = [];
	start.Model.Events.On( '*', function ( handed, name )
	{
		if ( name.startsWith( 'Run_' ) )
		{
			handed_runs.push( name + ' ' + handed.Values[ 0 ].Task + ' ' + handed.Values[ 0 ].Llm + ' ' + handed.Values[ 0 ].PlanTitle + ' ' + handed.Values[ 0 ].Status + ' ' + handed.Values.length + ' ' + handed.Cause.By );
		}
	} );
	start.Told.length = 0;
	let run = await plan.StartRun( 'enhance', LLM_ID, { Text: 'Make it better.' } );
	ASSERT.ok( start.Model.Runs.IsRun( run ) && Object.isFrozen( run ) );
	ASSERT.deepEqual( run.Did, [ 'started' ] );
	ASSERT.deepEqual( [ run.Status, run.By, run.Task, run.Llm, run.Plan, run.Project, run.Ended, run.Error ], [ 'running', 'user', { Id: 'enhance', Name: 'Enhance' }, { Id: LLM_ID, Name: 'claude' }, { Id: plan.Id, Title: 'Alpha' }, { Id: start.Id, Name: start.World.Project.Name }, '', '' ] );
	ASSERT.match( run.Id, /^run-/ );
	ASSERT.ok( run.Started );
	// The answer of a start is the summary: it holds no prompt.
	ASSERT.deepEqual( [ run.Given, run.Answer ], [ '', '' ] );
	ASSERT.equal( start.Model.Runs.View( run ).Prompt, undefined );
	ASSERT.deepEqual( heard, [ 'Run_BeforeStart ' + JSON.stringify( [ 'Alpha', 'Enhance', 'claude', 'user', start.Id ] ) ] );

	let ended = await over( start, run );
	ASSERT.deepEqual( [ ended.Id, ended.Status, ended.Did, ended.Error ], [ run.Id, 'done', [], '' ] );
	ASSERT.match( ended.Given, /Your task: Enhance/ );
	ASSERT.match( ended.Answer, /Done\./ );
	ASSERT.ok( ended.Ended >= ended.Started );
	ASSERT.equal( start.Model.Runs.View( ended ).Prompt, ended.Given );
	ASSERT.deepEqual( start.Told, [ 'Run_Started', 'Run_Ended' ] );
	ASSERT.deepEqual( handed_runs, [ 'Run_Started Enhance claude Alpha running 2 user', 'Run_Ended Enhance claude Alpha done 1 user' ] );

	// A run on the project: the plan an event is handed has no id.
	heard.length = 0;
	let project = await start.Session.Project( start.Id );
	let second = await over( start, await project.StartRun( 'explain', LLM_ID, { Text: 'What is this?' } ) );
	ASSERT.deepEqual( [ second.Status, second.Plan, second.Task.Name ], [ 'done', null, 'Explain' ] );
	ASSERT.deepEqual( heard, [ 'Run_BeforeStart ' + JSON.stringify( [ '', 'Explain', 'claude', 'user', start.Id ] ) ] );

	// The collections, newest first.
	let all = await start.Session.Runs();
	ASSERT.deepEqual( ids_of( all ), [ second.Id, run.Id ] );
	ASSERT.deepEqual( [ all.Count, all.Running, all.Exists( run.Id ), all.Exists( 'run-x' ) ], [ 2, null, true, false ] );
	ASSERT.deepEqual( [ all.Item( run.Id ).Status, all.Item( run.Id ).Given ], [ 'done', '' ] );
	await refuses( ( async function () { return all.Item( 'run-x' ); } )(), 404, 'no such run' );
	ASSERT.deepEqual( ids_of( await project.Runs() ), [ second.Id, run.Id ] );
	ASSERT.deepEqual( ids_of( await start.Session.Runs( { Task: 'explain' } ) ), [ second.Id ] );
	ASSERT.deepEqual( ids_of( await start.Session.Runs( { By: 'user', Llm: LLM_ID, Project: start.Id } ) ), [ second.Id, run.Id ] );
	ASSERT.deepEqual( ids_of( await start.Session.Runs( { By: 'mel' } ) ), [] );
	ASSERT.deepEqual( ids_of( await start.Session.Runs( { Project: 'prj-not-one-her' } ) ), [] );
	ASSERT.deepEqual( start.Model.Runs.Views( all ).map( function ( view ) { return view.Id + ' ' + view.OutputLength; } ), [ second.Id + ' ' + second.Answer.length, run.Id + ' ' + ended.Answer.length ] );
	// The runs are read by anyone, as the operations let them be.
	ASSERT.equal( ( await start.Model.As( start.World.Stranger ).Runs() ).Count, 2 );
	ASSERT.equal( ( await start.Model.As( start.World.Stranger ).Run( run.Id ) ).Status, 'done' );
	await refuses( start.Session.Run( 'run-not-one-her' ), 404, 'no run with the id run-not-one-her' );
	await refuses( start.Session.Run( '../settings' ), 404, 'no run with the id ../settings' );
	await refuses( start.Session.Run(), 404, 'no run with the id ' );
} );


TEST( 'a run waits behind another of its plan, and a run is stopped, queued or running', async function ( t )
{
	let start = await started( t, 1500 );
	let plan = await start.Session.Plan( start.Plan.Id );
	start.Told.length = 0;
	let first = await plan.StartRun( 'enhance', LLM_ID, { Text: 'One.' } );
	let second = await plan.StartRun( 'enhance', LLM_ID, { Text: 'Two.' } );
	ASSERT.deepEqual( [ first.Did, first.Status, second.Did, second.Status, second.Started ], [ [ 'started' ], 'running', [ 'queued' ], 'queued', '' ] );
	ASSERT.equal( start.Model.Runs.View( second ).Behind.Id, first.Id );
	let of_llm = await start.Session.Runs( { Llm: LLM_ID } );
	ASSERT.equal( of_llm.Running.Id, first.Id );
	ASSERT.equal( of_llm.Count, 2 );
	ASSERT.equal( ( await start.Session.Runs() ).Running, null );

	// Neither is deleted while it waits or runs, and no listener is asked.
	let asked = [];
	start.Model.Events.Before( '*', function ( handed, name ) { asked.push( name ); } );
	await refuses( second.Delete(), 409, 'the run ' + second.Id + ' is still queued; stop it first' );
	await refuses( first.Delete(), 409, 'the run ' + first.Id + ' is still running; stop it first' );
	ASSERT.deepEqual( asked, [] );

	let stopped = await second.Stop();
	ASSERT.deepEqual( [ stopped.Id, stopped.Did, stopped.Status, stopped.Error ], [ second.Id, [ 'stopped' ], 'stopped', 'stopped before it started' ] );
	let running = await ( await start.Session.Run( first.Id ) ).Stop();
	ASSERT.deepEqual( [ running.Id, running.Did ], [ first.Id, [ 'stopped' ] ] );
	let ended = await over( start, first );
	ASSERT.equal( ended.Status, 'stopped' );
	await over( start, second );
	// The one that waited ends without having started.
	ASSERT.deepEqual( start.Told, [ 'Run_Started', 'Run_Ended', 'Run_Ended' ] );
	await refuses( ended.Stop(), 404, 'no running run with the id ' + first.Id );
	await refuses( start.Model.Runs.Stop( start.Session, 'run-not-one-her' ), 404, 'no running run with the id run-not-one-her' );
} );


TEST( 'who may press: each role by what the task writes', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let model = start.Model;
	function request( task )
	{
		return { Project: start.Id, Plan: ( task === 'explain' ) ? undefined : start.Plan.Id, Llm: LLM_ID, Task: task, Text: 'Go.' };
	}
	// An Owner and a Member press every task.
	let pressed = await model.Runs.Start( model.As( world.Member ), request( 'enhance' ) );
	ASSERT.deepEqual( [ pressed.By, pressed.Did ], [ 'mel', [ 'started' ] ] );
	await over( start, pressed );
	let owners = await ( await model.As( world.ProjectOwner ).Plan( start.Plan.Id ) ).StartRun( 'enhance', LLM_ID, { Text: 'Go.' } );
	ASSERT.equal( owners.By, 'olga' );
	await over( start, owners );
	// A Watcher presses the tasks that write nothing.
	let watched = await ( await model.As( world.Watcher ).Project( start.Id ) ).StartRun( 'explain', LLM_ID, { Text: 'What is this?' } );
	ASSERT.equal( watched.By, 'wim' );
	await over( start, watched );
	let before = start.Records.List().length;
	await refuses( model.Runs.Start( model.As( world.Watcher ), request( 'enhance' ) ), 403, 'a Watcher presses the tasks that write nothing' );
	await refuses( model.Runs.Start( model.As( world.Watcher ), request( 'work' ) ), 403, 'a Watcher presses the tasks that write nothing' );
	// A Service account presses none; a stranger and one who only manages the Server have no role.
	await refuses( model.Runs.Start( model.As( world.Service ), request( 'explain' ) ), 403, 'a Service account presses no task' );
	await refuses( model.Runs.Start( model.As( world.Stranger ), request( 'explain' ) ), 403, 'no role in this project' );
	await refuses( model.Runs.Start( model.As( manager_of( world ) ), request( 'explain' ) ), 403, 'no role in this project' );
	// What is wrong with a request is said after who may.
	await refuses( model.Runs.Start( model.As( world.Member ), request( 'play' ) ), 400, 'no task with the id play' );
	await refuses( model.Runs.Start( model.As( world.Watcher ), Object.assign( request( 'explain' ), { Llm: 'llm-not-one-her' } ) ), 400, 'no LLM connection with the id llm-not-one-her' );
	ASSERT.equal( start.Records.List().length, before );
} );


TEST( 'a run is stopped and deleted by the one who pressed it, or by who manages the Server', async function ( t )
{
	let start = await started( t, 1500 );
	let world = start.World;
	let model = start.Model;
	let request = { Project: start.Id, Plan: start.Plan.Id, Llm: LLM_ID, Task: 'enhance', Text: 'Go.' };
	start.Told.length = 0;
	let run = await model.Runs.Start( model.As( world.Member ), request );

	// Another account's run, to a Watcher, an Owner of the project and a stranger alike.
	for ( let account of [ world.Watcher, world.ProjectOwner, world.Stranger ] )
	{
		let theirs = await model.As( account ).Run( run.Id );
		await refuses( theirs.Stop(), 403, 'another account\'s run' );
		await refuses( theirs.Delete(), 403, 'another account\'s run' );
		await refuses( model.Runs.Stop( model.As( account ), 'run-not-one-her' ), 403, 'another account\'s run' );
		await refuses( model.Runs.Delete( model.As( account ), 'run-not-one-her' ), 403, 'another account\'s run' );
	}
	ASSERT.equal( ( await start.Session.Run( run.Id ) ).Status, 'running' );

	// The one who pressed stops it, and deletes it once it is over.
	let mine = await model.As( world.Member ).Run( run.Id );
	ASSERT.deepEqual( ( await mine.Stop() ).Did, [ 'stopped' ] );
	let ended = await over( start, run );
	ASSERT.equal( ended.Status, 'stopped' );
	let deleted = await mine.Delete();
	ASSERT.deepEqual( [ deleted.Id, deleted.Did, deleted.Status ], [ run.Id, [ 'deleted' ], 'stopped' ] );
	await model.Events.Settled();
	ASSERT.deepEqual( start.Told, [ 'Run_Started', 'Run_Ended', 'Run_Deleted' ] );
	await refuses( start.Session.Run( run.Id ), 404, 'no run with the id ' + run.Id );
	await refuses( mine.Delete(), 403, 'another account\'s run' );
	await refuses( start.Session.Run( run.Id ).then( null, function () { return model.Runs.Delete( start.Session, run.Id ); } ), 404, 'no run with the id ' + run.Id );
	await refuses( model.Runs.Delete( start.Session, '../settings' ), 404, 'no run with the id ../settings' );

	// Who manages the Server stops and deletes anyone's, with no role in the project.
	let second = await model.Runs.Start( model.As( world.Member ), request );
	let manager = model.As( manager_of( world ) );
	ASSERT.deepEqual( ( await ( await manager.Run( second.Id ) ).Stop() ).Did, [ 'stopped' ] );
	await over( start, second );
	ASSERT.deepEqual( ( await model.Runs.Delete( manager, second.Id ) ).Did, [ 'deleted' ] );
	ASSERT.deepEqual( start.Records.List(), [] );
} );


TEST( 'a listener refuses a run and the removal of a run, and everything is left as it was', async function ( t )
{
	let start = await started( t );
	let plan = await start.Session.Plan( start.Plan.Id );
	let run = await over( start, await plan.StartRun( 'enhance', LLM_ID, { Text: 'Go.' } ) );
	let refusing = '';
	let heard = [];
	start.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name );
		if ( name === refusing )
		{
			return { Sentence: 'Not today.', Plugin: 'house-rules' };
		}
	} );
	start.Told.length = 0;
	let kept = JSON.stringify( start.Records.List() );

	refusing = 'Run_BeforeStart';
	let refusal = await refuses( plan.StartRun( 'enhance', LLM_ID, { Text: 'Again.' } ), 409, 'Not today.' );
	ASSERT.deepEqual( refusal.Extra, { Plugin: 'house-rules' } );
	// A request that is wrong is refused before any listener is asked.
	heard.length = 0;
	await refuses( plan.StartRun( 'play', LLM_ID ), 400, 'no task with the id play' );
	ASSERT.deepEqual( heard, [] );

	refusing = 'Run_BeforeDelete';
	await refuses( run.Delete(), 409, 'Not today.' );
	ASSERT.deepEqual( heard, [ 'Run_BeforeDelete' ] );
	await start.Model.Runs.Settled();
	await start.Model.Events.Settled();
	ASSERT.equal( JSON.stringify( start.Records.List() ), kept );
	ASSERT.deepEqual( start.Told, [] );

	refusing = '';
	ASSERT.deepEqual( ( await run.Delete() ).Did, [ 'deleted' ] );
	ASSERT.deepEqual( start.Records.List(), [] );
} );


TEST( 'a model that is handed no runner and no records of runs', async function ( t )
{
	let world = await WORLD.Made();
	WORLD.Cleaned( t, world );
	TASKS.Prepare( world.Settings );
	let session = world.Model.As( world.Owner );
	let member = world.Model.As( world.Member );
	let request = { Project: world.Project.Id, Llm: LLM_ID, Task: 'explain' };
	ASSERT.equal( ( await session.Tasks() ).Count, 5 );
	await refuses( session.Runs(), 503, NO_RUNS );
	await refuses( world.Model.Runs.Packable( session, request ), 503, NO_RUNS );
	await refuses( world.Model.Runs.Package( session, request ), 503, NO_RUNS );
	await refuses( world.Model.Runs.Start( session, request ), 503, NO_RUNS );
	await refuses( world.Model.Runs.Stop( session, 'run-x' ), 503, NO_RUNS );
	await refuses( world.Model.Runs.Delete( session, 'run-x' ), 503, NO_RUNS );
	await refuses( session.Run( 'run-x' ), 404, 'no run with the id run-x' );
	// Who may is asked first.
	await refuses( world.Model.Runs.Start( world.Model.As( world.Stranger ), request ), 403, 'no role in this project' );
	await refuses( world.Model.Runs.Start( member, { Llm: LLM_ID, Task: 'explain' } ), 404, 'a Project is needed' );
	await refuses( world.Model.Runs.Start( member, request ), 503, NO_RUNS );
	await world.Model.Runs.Settled();
} );
