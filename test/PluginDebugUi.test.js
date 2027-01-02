'use strict';

// Debugging a plugin in a real browser (plan Debugging Plugins, Step 2; test/support/Cdp.js drives the installed
// Chrome or Edge headless): the Debug button of a plugin that is on, the row and the title bar's mark while it is
// debugged, Stop debugging, and what the list says when no Studio is named. The server runs on port 0 over a
// temporary folder with the option the Sidecar gives; the Studio's starting is stood in for, so no window opens.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const EVENTS = require( 'events' );
const SERVER = require( '../src/Server.js' );
const CDP = require( './support/Cdp.js' );
const PARTICIPANTS = require( '../src/model/Participants.js' );

const GUARD = 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\nEnd Function';

let running = null;
let home = null;
let browser = null;
let page = null;
let machine = null;
let studio = null;
let launched = [];
let children = [];


function count_of( selector )
{
	return 'document.querySelectorAll( ' + JSON.stringify( selector ) + ' ).length';
}


function texts_of( selector )
{
	return '[ ...document.querySelectorAll( ' + JSON.stringify( selector ) + ' ) ].map( function ( element ) { return element.textContent.trim().replace( /\\s+/g, " " ); } )';
}


async function api( method, path, body )
{
	let headers = {};
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	let response = await fetch( running.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return response.json();
}


function write_plugin( folder, name, about, script )
{
	let plugin_folder = PATH.join( folder, '.consensus', 'plugins', name );
	FS.mkdirSync( plugin_folder, { recursive: true } );
	FS.writeFileSync( PATH.join( plugin_folder, 'plugin.json' ), JSON.stringify( about ) );
	FS.writeFileSync( PATH.join( plugin_folder, 'Script.bas' ), script );
}


// A folder that looks like the engine's repository with the Studio set up, as far as Consensus looks.
function fake_studio( root )
{
	let folder = PATH.join( root, 'engine' );
	let editor = PATH.join( folder, 'editor' );
	FS.mkdirSync( PATH.join( editor, 'node_modules', 'electron', 'dist' ), { recursive: true } );
	FS.mkdirSync( PATH.join( editor, 'renderer', 'dist' ), { recursive: true } );
	FS.writeFileSync( PATH.join( editor, 'main.js' ), '' );
	FS.writeFileSync( PATH.join( editor, 'node_modules', 'electron', 'path.txt' ), 'studio-program' );
	FS.writeFileSync( PATH.join( editor, 'node_modules', 'electron', 'dist', 'studio-program' ), '' );
	FS.writeFileSync( PATH.join( editor, 'renderer', 'dist', 'renderer.js' ), '' );
	return folder;
}


TEST.before( async function ()
{
	let data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-debug-ui-' ) );
	machine = PATH.join( data, 'machine' );
	FS.mkdirSync( machine );
	studio = fake_studio( data );
	FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( { Studio: studio } ) );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( PARTICIPANTS.DefaultSettings( 0 ), null, '	' ) );
	running = await SERVER.Start( {
		Data: data,
		Port: 0,
		MachineFolder: machine,
		PluginsDebug: true,
		StudioLaunch: function ( start )
		{
			let child = new EVENTS.EventEmitter();
			child.exitCode = null;
			child.killed = false;
			child.kill = function () { child.killed = true; };
			launched.push( start );
			children.push( child );
			return child;
		},
	} );
	let project = ( await running.Store.ListProjects() )[ 0 ];
	home = project.Id;
	write_plugin( project.Path, 'house-rules', { Name: 'House rules' }, GUARD );
	write_plugin( project.Path, 'half-done', { Name: 'Half done' }, 'Function Plan_BeforeStateChange(Plan\nEnd Function' );
	write_plugin( project.Path, 'resting', { Name: 'Resting' }, GUARD );
	await api( 'PUT', '/api/projects/' + home, { Plugins: [ 'house-rules', 'half-done' ] } );
	let plan = ( await api( 'POST', '/api/plans', { Title: 'Debug check', Text: '# Debug check\n\nSome text.\n' } ) ).Plan;
	browser = await CDP.StartBrowser();
	page = await browser.OpenPage( running.Url + '/#/p/' + plan.Id );
	await page.WaitFor( '( document.querySelector( "#read-view h1" ) || { textContent: "" } ).textContent.trim() === "Debug check"', 30000 );
} );


