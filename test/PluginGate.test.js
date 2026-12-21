'use strict';

// The gate of plugins (plan Plugins, Step 2; src/PluginGate.js) on its own: the fence an act falls under, a question
// opened and answered, how far each answer holds, what waits and what is refused at once, answers kept on the
// machine beside the list of plugins, and everything dropped when the scripts change.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const PLUGIN_GATE = require( '../src/PluginGate.js' );

const PROJECT = PATH.join( OS.tmpdir(), 'consensus-gate-project' );


function machine( t )
{
	let folder = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-gate-' ) );
	t.after( function () { FS.rmSync( folder, { recursive: true, force: true } ); } );
	return folder;
}


// Where an act comes from; what is given replaces the defaults.
function from( given )
{
	return Object.assign( {
		Plugin: 'notify',
		Title: 'Notify',
		Folder: PATH.join( PROJECT, '.consensus', 'plugins', 'notify' ),
		Scripts: 'hash-one',
		Project: { Id: 'prj-1', Name: 'One', Path: PROJECT },
		Plan: { Id: 'pln-1', Title: 'First' },
		Side: 'before',
		By: 'andre',
		Agent: false,
		Opened: [],
	}, given || {} );
}


const GIT = { kind: 'program.run', target: 'git status', script: 'Git.bas', line: 3 };


//---------------------------------------------------------------------

TEST( 'the fence: files in the project by kind, others by path, a program by its name, a chain whole, the internet by site', function ()
{
	let inside = PLUGIN_GATE.Subject( 'file.read', PATH.join( PROJECT, 'docs', 'a.md' ), PROJECT );
	ASSERT.deepEqual( inside, { Subject: 'project', Words: 'read files in the project\'s folder' } );
	ASSERT.equal( PLUGIN_GATE.Subject( 'file.write', PATH.join( PROJECT, 'b.md' ), PROJECT ).Words, 'write files in the project\'s folder' );
	let outside = PATH.resolve( PROJECT, '..', 'elsewhere.txt' );
	ASSERT.deepEqual( PLUGIN_GATE.Subject( 'file.read', outside, PROJECT ), { Subject: outside, Words: 'read the file ' + outside } );
	for ( let kept_out of [ '.git', '.consensus', '.GIT' ] )
	{
		let hook = PATH.join( PROJECT, kept_out, 'hooks', 'pre-commit' );
		ASSERT.equal( PLUGIN_GATE.Subject( 'file.write', hook, PROJECT ).Subject, hook, kept_out + ' is outside the fence' );
	}
	ASSERT.equal( PLUGIN_GATE.Subject( 'file.read', PROJECT, PROJECT ).Subject, PATH.resolve( PROJECT ), 'the folder itself is no file in it' );
	ASSERT.deepEqual( PLUGIN_GATE.Subject( 'program.run', 'git commit -m "a b"', PROJECT ), { Subject: 'git', Words: 'run the program git' } );
	ASSERT.equal( PLUGIN_GATE.Subject( 'program.run', '"C:\\Program Files\\Git\\bin\\GIT.EXE" status', PROJECT ).Subject, 'git' );
	ASSERT.equal( PLUGIN_GATE.Subject( 'program.run', '/usr/bin/git status', PROJECT ).Subject, 'git' );
	for ( let chain of [ 'git status & del x', 'git log | more', 'git status; rm x', 'git status > out.txt', 'echo `whoami`', 'echo $(whoami)' ] )
	{
		ASSERT.deepEqual( PLUGIN_GATE.Subject( 'program.run', chain, PROJECT ), { Subject: chain, Words: 'run the command: ' + chain } );
	}
	ASSERT.deepEqual( PLUGIN_GATE.Subject( 'web.send', 'https://Chat.Example.com:8443/hook?x=1', PROJECT ), { Subject: 'chat.example.com:8443', Words: 'send to and read from the site chat.example.com:8443' } );
} );


