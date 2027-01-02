'use strict';

// The questions of plugins in a real browser (plan Plugins, Step 2; test/support/Cdp.js drives the installed Chrome
// or Edge headless): the mark in the title bar when an agent's work made a plugin ask, the popup it opens, an answer
// kept for the project and shown in Project settings with its Take back, and the popup opening by itself when the
// person's own press set the plugin going. The server runs on port 0 over a temporary folder.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );
const CDP = require( './support/Cdp.js' );
const PARTICIPANTS = require( '../src/model/Participants.js' );

const WRITER = 'Sub Plan_StateChanged(Plan, FromState, ToState, By)\n    Files.Write "states.txt", Plan.Title & " is " & ToState\nEnd Sub';

let running = null;
let home = null;
let folder = null;
let browser = null;
let page = null;
let plan = null;


function count_of( selector )
{
	return 'document.querySelectorAll( ' + JSON.stringify( selector ) + ' ).length';
}


function text_of( selector )
{
	return '( document.querySelector( ' + JSON.stringify( selector ) + ' ) || { textContent: "" } ).textContent.trim().replace( /\\s+/g, " " )';
}


async function api( method, path, body, as_agent )
{
	let headers = {};
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	if ( as_agent )
	{
		headers[ 'X-Consensus-Service' ] = 'llm';
	}
	let response = await fetch( running.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return response.json();
}


async function states_text( wanted )
{
	let file = PATH.join( folder, 'states.txt' );
	let text = null;
	for ( let attempt = 0; attempt < 150; attempt++ )
	{
		text = FS.existsSync( file ) ? FS.readFileSync( file, 'utf8' ) : null;
		if ( text === wanted )
		{
			break;
		}
		await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	}
	return text;
}


TEST.before( async function ()
{
	let data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-questions-ui-' ) );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( PARTICIPANTS.DefaultSettings( 0 ), null, '	' ) );
	running = await SERVER.Start( { Data: data, Port: 0, PluginsWait: true } );
	let project = ( await running.Store.ListProjects() )[ 0 ];
	home = project.Id;
	folder = project.Path;
	let plugin_folder = PATH.join( folder, '.consensus', 'plugins', 'writer' );
	FS.mkdirSync( plugin_folder, { recursive: true } );
	FS.writeFileSync( PATH.join( plugin_folder, 'plugin.json' ), JSON.stringify( { Name: 'State writer' } ) );
	FS.writeFileSync( PATH.join( plugin_folder, 'Script.bas' ), WRITER );
	await api( 'PUT', '/api/projects/' + home, { Plugins: [ 'writer' ] } );
	plan = ( await api( 'POST', '/api/plans', { Title: 'Questions check', Text: '# Questions check\n\nSome text.\n' } ) ).Plan;
	browser = await CDP.StartBrowser();
	page = await browser.OpenPage( running.Url + '/#/p/' + plan.Id );
	await page.WaitFor( text_of( '#read-view h1' ) + ' === "Questions check"', 30000 );
} );


TEST.after( async function ()
{
	if ( browser )
	{
		await browser.Close();
	}
	if ( running )
	{
		for ( let question of running.PluginGate.Questions() )
		{
			running.PluginGate.Answer( question.Id, { Allow: false, Scope: 'once' } );
		}
		await running.Close();
	}
} );


//---------------------------------------------------------------------

TEST( 'an agent\'s work makes a plugin ask: a mark in the title bar and no popup; pressed, the question is answered for the project and the script goes on', async function ()
{
	ASSERT.equal( await page.Evaluate( count_of( '#plugin-ask-link' ) ), 0, 'no mark while nothing asks' );
	await api( 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' }, true );
	await page.WaitFor( text_of( '#plugin-ask-link' ) + ' === "1 plugin asks"', 20000 );
	await new Promise( function ( resolve ) { setTimeout( resolve, 300 ); } );
	ASSERT.equal( await page.Evaluate( count_of( '#plugin-ask-popup' ) ), 0, 'an agent\'s work opens no popup' );
	// the stylesheet is linked: the mark is a filled badge
	ASSERT.notEqual( await page.Evaluate( 'getComputedStyle( document.getElementById( "plugin-ask-link" ) ).borderTopStyle' ), 'none' );

	await page.Click( '#plugin-ask-link' );
	await page.WaitFor( count_of( '#plugin-ask-popup' ) + ' === 1' );
	ASSERT.equal( await page.Evaluate( text_of( '#plugin-ask-what' ) ), 'The plugin State writer asks to write files in the project\'s folder.' );
	ASSERT.equal( await page.Evaluate( text_of( '#plugin-ask-target' ) ), PATH.join( folder, 'states.txt' ) );
	ASSERT.equal( await page.Evaluate( text_of( '#plugin-ask-meanwhile' ) ), 'The plugin\'s script waits for your answer.' );
	ASSERT.deepEqual( await page.Evaluate( '[ ...document.querySelectorAll( ".plugin-ask-scope" ) ].map( function ( label ) { return label.textContent.trim(); } )' ), [ 'This time only', 'For this plan', 'For this project', 'Always' ] );
	ASSERT.equal( await page.Evaluate( 'document.getElementById( "plugin-ask-scope-once" ).checked' ), true );
	ASSERT.equal( FS.existsSync( PATH.join( folder, 'states.txt' ) ), false );
	await page.Click( '#plugin-ask-scope-project' );
	await page.Click( '#plugin-ask-allow' );
	await page.WaitFor( count_of( '#plugin-ask-popup' ) + ' === 0' );
	await page.WaitFor( count_of( '#plugin-ask-link' ) + ' === 0' );
	ASSERT.equal( await states_text( 'Questions check is Plan' ), 'Questions check is Plan' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'the kept answer is in Project settings and is taken back there', async function ()
{
	let row = '.project[data-project="' + home + '"] .project-head .row-menu';
	await page.WaitFor( count_of( row ) + ' === 1', 20000 );
	await page.Evaluate( 'document.querySelector( ' + JSON.stringify( row ) + ' ).click(); true' );
	let entry = '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim().startsWith( "Project settings" ); } )';
	await page.WaitFor( '!!' + entry );
	await page.Evaluate( entry + '.click(); true' );
	await page.WaitFor( count_of( '#project-plugins .plugin-answer' ) + ' === 1', 20000 );
	let project_name = ( await api( 'GET', '/api/projects' ) ).Projects[ 0 ].Name;
	ASSERT.equal( await page.Evaluate( text_of( '#project-plugins .plugin-answer-text' ) ), 'State writer may write files in the project\'s folder, for the project ' + project_name + '.' );
	ASSERT.equal( await page.Evaluate( 'getComputedStyle( document.querySelector( "#project-plugins .plugin-answer" ) ).display' ), 'flex' );
	await page.Evaluate( 'document.querySelector( "#project-plugins .plugin-answer-back" ).click(); true' );
	await page.WaitFor( count_of( '#project-plugins .plugin-answer' ) + ' === 0' );
	ASSERT.deepEqual( ( await api( 'GET', '/api/plugins/answers' ) ).Answers, [] );
	await page.Click( '#project-settings-close' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'the person\'s own press makes the popup open by itself; denied, nothing is written', async function ()
{
	await api( 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Working' } );
	await page.WaitFor( count_of( '#plugin-ask-popup' ) + ' === 1', 20000 );
	ASSERT.equal( await page.Evaluate( text_of( '#plugin-ask-link' ) ), '1 plugin asks' );
	await page.Click( '#plugin-ask-deny' );
	await page.WaitFor( count_of( '#plugin-ask-popup' ) + ' === 0' );
	await page.WaitFor( count_of( '#plugin-ask-link' ) + ' === 0' );
	ASSERT.equal( FS.readFileSync( PATH.join( folder, 'states.txt' ), 'utf8' ), 'Questions check is Plan' );
	ASSERT.deepEqual( ( await api( 'GET', '/api/plugins/answers' ) ).Answers, [], 'this time only is not kept' );
	ASSERT.deepEqual( page.Errors, [] );
} );
