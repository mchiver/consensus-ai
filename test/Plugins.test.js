'use strict';

// Plugins.js (plan Plugins, Step 1) over temporary folders: the two lists and the two places, a plugin's file and
// its scripts as one program, the procedures run before and after a moment, refusing, what a broken plugin does, the
// limits, and a changed file seen at the next moment.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const PLUGINS = require( '../src/Plugins.js' );

const GUARD = [
	'Option Explicit',
	'',
	'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)',
	'    If FromState = "Draft" And Plan.Contested > 0 Then',
	'        Plan_BeforeStateChange = Plan.Title & " has contested threads. Settle them first."',
	'    End If',
	'End Function',
].join( '\n' );


// A temporary project folder and machine folder. plugin( place, name, files ) writes a plugin's folder.
function scene( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-plugins-' ) );
	t.after( function () { FS.rmSync( root, { recursive: true, force: true } ); } );
	let made = {
		Project: { Id: 'prj-test', Name: 'Test', Path: PATH.join( root, 'project' ), Plugins: [] },
		Machine: PATH.join( root, 'machine' ),
		Lines: [],
	};
	FS.mkdirSync( PATH.join( made.Project.Path, '.consensus', 'plugins' ), { recursive: true } );
	FS.mkdirSync( PATH.join( made.Machine, 'plugins' ), { recursive: true } );
	made.Folder = function ( place, name )
	{
		return ( place === 'project' ) ? PATH.join( made.Project.Path, '.consensus', 'plugins', name ) : PATH.join( made.Machine, 'plugins', name );
	};
	made.Plugin = function ( place, name, files )
	{
		for ( let file of Object.keys( files ) )
		{
			let full = PATH.join( made.Folder( place, name ), file );
			FS.mkdirSync( PATH.dirname( full ), { recursive: true } );
			FS.writeFileSync( full, ( typeof files[ file ] === 'string' ) ? files[ file ] : JSON.stringify( files[ file ] ) );
		}
	};
	made.MachineList = function ( names )
	{
		FS.writeFileSync( PATH.join( made.Machine, 'plugins.json' ), JSON.stringify( { Plugins: names } ) );
	};
	made.Plugins = function ( options )
	{
		return PLUGINS.Plugins( Object.assign( { MachineFolder: made.Machine, Log: function ( line ) { made.Lines.push( line ); } }, options || {} ) );
	};
	return made;
}


const PLAN = { Id: 'pln-a', Title: 'Plugins', State: 'Draft', Contested: 1 };


TEST( 'a plugin named in the project\'s list is found, described by its file, and its procedure refuses a moment with a sentence', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'house-rules', { 'plugin.json': { Name: 'house-rules', Description: 'No plan leaves Draft with a contested thread.', Version: '1.0.0' }, 'Rules.bas': GUARD } );
	made.Project.Plugins = [ 'house-rules' ];
	let plugins = made.Plugins();
	let views = await plugins.List( made.Project );
	ASSERT.equal( views.length, 1 );
	ASSERT.deepEqual(
		[ views[ 0 ].Name, views[ 0 ].Place, views[ 0 ].Title, views[ 0 ].Description, views[ 0 ].Version, views[ 0 ].Scripts, views[ 0 ].Procedures, views[ 0 ].Problem ],
		[ 'house-rules', 'project', 'house-rules', 'No plan leaves Draft with a contested thread.', '1.0.0', [ 'Rules.bas' ], [ 'Plan_BeforeStateChange' ], null ] );
	let refused = await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] );
	ASSERT.deepEqual( refused, { Plugin: 'house-rules', Place: 'project', Fault: false, Asks: false, Sentence: 'Plugins has contested threads. Settle them first.' } );
	ASSERT.equal( await plugins.Before( 'StateChange', made.Project, [ Object.assign( {}, PLAN, { Contested: 0 } ), 'Draft', 'Plan', 'andre' ] ), null );
	ASSERT.equal( await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Plan', 'Working', 'andre' ] ), null );
	ASSERT.equal( await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] ), null, 'it has no procedure for that moment' );
	ASSERT.deepEqual( plugins.Faults(), [] );
} );