TEST.after( async function ()
{
	if ( browser )
	{
		await browser.Close();
	}
	if ( running )
	{
		await running.Close();
	}
} );


async function open_settings()
{
	let row = '.project[data-project="' + home + '"] .project-head .row-menu';
	await page.WaitFor( count_of( row ) + ' === 1', 20000 );
	await page.Evaluate( 'document.querySelector( ' + JSON.stringify( row ) + ' ).click(); true' );
	let entry = '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim().startsWith( "Project settings" ); } )';
	await page.WaitFor( '!!' + entry );
	await page.Evaluate( entry + '.click(); true' );
	await page.WaitFor( count_of( '#project-plugins .plugin' ) + ' === 3', 20000 );
}


//---------------------------------------------------------------------

TEST( 'a plugin that is on and can run has a Debug button; pressed, the Studio is started, and the row and the title bar say the plugin is being debugged', async function ()
{
	await open_settings();
	// one button: a plugin that cannot run and one that is off have nothing to hold
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin-debug' ) ), 1 );
	ASSERT.equal( await page.Evaluate( count_of( '#plugin-debug-mark' ) ), 0 );
	await page.Click( '#project-plugins .plugin-debug' );
	await page.WaitFor( count_of( '#project-plugins .plugin-debug-stop' ) + ' === 1', 20000 );
	ASSERT.equal( launched.length, 1 );
	ASSERT.equal( PATH.resolve( launched[ 0 ].Editor ), PATH.join( studio, 'editor' ) );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin-debug' ) ), 0, 'one plugin at a time' );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-debugged' ) ), [ 'being debugged: the Studio is starting' ] );
	ASSERT.equal( ( await page.Evaluate( texts_of( '#project-plugins .plugin-debug-note' ) ) ).length, 1 );
	await page.WaitFor( count_of( '#plugin-debug-mark' ) + ' === 1', 20000 );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#plugin-debug-mark' ) ), [ 'Debugging: House rules' ] );
	ASSERT.match( await page.Evaluate( 'document.querySelector( "#plugin-debug-mark" ).title' ), /the state change or the resolve it was run for waits/ );
	// the stylesheets are linked
	ASSERT.notEqual( await page.Evaluate( 'getComputedStyle( document.querySelector( "#plugin-debug-mark" ) ).borderTopStyle' ), 'none' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'Stop debugging closes the Studio, and the Studio closed by the person ends the debugging too: the mark goes and the button is back', async function ()
{
	await page.Click( '#project-plugins .plugin-debug-stop' );
	await page.WaitFor( count_of( '#project-plugins .plugin-debug' ) + ' === 1 && ' + count_of( '#plugin-debug-mark' ) + ' === 0', 20000 );
	ASSERT.equal( children[ 0 ].killed, true );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin-debugged' ) ), 0 );

	await page.Click( '#project-plugins .plugin-debug' );
	await page.WaitFor( count_of( '#plugin-debug-mark' ) + ' === 1', 20000 );
	children[ 1 ].exitCode = 0;
	children[ 1 ].emit( 'exit', 0 );
	await page.WaitFor( count_of( '#project-plugins .plugin-debug' ) + ' === 1 && ' + count_of( '#plugin-debug-mark' ) + ' === 0', 20000 );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'with no Studio named on the machine, the press starts nothing and the list says how to name one', async function ()
{
	FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( {} ) );
	await page.Click( '#project-plugins .plugin-debug' );
	await page.WaitFor( count_of( '#plugin-list-problem:not(.ng-hide)' ) + ' === 1', 20000 );
	let problem = ( await page.Evaluate( texts_of( '#plugin-list-problem' ) ) )[ 0 ];
	ASSERT.match( problem, /^No Studio is named on this machine\. Name the folder of the BasicScript engine's repository as "Studio" in .+plugins\.json\.$/ );
	ASSERT.equal( launched.length, 2, 'nothing more was started' );
	ASSERT.equal( await page.Evaluate( count_of( '#plugin-debug-mark' ) ), 0 );
	await page.Click( '#project-settings-close' );
	// a failed request is the browser's own line on the console, and the only one
	ASSERT.deepEqual( page.Errors.filter( function ( line ) { return !/409/.test( line ); } ), [] );
} );
