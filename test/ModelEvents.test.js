'use strict';

// model/Events.js (plan The Model's Events, Step 1) by itself: the three kinds of listener and the three ways to
// raise an event, the order of listeners, the first refusal, an after that is not waited for, a listener that
// fails, and the plugins as a listener of it (Plugins.Listen) over a temporary project folder.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const MODEL_EVENTS = require( '../src/model/Events.js' );
const PLUGINS = require( '../src/Plugins.js' );


// A promise and the function that resolves it.
function gate()
{
	let open = null;
	let waiting = new Promise( function ( resolve ) { open = resolve; } );
	return { Waiting: waiting, Open: open };
}


//---------------------------------------------------------------------

TEST( 'a before listener refuses by a sentence, and the first refusal is the answer', async function ()
{
	let events = MODEL_EVENTS.Events();
	let heard = [];
	events.Before( 'Plan_BeforeStateChange', function ( Handed, Name ) { heard.push( 'first ' + Name + ' ' + Handed.To ); } );
	events.Before( 'Plan_BeforeStateChange', async function ( Handed ) { heard.push( 'second' ); return ( Handed.To === 'Plan' ) ? '  Not yet.  ' : null; } );
	events.Before( 'Plan_BeforeStateChange', function () { heard.push( 'third' ); return 'Never.'; } );
	events.Before( 'Thread_BeforeResolve', function () { heard.push( 'another event' ); return 'No.'; } );

	ASSERT.deepEqual( await events.Ask( 'Plan_BeforeStateChange', { To: 'Plan' } ), { Sentence: 'Not yet.' } );
	ASSERT.deepEqual( heard, [ 'first Plan_BeforeStateChange Plan', 'second' ], 'the listeners after a refusal are not run' );

	heard.length = 0;
	ASSERT.deepEqual( await events.Ask( 'Plan_BeforeStateChange', { To: 'Working' } ), { Sentence: 'Never.' } );
	ASSERT.deepEqual( heard, [ 'first Plan_BeforeStateChange Working', 'second', 'third' ] );
	ASSERT.equal( await events.Ask( 'Plan_BeforeRename', {} ), null, 'an event nobody listens to goes on' );
} );


TEST( 'a refusal that is an object is answered as it is, and what is no sentence lets the event go on', async function ()
{
	let events = MODEL_EVENTS.Events();
	let answer = null;
	events.Before( 'Thread_BeforeResolve', function () { return answer; } );
	for ( let nothing of [ null, undefined, '', '   ', false, 0, 7, {}, { Sentence: '' }, { Sentence: 5 } ] )
	{
		answer = nothing;
		ASSERT.equal( await events.Ask( 'Thread_BeforeResolve', {} ), null );
	}
	answer = { Sentence: 'Settle it first.', Plugin: 'house-rules', Fault: false };
	ASSERT.equal( await events.Ask( 'Thread_BeforeResolve', {} ), answer );
} );


TEST( 'a listener of every event hears each by its name, in the order the listeners were added', async function ()
{
	let events = MODEL_EVENTS.Events();
	let heard = [];
	events.On( 'Plan_Renamed', function () { heard.push( 'named' ); } );
	events.On( MODEL_EVENTS.EVERY, function ( Handed, Name ) { heard.push( 'every ' + Name ); } );
	events.On( 'Plan_Renamed', function () { heard.push( 'named again' ); } );
	events.Tell( 'Plan_Renamed', {} );
	events.Tell( 'Thread_Opened', {} );
	await events.Settled();
	ASSERT.deepEqual( heard.filter( function ( line ) { return line !== 'every Thread_Opened'; } ), [ 'named', 'every Plan_Renamed', 'named again' ] );
	ASSERT.ok( heard.includes( 'every Thread_Opened' ) );
} );