TEST( 'a folder that no list names does nothing, and a name that is no plain word is not taken', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'house-rules', { 'plugin.json': { Name: 'house-rules' }, 'Rules.bas': GUARD } );
	made.Plugin( 'machine', 'mine', { 'plugin.json': { Name: 'mine' }, 'Rules.bas': GUARD } );
	let plugins = made.Plugins();
	ASSERT.deepEqual( await plugins.List( made.Project ), [] );
	ASSERT.equal( await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] ), null );
	made.Project.Plugins = [ '../machine/plugins/mine', 'a/b', '', null, 'house rules' ];
	ASSERT.deepEqual( await plugins.List( made.Project ), [] );
	ASSERT.deepEqual( [ 'house-rules', 'a.b_c-1', '..', '.hidden', 'a/b', 'a\\b', '', 5 ].map( PLUGINS.ValidName ), [ true, true, false, false, false, false, false, false ] );
} );


TEST( 'the project\'s folders that its list does not name are told of, described by their file and never compiled', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'house-rules', { 'plugin.json': { Name: 'House rules', Description: 'A rule.', Version: '1.0.0' }, 'Rules.bas': GUARD } );
	made.Plugin( 'project', 'broken', { 'plugin.json': { Name: 'Broken' }, 'Bad.bas': 'Function Plan_BeforeStateChange(Plan\nEnd Function' } );
	made.Plugin( 'project', 'no-file', { 'Rules.bas': GUARD } );
	made.Plugin( 'machine', 'mine', { 'plugin.json': { Name: 'mine' }, 'Rules.bas': GUARD } );
	let plugins = made.Plugins();
	let off = plugins.Unnamed( made.Project );
	ASSERT.deepEqual(
		off.map( function ( view ) { return [ view.Name, view.Place, view.Title, view.Version, view.Scripts, view.Procedures, view.Problem ]; } ),
		[
			[ 'broken', 'project', 'Broken', '', [ 'Bad.bas' ], [], null ],
			[ 'house-rules', 'project', 'House rules', '1.0.0', [ 'Rules.bas' ], [], null ],
			[ 'no-file', 'project', 'no-file', '', [ 'Rules.bas' ], [], 'plugin.json is missing or cannot be read' ],
		] );
	ASSERT.deepEqual( plugins.Faults(), [], 'nothing was compiled' );
	made.Project.Plugins = [ 'house-rules' ];
	ASSERT.deepEqual( plugins.Unnamed( made.Project ).map( function ( view ) { return view.Name; } ), [ 'broken', 'no-file' ] );
	ASSERT.deepEqual( ( await plugins.List( made.Project ) ).map( function ( view ) { return view.Name; } ), [ 'house-rules' ] );
	ASSERT.deepEqual( plugins.Unnamed( { Id: 'prj-none', Name: 'None', Path: made.Project.Path + '-none' } ), [] );
} );


TEST( 'the project\'s plugins run first, then the machine\'s, each list in its order; the same name in both is two plugins', async function ( t )
{
	let made = scene( t );
	let said = [];
	function teller( label )
	{
		return 'Sub Plan_StateChanged(Plan, FromState, ToState, By)\n    Debug.Print "' + label + ' " & Plan.Title & " " & FromState & ">" & ToState & " " & By\nEnd Sub';
	}
	made.Plugin( 'project', 'second', { 'plugin.json': { Name: 'second' }, 'Tell.bas': teller( 'project-second' ) } );
	made.Plugin( 'project', 'first', { 'plugin.json': { Name: 'first' }, 'Tell.bas': teller( 'project-first' ) } );
	made.Plugin( 'machine', 'first', { 'plugin.json': { Name: 'first' }, 'Tell.bas': teller( 'machine-first' ) } );
	made.Project.Plugins = [ 'second', 'first' ];
	made.MachineList( [ 'first' ] );
	let plugins = made.Plugins( { Log: function ( line ) { said.push( line ); } } );
	let views = await plugins.List( made.Project );
	ASSERT.deepEqual( views.map( function ( view ) { return view.Place + ':' + view.Name; } ), [ 'project:second', 'project:first', 'machine:first' ] );
	await plugins.After( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] );
	ASSERT.deepEqual( said, [
		'plugin second: project-second Plugins Draft>Plan andre',
		'plugin first: project-first Plugins Draft>Plan andre',
		'plugin first: machine-first Plugins Draft>Plan andre',
	] );
	let none = made.Plugins( { MachineFolder: null } );
	ASSERT.deepEqual( ( await none.List( made.Project ) ).map( function ( view ) { return view.Place; } ), [ 'project', 'project' ] );
} );


