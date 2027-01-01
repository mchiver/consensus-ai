'use strict';

// The Plugin of the model, with a plugin's question and a kept answer (plan The Model's Objects, Step 6;
// src/model/Plugin.js), by themselves: over a store in a temporary folder, with what runs the plugins and what asks
// on their behalf as the Server makes them, a stand-in for what debugs one, no server and no operation. Every member
// is called through a session, as someone: what it does, the object it answers, and what it leaves kept. Every
// refusal is asked from both sides, with its sentence.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const PATH = require( 'path' );
const WORLD = require( './support/Model.js' );
const MODEL = require( '../src/model/Model.js' );
const PLUGINS = require( '../src/Plugins.js' );
const PLUGIN_GATE = require( '../src/PluginGate.js' );

const refuses = WORLD.Refuses;

const ADMIN = 'the Administrator\'s and the Managers\'';
const DEBUG_PERSON = 'a plugin is debugged by a person, in the window: an agent neither starts nor stops it';
const DEBUG_SIDECAR = 'a plugin is debugged in a Sidecar, where the Studio can open beside it; this is a Server';
const ANSWER_PERSON = 'a plugin\'s question is answered by a person, in the window: an agent neither answers it nor takes an answer back';

const SCRIPT = [ 'Option Explicit', '', 'Sub Plan_StateChanged(Plan, FromState, ToState, By)', 'End Sub', '' ].join( '\n' );


// A stand-in for what debugs a plugin (PluginDebug.js): it keeps what it was started on.
function stand_in()
{
	let state = null;
	let debug = {
		Started: [],
		Fails: null,
		Studio: function () { return { Problem: null }; },
		State: function () { return state; },
		Start: async function ( plugin )
		{
			if ( debug.Fails )
			{
				throw new Error( debug.Fails );
			}
			debug.Started.push( plugin );
			state = { Name: plugin.Name, Place: plugin.Place, Title: plugin.Title, Connected: false };
			return state;
		},
		Stop: async function ()
		{
			let was = !!state;
			state = null;
			return was;
		},
	};
	return debug;
}


// What a test of the plugins starts from: the world of the other model tests, with three plugin folders in its
// project (house-rules and spare, and broken, which holds nothing), house-rules and broken named, and a model of
// its own that is handed what runs the plugins, the gate, and (Options.Debug) the stand-in. Told is every after
// event that was told, each with what it was handed.
async function started( t, options )
{
	let world = await WORLD.Made();
	WORLD.Cleaned( t, world );
	let folder = world.Project.Path;
	for ( let name of [ 'house-rules', 'spare' ] )
	{
		let home = PATH.join( folder, '.consensus', 'plugins', name );
		FS.mkdirSync( home, { recursive: true } );
		FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
		FS.writeFileSync( PATH.join( home, 'Script.bas' ), SCRIPT );
	}
	let gate = PLUGIN_GATE.Gate( { MachineFolder: null, Waits: true } );
	let host = PLUGINS.Plugins( { MachineFolder: null, Gate: gate, Log: function () {} } );
	let debug = ( options && options.Debug ) ? stand_in() : null;
	let model = MODEL.Model( { Store: world.Store, Settings: world.Settings, Plugins: host, PluginGate: gate, PluginDebug: debug } );
	for ( let name of WORLD.EVENTS )
	{
		model.Names.push( name );
	}
	let told = [];
	model.Events.On( '*', function ( handed, name ) { told.push( name + ' ' + JSON.stringify( handed.Values ) + ' ' + ( handed.Project ? handed.Project.Id : null ) ); } );
	let session = model.As( world.Owner );
	let project = await ( await session.Project( world.Project.Id ) ).Update( { Plugins: [ 'house-rules', 'broken' ] } );
	await model.Events.Settled();
	told.length = 0;
	return { World: world, Model: model, Gate: gate, Debug: debug, Session: session, Project: project, Id: world.Project.Id, Folder: folder, Told: told };
}


// A question opened by a plugin of the project that would run a program before a moment.
async function asked( start, program )
{
	let context = {
		Plugin: 'house-rules',
		Title: 'house-rules',
		Folder: PATH.join( start.Folder, '.consensus', 'plugins', 'house-rules' ),
		Scripts: 'hash-one',
		Project: { Id: start.Id, Name: start.Project.Name, Path: start.Folder },
		Plan: null,
		Side: 'before',
		By: 'user',
		Agent: false,
		Opened: [],
	};
	ASSERT.equal( await start.Gate.Allow( context, { kind: 'program.run', target: program + ' status', script: 'Script.bas', line: 3 } ), false );
}


