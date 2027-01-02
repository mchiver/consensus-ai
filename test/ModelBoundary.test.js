'use strict';

// ModelBoundary - the boundary of the model (plan The Model as a Package, Steps 1 and 2): no file of src/model/
// requires a file of Consensus outside the folder, and none reads a file of Consensus by its place. The test reads
// the folder. It allows node's own modules and the package marked, and nothing else: what is outside the model is
// handed to it when it is made.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert' );
const FS = require( 'fs' );
const PATH = require( 'path' );
const MODULE = require( 'module' );

const MODEL_FOLDER = PATH.join( __dirname, '..', 'src', 'model' );
const THIRTEEN = [ 'Rules.js', 'Anchors.js', 'Tree.js', 'Roles.js', 'Participants.js', 'Interaction.js', 'Report.js', 'ProjectPort.js', 'Ids.js', 'Llms.js', 'Tasks.js', 'View.js', 'Instructions.js' ];
const PACKAGES = [ 'marked' ];

const WAY_IN = require( '../src/model/index.js' );


//---------------------------------------------------------------------

function model_files()
{
	return FS.readdirSync( MODEL_FOLDER ).filter( function ( name ) { return name.endsWith( '.js' ); } );
}


function requires_of( name )
{
	let text = FS.readFileSync( PATH.join( MODEL_FOLDER, name ), 'utf8' );
	let found = [];
	let pattern = /require\(\s*(['"])([^'"]+)\1\s*\)/g;
	let match = pattern.exec( text );
	while ( match )
	{
		found.push( match[ 2 ] );
		match = pattern.exec( text );
	}
	return found;
}


function is_inside( name, required )
{
	let target = PATH.resolve( MODEL_FOLDER, required );
	let relative = PATH.relative( MODEL_FOLDER, target );
	return !relative.startsWith( '..' ) && !PATH.isAbsolute( relative );
}


function is_nodes_own( required )
{
	let bare = required.replace( /^node:/, '' );
	return MODULE.builtinModules.indexOf( bare ) >= 0;
}


//---------------------------------------------------------------------

TEST( 'the model\'s own rules are in its folder', function ()
{
	let files = model_files();
	for ( let name of THIRTEEN )
	{
		ASSERT.ok( files.indexOf( name ) >= 0, name + ' is in src/model/' );
		ASSERT.equal( FS.existsSync( PATH.join( MODEL_FOLDER, '..', name ) ), false, name + ' is no longer in src/' );
	}
} );


TEST( 'no file of the model requires a file of Consensus outside its folder', function ()
{
	let reached = [];
	for ( let name of model_files() )
	{
		for ( let required of requires_of( name ) )
		{
			if ( required.startsWith( '.' ) )
			{
				if ( !is_inside( name, required ) )
				{
					reached.push( name + ' requires ' + required );
				}
				continue;
			}
			if ( is_nodes_own( required ) || PACKAGES.indexOf( required ) >= 0 )
			{
				continue;
			}
			reached.push( name + ' requires ' + required );
		}
	}
	ASSERT.deepEqual( reached, [] );
} );


TEST( 'no file of the model reads a file of Consensus by its place', function ()
{
	let reaching = [];
	for ( let name of model_files() )
	{
		let text = FS.readFileSync( PATH.join( MODEL_FOLDER, name ), 'utf8' );
		if ( /__dirname|__filename|process\.cwd\(/.test( text ) )
		{
			reaching.push( name );
		}
	}
	ASSERT.deepEqual( reaching, [] );
} );


TEST( 'the way in: one file answers what makes a model, the refusal, the events and the model\'s own rules', function ()
{
	ASSERT.equal( typeof WAY_IN.Model, 'function' );
	ASSERT.equal( typeof WAY_IN.Refusal.Refusal, 'function' );
	ASSERT.equal( typeof WAY_IN.Refusal.IsRefusal, 'function' );
	ASSERT.equal( typeof WAY_IN.Events.Events, 'function' );
	for ( let name of THIRTEEN )
	{
		ASSERT.equal( WAY_IN[ name.replace( '.js', '' ) ], require( PATH.join( MODEL_FOLDER, name ) ), name + ' is answered by the way in' );
	}
} );


TEST( 'the operations require the model by its way in alone', function ()
{
	let text = FS.readFileSync( PATH.join( MODEL_FOLDER, '..', 'Operations.js' ), 'utf8' );
	let found = text.match( /require\( '\.\/model\/[^']+' \)/g );
	ASSERT.deepEqual( found, [ "require( './model/index.js' )" ] );
} );