TEST( 'every script of the folder and the folders under it is one program; two plugins see nothing of each other', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'one', {
		'plugin.json': { Name: 'one' },
		'Main.bas': 'Function Thread_BeforeResolve(Plan, Thread, By)\n    Thread_BeforeResolve = Helper(Thread.Id)\nEnd Function',
		'lib/Help.bas': 'Public Seen\nFunction Helper(id)\n    Seen = Seen + 1\n    Helper = "seen " & id & " " & Seen\nEnd Function',
		'notes.txt': 'not a script',
	} );
	made.Plugin( 'project', 'two', { 'plugin.json': { Name: 'two' }, 'Main.bas': 'Function Thread_BeforeResolve(Plan, Thread, By)\n    Thread_BeforeResolve = Helper(Thread.Id)\nEnd Function' } );
	made.Project.Plugins = [ 'one' ];
	let plugins = made.Plugins();
	ASSERT.deepEqual( ( await plugins.List( made.Project ) )[ 0 ].Scripts, [ 'lib/Help.bas', 'Main.bas' ] );
	ASSERT.equal( ( await plugins.Before( 'Resolve', made.Project, [ PLAN, { Id: 'thr-1' }, 'andre' ] ) ).Sentence, 'seen thr-1 1' );
	ASSERT.equal( ( await plugins.Before( 'Resolve', made.Project, [ PLAN, { Id: 'thr-2' }, 'andre' ] ) ).Sentence, 'seen thr-2 2', 'the program is kept between moments' );
	made.Project.Plugins = [ 'two' ];
	let other = await plugins.Before( 'Resolve', made.Project, [ PLAN, { Id: 'thr-1' }, 'andre' ] );
	ASSERT.equal( other.Fault, true, 'Helper is the other plugin\'s' );
	ASSERT.match( other.Sentence, /^The plugin "two" failed \(error 35: /, other.Sentence );
} );


