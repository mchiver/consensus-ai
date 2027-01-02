'use strict';

// The parameters of interaction in a real browser (plan Parameters of Interaction, Steps 3 and 4; test/support/Cdp.js
// drives the installed Chrome or Edge headless): a plan's Personality in its heading, the No preference button, an
// objection's mark and the Resolve that waits for an answer, and a project's switches in its settings.
// The server runs on port 0 over a temporary folder; the agent is played over the API under a service name.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );
const CDP = require( './support/Cdp.js' );
const PARTICIPANTS = require( '../src/model/Participants.js' );

const TEXT = '# Interaction check\n\nThe clock keeps running when the tab is hidden.\n';

let running = null;
let home = null;
let browser = null;
let page = null;
let plan = null;
let thread = null;


function count_of( selector )
{
	return 'document.querySelectorAll( ' + JSON.stringify( selector ) + ' ).length';
}


function text_of( selector )
{
	return '( document.querySelector( ' + JSON.stringify( selector ) + ' ) || { textContent: "" } ).textContent.trim()';
}


function shown( selector )
{
	return '( function () { let element = document.querySelector( ' + JSON.stringify( selector ) + ' ); return !!element && getComputedStyle( element ).display !== "none"; } )()';
}


// A request as the owner (no token) or, with as_agent, as an agent under a service name.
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


// The page's state, set the way a person's clicks would leave it.
async function state_set( code )
{
	await page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); let state = injector.get( "State" ); ' + code + ' injector.get( "$rootScope" ).$apply(); return true; } )()' );
}


// A select's option picked by its label, as a person picks it.
async function pick( id, label )
{
	await page.Evaluate( '( function () { let select = document.getElementById( ' + JSON.stringify( id ) + ' ); select.selectedIndex = [ ...select.options ].findIndex( function ( option ) { return option.textContent.trim() === ' + JSON.stringify( label ) + '; } ); select.dispatchEvent( new Event( "change" ) ); return true; } )()' );
}


function picked( id )
{
	return '( function () { let select = document.getElementById( ' + JSON.stringify( id ) + ' ); return ( select && select.selectedIndex >= 0 ) ? select.options[ select.selectedIndex ].textContent.trim() : ""; } )()';
}


async function thread_now()
{
	let threads = ( await api( 'GET', '/api/plans/' + plan.Id + '/threads' ) ).Threads;
	return threads.find( function ( item ) { return item.Id === thread.Id; } );
}


