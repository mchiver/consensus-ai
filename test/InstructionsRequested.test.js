'use strict';

// Instructions_Requested (plan The Model's Events, Step 5): while the LLM Instructions are made, each plugin's
// Function of that name is run, and the text it returns is added under a heading that names the plugin, after This
// project and before the guide. Through a one-project server (a sidecar) with a project's plugins and a machine's,
// at both places the instructions are served, /instructions and GET /api/instructions; and through a server over
// a data folder, where the instructions are of no project and the machine's plugins alone answer.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );

const HOUSE = [
	'Function Instructions_Requested(Project, By)',
	'    Instructions_Requested = "In " & Project.Name & ", asked by " & By & ": every thread needs a recommendation."',
	'End Function',
].join( '\n' );

const QUIET = [
	'Function Instructions_Requested(Project, By)',
	'End Function',
].join( '\n' );

const BROKEN = [
	'Function Instructions_Requested(Project, By)',
	'    Err.Raise 1000, , "nothing to say"',
	'End Function',
].join( '\n' );

const NUMBER = [
	'Function Instructions_Requested(Project, By)',
	'    Instructions_Requested = 42',
	'End Function',
].join( '\n' );

const MACHINE = [
	'Function Instructions_Requested(Project, By)',
	'    Dim Where',
	'    Where = "the project " & Project.Name',
	'    If Project.Id = "" Then Where = "no project"',
	'    Instructions_Requested = "On this machine, for " & Where & ": write in plain words."',
	'End Function',
].join( '\n' );


function write_plugin( home, name, script )
{
	FS.mkdirSync( home, { recursive: true } );
	FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
	FS.writeFileSync( PATH.join( home, 'Script.bas' ), script );
}


async function text_of( server, path )
{
	let response = await fetch( server.Url + path, { headers: { Connection: 'close' } } );
	ASSERT.equal( response.status, 200, path + ' answered ' + response.status );
	return await response.text();
}


async function json_of( server, method, path, body )
{
	let response = await fetch( server.Url + path, { method: method, headers: { 'Content-Type': 'application/json', Connection: 'close' }, body: body ? JSON.stringify( body ) : undefined } );
	ASSERT.ok( response.status < 300, method + ' ' + path + ' answered ' + response.status );
	return await response.json();
}


//---------------------------------------------------------------------

TEST( 'in a sidecar, what each plugin returns is added to the instructions under its name, after This project and before the guide, at both places', async function ( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-instructions-' ) );
	let folder = PATH.join( root, 'project' );
	let machine = PATH.join( root, 'machine' );
	FS.mkdirSync( folder );
	FS.mkdirSync( machine );
	write_plugin( PATH.join( machine, 'plugins', 'plain-words' ), 'plain-words', MACHINE );
	FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( { Plugins: [ 'plain-words' ] } ) );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder, MachineFolder: machine } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	let project = ( await json_of( server, 'GET', '/api/projects' ) ).Projects[ 0 ];
	for ( let plugin of [ [ 'house', HOUSE ], [ 'quiet', QUIET ], [ 'broken', BROKEN ], [ 'number', NUMBER ] ] )
	{
		write_plugin( PATH.join( folder, '.consensus', 'plugins', plugin[ 0 ] ), plugin[ 0 ], plugin[ 1 ] );
	}

	// No project plugin named: the machine's alone.
	let before = await text_of( server, '/instructions' );
	ASSERT.equal( before.includes( '# From the plugin house' ), false );
	ASSERT.match( before, /# From the plugin plain-words\n\nOn this machine, for the project .+: write in plain words\.\n/ );

	await json_of( server, 'PUT', '/api/projects/' + project.Id, { Plugins: [ 'house', 'quiet', 'broken', 'number' ] } );
	let added = '# From the plugin house\n\nIn ' + project.Name + ', asked by user: every thread needs a recommendation.\n\n# From the plugin plain-words\n\nOn this machine, for the project ' + project.Name + ': write in plain words.\n\n';
	for ( let path of [ '/instructions', '/api/instructions' ] )
	{
		let text = await text_of( server, path );
		let at = text.indexOf( added );
		ASSERT.ok( at > 0, path + ' holds what the plugins returned, the project\'s first, then the machine\'s:\n' + text.slice( text.indexOf( '# From the plugin' ), text.indexOf( '# From the plugin' ) + 500 ) );
		ASSERT.ok( text.indexOf( '# This project' ) < at, path + ': after This project' );
		ASSERT.match( text.slice( at + added.length ).split( '\n' )[ 0 ], /^# /, path + ': the guide follows' );
		ASSERT.equal( text.includes( '# From the plugin quiet' ), false, 'a plugin that returns nothing adds nothing' );
		ASSERT.equal( text.includes( '# From the plugin broken' ), false, 'a plugin that fails adds nothing' );
		ASSERT.equal( text.includes( '# From the plugin number' ), false, 'a plugin that returns no text adds nothing' );
	}

	// The faults are recorded, and the procedure is listed with the plugin's others.
	let listed = await json_of( server, 'GET', '/api/plugins' );
	ASSERT.ok( listed.Events.includes( 'Instructions_Requested' ) );
	let by_name = {};
	for ( let plugin of listed.Plugins )
	{
		by_name[ plugin.Name ] = plugin;
	}
	ASSERT.deepEqual( by_name.house.Procedures, [ 'Instructions_Requested' ] );
	ASSERT.deepEqual( by_name.house.Faults, [] );
	ASSERT.match( by_name.broken.Faults[ 0 ].Message, /nothing to say/ );
	ASSERT.equal( by_name.broken.Faults[ 0 ].Procedure, 'Instructions_Requested' );
	ASSERT.match( by_name.number.Faults[ 0 ].Message, /returned something that is not text/ );
} );


TEST( 'on a server of many projects the instructions are of no project: the machine\'s plugins answer, handed a project with no Id', async function ( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-instructions-' ) );
	let data = PATH.join( root, 'data' );
	FS.mkdirSync( data );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( { Name: 'test', Port: 0, Scope: 'Local', States: [ 'Draft', 'Working', 'Finished' ], Owner: { Name: 'user', Display: 'User' } } ) );
	write_plugin( PATH.join( data, 'plugins', 'plain-words' ), 'plain-words', MACHINE );
	FS.writeFileSync( PATH.join( data, 'plugins.json' ), JSON.stringify( { Plugins: [ 'plain-words' ] } ) );
	let server = await SERVER.Start( { Data: data, Port: 0 } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	for ( let path of [ '/instructions', '/api/instructions' ] )
	{
		let text = await text_of( server, path );
		ASSERT.ok( text.includes( '# From the plugin plain-words\n\nOn this machine, for no project: write in plain words.\n' ), path + ':\n' + text.slice( 0, 1200 ) );
		ASSERT.equal( text.includes( '# This project' ), false );
	}
} );


TEST( 'with no plugin the instructions are as they were', async function ( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-instructions-' ) );
	let folder = PATH.join( root, 'project' );
	FS.mkdirSync( folder );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	for ( let path of [ '/instructions', '/api/instructions' ] )
	{
		let text = await text_of( server, path );
		ASSERT.equal( text.includes( '# From the plugin' ), false );
		ASSERT.match( text, /^# This server/ );
		ASSERT.ok( text.includes( '# This project' ) );
	}
} );