TEST( 'a procedure that fails before a moment refuses it, naming the plugin and how to turn it off; after a moment its fault is recorded and the next plugin still runs', async function ( t )
{
	let made = scene( t );
	let broken = 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    Plan_BeforeStateChange = 1 \\ 0\nEnd Function\nSub Plan_StateChanged(Plan, FromState, ToState, By)\n    Plan.Title = "changed"\nEnd Sub';
	made.Plugin( 'project', 'broken', { 'plugin.json': { Name: 'broken' }, 'Broken.bas': broken } );
	made.Plugin( 'machine', 'teller', { 'plugin.json': { Name: 'teller' }, 'Tell.bas': 'Sub Plan_StateChanged(Plan, FromState, ToState, By)\n    Debug.Print "told " & Plan.Title\nEnd Sub' } );
	made.Project.Plugins = [ 'broken' ];
	made.MachineList( [ 'teller' ] );
	let seen = [];
	let plugins = made.Plugins( { OnFault: function ( fault ) { seen.push( fault.Plugin + ' ' + fault.Moment ); } } );
	let refused = await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] );
	ASSERT.equal( refused.Fault, true );
	ASSERT.equal( refused.Sentence, 'The plugin "broken" failed (error 11: Division by zero), so it refuses this. To turn it off, take "broken" out of Plugins in the project\'s .consensus/project.json.' );
	let plan = Object.assign( {}, PLAN );
	await plugins.After( 'StateChange', made.Project, [ plan, 'Draft', 'Plan', 'andre' ] );
	ASSERT.equal( plan.Title, 'Plugins', 'what a procedure is handed it cannot change' );
	ASSERT.ok( made.Lines.includes( 'plugin teller: told Plugins' ), made.Lines.join( ' | ' ) );
	let faults = plugins.Faults();
	ASSERT.deepEqual( faults.map( function ( fault ) { return [ fault.Plugin, fault.Place, fault.Moment, fault.Procedure, fault.Script, fault.Line ]; } ), [
		[ 'broken', 'project', 'StateChange', 'Plan_StateChanged', 'Broken.bas', 5 ],
		[ 'broken', 'project', 'StateChange', 'Plan_BeforeStateChange', 'Broken.bas', 2 ],
	] );
	ASSERT.match( faults[ 0 ].Message, /^error 440: / );
	ASSERT.deepEqual( seen, [ 'broken StateChange', 'broken StateChange' ] );
	ASSERT.equal( ( await plugins.List( made.Project ) )[ 0 ].Faults.length, 2 );
	ASSERT.equal( ( await plugins.List( made.Project ) )[ 1 ].Faults.length, 0 );
} );


TEST( 'a named plugin that cannot be loaded refuses every moment it could have refused, and says why', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'no-file', { 'Rules.bas': GUARD } );
	made.Plugin( 'project', 'no-name', { 'plugin.json': { Description: 'nameless' }, 'Rules.bas': GUARD } );
	made.Plugin( 'project', 'bad-script', { 'plugin.json': { Name: 'bad-script' }, 'Rules.bas': 'Function Plan_BeforeStateChange(Plan\n    If Then\nEnd Function' } );
	made.Plugin( 'project', 'bad-start', { 'plugin.json': { Name: 'bad-start' }, 'Rules.bas': 'Dim x\nx = 1 \\ 0' } );
	made.Project.Plugins = [ 'absent', 'no-file', 'no-name', 'bad-script', 'bad-start' ];
	let plugins = made.Plugins();
	let views = await plugins.List( made.Project );
	ASSERT.deepEqual( views.map( function ( view ) { return view.Problem; } ).slice( 0, 3 ), [ 'its folder is not there', 'plugin.json is missing or cannot be read', 'plugin.json has no Name' ] );
	ASSERT.match( views[ 3 ].Problem, /^Rules\.bas, line \d+ does not compile: / );
	ASSERT.match( views[ 4 ].Problem, /^Rules\.bas, line 2 error 11: Division by zero/ );
	for ( let name of made.Project.Plugins )
	{
		made.Project.Plugins = [ name ];
		let refused = await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] );
		ASSERT.equal( refused.Fault, true, name );
		ASSERT.match( refused.Sentence, new RegExp( '^The plugin "' + name + '" could not be loaded \\(.+\\), so it refuses this\\. To turn it off, take "' + name + '" out of Plugins' ) );
		await plugins.After( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] );
	}
	made.MachineList( [ 'absent' ] );
	made.Project.Plugins = [];
	let machine = await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] );
	ASSERT.ok( machine.Sentence.endsWith( 'out of Plugins in ' + PATH.join( made.Machine, 'plugins.json' ) + '.' ), machine.Sentence );
} );


