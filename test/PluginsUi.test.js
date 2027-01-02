'use strict';

// The plugins in a real browser (plan Plugins, Step 1; test/support/Cdp.js drives the installed Chrome or Edge
// headless): a project's settings show its plugins in the order they run, what each does, and why a broken one
// cannot run. The server runs on port 0 over a temporary folder.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );
const CDP = require( './support/Cdp.js' );
const PARTICIPANTS = require( '../src/model/Participants.js' );

const GUARD = 'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)\n    If Plan.Contested > 0 Then Plan_BeforeStateChange = "Settle the contested threads first."\nEnd Function\nSub Thread_WaitingOnPerson(Plan, Thread, Person)\nEnd Sub';

let running = null;
let home = null;
let browser = null;
let page = null;
let plan = null;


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


TEST.before( async function ()
{
	let data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-plugins-ui-' ) );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( PARTICIPANTS.DefaultSettings( 0 ), null, '	' ) );
	running = await SERVER.Start( { Data: data, Port: 0 } );
	let project = ( await running.Store.ListProjects() )[ 0 ];
	home = project.Id;
	write_plugin( project.Path, 'house-rules', { Name: 'House rules', Description: 'No plan moves on with a contested thread.', Version: '1.0.0' }, GUARD );
	write_plugin( project.Path, 'half-done', { Name: 'Half done' }, 'Function Plan_BeforeStateChange(Plan\nEnd Function' );
	plan = ( await api( 'POST', '/api/plans', { Title: 'Plugins check', Text: '# Plugins check\n\nSome text.\n' } ) ).Plan;
	browser = await CDP.StartBrowser();
	page = await browser.OpenPage( running.Url + '/#/p/' + plan.Id );
	await page.WaitFor( '( document.querySelector( "#read-view h1" ) || { textContent: "" } ).textContent.trim() === "Plugins check"', 30000 );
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
	await page.WaitFor( count_of( '#project-plugins .plugin-list' ) + ' === 1', 20000 );
}


//---------------------------------------------------------------------

TEST( 'a project with no plugin named shows its plugin folders, each off and none of them loaded', async function ()
{
	await open_settings();
	await page.WaitFor( count_of( '#project-plugins .plugin' ) + ' === 2', 20000 );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin.off' ) ), 2 );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-head' ) ), [ 'Half done the project\'s off', 'House rules 1.0.0 the project\'s off' ] );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin-does' ) ), 0, 'what a plugin does is known only once it is loaded' );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin-problem' ) ), 0, 'a script that does not compile is not looked at while its plugin is off' );
	await page.Click( '#project-settings-close' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'a plugin\'s switch turns it on and off: the project\'s list is changed, and the plugin is loaded or not', async function ()
{
	let house_switch = '[ ...document.querySelectorAll( "#project-plugins .plugin" ) ].find( function ( plugin ) { return plugin.querySelector( ".plugin-name" ).textContent.trim() === "House rules"; } ).querySelector( ".plugin-switch" )';
	await open_settings();
	await page.WaitFor( count_of( '#project-plugins .plugin' ) + ' === 2', 20000 );
	// the switch shows the press at once; the rest of the row follows once it is saved and read again
	await page.Evaluate( house_switch + '.click(); true' );
	await page.WaitFor( count_of( '#project-plugins .plugin-does' ) + ' === 1', 20000 );
	ASSERT.deepEqual( ( await api( 'GET', '/api/plugins?Project=' + home ) ).Named, [ 'house-rules' ] );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-head' ) ), [ 'House rules 1.0.0 the project\'s', 'Half done the project\'s off' ] );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-does' ) ), [ 'It may refuse a state change; is told when a thread waits on a person.' ] );
	await page.Evaluate( house_switch + '.click(); true' );
	await page.WaitFor( count_of( '#project-plugins .plugin-does' ) + ' === 0', 20000 );
	ASSERT.deepEqual( ( await api( 'GET', '/api/plugins?Project=' + home ) ).Named, [] );
	ASSERT.equal( await page.Evaluate( count_of( '#project-plugins .plugin.off' ) ), 2 );
	ASSERT.equal( await page.Evaluate( count_of( '#plugin-list-problem:not(.ng-hide)' ) ), 0 );
	await page.Click( '#project-settings-close' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'the project\'s settings show its plugins in the order they run: what each says and does, and why a broken one cannot run', async function ()
{
	await api( 'PUT', '/api/projects/' + home, { Plugins: [ 'house-rules', 'half-done' ] } );
	await open_settings();
	await page.WaitFor( count_of( '#project-plugins .plugin' ) + ' === 2 && ' + count_of( '#project-plugins .plugin.off' ) + ' === 0', 20000 );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-head' ) ), [ 'House rules 1.0.0 the project\'s', 'Half done the project\'s' ] );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-description' ) ), [ 'No plan moves on with a contested thread.' ] );
	ASSERT.deepEqual( await page.Evaluate( texts_of( '#project-plugins .plugin-does' ) ), [ 'It may refuse a state change; is told when a thread waits on a person.' ] );
	let problem = ( await page.Evaluate( texts_of( '#project-plugins .plugin-problem' ) ) )[ 0 ];
	ASSERT.match( problem, /^It cannot run: Script\.bas, line \d+ does not compile: .+\. Until it can, it refuses every state change and every resolve\.$/ );
	// the stylesheet is linked: a broken plugin is marked at its left edge
	ASSERT.equal( await page.Evaluate( 'getComputedStyle( document.querySelector( "#project-plugins .plugin" ) ).borderLeftStyle' ), 'solid' );
	await page.Click( '#project-settings-close' );
	ASSERT.deepEqual( page.Errors, [] );
} );