TEST( 'an after is not waited for, and Settled says when the listeners are done', async function ()
{
	let events = MODEL_EVENTS.Events();
	let held = gate();
	let done = false;
	events.On( 'Thread_Resolved', async function () { await held.Waiting; done = true; } );
	events.Tell( 'Thread_Resolved', {} );
	ASSERT.equal( done, false, 'Tell returned while the listener still runs' );
	let settled = false;
	let settling = events.Settled().then( function () { settled = true; } );
	await new Promise( function ( resolve ) { setImmediate( resolve ); } );
	ASSERT.equal( settled, false );
	held.Open();
	await settling;
	ASSERT.equal( done, true );
	await events.Settled();
} );


TEST( 'a listener is told its events one after another, in the order they were raised, and holds no other listener', async function ()
{
	let events = MODEL_EVENTS.Events();
	let held = gate();
	let slow = [];
	let quick = [];
	events.On( MODEL_EVENTS.EVERY, async function ( handed, name )
	{
		slow.push( name + ' begins' );
		if ( name === 'Thread_Opened' )
		{
			await held.Waiting;
		}
		slow.push( name + ' ends' );
	} );
	events.On( MODEL_EVENTS.EVERY, function ( handed, name ) { quick.push( name ); } );
	events.Tell( 'Thread_Opened', {} );
	events.Tell( 'Thread_Resolved', {} );
	await new Promise( function ( resolve ) { setImmediate( resolve ); } );
	ASSERT.deepEqual( slow, [ 'Thread_Opened begins' ], 'the slow listener\'s second event waits for its first' );
	ASSERT.deepEqual( quick, [ 'Thread_Opened', 'Thread_Resolved' ], 'the other listener has heard both, in order' );
	held.Open();
	await events.Settled();
	ASSERT.deepEqual( slow, [ 'Thread_Opened begins', 'Thread_Opened ends', 'Thread_Resolved begins', 'Thread_Resolved ends' ] );
} );


TEST( 'a before listener that fails refuses; an after and a requested one that fail are told of and break nothing', async function ()
{
	let faults = [];
	let events = MODEL_EVENTS.Events( { OnFault: function ( Fault ) { faults.push( Fault.Kind + ' ' + Fault.Name + ' ' + Fault.Error.message ); } } );
	events.Before( 'Plan_BeforeTrash', function () { throw new Error( 'broken' ); } );
	events.Before( 'Plan_BeforeTrash', function () { return 'never reached'; } );
	ASSERT.deepEqual( await events.Ask( 'Plan_BeforeTrash', {} ), { Sentence: 'A listener of Plan_BeforeTrash failed (broken), so it refuses this.', Fault: true } );

	let heard = [];
	events.On( 'Plan_Trashed', async function () { throw new Error( 'late' ); } );
	events.On( 'Plan_Trashed', function () { heard.push( 'the next still runs' ); } );
	events.Tell( 'Plan_Trashed', {} );
	await events.Settled();
	ASSERT.deepEqual( heard, [ 'the next still runs' ] );

	events.Requested( 'Instructions_Requested', function () { throw new Error( 'no text' ); } );
	events.Requested( 'Instructions_Requested', function () { return 'Ask before you push.'; } );
	ASSERT.deepEqual( await events.Gather( 'Instructions_Requested', {} ), [ 'Ask before you push.' ] );
	ASSERT.deepEqual( faults, [ 'before Plan_BeforeTrash broken', 'after Plan_Trashed late', 'requested Instructions_Requested no text' ] );

	// A watcher of faults that fails itself breaks nothing either.
	let careless = MODEL_EVENTS.Events( { OnFault: function () { throw new Error( 'the watcher failed' ); } } );
	careless.On( 'Plan_Trashed', function () { throw new Error( 'late' ); } );
	careless.Tell( 'Plan_Trashed', {} );
	await careless.Settled();
} );


