'use strict';

// ModelAlone - the model with no server and no window (plan The Model as a Package, Step 3): the program in the
// model's own Readme (src/model/readme.md) is taken out of the page and run as it is written there, over an empty
// folder. It requires the way in and the store and nothing else of Consensus. And the model knows its own events:
// the operations name theirs out of the model's, and every one of the model's is named by an operation.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const CHILD = require( 'child_process' );
const MODEL = require( '../src/model/index.js' );
const OPERATIONS = require( '../src/Operations.js' );

const ROOT = PATH.join( __dirname, '..' );
const README = PATH.join( ROOT, 'src', 'model', 'readme.md' );
const PROGRAM_FILE = PATH.join( ROOT, '~model-alone.js' );		// a tilde keeps it out of source control
const MOST_LINES = 25;


//---------------------------------------------------------------------

// The program as the Readme shows it: the page's one block of JavaScript.
function program_of_readme()
{
	let page = FS.readFileSync( README, 'utf8' ).replace( /\r\n/g, '\n' );
	let blocks = page.match( /```js\n[\s\S]*?\n```/g ) || [];
	ASSERT.equal( blocks.length, 1, 'the Readme holds one program' );
	return blocks[ 0 ].replace( /^```js\n/, '' ).replace( /\n```$/, '\n' );
}


function run_program( program, folder )
{
	FS.writeFileSync( PROGRAM_FILE, program );
	try
	{
		return CHILD.spawnSync( process.execPath, [ PROGRAM_FILE, folder ], { cwd: ROOT, encoding: 'utf8', timeout: 30000 } );
	}
	finally
	{
		FS.rmSync( PROGRAM_FILE, { force: true } );
	}
}


//---------------------------------------------------------------------

TEST( 'the program of the model\'s Readme is Consensus by itself: a plan made, its state set, the event heard', function ( t )
{
	let program = program_of_readme();
	let folder = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-alone-' ) );
	t.after( function () { FS.rmSync( folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } ); } );
	let ran = run_program( program, folder );
	ASSERT.equal( ran.stderr, '' );
	ASSERT.equal( ran.status, 0 );
	ASSERT.deepEqual( ran.stdout.trim().split( '\n' ).map( function ( line ) { return line.trim(); } ), [
		'heard: A first plan went from Draft to Plan',
		'A first plan is in the state Plan',
	] );
	// what it printed is what the Readme says it prints
	let page = FS.readFileSync( README, 'utf8' ).replace( /\r\n/g, '\n' );
	ASSERT.ok( page.includes( '```\nheard: A first plan went from Draft to Plan\nA first plan is in the state Plan\n```' ) );
	// and it is kept: the plan is in the folder, in the state Plan
	let content = PATH.join( folder, 'projects', 'Default', '.consensus', 'content' );
	let records = FS.readdirSync( content ).map( function ( id ) { return JSON.parse( FS.readFileSync( PATH.join( content, id, 'content.json' ), 'utf8' ) ); } );
	let plan = records.find( function ( record ) { return record.Title === 'A first plan'; } );
	ASSERT.deepEqual( [ plan.Kind, plan.State ], [ 'plan', 'Plan' ] );
} );


TEST( 'the program requires the way in and the store and nothing else, and is some twenty lines', function ()
{
	let program = program_of_readme();
	let required = program.match( /require\( '[^']+' \)/g );
	ASSERT.deepEqual( required, [ "require( './src/model/index.js' )", "require( './src/Store.js' )" ] );
	let lines = program.split( '\n' ).filter( function ( line ) { return line.trim() !== ''; } );
	ASSERT.ok( lines.length <= MOST_LINES, 'the program is ' + lines.length + ' lines' );
} );


TEST( 'the model knows its own events: a model made alone names them, each once', function ()
{
	let names = MODEL.Events.NAMES;
	ASSERT.equal( new Set( names ).size, names.length );
	ASSERT.ok( Object.isFrozen( names ) );
	for ( let name of [ 'Plan_BeforeStateChange', 'Plan_StateChanged', 'Thread_Opened', 'Instructions_Requested', 'Token_Revoked' ] )
	{
		ASSERT.ok( names.includes( name ), name );
	}
} );


TEST( 'the operations name their events out of the model\'s, and every event of the model is named by an operation', function ()
{
	let operations = OPERATIONS.Operations( {} );
	let named = [];
	for ( let operation of operations.List )
	{
		for ( let name of operation.Events )
		{
			ASSERT.ok( MODEL.Events.NAMES.includes( name ), operation.Name + ' names ' + name );
			if ( !named.includes( name ) )
			{
				named.push( name );
			}
		}
	}
	ASSERT.deepEqual( named.slice().sort(), MODEL.Events.NAMES.slice().sort() );
	// the plugins are shown the names in the model's order
	ASSERT.deepEqual( operations.Model.Names, MODEL.Events.NAMES.slice() );
} );