TEST( 'a script that runs too many statements or too long is ended, and what it returns must be a sentence or nothing', async function ( t )
{
	let made = scene( t );
	made.Plugin( 'project', 'endless', { 'plugin.json': { Name: 'endless' }, 'Loop.bas': 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    Do\n    Loop\nEnd Function' } );
	made.Plugin( 'project', 'number', { 'plugin.json': { Name: 'number' }, 'N.bas': 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    Plan_BeforeStateChange = 5\nEnd Function' } );
	made.Plugin( 'project', 'quiet', { 'plugin.json': { Name: 'quiet' }, 'Q.bas': 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    Plan_BeforeStateChange = "   "\nEnd Function\nFunction Thread_BeforeResolve(Plan, Thread, By)\n    Thread_BeforeResolve = False\nEnd Function' } );
	let plugins = made.Plugins( { MaxSteps: 5000 } );
	made.Project.Plugins = [ 'endless' ];
	ASSERT.match( ( await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] ) ).Sentence, /^The plugin "endless" failed \(error 1001: / );
	let timed = made.Plugins( { MaxMs: 50, MaxSteps: 1000000000000 } );
	ASSERT.match( ( await timed.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] ) ).Sentence, /^The plugin "endless" failed \(error 1002: / );
	made.Project.Plugins = [ 'number' ];
	ASSERT.match( ( await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] ) ).Sentence, /returned something that is not a sentence/ );
	made.Project.Plugins = [ 'quiet' ];
	ASSERT.equal( await plugins.Before( 'StateChange', made.Project, [ PLAN, 'Draft', 'Plan', 'andre' ] ), null );
	ASSERT.equal( await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] ), null );
} );


TEST( 'a script reaches nothing outside: no files, no programs, no web, nothing of Node', async function ( t )
{
	let made = scene( t );
	let tries = [ 'Files.Read("a.txt")', 'Programs.Run("echo")', 'Web.Get("http://127.0.0.1:1/")', 'process.version', 'require("fs")', 'Plan.constructor', 'CreateObject("x")' ];
	let source = [ 'Function Thread_BeforeResolve(Plan, Thread, By)', '    On Error Resume Next', '    Dim x, s' ];
	for ( let attempt of tries )
	{
		source.push( '    Err.Clear', '    x = ' + attempt, '    s = s & Err.Number & " "' );
	}
	source.push( '    Thread_BeforeResolve = Trim(s)', 'End Function' );
	made.Plugin( 'project', 'reach', { 'plugin.json': { Name: 'reach' }, 'Reach.bas': source.join( '\n' ) } );
	made.Project.Plugins = [ 'reach' ];
	let refused = await made.Plugins().Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] );
	ASSERT.equal( refused.Sentence, '424 424 424 424 35 438 35' );
} );


TEST( 'a changed script, a changed plugin.json and a plugin that appears are seen at the next moment', async function ( t )
{
	let made = scene( t );
	function says( text )
	{
		return 'Function Thread_BeforeResolve(Plan, Thread, By)\n    Thread_BeforeResolve = "' + text + '"\nEnd Function';
	}
	made.Project.Plugins = [ 'live' ];
	let plugins = made.Plugins();
	ASSERT.match( ( await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] ) ).Sentence, /could not be loaded \(its folder is not there\)/ );
	made.Plugin( 'project', 'live', { 'plugin.json': { Name: 'live', Version: '1' }, 'Say.bas': says( 'first' ) } );
	ASSERT.equal( ( await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] ) ).Sentence, 'first' );
	made.Plugin( 'project', 'live', { 'Say.bas': says( 'second, longer' ) } );
	ASSERT.equal( ( await plugins.Before( 'Resolve', made.Project, [ PLAN, {}, 'andre' ] ) ).Sentence, 'second, longer' );
	made.Plugin( 'project', 'live', { 'plugin.json': { Name: 'live', Version: '2.0' } } );
	ASSERT.equal( ( await plugins.List( made.Project ) )[ 0 ].Version, '2.0' );
	made.Plugin( 'project', 'live', { 'More.bas': 'Sub Thread_Resolved(Plan, Thread, By)\nEnd Sub' } );
	ASSERT.deepEqual( ( await plugins.List( made.Project ) )[ 0 ].Procedures, [ 'Thread_BeforeResolve', 'Thread_Resolved' ] );
} );