function manager_of( world )
{
	return Object.assign( {}, world.Stranger, { Manager: true } );
}


function names_of( collection )
{
	let names = [];
	for ( let item of collection )
	{
		names.push( item.Name || item.Id );
	}
	return names;
}


//---------------------------------------------------------------------

TEST( 'a project\'s plugins are read: the ones that are on, the ones that are off, and what the API answers', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let plugins = await start.Project.Plugins();
	ASSERT.deepEqual( names_of( plugins ), [ 'house-rules', 'broken' ] );
	ASSERT.deepEqual( [ plugins.Count, plugins.Project, plugins.Named, plugins.Debugging ], [ 2, start.Id, [ 'house-rules', 'broken' ], null ] );
	ASSERT.deepEqual( plugins.Debug, { Offered: false, Problem: null, Debugging: null } );
	ASSERT.ok( plugins.Exists( 'house-rules' ) && !plugins.Exists( 'spare' ) );
	await refuses( ( async function () { return plugins.Item( 'spare' ); } )(), 404, 'no such plugin' );

	let rules = plugins.Item( 'house-rules' );
	ASSERT.ok( start.Model.Plugins.IsPlugin( rules ) && Object.isFrozen( rules ) && Object.isFrozen( rules.Procedures ) );
	ASSERT.deepEqual( [ rules.Name, rules.Place, rules.Description, rules.Version, rules.Scripts, rules.Procedures, rules.Problem, rules.Faults, rules.On, rules.Did ],
		[ 'house-rules', 'project', 'for the test', '0.0.1', [ 'Script.bas' ], [ 'Plan_StateChanged' ], null, [], true, [] ] );
	let broken = plugins.Item( 'broken' );
	ASSERT.deepEqual( [ broken.On, broken.Procedures ], [ true, [] ] );
	ASSERT.equal( typeof broken.Problem, 'string' );
	ASSERT.ok( broken.Problem.length > 0 );

	// The folder no list names: it is there to read, and it does nothing.
	ASSERT.deepEqual( plugins.Off.map( function ( plugin ) { return [ plugin.Name, plugin.Place, plugin.On, plugin.Procedures ]; } ), [ [ 'spare', 'project', false, [] ] ] );

	// What the API answers.
	let view = start.Model.Plugins.ListView( plugins );
	ASSERT.deepEqual( Object.keys( view ), [ 'Project', 'Named', 'Plugins', 'Off', 'Moments', 'Events', 'Debug' ] );
	ASSERT.deepEqual( view.Plugins.map( function ( plugin ) { return plugin.Name; } ), [ 'house-rules', 'broken' ] );
	ASSERT.equal( typeof view.Plugins[ 0 ].Folder, 'string' );
	ASSERT.deepEqual( view.Off.map( function ( plugin ) { return plugin.Name; } ), [ 'spare' ] );
	ASSERT.deepEqual( view.Moments, PLUGINS.MOMENTS );
	ASSERT.deepEqual( view.Events, WORLD.EVENTS );
	ASSERT.deepEqual( [ view.Project, view.Named, view.Debug ], [ start.Id, [ 'house-rules', 'broken' ], { Offered: false, Problem: null, Debugging: null } ] );

	// Who may: anyone with a role in the project reads its plugins.
	for ( let account of [ world.ProjectOwner, world.Member, world.Service, world.Watcher ] )
	{
		let theirs = await ( await start.Model.As( account ).Project( start.Id ) ).Plugins();
		ASSERT.equal( theirs.Count, 2 );
	}
	await refuses( start.Model.As( world.Stranger ).Project( start.Id ), 403, 'no role in this project' );
	let managed = await start.Model.As( manager_of( world ) ).Project( start.Id, { For: 'settings' } );
	await refuses( managed.Plugins(), 403, 'no role in this project' );

	// A project with no list has none on, and every folder off.
	let none = await ( await start.Project.Update( { Plugins: [] } ) ).Plugins();
	ASSERT.deepEqual( [ none.Count, none.Named, names_of( none.Off ) ], [ 0, [], [ 'house-rules', 'spare' ] ] );
} );


