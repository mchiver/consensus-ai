'use strict';

// ModelBoundary - the boundary of the model (plan The Model as a Package, Step 1): no file of src/model/ requires a
// file of Consensus outside the folder, and none reads a file of Consensus by its place. The test reads the folder.
//
// Step 1 still allows what Step 2 hands in: the three files outside the model that it reads a list or a default
// from, the two versions it reads itself, and the two files that find the stylesheet and the guide by their place.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert' );
const FS = require( 'fs' );
const PATH = require( 'path' );
const MODULE = require( 'module' );

const MODEL_FOLDER = PATH.join( __dirname, '..', 'src', 'model' );
const THIRTEEN = [ 'Rules.js', 'Anchors.js', 'Tree.js', 'Roles.js', 'Participants.js', 'Interaction.js', 'Report.js', 'ProjectPort.js', 'Ids.js', 'Llms.js', 'Tasks.js', 'View.js', 'Instructions.js' ];
const PACKAGES = [ 'marked' ];

// What Step 2 takes away.
const STILL_OUTSIDE = [ '../Plugins.js', '../PluginGate.js', '../Llm.js', '../../package.json', '@mchiver/basic-script/package.json' ];
const STILL_BY_PLACE = [ 'Report.js', 'Instructions.js' ];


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
				if ( !is_inside( name, required ) && STILL_OUTSIDE.indexOf( required ) < 0 )
				{
					reached.push( name + ' requires ' + required );
				}
				continue;
			}
			if ( is_nodes_own( required ) || PACKAGES.indexOf( required ) >= 0 || STILL_OUTSIDE.indexOf( required ) >= 0 )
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
		if ( /__dirname|__filename|process\.cwd\(/.test( text ) && STILL_BY_PLACE.indexOf( name ) < 0 )
		{
			reaching.push( name );
		}
	}
	ASSERT.deepEqual( reaching, [] );
} );


TEST( 'what the boundary still allows is still used: an allowance nothing needs is taken out', function ()
{
	let used = {};
	for ( let name of model_files() )
	{
		for ( let required of requires_of( name ) )
		{
			used[ required ] = true;
		}
	}
	for ( let allowed of STILL_OUTSIDE )
	{
		ASSERT.ok( used[ allowed ], allowed + ' is required by a file of the model' );
	}
	for ( let name of STILL_BY_PLACE )
	{
		ASSERT.match( FS.readFileSync( PATH.join( MODEL_FOLDER, name ), 'utf8' ), /__dirname/ );
	}
} );