TEST( 'Gather answers what each requested listener returned, in order, without the empty answers', async function ()
{
	let events = MODEL_EVENTS.Events();
	events.Requested( 'Instructions_Requested', function ( Handed ) { return 'one for ' + Handed.Project; } );
	events.Requested( 'Instructions_Requested', function () { return ''; } );
	events.Requested( 'Instructions_Requested', async function () { return null; } );
	events.Requested( 'Instructions_Requested', async function () { return { Plugin: 'house-rules', Text: 'two' }; } );
	ASSERT.deepEqual( await events.Gather( 'Instructions_Requested', { Project: 'Consensus' } ), [ 'one for Consensus', { Plugin: 'house-rules', Text: 'two' } ] );
	ASSERT.deepEqual( await events.Gather( 'Another_Requested', {} ), [] );
} );


TEST( 'a listener is added by an event\'s name and a function', function ()
{
	let events = MODEL_EVENTS.Events();
	ASSERT.throws( function () { events.Before( '', function () {} ); }, /by its name/ );
	ASSERT.throws( function () { events.On( 7, function () {} ); }, /by its name/ );
	ASSERT.throws( function () { events.Requested( 'Instructions_Requested', 'text' ); }, /must be a function/ );
} );


//---------------------------------------------------------------------

TEST( 'the plugins listen to the model\'s events: an event has the name of the procedure that answers it', async function ( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-model-events-' ) );
	t.after( function () { FS.rmSync( root, { recursive: true, force: true } ); } );
	let project = { Id: 'prj-test', Name: 'Test', Path: PATH.join( root, 'project' ), Plugins: [ 'house-rules' ] };
	let folder = PATH.join( project.Path, '.consensus', 'plugins', 'house-rules' );
	FS.mkdirSync( folder, { recursive: true } );
	FS.writeFileSync( PATH.join( folder, 'plugin.json' ), JSON.stringify( { Name: 'house-rules', Version: '1.0.0' } ) );
	FS.writeFileSync( PATH.join( folder, 'Rules.bas' ), [
		'Option Explicit',
		'Dim Told',
		'',
		'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)',
		'    If ToState = "Plan" And Told = "" Then',
		'        Plan_BeforeStateChange = Plan.Title & " was not announced, " & By & "."',
		'    End If',
		'End Function',
		'',
		'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
		'    Told = ToState',
		'End Sub',
	].join( '\n' ) );

	let plugins = PLUGINS.Plugins( { MachineFolder: null } );
	let events = MODEL_EVENTS.Events();
	plugins.Listen( events );
	let plan = { Id: 'pln-1', Title: 'Events' };
	let cause = { By: 'andre', Agent: false };

	let refused = await events.Ask( 'Plan_BeforeStateChange', { Project: project, Values: [ plan, 'Draft', 'Plan', 'andre' ], Cause: cause } );
	ASSERT.deepEqual( refused, { Plugin: 'house-rules', Place: 'project', Fault: false, Asks: false, Sentence: 'Events was not announced, andre.' } );

	events.Tell( 'Plan_StateChanged', { Project: project, Values: [ plan, 'Draft', 'Review', 'andre' ], Cause: cause } );
	await events.Settled();
	ASSERT.equal( await events.Ask( 'Plan_BeforeStateChange', { Project: project, Values: [ plan, 'Draft', 'Plan', 'andre' ], Cause: cause } ), null, 'the after event reached the plugin' );

	ASSERT.equal( await events.Ask( 'Plan_BeforeStateChange', { Project: null, Values: [ plan, 'Draft', 'Plan', 'andre' ], Cause: cause } ), null, 'an event with no project is not heard yet' );
	ASSERT.equal( await events.Ask( 'Plan_BeforeRename', { Project: project, Values: [ plan, 'Other', 'andre' ], Cause: cause } ), null, 'an event no procedure answers yet' );
	ASSERT.equal( await events.Ask( 'Plan_StateChanged', { Project: project, Values: [ plan, 'Draft', 'Plan', 'andre' ], Cause: cause } ), null, 'an after event is not asked' );
	ASSERT.deepEqual( plugins.Faults(), [] );
} );