TEST( 'what belongs to no project is the Administrator\'s and the Managers\': the debugging, the questions, the answers', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let server = await start.Session.Plugins();
	ASSERT.ok( Object.isFrozen( server ) );
	ASSERT.deepEqual( server.Debug, { Offered: false, Problem: null, Debugging: null } );
	let questions = await server.Questions();
	ASSERT.deepEqual( [ questions.Count, questions.Waits, questions.Scopes ], [ 0, true, PLUGIN_GATE.SCOPES ] );
	ASSERT.equal( ( await server.Answers() ).Count, 0 );
	ASSERT.deepEqual( start.Model.Plugins.QuestionsView( questions ), { Questions: [], Waits: true, Scopes: PLUGIN_GATE.SCOPES } );
	ASSERT.deepEqual( start.Model.Plugins.AnswersView( await server.Answers() ), { Answers: [] } );

	// One who manages the Server, with no role in any project, and an agent of the owner read them too.
	ASSERT.equal( ( await ( await start.Model.As( manager_of( world ) ).Plugins() ).Questions() ).Count, 0 );
	ASSERT.equal( ( await ( await start.Model.As( world.Agent ).Plugins() ).Answers() ).Count, 0 );
	for ( let account of [ world.ProjectOwner, world.Member, world.Service, world.Watcher, world.Stranger ] )
	{
		let session = start.Model.As( account );
		await refuses( session.Plugins(), 403, ADMIN );
		await refuses( start.Model.Plugins.Answer( session, 'q-1', { Allow: true, Scope: 'once' } ), 403, ADMIN );
		await refuses( start.Model.Plugins.Forget( session, 'a-1' ), 403, ADMIN );
		await refuses( start.Model.Plugins.Debug( session, { Project: start.Id, Name: 'house-rules' } ), 403, ADMIN );
		await refuses( start.Model.Plugins.StopDebug( session ), 403, ADMIN );
	}
} );