TEST( 'before a moment an act with no answer is refused at once and the question is opened once; this time only counts for the next try, once', async function ( t )
{
	let changes = [];
	let gate = PLUGIN_GATE.Gate( { MachineFolder: machine( t ), Waits: true, OnChange: function ( question ) { changes.push( question ? question.Id : null ); } } );
	let call = from();
	ASSERT.equal( await gate.Allow( call, GIT ), false );
	ASSERT.deepEqual( call.Opened, [ 'run the program git' ] );
	ASSERT.equal( await gate.Allow( from(), { kind: 'program.run', target: 'git log', script: 'Git.bas', line: 9 } ), false, 'the same program is the same question' );
	let questions = gate.Questions();
	ASSERT.equal( questions.length, 1 );
	ASSERT.equal( changes.length, 1, 'told once, of the new question' );
	ASSERT.equal( changes[ 0 ], questions[ 0 ].Id );
	let question = questions[ 0 ];
	ASSERT.deepEqual(
		[ question.Plugin, question.Title, question.Kind, question.Subject, question.Words, question.Target, question.Script, question.Line, question.Project, question.Plan, question.Side, question.By, question.Agent, question.Waiting ],
		[ 'notify', 'Notify', 'program.run', 'git', 'run the program git', 'git status', 'Git.bas', 3, { Id: 'prj-1', Name: 'One' }, { Id: 'pln-1', Title: 'First' }, 'before', 'andre', false, false ] );
	ASSERT.throws( function () { gate.Answer( question.Id, { Allow: true, Scope: 'forever' } ); }, /a Scope, one of once, plan, project, always/ );
	ASSERT.throws( function () { gate.Answer( question.Id, { Allow: 'yes', Scope: 'once' } ); } );
	ASSERT.equal( gate.Answer( 'qst-none', { Allow: true, Scope: 'once' } ), null );
	ASSERT.equal( gate.Answer( question.Id, { Allow: true, Scope: 'once' } ).Id, question.Id );
	ASSERT.deepEqual( gate.Questions(), [] );
	ASSERT.deepEqual( gate.Answers(), [], 'this time only is not kept' );
	ASSERT.equal( await gate.Allow( from(), GIT ), true, 'the next try' );
	ASSERT.equal( await gate.Allow( from(), GIT ), false, 'and the one after asks again' );
	ASSERT.equal( gate.Questions().length, 1 );
	// Deny, this time only: the question goes, nothing is kept, and the next try asks again.
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: false, Scope: 'once' } );
	ASSERT.equal( await gate.Allow( from(), GIT ), false );
	ASSERT.equal( gate.Questions().length, 1 );
} );


TEST( 'after a moment a script waits for the answer where there is a window, and is refused at once where there is none', async function ( t )
{
	let gate = PLUGIN_GATE.Gate( { MachineFolder: machine( t ), Waits: true } );
	let first = gate.Allow( from( { Side: 'after' } ), GIT );
	let second = gate.Allow( from( { Side: 'after' } ), GIT );
	await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	ASSERT.equal( gate.Questions().length, 1 );
	ASSERT.equal( gate.Questions()[ 0 ].Waiting, true );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'once' } );
	ASSERT.deepEqual( [ await first, await second ], [ true, true ], 'both that waited have the answer' );
	ASSERT.equal( await gate.Allow( from(), GIT ), false, 'and it was for this time only' );

	let windowless = PLUGIN_GATE.Gate( { MachineFolder: machine( t ) } );
	ASSERT.equal( await windowless.Allow( from( { Side: 'after' } ), GIT ), false );
	ASSERT.equal( windowless.Questions().length, 1, 'the question is there for the Administrator' );
	ASSERT.equal( windowless.Questions()[ 0 ].Waiting, false );
} );