TEST.before( async function ()
{
	let data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-interaction-ui-' ) );
	let settings = PARTICIPANTS.DefaultSettings( 0 );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( settings, null, '	' ) );
	running = await SERVER.Start( { Data: data, Port: 0 } );
	home = ( await running.Store.ListProjects() )[ 0 ].Id;
	plan = ( await api( 'POST', '/api/plans', { Title: 'Interaction check', Text: TEXT } ) ).Plan;
	browser = await CDP.StartBrowser();
	page = await browser.OpenPage( running.Url + '/#/p/' + plan.Id );
	await page.WaitFor( text_of( '#read-view h1' ) + ' === "Interaction check"', 30000 );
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


//---------------------------------------------------------------------

TEST( 'a plan\'s Personality is in its heading at the defaults, and a pick is kept with the plan', async function ()
{
	await page.WaitFor( shown( '#personality' ), 20000 );
	await page.WaitFor( picked( 'personality-pushback' ) + ' === "Disagreement and haste"' );
	ASSERT.equal( await page.Evaluate( picked( 'personality-discretion' ) ), 'Partner' );
	await pick( 'personality-pushback', 'Debate' );
	let kept = null;
	for ( let attempt = 0; attempt < 50 && kept !== 'debate'; attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 100 ); } );
		kept = ( await api( 'GET', '/api/plans/' + plan.Id ) ).Personality.Pushback;
	}
	ASSERT.equal( kept, 'debate' );
	await page.WaitFor( picked( 'personality-pushback' ) + ' === "Debate"' );
	// back to the default, where an agent objects once
	await pick( 'personality-pushback', 'Disagreement and haste' );
	for ( let attempt = 0; attempt < 50 && kept !== 'haste'; attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 100 ); } );
		kept = ( await api( 'GET', '/api/plans/' + plan.Id ) ).Personality.Pushback;
	}
	ASSERT.equal( kept, 'haste' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'No preference is beside Resolve after an agent\'s reply, and the thread shows it', async function ()
{
	thread = ( await api( 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Should the clock stop when the tab is hidden?' } ) ).Thread;
	// the owner's new thread waits on the agent, so the pane shows every thread
	await state_set( 'state.Filter = "all";' );
	await page.WaitFor( count_of( '.thread:not(.compose)' ) + ' === 1', 20000 );
	await state_set( 'state.Selected = ' + JSON.stringify( thread.Id ) + ';' );
	await page.WaitFor( count_of( '.thread.selected .resolve-button' ) + ' === 1' );
	// the last word is the owner's own: nothing to have no preference about
	ASSERT.equal( await page.Evaluate( shown( '.thread.selected .no-preference-button' ) ), false );
	await api( 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'Recommendation: stop it.' }, true );
	await page.WaitFor( shown( '.thread.selected .no-preference-button' ), 20000 );
	await page.Click( '.thread.selected .no-preference-button' );
	let now = null;
	for ( let attempt = 0; attempt < 50 && !( now && now.Status === 'resolved' ); attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 100 ); } );
		now = await thread_now();
	}
	ASSERT.equal( now.Status, 'resolved' );
	ASSERT.equal( now.Resolved.NoPreference, true );
	// the selection passes on after the owner's own resolve: the thread is picked again to read its record
	await state_set( 'state.Filter = "all"; state.Selected = ' + JSON.stringify( thread.Id ) + ';' );
	await page.WaitFor( shown( '.thread.selected .record .reply-mark' ) );
	ASSERT.equal( await page.Evaluate( text_of( '.thread.selected .record .reply-mark' ) ), 'no preference' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'an objection reopens the thread, marked, and Resolve waits for an answer in words', async function ()
{
	await api( 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'This one is large: are you sure?', Objection: true }, true );
	// the thread is picked again: the selection moved on when the owner resolved it
	await state_set( 'state.Filter = "all"; state.Selected = ' + JSON.stringify( thread.Id ) + ';' );
	// (every reply has the mark's element; the objection's alone is shown)
	await page.WaitFor( shown( '.thread.selected .objection-mark:not(.ng-hide)' ), 20000 );
	ASSERT.equal( ( await thread_now() ).Status, 'contested' );
	await page.WaitFor( 'document.querySelector( ".thread.selected .resolve-button" ).disabled === true' );
	// an answer typed: Resolve takes it as the outcome
	await state_set( 'state.Drafts[ state.Selected ] = "Yes: a hidden tab must not count.";' );
	await page.WaitFor( 'document.querySelector( ".thread.selected .resolve-button" ).disabled === false' );
	await page.Click( '.thread.selected .resolve-button' );
	let now = null;
	for ( let attempt = 0; attempt < 50 && !( now && now.Status === 'resolved' ); attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 100 ); } );
		now = await thread_now();
	}
	ASSERT.equal( now.Status, 'resolved' );
	ASSERT.equal( now.Replies[ now.Replies.length - 1 ].Text, 'Yes: a hidden tab must not count.' );
	ASSERT.deepEqual( page.Errors, [] );
} );


TEST( 'a project\'s switches are in its settings, saved as they are changed', async function ()
{
	let row = '.project[data-project="' + home + '"] .project-head .row-menu';
	await page.WaitFor( count_of( row ) + ' === 1', 20000 );
	await page.Evaluate( 'document.querySelector( ' + JSON.stringify( row ) + ' ).click(); true' );
	let entry = '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim().startsWith( "Project settings" ); } )';
	await page.WaitFor( '!!' + entry );
	await page.Evaluate( entry + '.click(); true' );
	await page.WaitFor( count_of( '#project-interaction .interaction-field' ) + ' === 3', 20000 );
	ASSERT.equal( await page.Evaluate( 'document.getElementById( "interaction-Departures" ).checked' ), true );
	// the stylesheet is linked: a switch and its line sit in one row
	ASSERT.equal( await page.Evaluate( 'getComputedStyle( document.querySelector( ".interaction-switch" ) ).display' ), 'flex' );
	await page.Click( '#interaction-Departures' );
	let kept = null;
	for ( let attempt = 0; attempt < 50 && kept !== false; attempt++ )
	{
		await new Promise( function ( resolve ) { setTimeout( resolve, 100 ); } );
		kept = ( await api( 'GET', '/api/interaction?Project=' + home ) ).Interaction.Departures;
	}
	ASSERT.equal( kept, false );
	ASSERT.match( ( await api( 'GET', '/api/interaction?Project=' + home ) ).Text, /Departure threads are off/ );
	ASSERT.equal( await page.Evaluate( 'document.getElementById( "interaction-Departures" ).checked' ), false );
	await page.Click( '#project-settings-close' );
	ASSERT.deepEqual( page.Errors, [] );
} );