TEST( 'a plugin\'s question is answered and the answer is taken back, by a person alone, and each is told', async function ( t )
{
	let start = await started( t );
	await asked( start, 'git' );
	await asked( start, 'npm' );
	let server = await start.Session.Plugins();
	let questions = await server.Questions();
	ASSERT.equal( questions.Count, 2 );
	let question = questions.Item( start.Gate.Questions()[ 0 ].Id );
	ASSERT.ok( Object.isFrozen( question ) );
	ASSERT.deepEqual( [ question.Plugin, question.Kind, question.Subject, question.Words, question.By, question.Agent, question.Waiting, question.Did ],
		[ 'house-rules', 'program.run', 'git', 'run the program git', 'user', false, false, [] ] );
	ASSERT.deepEqual( [ question.Project.Id, question.Plan ], [ start.Id, null ] );
	ASSERT.equal( start.Model.Plugins.QuestionView( question ).Id, question.Id );
	ASSERT.equal( start.Model.Plugins.QuestionsView( questions ).Questions.length, 2 );

	// What is wrong with an answer, and who may not give one.
	let wrong = 'an answer is Allow (true or false) and a Scope, one of ' + PLUGIN_GATE.SCOPES.join( ', ' );
	await refuses( question.Answer( true, 'forever' ), 400, wrong );
	await refuses( question.Answer( 'yes', 'project' ), 400, wrong );
	await refuses( start.Model.Plugins.Answer( start.Session, 'not-one', { Allow: true, Scope: 'project' } ), 404, 'no such question' );
	let agent = start.Model.As( start.World.Agent );
	await refuses( start.Model.Plugins.Answer( agent, question.Id, { Allow: true, Scope: 'project' } ), 403, ANSWER_PERSON );
	await refuses( ( await ( await agent.Plugins() ).Questions() ).Item( question.Id ).Answer( true, 'project' ), 403, ANSWER_PERSON );
	ASSERT.equal( start.Gate.Questions().length, 2 );
	ASSERT.deepEqual( start.Told, [] );

	// Allowed for the project: the answer is kept. Denied this time only: nothing is kept.
	let answered = await question.Answer( true, 'project' );
	ASSERT.deepEqual( [ answered.Id, answered.Did, answered.Words ], [ question.Id, [ 'answered' ], 'run the program git' ] );
	let other = ( await server.Questions() ).Item( start.Gate.Questions()[ 0 ].Id );
	ASSERT.equal( other.Subject, 'npm' );
	ASSERT.deepEqual( ( await other.Answer( false, 'once' ) ).Did, [ 'answered' ] );
	await start.Model.Events.Settled();
	ASSERT.deepEqual( start.Told, [
		'Plugin_Answered ' + JSON.stringify( [ 'house-rules', 'run the program git', true, 'user' ] ) + ' null',
		'Plugin_Answered ' + JSON.stringify( [ 'house-rules', 'run the program npm', false, 'user' ] ) + ' null',
	] );
	ASSERT.equal( ( await server.Questions() ).Count, 0 );
	await refuses( question.Answer( true, 'project' ), 404, 'no such question' );

	let answers = await server.Answers();
	ASSERT.equal( answers.Count, 1 );
	let kept = answers.Item( start.Gate.Answers()[ 0 ].Id );
	ASSERT.ok( Object.isFrozen( kept ) );
	ASSERT.deepEqual( [ kept.Plugin, kept.Kind, kept.Subject, kept.Words, kept.Allow, kept.Scope, kept.Did ], [ 'house-rules', 'program.run', 'git', 'run the program git', true, 'project', [] ] );
	ASSERT.deepEqual( start.Model.Plugins.AnswersView( answers ).Answers.map( function ( one ) { return one.Id; } ), [ kept.Id ] );

	// Taken back, by a person alone.
	start.Told.length = 0;
	await refuses( start.Model.Plugins.Forget( agent, kept.Id ), 403, ANSWER_PERSON );
	await refuses( start.Model.Plugins.Forget( start.Session, 'not-one' ), 404, 'no such answer' );
	ASSERT.equal( start.Gate.Answers().length, 1 );
	let forgotten = await kept.Forget();
	ASSERT.deepEqual( [ forgotten.Id, forgotten.Did, forgotten.Allow ], [ kept.Id, [ 'forgotten' ], true ] );
	await start.Model.Events.Settled();
	ASSERT.deepEqual( start.Told, [ 'Plugin_AnswerForgotten ' + JSON.stringify( [ 'house-rules', 'run the program git', 'user' ] ) + ' null' ] );
	ASSERT.equal( ( await server.Answers() ).Count, 0 );
	await refuses( kept.Forget(), 404, 'no such answer' );

	// One who manages the Server answers as the owner does.
	await asked( start, 'git' );
	let manager = start.Model.As( manager_of( start.World ) );
	let theirs = ( await ( await manager.Plugins() ).Questions() ).Item( start.Gate.Questions()[ 0 ].Id );
	ASSERT.deepEqual( ( await theirs.Answer( true, 'always' ) ).Did, [ 'answered' ] );
	ASSERT.equal( start.Gate.Answers().length, 1 );
} );