TEST( 'how far a kept answer holds: for the plan, for the project, always; a deny is kept the same way', async function ( t )
{
	let folder = machine( t );
	FS.writeFileSync( PATH.join( folder, 'plugins.json' ), JSON.stringify( { Plugins: [ 'my-notes' ] } ) );
	let gate = PLUGIN_GATE.Gate( { MachineFolder: folder, Waits: true } );
	let other_plan = { Plan: { Id: 'pln-2', Title: 'Second' } };
	let other_project = { Project: { Id: 'prj-2', Name: 'Two', Path: PROJECT + '-two' }, Folder: PATH.join( PROJECT + '-two', '.consensus', 'plugins', 'notify' ) };

	await gate.Allow( from(), GIT );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'plan' } );
	ASSERT.equal( await gate.Allow( from(), GIT ), true );
	ASSERT.equal( await gate.Allow( from( other_plan ), GIT ), false, 'another plan asks again' );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'project' } );
	ASSERT.equal( await gate.Allow( from( other_plan ), GIT ), true );
	ASSERT.equal( await gate.Allow( from( { Plan: { Id: 'pln-3', Title: 'Third' } } ), GIT ), true );
	ASSERT.equal( await gate.Allow( from( other_project ), GIT ), false, 'another project asks again' );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'always' } );
	ASSERT.equal( await gate.Allow( from( other_project ), GIT ), true );
	ASSERT.equal( await gate.Allow( from( { Plugin: 'other' } ), GIT ), false, 'another plugin is another question' );
	ASSERT.equal( await gate.Allow( from(), { kind: 'program.run', target: 'curl example.com', script: 'Git.bas', line: 4 } ), false, 'another program too' );

	let web = { kind: 'web.send', target: 'https://chat.example.com/hook', script: 'Tell.bas', line: 2 };
	await gate.Allow( from(), web );
	let asked = gate.Questions().find( function ( question ) { return question.Kind === 'web.send'; } );
	gate.Answer( asked.Id, { Allow: false, Scope: 'project' } );
	ASSERT.equal( await gate.Allow( from( { Side: 'after' } ), web ), false, 'a kept deny is not waited on' );
	ASSERT.equal( gate.Questions().some( function ( question ) { return question.Kind === 'web.send'; } ), false, 'and not asked again' );

	// Kept on the machine, beside the list of the machine's plugins, and read by another gate over the same folder.
	let file = JSON.parse( FS.readFileSync( PATH.join( folder, 'plugins.json' ), 'utf8' ) );
	ASSERT.deepEqual( file.Plugins, [ 'my-notes' ] );
	ASSERT.equal( file.Answers.length, 4 );
	let again = PLUGIN_GATE.Gate( { MachineFolder: folder } );
	ASSERT.equal( await again.Allow( from( other_project ), GIT ), true );
	let answers = again.Answers();
	ASSERT.deepEqual( answers.map( function ( answer ) { return [ answer.Kind, answer.Subject, answer.Allow, answer.Scope, answer.Project ? answer.Project.Name : null, answer.Plan ? answer.Plan.Title : null ]; } ), [
		[ 'web.send', 'chat.example.com', false, 'project', 'One', null ],
		[ 'program.run', 'git', true, 'always', null, null ],
		[ 'program.run', 'git', true, 'project', 'One', null ],
		[ 'program.run', 'git', true, 'plan', 'One', 'First' ],
	] );

	// Taken back: the plugin asks again.
	ASSERT.equal( again.Forget( answers[ 0 ].Id ), true );
	ASSERT.equal( again.Forget( answers[ 0 ].Id ), false );
	ASSERT.equal( await again.Allow( from(), web ), false );
	ASSERT.equal( again.Questions().length, 1 );
} );


TEST( 'an answer that covers other open questions answers them too', async function ( t )
{
	let gate = PLUGIN_GATE.Gate( { MachineFolder: machine( t ), Waits: true } );
	let first = gate.Allow( from( { Side: 'after' } ), GIT );
	let second = gate.Allow( from( { Side: 'after', Plan: { Id: 'pln-2', Title: 'Second' } } ), GIT );
	await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	ASSERT.equal( gate.Questions().length, 2, 'one for each plan' );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'project' } );
	ASSERT.deepEqual( [ await first, await second ], [ true, true ] );
	ASSERT.deepEqual( gate.Questions(), [] );
} );


TEST( 'when the scripts change, the kept answers and the open questions about the old ones are dropped', async function ( t )
{
	let gate = PLUGIN_GATE.Gate( { MachineFolder: machine( t ), Waits: true } );
	await gate.Allow( from(), GIT );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'always' } );
	let waiting = gate.Allow( from( { Side: 'after' } ), { kind: 'web.send', target: 'https://chat.example.com/hook', script: 'Tell.bas', line: 2 } );
	await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	ASSERT.equal( gate.Answers().length, 1 );
	ASSERT.equal( gate.Questions().length, 1 );

	ASSERT.equal( await gate.Allow( from( { Scripts: 'hash-two' } ), GIT ), false, 'the changed scripts are asked about again' );
	ASSERT.equal( await waiting, false, 'the script that waited on the old question is refused' );
	ASSERT.deepEqual( gate.Answers(), [] );
	ASSERT.deepEqual( gate.Questions().map( function ( question ) { return question.Kind; } ), [ 'program.run' ] );
} );


TEST( 'with no machine folder the answers are kept while the gate lives; an act that comes from nowhere is refused', async function ()
{
	let gate = PLUGIN_GATE.Gate( {} );
	await gate.Allow( from(), GIT );
	gate.Answer( gate.Questions()[ 0 ].Id, { Allow: true, Scope: 'project' } );
	ASSERT.equal( await gate.Allow( from(), GIT ), true );
	ASSERT.equal( gate.Answers().length, 1 );
	ASSERT.equal( await gate.Allow( null, GIT ), false );
	ASSERT.equal( await gate.Allow( from(), { kind: 'something.else', target: 'x' } ), false );
	await gate.Allow( from( { Plan: null } ), { kind: 'file.write', target: PATH.join( PROJECT, 'a.txt' ), script: 'A.bas', line: 1 } );
	let planless = gate.Questions()[ 0 ];
	ASSERT.throws( function () { gate.Answer( planless.Id, { Allow: true, Scope: 'plan' } ); }, /came from no plan/ );
} );