TEST( 'a plugin is debugged where there is something to debug it with, by a person alone, one that is on and can run', async function ( t )
{
	let start = await started( t, { Debug: true } );
	let plugins = await start.Project.Plugins();
	ASSERT.deepEqual( plugins.Debug, { Offered: true, Problem: null, Debugging: null } );
	let agent = start.Model.As( start.World.Agent );

	// What is refused, and nothing is started.
	await refuses( start.Model.Plugins.Debug( agent, { Project: start.Id, Name: 'house-rules' } ), 403, DEBUG_PERSON );
	await refuses( start.Model.Plugins.StopDebug( agent ), 403, DEBUG_PERSON );
	await refuses( start.Model.Plugins.Debug( start.Session, { Name: 'house-rules' } ), 400, 'a Project is needed' );
	await refuses( start.Model.Plugins.Debug( start.Session, { Project: 'prj-not-one-her', Name: 'house-rules' } ), 404, 'no such project' );
	let not_on = 'no plugin of that name is on: a plugin that is off has no program to hold';
	await refuses( start.Model.Plugins.Debug( start.Session, { Project: start.Id, Name: 'nobody' } ), 404, not_on );
	await refuses( start.Model.Plugins.Debug( start.Session, { Project: start.Id, Name: 'house-rules', Place: 'machine' } ), 404, not_on );
	await refuses( plugins.Off[ 0 ].Debug(), 404, not_on );
	let broken = plugins.Item( 'broken' );
	await refuses( broken.Debug(), 409, 'the plugin "broken" cannot run (' + broken.Problem + '), so there is nothing to debug' );
	start.Debug.Fails = 'the Studio is not set up';
	await refuses( plugins.Item( 'house-rules' ).Debug(), 409, 'the Studio is not set up' );
	start.Debug.Fails = null;
	ASSERT.deepEqual( start.Debug.Started, [] );

	// Started: the Plugin, and how debugging stands.
	let debugged = await plugins.Item( 'house-rules' ).Debug();
	ASSERT.deepEqual( [ debugged.Name, debugged.Place, debugged.Did, debugged.On ], [ 'house-rules', 'project', [ 'debugging' ], true ] );
	ASSERT.deepEqual( start.Debug.Started, [ { Name: 'house-rules', Place: 'project', Folder: PATH.join( start.Folder, '.consensus', 'plugins', 'house-rules' ), Project: start.Folder, Title: debugged.Title } ] );
	let now = await ( await start.Session.Project( start.Id ) ).Plugins();
	ASSERT.equal( now.Debugging.Name, 'house-rules' );
	ASSERT.equal( now.Debug.Debugging.Name, 'house-rules' );
	ASSERT.equal( ( await start.Session.Plugins() ).Debug.Debugging.Name, 'house-rules' );
	ASSERT.equal( start.Model.Plugins.DebugView().Debugging.Place, 'project' );
	ASSERT.equal( start.Model.Plugins.ListView( now ).Debug.Debugging.Name, 'house-rules' );

	// Ended: from the Server's part, or by the model itself.
	let stopped = await ( await start.Session.Plugins() ).StopDebug();
	ASSERT.deepEqual( stopped, { Offered: true, Problem: null, Debugging: null } );
	ASSERT.equal( ( await ( await start.Session.Project( start.Id ) ).Plugins() ).Debugging, null );
	// One who manages the Server debugs a plugin of a project they hold no role in.
	let manager = start.Model.As( manager_of( start.World ) );
	ASSERT.deepEqual( ( await start.Model.Plugins.Debug( manager, { Project: start.Id, Name: 'house-rules' } ) ).Did, [ 'debugging' ] );
	ASSERT.equal( ( await start.Model.Plugins.StopDebug( manager ) ).Debugging, null );
	ASSERT.deepEqual( start.Told, [] );
} );


TEST( 'a Server debugs no plugin, and a model that is handed nothing of the plugins has none', async function ( t )
{
	// What runs the plugins and the gate, and nothing to debug with: a Server.
	let start = await started( t );
	let plugins = await start.Project.Plugins();
	await refuses( plugins.Item( 'house-rules' ).Debug(), 409, DEBUG_SIDECAR );
	await refuses( ( await start.Session.Plugins() ).StopDebug(), 409, DEBUG_SIDECAR );
	await refuses( start.Model.Plugins.Debug( start.Model.As( start.World.Agent ), { Project: start.Id, Name: 'house-rules' } ), 403, DEBUG_PERSON );

	// Nothing handed: the world's own model.
	let world = start.World;
	for ( let name of [ 'Plugin_Answered', 'Plugin_AnswerForgotten' ] )
	{
		ASSERT.ok( world.Model.Names.includes( name ) );
	}
	let session = world.Model.As( world.Owner );
	let none = await ( await session.Project( world.Project.Id ) ).Plugins();
	ASSERT.deepEqual( [ none.Count, none.Off, none.Named, none.Debugging ], [ 0, [], [ 'house-rules', 'broken' ], null ] );
	ASSERT.deepEqual( world.Model.Plugins.ListView( none ).Plugins, [] );
	let server = await session.Plugins();
	let questions = await server.Questions();
	ASSERT.deepEqual( [ questions.Count, questions.Waits, ( await server.Answers() ).Count ], [ 0, false, 0 ] );
	await refuses( world.Model.Plugins.Answer( session, 'q-1', { Allow: true, Scope: 'once' } ), 404, 'no such question' );
	await refuses( world.Model.Plugins.Forget( session, 'a-1' ), 404, 'no such answer' );
	await refuses( world.Model.Plugins.Debug( session, { Project: world.Project.Id, Name: 'house-rules' } ), 409, DEBUG_SIDECAR );
	ASSERT.throws( function () { world.Model.Plugins.ListView( questions ); }, /not the plugins of a project/ );
} );
