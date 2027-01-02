#!/usr/bin/env node
'use strict';

// docs - the website in docs/ (the plan "Documentation"): the landing page, the user guide and the screenshots,
// published as it is to the S3 bucket.
//   node bin/docs.js build         renders guide/*.md into template.html, copies Bootstrap, checks every link and image
//   node bin/docs.js screenshots   makes every picture of docs/images/ from a seeded server, the Client and the Desktop
//   node bin/docs.js publish       build, then `aws s3 sync docs/ s3://consensus-ai.mchiver.com --delete`
// Build( { Folder } ) and Screenshots( { Folder } ) are exported for the test, which runs them over a copy of docs/.

const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const CHILD_PROCESS = require( 'child_process' );
const MARKED = require( 'marked' );
const OPERATIONS = require( '../src/Operations.js' );
const LICENSE = require( '../src/License.js' );

const DOCS_FOLDER = PATH.join( __dirname, '..', 'docs' );
const BOOTSTRAP_CSS = PATH.join( __dirname, '..', 'node_modules', 'bootstrap', 'dist', 'css', 'bootstrap.min.css' );
const BUCKET = 's3://consensus-ai.mchiver.com';

// A link the check leaves alone: another site, mail, data, a fragment of the same page.
const EXTERNAL = /^(https?:|mailto:|data:|javascript:|#)/i;

// The screenshots: the window, the service the seeding posts as on the seeded server (plan User Management, Step 2:
// an LLM acts for the owner, with a byline), the demo project's export, and the applications' DevTools port.
const WIDTH = 1440;
const HEIGHT = 900;
const THEMES = [ 'light', 'dark' ];
const LLM_SERVICE = 'Claude-CLI';
const DEMO_FILE = 'recipe-box.json';
const DESKTOP_PORT = 9333;
// The server's data folder and the applications' config folders while the pictures are made: a git-ignored folder in the
// checkout, so the paths the pictures show are the project's, not the machine's temporary folder; removed after.
const DEMO_ROOT = PATH.join( __dirname, '..', '~docs-demo' );
const SIDEBAR_WIDTH = '340px';
const THREADS_WIDTH = '480px';


//---------------------------------------------------------------------
// Markdown: headings get an id so the navigation and other pages can link to them, and an image whose dark
// variant exists beside it (`name.png` and `name-dark.png`) becomes a figure that shows one per theme.

function slug( Text )
{
	return String( Text ).toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-|-$/g, '' );
}


function make_renderer( PageFolder )
{
	return {
		heading: function ( Token )
		{
			let text = this.parser.parseInline( Token.tokens );
			return '<h' + Token.depth + ' id="' + slug( Token.text ) + '">' + text + '</h' + Token.depth + '>\n';
		},
		// A paragraph that is only an image is the image: a figure does not belong in a paragraph.
		paragraph: function ( Token )
		{
			if ( Token.tokens.length === 1 && Token.tokens[ 0 ].type === 'image' )
			{
				return this.parser.parseInline( Token.tokens ) + '\n';
			}
			return '<p>' + this.parser.parseInline( Token.tokens ) + '</p>\n';
		},
		image: function ( Token )
		{
			let alt = escape_html( Token.text || '' );
			let dark = Token.href.replace( /\.(png|jpg|svg)$/i, '-dark.$1' );
			if ( dark === Token.href || !FS.existsSync( PATH.resolve( PageFolder, dark ) ) )
			{
				return '<img src="' + Token.href + '" alt="' + alt + '">';
			}
			let caption = Token.text ? '<figcaption>' + alt + '</figcaption>' : '';
			return '<figure class="shot">'
				+ '<img class="light-only" src="' + Token.href + '" alt="' + alt + '">'
				+ '<img class="dark-only" src="' + dark + '" alt="' + alt + '">'
				+ caption + '</figure>';
		},
	};
}


function escape_html( Text )
{
	return String( Text ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( /"/g, '&quot;' );
}


function fill( Template, Values )
{
	let html = Template;
	Object.keys( Values ).forEach( function ( Name )
	{
		html = html.split( '{{ ' + Name + ' }}' ).join( Values[ Name ] );
	} );
	return html;
}


//---------------------------------------------------------------------
// Every .html file under the folder (the template excepted: its paths are the guide's), with every relative href
// and src checked against the files.

function html_files( Folder )
{
	let files = [];
	FS.readdirSync( Folder, { withFileTypes: true } ).forEach( function ( Entry )
	{
		let path = PATH.join( Folder, Entry.name );
		if ( Entry.isDirectory() )
		{
			files = files.concat( html_files( path ) );
		}
		else if ( Entry.name.endsWith( '.html' ) && Entry.name !== 'template.html' )
		{
			files.push( path );
		}
	} );
	return files;
}


function check_links( Folder )
{
	let problems = [];
	html_files( Folder ).forEach( function ( File )
	{
		let html = FS.readFileSync( File, 'utf8' );
		let pattern = /\b(href|src)="([^"]*)"/g;
		let match = pattern.exec( html );
		while ( match )
		{
			let target = match[ 2 ];
			if ( target && !EXTERNAL.test( target ) )
			{
				let clean = target.split( '#' )[ 0 ].split( '?' )[ 0 ];
				let resolved = clean.startsWith( '/' ) ? PATH.join( Folder, clean ) : PATH.resolve( PATH.dirname( File ), clean );
				if ( clean && !FS.existsSync( resolved ) )
				{
					problems.push( PATH.relative( Folder, File ) + ': ' + target + ' is not there' );
				}
			}
			match = pattern.exec( html );
		}
	} );
	return problems;
}


//---------------------------------------------------------------------
// Build: the guide's pages into the template, Bootstrap beside the stylesheet, and the check.
// Returns { Pages: [ file ], Problems: [ text ] }.

// The operations (plan MCP Server, Step 3): the list between the markers of a page is rendered from the definition
// (one line per operation: its name, its route, what it does, its arguments), so the reference and the MCP tools are
// one text; the markdown is written back with it, so the published .md says the same as the page.
const OPERATIONS_START = '<!-- operations -->';
const OPERATIONS_END = '<!-- /operations -->';

function operations_markdown()
{
	let lines = [];
	for ( let operation of OPERATIONS.Definition() )
	{
		let fields = Object.keys( operation.Parameters );
		let arguments_text = '';
		if ( fields.length )
		{
			arguments_text = ' Arguments: ' + fields.map( function ( field )
			{
				let parameter = operation.Parameters[ field ];
				return '`' + field + '` (' + parameter.Type + ( parameter.Required ? ', required' : '' ) + ')' + ( parameter.Description ? ': ' + parameter.Description : '' );
			} ).join( '; ' ) + '.';
		}
		lines.push( '- **`' + operation.Name + '`** `' + operation.Method + ' /api' + operation.Path + '`' + ( operation.Status === 201 ? ' (answers 201)' : '' ) + ' — ' + operation.Description + arguments_text );
	}
	return lines.join( '\n' );
}


function render_operations( Markdown )
{
	let start = Markdown.indexOf( OPERATIONS_START );
	let end = Markdown.indexOf( OPERATIONS_END );
	if ( start < 0 || end < 0 || end < start )
	{
		return Markdown;
	}
	return Markdown.slice( 0, start + OPERATIONS_START.length ) + '\n' + operations_markdown() + '\n' + Markdown.slice( end );
}


function Build( Options )
{
	let folder = ( Options && Options.Folder ) || DOCS_FOLDER;
	let guide = PATH.join( folder, 'guide' );
	let pages = JSON.parse( FS.readFileSync( PATH.join( guide, 'pages.json' ), 'utf8' ) );
	let template = FS.readFileSync( PATH.join( folder, 'template.html' ), 'utf8' );
	let marked = new MARKED.Marked( { renderer: make_renderer( guide ) } );
	let written = [];

	pages.forEach( function ( Page, Index )
	{
		let markdown = FS.readFileSync( PATH.join( guide, Page.File ), 'utf8' );
		let rendered = render_operations( markdown );
		if ( rendered !== markdown )
		{
			FS.writeFileSync( PATH.join( guide, Page.File ), rendered );
			markdown = rendered;
		}
		let html_name = Page.File.replace( /\.md$/, '.html' );
		let navigation = pages.map( function ( Other )
		{
			let other_name = Other.File.replace( /\.md$/, '.html' );
			let active = ( Other === Page ) ? ' active' : '';
			return '<a class="guide-link' + active + '" href="' + other_name + '">' + escape_html( Other.Title ) + '</a>';
		} ).join( '\n\t\t\t\t' );
		let previous = ( Index > 0 ) ? pages[ Index - 1 ] : null;
		let next = ( Index < pages.length - 1 ) ? pages[ Index + 1 ] : null;
		let html = fill( template, {
			Title: escape_html( Page.Title ),
			Content: marked.parse( markdown ),
			Navigation: navigation,
			Previous: previous ? '<a class="guide-previous" href="' + previous.File.replace( /\.md$/, '.html' ) + '">&larr; ' + escape_html( previous.Title ) + '</a>' : '<span></span>',
			Next: next ? '<a class="guide-next" href="' + next.File.replace( /\.md$/, '.html' ) + '">Next: ' + escape_html( next.Title ) + ' &rarr;</a>' : '<a class="guide-next" href="../index.html">Back to the start &rarr;</a>',
		} );
		FS.writeFileSync( PATH.join( guide, html_name ), html );
		written.push( 'guide/' + html_name );
	} );

	FS.mkdirSync( PATH.join( folder, 'css' ), { recursive: true } );
	FS.copyFileSync( BOOTSTRAP_CSS, PATH.join( folder, 'css', 'bootstrap.min.css' ) );

	return { Pages: written, Problems: check_links( folder ) };
}


//---------------------------------------------------------------------
// Publish: build, then the AWS CLI's sync with the machine's default profile. Nothing of AWS is kept here.

function Publish()
{
	let report = Build();
	if ( report.Problems.length )
	{
		throw new Error( 'not published: ' + report.Problems.join( '; ' ) );
	}
	let result = CHILD_PROCESS.spawnSync( 'aws', [ 's3', 'sync', DOCS_FOLDER, BUCKET, '--delete' ], { stdio: 'inherit', shell: true } );
	if ( result.status !== 0 )
	{
		throw new Error( 'aws s3 sync ended with ' + result.status );
	}
	return;
}


//=====================================================================
// Screenshots
//=====================================================================

function wait( Ms )
{
	return new Promise( function ( Resolve ) { setTimeout( Resolve, Ms ); } );
}


// A request to the seeded server, as the owner, or as the owner through the LLM service (the header names it).
async function api( Url, Method, Path, Body, AsLlm )
{
	let headers = {};
	if ( Body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	if ( AsLlm )
	{
		headers[ 'X-Consensus-Service' ] = LLM_SERVICE;
	}
	let response = await fetch( Url + Path, { method: Method, headers: headers, body: ( Body === undefined ) ? undefined : JSON.stringify( Body ) } );
	let json = await response.json();
	if ( !response.ok )
	{
		throw new Error( Method + ' ' + Path + ' answered ' + response.status + ': ' + json.Error );
	}
	return json;
}


//---------------------------------------------------------------------
// The demo project, "Recipe Box": a Readme, a document, a folder of plans, a plan with a contested, a resolved and
// an applied thread and a Subplan, and a finished plan with its build log. Made once through the API and kept as
// an export in docs/demo/, which every run imports.

const README = '# Recipe Box\n\nA small app for the recipes we cook every week: pick the week\'s recipes, and the shopping list writes itself.\n\n'
	+ 'Decided so far: a web page and a phone layout from the same code; recipes are markdown files in a folder; no accounts, one household per install.\n';

const DESIGN_NOTES = '# Design notes\n\nThe phone layout comes first: the list is used in the store, one-handed.\n\nUnits are kept as written in the recipe; adding up happens only when the units agree.\n';

const SHOPPING_LIST = '# Shopping list\n\n'
	+ 'The shopping list is made from the recipes picked for the week: one list per week, grouped by aisle, with each item checked off as it goes into the basket.\n\n'
	+ '## What goes on it\n\n'
	+ '- Every ingredient of every recipe picked for the week, added up across recipes.\n'
	+ '- Pantry staples are left off unless the pantry says they are out.\n'
	+ '- An item added by hand stays on the list until it is checked off.\n\n'
	+ '## On the phone\n\n'
	+ 'The list is one screen. A tap checks an item off; a swipe removes it. Checked items drop to the bottom.\n\n'
	// a table, a link and an image, so the pictures show them rendered in place (plan Markdown Editor)
	+ '## Aisles\n\n'
	+ '| Aisle | What is there |\n'
	+ '| --- | --- |\n'
	+ '| Produce | fruit, vegetables, herbs |\n'
	+ '| Dairy | milk, butter, cheese |\n'
	+ '| Dry goods | flour, rice, pasta |\n\n'
	+ 'The aisles come from the store\'s own map, [published on its site](https://example.com/store/map); until the app knows one, the recipe\'s sections stand in.\n\n'
	+ '![The Consensus mark](/img/mark.svg)\n';

const SHOPPING_LIST_APPLIED = SHOPPING_LIST.replace(
	'- Pantry staples are left off unless the pantry says they are out.',
	'- Pantry staples are on the list too, marked as staples, until the pantry is tracked.' );

const QUANTITIES = '# Quantities\n\nWhen two recipes want the same ingredient, the list shows one line with the quantities added up: 200 g and 300 g make 500 g. '
	+ 'Quantities in different units stay on two lines until the units are settled.\n';

const SEARCH = '# Search\n\n'
	+ 'Search finds a recipe by its title, by an ingredient, or by a word of its method. Results come as you type, best match first.\n\n'
	+ '## Rules\n\n'
	+ '- A title match outranks an ingredient match, which outranks a method match.\n'
	+ '- Search ignores case and accents.\n'
	+ '- An empty search shows every recipe, newest first.\n';

const BUILD_LOG = '**Build log** (Claude Code, Claude Opus 5.5)\n\n'
	+ 'Built `src/Search.js` (the index and the ranking), `public/js/search.js` (the box and the live results) and the search page. '
	+ 'Title, ingredient and method matches are ranked as the plan says; case and accents are folded.\n\n'
	+ 'Checked with `test/Search.test.js`: 14 tests, all passing, including the empty search and an accented ingredient.\n';


async function seed_demo( Url )
{
	let project = ( await api( Url, 'POST', '/api/projects', { Name: 'Recipe Box' } ) ).Project;
	let readme = ( await api( Url, 'GET', '/api/plans/' + project.Context ) ).Plan;
	await api( Url, 'PUT', '/api/plans/' + project.Context + '/text', { Text: README, Revision: readme.Revision } );
	await api( Url, 'POST', '/api/plans', { Title: 'Design notes', Text: DESIGN_NOTES, Kind: 'document', Project: project.Id } );
	let folder = ( await api( Url, 'POST', '/api/projects/' + project.Id + '/folders', { Name: 'Plans' } ) ).Folder;
	let search = ( await api( Url, 'POST', '/api/plans', { Title: 'Search', Text: SEARCH, Project: project.Id, Parent: folder.Id } ) ).Plan;
	let shopping = ( await api( Url, 'POST', '/api/plans', { Title: 'Shopping list', Text: SHOPPING_LIST, Project: project.Id, Parent: folder.Id } ) ).Plan;
	await api( Url, 'POST', '/api/plans', { Title: 'Quantities', Text: QUANTITIES, Project: project.Id, Parent: shopping.Id } );

	// Search: finished, with its build log applied.
	let log = ( await api( Url, 'POST', '/api/plans/' + search.Id + '/threads', { Text: BUILD_LOG, Anchor: null }, true ) ).Thread;
	await api( Url, 'POST', '/api/plans/' + search.Id + '/threads/' + log.Id + '/resolve', {} );
	await api( Url, 'POST', '/api/plans/' + search.Id + '/threads/' + log.Id + '/apply', { Outcome: 'The build was accepted as reported; no text change.' }, true );
	await api( Url, 'PUT', '/api/plans/' + search.Id + '/state', { State: 'Finished' } );

	// Shopping list: an applied thread, a resolved one, and a contested one waiting on the owner.
	let staples = ( await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads', { Text: 'We do not track the pantry yet, so "unless the pantry says they are out" cannot work. Leave staples on the list, but marked.', Anchor: { Text: 'Pantry staples are left off unless the pantry says they are out.' } } ) ).Thread;
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + staples.Id + '/replies', { Text: 'Agreed. The wording I will apply: "Pantry staples are on the list too, marked as staples, until the pantry is tracked."' }, true );
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + staples.Id + '/resolve', {} );
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + staples.Id + '/apply', { Outcome: 'Staples stay on the list, marked, until the pantry is tracked.', Revision: 1, Text: SHOPPING_LIST_APPLIED, Anchor: { Text: 'Pantry staples are on the list too, marked as staples, until the pantry is tracked.' } }, true );

	let swipe = ( await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads', { Text: 'A swipe is too easy to do by accident, in a store, with one hand.', Anchor: { Text: 'a swipe removes it' } } ) ).Thread;
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + swipe.Id + '/replies', { Text: 'Agreed: a swipe asks first. The wording I will apply: "A tap checks an item off; a swipe, confirmed, removes it."' }, true );
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + swipe.Id + '/resolve', {} );

	let aisles = ( await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads', { Text: 'Whose aisles? Every store is laid out differently.', Anchor: { Text: 'grouped by aisle' } } ) ).Thread;
	await api( Url, 'POST', '/api/plans/' + shopping.Id + '/threads/' + aisles.Id + '/replies', { Text: 'The store\'s, once the app knows one. Until then I recommend grouping by the recipe\'s own sections: produce, dairy, meat, dry goods. A store layout would be a plan of its own. Shall I write that in?' }, true );

	let exported = await api( Url, 'GET', '/api/projects/' + project.Id + '/export' );
	return exported;
}


// The demo project on the server: imported from docs/demo/, or seeded and exported there when the file is missing.
// Returns the project's id and the ids of the plans the pictures open.
async function demo_project( Url, Folder, Log )
{
	let file = PATH.join( Folder, 'demo', DEMO_FILE );
	let exported = null;
	if ( FS.existsSync( file ) )
	{
		exported = JSON.parse( FS.readFileSync( file, 'utf8' ) );
		await api( Url, 'POST', '/api/projects/import', { Export: exported } );
	}
	else
	{
		exported = await seed_demo( Url );
		FS.mkdirSync( PATH.dirname( file ), { recursive: true } );
		FS.writeFileSync( file, JSON.stringify( exported, null, '\t' ) );
		Log( 'demo project seeded and exported to ' + PATH.relative( Folder, file ) );
	}
	let projects = ( await api( Url, 'GET', '/api/projects' ) ).Projects;
	let project = projects.find( function ( Candidate ) { return Candidate.Name === 'Recipe Box'; } );
	let plans = {};
	( function walk( Items )
	{
		( Items || [] ).forEach( function ( Node )
		{
			if ( Node.Kind === 'plan' || Node.Kind === 'document' )
			{
				plans[ Node.Title ] = Node.Id;
			}
			walk( Node.Items );
		} );
	} )( project.Items );
	// The seeded connection is the project's (plan LLM Tasks, Step 6), so a plan's heading shows its buttons enabled.
	await api( Url, 'PUT', '/api/projects/' + project.Id, { Llm: DOC_LLM_ID } );
	// Two accounts with a role each, and a token on the owner's page (plan User Management, Step 5: the pictures).
	let maria = ( await api( Url, 'POST', '/api/users', { Type: 'user', Login: 'maria', Display: 'Maria', Email: 'maria@example.com' } ) ).User;
	let sam = ( await api( Url, 'POST', '/api/users', { Type: 'user', Login: 'sam', Display: 'Sam', Email: 'sam@example.com' } ) ).User;
	await api( Url, 'PUT', '/api/projects/' + project.Id + '/roles', { Members: [ maria.Id ], Watchers: [ sam.Id ] } );
	await api( Url, 'PUT', '/api/projects/' + project.Id + '/mount', { Mounted: true } );		// mounted for the accounts (plan Rearchitecturation, Step 5)
	let owner = ( await api( Url, 'GET', '/api/users' ) ).Users.find( function ( One ) { return One.Type === 'owner'; } );
	await api( Url, 'POST', '/api/users/' + owner.Id + '/tokens', { Name: 'laptop-agent' } );
	return { Id: project.Id, Context: project.Context.Id || project.Context, Plans: plans, Owner: owner.Id };
}


//---------------------------------------------------------------------
// One picture: the page at WIDTH x HEIGHT, or the part of it an element fills (Clip), to images/<name>[-dark].png.

async function capture( Page, Folder, Name, Theme, Clip )
{
	let file = PATH.join( Folder, 'images', Name + ( Theme === 'dark' ? '-dark' : '' ) + '.png' );
	let options = { format: 'png' };
	if ( Clip )
	{
		let box = await Page.Evaluate( '( function () { let e = document.querySelector( ' + JSON.stringify( Clip.Selector ) + ' ); if ( !e ) { return null; } let r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; } )()' );
		if ( !box )
		{
			throw new Error( 'nothing matches ' + Clip.Selector + ' for ' + Name );
		}
		options.clip = { x: box.x, y: box.y, width: box.width + ( Clip.Widen || 0 ), height: Math.min( box.height, Clip.Height || box.height ) + ( Clip.Extend || 0 ), scale: 1 };
	}
	let result = await Page.Send( 'Page.captureScreenshot', options );
	FS.writeFileSync( file, Buffer.from( result.data, 'base64' ) );
	return file;
}


// Through the theme module: the picker sits in the title bar's look popover (plan UI Components, Step 5), closed
// while the pictures are made; the popover reads the theme when it opens, so the title-bar picture shows it.
async function set_theme( Page, Theme )
{
	await Page.Evaluate( 'window.ConsensusTheme.SetTheme( ' + JSON.stringify( Theme ) + ' ); true' );
	await wait( 400 );
}


function count_of( Selector )
{
	return 'document.querySelectorAll( ' + JSON.stringify( Selector ) + ' ).length';
}


function visible( Selector )
{
	return '( function () { let e = document.querySelector( ' + JSON.stringify( Selector ) + ' ); return !!e && e.getBoundingClientRect().height > 0; } )()';
}


// The threads pane starts at Waiting on me; the pictures show every thread.
async function show_all_threads( Page )
{
	await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); injector.get( "State" ).Filter = "all"; injector.get( "$rootScope" ).$apply(); return true; } )()' );
	await wait( 200 );
}


// By the hash: a navigation to the same page fires no load event, so the route is set and the State awaited.
async function open_plan( Page, Url, Id )
{
	await Page.Evaluate( 'location.hash = ' + JSON.stringify( '#/p/' + Id ) + '; true' );
	// (the injector is missing while a document is still loading: not yet, rather than an error)
	await Page.WaitFor( '!!angular.element( document.body ).injector() && angular.element( document.body ).injector().get( "State" ).OpenId === ' + JSON.stringify( Id ) + ' && ' + count_of( '.header .title' ) + ' === 1 && ' + count_of( '#editor .cm-editor' ) + ' === 1', 20000 );
	await Page.WaitFor( 'document.querySelector( ".connection" ) && document.querySelector( ".connection" ).classList.contains( "live" )', 20000 );
	await show_all_threads( Page );
	await wait( 400 );
}


//---------------------------------------------------------------------
// The pictures of the page, in the order they are made, for one theme. Each takes the page, the server's Url, the
// demo and the output folder, and makes one picture.

// A thread with an objection (plan Parameters of Interaction, Step 4), added to the Shopping list once, before the
// first picture, so every picture of both themes shows the same plan: the owner asks, the LLM recommends, the owner
// resolves with no reply, and the LLM asks "are you sure" in place of applying. Returns the thread's id.
async function seed_objection( Url, Demo )
{
	let base = '/api/plans/' + Demo.Plans[ 'Shopping list' ] + '/threads';
	let thread = ( await api( Url, 'POST', base, { Text: 'One list per week, or one per shop we go to?', Anchor: { Text: 'one list per week' } } ) ).Thread;
	await api( Url, 'POST', base + '/' + thread.Id + '/replies', { Text: 'One per week. I recommend against a list per shop: it needs the app to know which shop sells what, which nothing else in the plan asks for.' }, true );
	await api( Url, 'POST', base + '/' + thread.Id + '/resolve', {} );
	await api( Url, 'POST', base + '/' + thread.Id + '/replies', { Text: 'Are you sure? This one decides how the list is stored, and it was resolved without a word. Two households in the Readme shop at a market and a supermarket in the same week: with one list they carry both. I would still keep one list, with a filter by shop later; a line from you that the market case can wait would settle it.', Objection: true }, true );
	return thread.Id;
}


const PAGE_PICTURES = [
	{
		Name: 'plan',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			if ( !Demo.Objection )
			{
				Demo.Objection = await seed_objection( Url, Demo );
			}
			await open_plan( Page, Url, Demo.Plans[ 'Shopping list' ] );
			return capture( Page, Folder, 'plan', Theme );
		},
	},
	{
		Name: 'threads',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			return capture( Page, Folder, 'threads', Theme, { Selector: '.threads' } );
		},
	},
	{
		// The objection (plan Parameters of Interaction, Step 4): its thread selected, so the mark, the reply box and a
		// Resolve that waits for an answer are in the picture; the selection is cleared after.
		Name: 'objection',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); injector.get( "State" ).Selected = ' + JSON.stringify( Demo.Objection ) + '; injector.get( "$rootScope" ).$apply(); return true; } )()' );
			await Page.WaitFor( count_of( '.thread.selected .resolve-button' ) + ' === 1', 20000 );
			await Page.Evaluate( 'document.querySelector( ".thread.selected" ).scrollIntoView( { block: "start" } ); true' );
			await wait( 400 );
			let file = await capture( Page, Folder, 'objection', Theme, { Selector: '.thread.selected' } );
			await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); injector.get( "State" ).Selected = null; injector.get( "$rootScope" ).$apply(); document.querySelector( ".thread" ).scrollIntoView( { block: "start" } ); return true; } )()' );
			await wait( 300 );
			return file;
		},
	},
	{
		// A project's switches (plan Parameters of Interaction, Step 3): the Interaction section of its settings.
		Name: 'interaction',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.querySelector( ".project.open .project-head .row-menu" ).click(); true' );
			await Page.WaitFor( visible( '#popup-menu' ) );
			await Page.Evaluate( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim().startsWith( "Project settings" ); } ).click(); true' );
			await Page.WaitFor( count_of( '#project-interaction .interaction-field' ) + ' === 3', 20000 );
			await wait( 300 );
			let file = await capture( Page, Folder, 'interaction', Theme, { Selector: '.project-settings-popup .settings-form' } );
			await Page.Evaluate( 'document.getElementById( "project-settings-close" ).click(); true' );
			await wait( 300 );
			return file;
		},
	},
	{
		Name: 'tree',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			return capture( Page, Folder, 'tree', Theme, { Selector: '.sidebar', Height: 470 } );
		},
	},
	{
		Name: 'menu',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.querySelector( ".project.open .project-head .row-menu" ).click(); true' );
			await Page.WaitFor( visible( '#popup-menu' ) );
			await wait( 200 );
			let file = await capture( Page, Folder, 'menu', Theme, { Selector: '.sidebar', Height: 470 } );
			await Page.Press( 'Escape' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'comment',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			// a selection in the editor (CodeMirror, the default since plan Markdown Editor, Step 5): the last paragraph's words
			await Page.Evaluate( '( function () { let view = window.CodeMirror6.EditorView.findFromDOM( document.querySelector( "#editor .cm-editor" ) ); let words = "Checked items drop to the bottom."; let from = view.state.doc.toString().indexOf( words ); view.dispatch( { selection: { anchor: from, head: from + words.length } } ); view.focus(); return true; } )()' );
			await Page.WaitFor( count_of( '.edit-view .comment-selection.shown' ) + ' === 1', 5000 );
			await Page.Evaluate( 'document.querySelector( ".edit-view .comment-selection" ).click(); true' );
			await Page.WaitFor( 'document.activeElement && document.activeElement.closest( "#compose-text" ) !== null' );
			await Page.Type( 'Should checked items stay where they are instead? Dropping them moves the list under your thumb.' );
			await wait( 300 );
			let file = await capture( Page, Folder, 'comment', Theme );
			await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); injector.get( "State" ).CancelCompose(); injector.get( "$rootScope" ).$apply(); return true; } )()' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'edit',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			// The threads pane is hidden, so the editor has the room; the cursor on the second heading shows its source
			// (the Live Preview, plan Markdown Editor, Step 5).
			await Page.Click( '#threads-toggle' );
			await Page.Evaluate( '( function () { let view = window.CodeMirror6.EditorView.findFromDOM( document.querySelector( "#editor .cm-editor" ) ); let at = view.state.doc.toString().indexOf( "## What goes on it" ) + 3; view.dispatch( { selection: { anchor: at }, effects: window.CodeMirror6.EditorView.scrollIntoView( at, { y: "start" } ) } ); view.focus(); return true; } )()' );
			// scrolled so the heading leads and the table, the link and the image below are in the picture
			await wait( 500 );
			let file = await capture( Page, Folder, 'edit', Theme );
			await Page.Click( '#threads-toggle' );
			await wait( 200 );
			return file;
		},
	},
	{
		// Source mode (plan Markdown Editor, Step 5): the plain markdown, with the gutters.
		Name: 'source',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Click( '#threads-toggle' );
			await Page.Click( '#view-source' );
			await Page.WaitFor( count_of( '#editor .cm-lineNumbers' ) + ' === 1' );
			await wait( 500 );
			let file = await capture( Page, Folder, 'source', Theme );
			await Page.Click( '#view-source' );
			await Page.WaitFor( count_of( '#editor .cm-editor.cm-live' ) + ' === 1' );
			await Page.Click( '#threads-toggle' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'revisions',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Click( '#threads-toggle' );
			await Page.Click( '#view-revisions' );
			await Page.WaitFor( visible( '.revisions' ) );
			await wait( 500 );
			let file = await capture( Page, Folder, 'revisions', Theme );
			// pressed again, the editor comes back
			await Page.Click( '#view-revisions' );
			await Page.WaitFor( visible( '#editor .cm-editor' ) );
			await Page.Click( '#threads-toggle' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'tabs',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await open_plan( Page, Url, Demo.Context );
			await open_plan( Page, Url, Demo.Plans.Search );
			await open_plan( Page, Url, Demo.Plans[ 'Shopping list' ] );
			// one tab with unsaved changes shows its dot (plan Markdown Editor, Step 5); the next picture closes it
			await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); let state = injector.get( "State" ); let id = ' + JSON.stringify( Demo.Plans.Search ) + '; let plan = state.Plans.find( function ( one ) { return one.Id === id; } ); injector.get( "Tabs" ).SetDraft( id, { Text: "A draft.", Base: plan ? plan.Revision : 1 } ); injector.get( "$rootScope" ).$apply(); return true; } )()' );
			await Page.WaitFor( count_of( '.tab .dirty-dot' ) + ' === 1' );
			return capture( Page, Folder, 'tabs', Theme, { Selector: '.tabs-row' } );
		},
	},
	{
		// The prompt before a tab with unsaved changes closes (plan Markdown Editor, Step 5): the dirty tab's ×, then Cancel
		// and the draft forgotten, so the next pictures find the plan as it is.
		Name: 'close-prompt',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.querySelector( ".tab.dirty .close-tab" ).click(); true' );
			await Page.WaitFor( visible( '#close-popup .close-form' ) );
			await wait( 300 );
			let file = await capture( Page, Folder, 'close-prompt', Theme, { Selector: '#close-popup .close-form' } );
			await Page.Evaluate( 'document.getElementById( "close-cancel" ).click(); true' );
			await Page.WaitFor( count_of( '#close-popup .close-form' ) + ' === 0' );
			await Page.Evaluate( '( function () { let injector = angular.element( document.body ).injector(); injector.get( "Tabs" ).SetDraft( ' + JSON.stringify( Demo.Plans.Search ) + ', null ); injector.get( "$rootScope" ).$apply(); return true; } )()' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'build-log',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await open_plan( Page, Url, Demo.Plans.Search );
			return capture( Page, Folder, 'build-log', Theme, { Selector: '.threads', Height: 470 } );
		},
	},
	{
		Name: 'waiting',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'location.hash = "#/waiting"; true' );
			await Page.WaitFor( visible( '.waiting-view' ), 20000 );
			await wait( 500 );
			return capture( Page, Folder, 'waiting', Theme );
		},
	},
	{
		// The instructions page in its popup, LLM Instructions in the project's menu (plan LLM Tasks, Step 5).
		Name: 'instructions',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await open_plan( Page, Url, Demo.Plans[ 'Shopping list' ] );
			await Page.Evaluate( 'document.querySelector( ".project.open .project-head .row-menu" ).click(); true' );
			await Page.WaitFor( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].some( function ( entry ) { return entry.textContent.trim() === "LLM Instructions"; } )' );
			await Page.Evaluate( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim() === "LLM Instructions"; } ).click(); true' );
			await Page.WaitFor( visible( '#instructions-popup' ) + ' && !!document.getElementById( "instructions-text" ) && document.getElementById( "instructions-text" ).value.length > 200', 20000 );
			await wait( 400 );
			let file = await capture( Page, Folder, 'instructions', Theme );
			await Page.Evaluate( 'document.getElementById( "instructions-close" ).click(); true' );
			await wait( 200 );
			return file;
		},
	},
	{
		// A plan's heading with the task buttons, Enhance asking for the instructions (plan LLM Tasks, Step 6).
		Name: 'plan-tasks',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.WaitFor( '!!document.getElementById( "plan-task-enhance" ) && !document.getElementById( "plan-task-enhance" ).disabled', 20000 );
			await Page.Evaluate( 'document.getElementById( "plan-task-enhance" ).click(); true' );
			await Page.WaitFor( visible( '#plan-task-box' ) );
			await Page.Evaluate( '( function () { let box = document.getElementById( "plan-task-box" ); box.value = "Turn this sketch into a plan with one section per screen, and ask about anything the store layout leaves open."; box.dispatchEvent( new Event( "input" ) ); return true; } )()' );
			await wait( 300 );
			let file = await capture( Page, Folder, 'plan-tasks', Theme );
			await Page.Evaluate( 'document.getElementById( "plan-task-cancel" ).click(); true' );
			await Page.WaitFor( count_of( '#plan-task-box' ) + ' === 0' );
			return file;
		},
	},
	{
		// The Explain tab with a question typed (plan LLM Tasks, Step 4); its tab closed after.
		Name: 'explain',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'location.hash = ' + JSON.stringify( '#/x/' + Demo.Id ) + '; true' );
			await Page.WaitFor( visible( '#explain-view' ) + ' && ' + visible( '#explain-empty' ), 20000 );
			await Page.Evaluate( '( function () { let box = document.getElementById( "explain-question" ); box.value = "Why did we leave the pantry staples on the list?"; box.dispatchEvent( new Event( "input" ) ); return true; } )()' );
			await wait( 300 );
			let file = await capture( Page, Folder, 'explain', Theme );
			await Page.Evaluate( '( function () { let box = document.getElementById( "explain-question" ); box.value = ""; box.dispatchEvent( new Event( "input" ) ); let tab = document.querySelector( ' + JSON.stringify( '.tab[data-key="x:' + Demo.Id + '"] .close-tab' ) + ' ); if ( tab ) { tab.click(); } return true; } )()' );
			await wait( 200 );
			return file;
		},
	},
	{
		Name: 'settings',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await open_plan( Page, Url, Demo.Plans[ 'Shopping list' ] );
			await Page.Evaluate( 'document.getElementById( "root-menu" ).click(); true' );
			await Page.WaitFor( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].some( function ( entry ) { return entry.textContent.trim() === "Settings"; } )' );
			await Page.Evaluate( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim() === "Settings"; } ).click(); true' );
			await Page.WaitFor( visible( '#settings-popup' ) );
			await wait( 400 );
			let file = await capture( Page, Folder, 'settings', Theme );
			await Page.Click( '#settings-close' );
			await wait( 200 );
			return file;
		},
	},
	{
		// The Tasks section of the Settings popup (plan LLM Tasks, Step 5): the popup scrolled to it.
		Name: 'tasks',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.getElementById( "root-menu" ).click(); true' );
			await Page.WaitFor( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].some( function ( entry ) { return entry.textContent.trim() === "Settings"; } )' );
			await Page.Evaluate( '[ ...document.querySelectorAll( "#popup-menu .menu-button" ) ].find( function ( entry ) { return entry.textContent.trim() === "Settings"; } ).click(); true' );
			await Page.WaitFor( visible( '#settings-popup' ) + ' && ' + count_of( '.settings-task' ) + ' === 5', 20000 );
			await Page.Evaluate( '[ ...document.querySelectorAll( "#settings-popup .settings-label" ) ].find( function ( label ) { return label.textContent.trim().startsWith( "Tasks" ); } ).scrollIntoView( { block: "start" } ); true' );
			await wait( 400 );
			let file = await capture( Page, Folder, 'tasks', Theme );
			await Page.Click( '#settings-close' );
			await wait( 200 );
			return file;
		},
	},
	{
		// The Users fold and the owner's page with its token (plan User Management, Step 5); the tab closed after.
		Name: 'users',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'location.hash = ' + JSON.stringify( '#/u/' + Demo.Owner ) + '; true' );
			await Page.WaitFor( visible( '#user-view' ) + ' && !!document.getElementById( "user-tokens" ) && document.getElementById( "user-tokens" ).textContent.includes( "laptop-agent" ) && ' + count_of( '#users-list .user-row' ) + ' === 3', 20000 );
			await wait( 400 );
			let file = await capture( Page, Folder, 'users', Theme );
			await Page.Evaluate( '( function () { let tab = document.querySelector( ' + JSON.stringify( '.tab[data-key="u:' + Demo.Owner + '"] .close-tab' ) + ' ); if ( tab ) { tab.click(); } return true; } )()' );
			await wait( 200 );
			return file;
		},
	},
	{
		// A project's Users folder with its role folders open, a Member and a Watcher in them (plan User Management, Step 5).
		Name: 'roles',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await open_plan( Page, Url, Demo.Plans[ 'Shopping list' ] );
			await Page.Evaluate( '( function () { let folder = document.querySelector( ".roles-folder" ); if ( !folder.querySelector( ".folder-body" ) ) { folder.querySelector( ".folder-head" ).click(); } return true; } )()' );
			await Page.WaitFor( count_of( '.roles-folder .role-folder' ) + ' === 4' );
			await Page.Evaluate( '( function () { for ( let role of [ "Members", "Watchers" ] ) { let folder = document.querySelector( ".role-folder[data-role=\\"" + role + "\\"]" ); if ( !folder.querySelector( ".folder-body" ) ) { folder.querySelector( ".folder-head" ).click(); } } return true; } )()' );
			await Page.WaitFor( count_of( '.roles-folder .role-account' ) + ' === 2' );
			await wait( 300 );
			let file = await capture( Page, Folder, 'roles', Theme, { Selector: '.sidebar', Height: 600 } );
			await Page.Evaluate( 'document.querySelector( ".roles-folder .folder-head" ).click(); true' );
			await wait( 200 );
			return file;
		},
	},
	{
		// The Host's page (plan Rearchitecturation, Step 5): the demo project's menu, mounted, with Unmount in it.
		Name: 'host-mount',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.querySelector( ".project[data-project=\\"" + ' + JSON.stringify( Demo.Id ) + ' + "\\"] .project-head .row-menu" ).click(); true' );
			await Page.WaitFor( visible( '#popup-menu' ) + ' && document.getElementById( "popup-menu" ).textContent.includes( "Unmount" )' );
			await wait( 200 );
			let file = await capture( Page, Folder, 'host-mount', Theme, { Selector: '.sidebar', Height: 600 } );
			await Page.Press( 'Escape' );
			await wait( 200 );
			return file;
		},
	},
	{
		// The title bar with its look popover open (plan UI Components, Steps 5 and 6): the bar's own height, and the
		// popover below it.
		Name: 'title-bar',
		Make: async function ( Page, Url, Demo, Folder, Theme )
		{
			await Page.Evaluate( 'document.getElementById( "look-button" ).click(); true' );
			await Page.WaitFor( visible( '#look-popover' ) );
			await wait( 300 );
			let file = await capture( Page, Folder, 'title-bar', Theme, { Selector: 'title-bar', Extend: 150 } );
			await Page.Press( 'Escape' );
			await wait( 200 );
			return file;
		},
	},
];


//---------------------------------------------------------------------
// The applications' pictures (plan Review 2026-10-29, Step 5.1: the editions cut). The Client: its chooser with the
// seeded Server saved, the Server's project opened in the window (the one project's page) and its menu, then on the
// same window the Server's LLM page and a finished run, the connection (plan Run Shapes, Step 3: the Server's, run by it
// in the project's folder) a claude connection to a stand-in service (plan Tool calls only, Step 3:
// test/support/Service.js) that answers like a review. The Desktop: its window with the seeded Server as one of its
// Servers, the sign-in stood in for. Each app starts with its own user-data folder, over the DevTools port.

const DOC_LLM_ID = 'llm-doc-cla-ude';

const REVIEW_ANSWER = [
	'## Review of Shopping list',
	'',
	'I read the plan, its three threads and the project\'s folder.',
	'',
	'- **grouped by aisle**: replied with the recipe-section grouping as the default; a store layout is a plan of its own.',
	'- **a swipe removes it**: resolved by the owner; applied as "a swipe, confirmed, removes it".',
	'- The applied staples thread needs nothing more.',
	'',
	'Nothing else waits on me. Your turn.',
].join( '\n' );


async function wait_for_target( Port, Test, TimeoutMs )
{
	let limit = Date.now() + TimeoutMs;
	while ( Date.now() < limit )
	{
		try
		{
			let targets = await ( await fetch( 'http://127.0.0.1:' + Port + '/json/list' ) ).json();
			let found = targets.find( function ( Target ) { return Target.type === 'page' && Test( Target ); } );
			if ( found )
			{
				return found;
			}
		}
		catch ( error )
		{
			// not listening yet
		}
		await wait( 250 );
	}
	throw new Error( 'the app did not show the expected page within ' + TimeoutMs + ' ms' );
}


// The demo's current user (plan The Server, Step 1): a Personal sign-in in the config folder's user.json.
function demo_user( Config )
{
	LICENSE.Write( Config, { Email: 'demo@example.com', Clerk: 'user_demo', Display: 'Demo', Plan: 'personal', Until: null, Checked: new Date().toISOString() } );
}


async function client_pictures( Url, Demo, Folder, Log )
{
	const CDP = require( '../test/support/Cdp.js' );
	let electron = require( 'electron' );
	let user_data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-docs-client-' ) );
	// The Client's config folder: the seeded Server saved in client.json, the demo project as its last.
	let config = PATH.join( DEMO_ROOT, 'client-config' );
	FS.mkdirSync( config, { recursive: true } );
	let entry = { Name: 'Recipe Box server', Url: Url, Project: Demo.Id, Title: 'Recipe Box' };
	FS.writeFileSync( PATH.join( config, 'client.json' ), JSON.stringify( { Servers: [ entry ], Theme: 'light', Scale: 'normal' }, null, '\t' ) );
	demo_user( config );

	let child = CHILD_PROCESS.spawn( electron, [ 'client', '--remote-debugging-port=' + DESKTOP_PORT, '--user-data-dir=' + user_data, '--config', config ], { cwd: PATH.join( __dirname, '..' ), stdio: 'ignore' } );
	let exited = new Promise( function ( Resolve ) { child.on( 'exit', Resolve ); } );
	let files = [];
	let page = null;
	try
	{
		// With no --connect the app opens on the chooser, pictured first with the saved Server; then the Server's project
		// is opened in the window, and the page pictured.
		let target = await wait_for_target( DESKTOP_PORT, function ( Target ) { return Target.url.includes( 'connect.html' ); }, 60000 );
		await wait( 500 );
		page = await CDP.Attach( target.webSocketDebuggerUrl );
		await page.Send( 'Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false } );
		await page.WaitFor( count_of( '.server-row' ) + ' === 1 && document.body.textContent.indexOf( "{{" ) < 0', 20000 );
		await wait( 500 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, Folder, 'client-connect', theme ) );
			Log( 'client-connect ' + theme );
		}
		await set_theme( page, 'light' );

		// The Server's project opened in this window; the DevTools target is attached again after the navigation.
		await page.Evaluate( 'window.Desktop.ConnectServer( ' + JSON.stringify( entry ) + ' ).then( function ( answer ) { if ( !answer.Ok ) { throw new Error( answer.Error ); } return true; } )' );
		page.Close();
		target = await wait_for_target( DESKTOP_PORT, function ( Target ) { return Target.url.includes( '127.0.0.1' ) && !Target.url.includes( 'connect.html' ); }, 30000 );
		await wait( 1000 );
		page = await CDP.Attach( target.webSocketDebuggerUrl );
		await page.Send( 'Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false } );
		await page.WaitFor( count_of( '.tree-item' ) + ' > 0', 30000 );
		// The same pane widths as the page's pictures (the window's page keeps its own storage), then a reload.
		// The old document is marked, so the wait is for the new one and not for the old one still showing.
		await page.Evaluate( 'window.DocsOldDocument = true; localStorage.setItem( "consensus.--sidebar-width", ' + JSON.stringify( SIDEBAR_WIDTH ) + ' ); localStorage.setItem( "consensus.--threads-width", ' + JSON.stringify( THREADS_WIDTH ) + ' ); location.reload(); true' );
		await wait( 1500 );
		await page.WaitFor( '!window.DocsOldDocument && ' + count_of( '.project.single.open' ) + ' === 1 && document.body.textContent.indexOf( "{{" ) < 0', 30000 );
		await wait( 800 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, Folder, 'client-project', theme ) );
			Log( 'client-project ' + theme );
		}
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			await page.Evaluate( 'document.getElementById( "app-menu" ).click(); true' );
			await page.WaitFor( visible( '#popup-menu' ) );
			await wait( 300 );
			files.push( await capture( page, Folder, 'client-menu', theme, { Selector: 'body', Height: 470 } ) );
			Log( 'client-menu ' + theme );
			await page.Press( 'Escape' );
			await wait( 200 );
		}
		await set_theme( page, 'light' );

		// The demo project open, with its plan last opened, so the LLM page's pickers start on them.
		await open_plan( page, Url, Demo.Plans[ 'Shopping list' ] );
		await page.Evaluate( 'location.hash = "#/llm/' + DOC_LLM_ID + '"; true' );
		await page.WaitFor( '!!document.getElementById( "llm-run-answer" ) && !document.getElementById( "llm-run-answer" ).disabled', 30000 );
		await wait( 800 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, Folder, 'llm-page', theme ) );
			Log( 'llm-page ' + theme );
		}
		await set_theme( page, 'light' );

		// A review with the stand-in, then its popup.
		await page.Evaluate( 'document.getElementById( "llm-run-answer" ).click(); true' );
		// A finished run opens its own popup (a second .run-row, static, inside it); the log's row is clicked if not.
		await page.WaitFor( count_of( '.run-row.done' ) + ' >= 1', 120000 );
		await wait( 500 );
		if ( !( await page.Evaluate( visible( '.run-popup' ) ) ) )
		{
			await page.Evaluate( 'document.querySelector( ".run-row.done" ).click(); true' );
		}
		await page.WaitFor( visible( '.run-popup' ) + ' && document.getElementById( "run-transcript" ) && document.getElementById( "run-transcript" ).textContent.includes( "Review of" )', 20000 );
		await wait( 600 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, Folder, 'llm-run', theme ) );
			Log( 'llm-run ' + theme );
		}
	}
	finally
	{
		if ( page )
		{
			page.Close();
		}
		child.kill();
		await Promise.race( [ exited, wait( 5000 ) ] );
		FS.rmSync( user_data, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 } );
	}
	return files;
}


// A stand-in for the person's sign-in (plan Review 2026-10-29, Step 5.2): ClerkJS stood in for before the page loads, with
// a user at the plan given (null: signed in with no license), so the session's gate on the plan and the reads at start run
// as they would for a real sign-in; its token is null, so no call carries one and nothing goes to the app's SetLicense.
// Answers the script's identifier, for its removal.
function clerk_stand_in( plan )
{
	return 'window.Clerk = { user: { id: "user_stand_in", publicMetadata: { license: ' + JSON.stringify( plan ) + ' }, organizationMemberships: [] }, organization: null,'
		+ ' session: { getToken: function () { return Promise.resolve( null ); } }, load: function () { return Promise.resolve(); }, addListener: function () {},'
		+ ' setActive: function () { return Promise.resolve(); }, signOut: function () { return Promise.resolve(); },'
		+ ' mountSignIn: function () {}, unmountSignIn: function () {}, mountUserButton: function () {}, unmountUserButton: function () {} };';
}


async function stand_in_sign_in( Page, Plan )
{
	let added = await Page.Send( 'Page.addScriptToEvaluateOnNewDocument', { source: clerk_stand_in( Plan ) } );
	await Page.Send( 'Page.reload' );
	await Page.WaitFor( 'typeof angular !== "undefined" && angular.element( document.body ).injector() && angular.element( document.body ).injector().get( "Session" ).Loaded', 30000 );
	return added.identifier;
}

// The Desktop: its window with the seeded Server as one of its Servers. The page signs in through Clerk, which the
// demo has no session for, so the sign-in is stood in for at Personal (stand_in_sign_in, as bin/smoke.js does; plan Review
// 2026-10-29, Step 5.2): the Server is Local and needs no token.
async function desktop_pictures( Url, Folder, Log )
{
	const CDP = require( '../test/support/Cdp.js' );
	const INJECTOR = 'angular.element( document.body ).injector()';
	let electron = require( 'electron' );
	let user_data = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-docs-desktop-' ) );
	let config = PATH.join( DEMO_ROOT, 'desktop-config' );
	FS.mkdirSync( config, { recursive: true } );
	FS.writeFileSync( PATH.join( config, 'desktop.json' ), JSON.stringify( { Servers: [ { Name: 'Recipe Box server', Url: Url } ], Theme: 'light', Scale: 'normal' }, null, '\t' ) );
	let child = CHILD_PROCESS.spawn( electron, [ 'desktop', '--remote-debugging-port=' + DESKTOP_PORT, '--user-data-dir=' + user_data, '--config', config ], { cwd: PATH.join( __dirname, '..' ), stdio: 'ignore' } );
	let exited = new Promise( function ( Resolve ) { child.on( 'exit', Resolve ); } );
	let files = [];
	let page = null;
	try
	{
		let target = await wait_for_target( DESKTOP_PORT, function ( Target ) { return /^http:\/\/127\.0\.0\.1:\d+\/(#.*)?$/.test( Target.url ); }, 60000 );
		await wait( 1000 );
		page = await CDP.Attach( target.webSocketDebuggerUrl );
		await page.Send( 'Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false } );
		await page.WaitFor( 'typeof angular !== "undefined" && ' + INJECTOR + ' && ' + INJECTOR + '.get( "Session" ).Loaded', 30000 );
		await stand_in_sign_in( page, 'personal' );
		await page.WaitFor( INJECTOR + '.get( "Session" ).Admitted() && ' + INJECTOR + '.get( "Roots" ).List.every( function ( root ) { return root.Loaded && root.Me; } ) && ' + count_of( '.tree-item' ) + ' > 0 && document.body.textContent.indexOf( "{{" ) < 0', 30000 );
		await page.Evaluate( 'document.documentElement.style.setProperty( "--sidebar-width", ' + JSON.stringify( SIDEBAR_WIDTH ) + ' ); true' );
		await wait( 800 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, Folder, 'desktop-servers', theme ) );
			Log( 'desktop-servers ' + theme );
		}
	}
	finally
	{
		if ( page )
		{
			page.Close();
		}
		child.kill();
		await Promise.race( [ exited, wait( 5000 ) ] );
		FS.rmSync( user_data, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 } );
	}
	return files;
}


//---------------------------------------------------------------------
// Screenshots( { Folder, Log, Desktop } ): every picture, into Folder/images. A server runs on a temporary data
// folder with the demo project; a headless Chrome or Edge takes the page's pictures in both themes; then the
// Client's and the Desktop's. Returns the files written.

async function Screenshots( Options )
{
	const SERVER = require( '../src/Server.js' );
	const PARTICIPANTS = require( '../src/model/Participants.js' );
	const CDP = require( '../test/support/Cdp.js' );
	const SERVICE = require( '../test/support/Service.js' );
	let folder = ( Options && Options.Folder ) || DOCS_FOLDER;
	let log = ( Options && Options.Log ) || function () {};
	let with_desktop = !( Options && Options.Desktop === false );
	FS.mkdirSync( PATH.join( folder, 'images' ), { recursive: true } );

	FS.rmSync( DEMO_ROOT, { recursive: true, force: true } );
	let data = PATH.join( DEMO_ROOT, 'data' );
	FS.mkdirSync( data, { recursive: true } );
	let settings = PARTICIPANTS.DefaultSettings( 3500 );
	// The LLM connection of the seeded server (plan Run Shapes, Step 3): a claude connection to a stand-in service that
	// answers like a review (plan Tool calls only, Step 3).
	let service = await SERVICE.Start( { Format: 'anthropic', Default: REVIEW_ANSWER } );
	settings.Llms = [ { Id: DOC_LLM_ID, Name: 'claude-sonnet', Kind: 'claude', Url: service.Url, Model: 'claude-sonnet-4-5', Key: 'demo', Timeout: 120 } ];
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( settings, null, '\t' ) );
	// The settings say 3500, as a real one's would; the server itself takes a free port.
	let running = await SERVER.Start( { Data: data, Port: 0 } );
	let browser = null;
	let files = [];
	try
	{
		browser = await CDP.StartBrowser( { Width: WIDTH, Height: HEIGHT } );
		let page = await browser.OpenPage( running.Url + '/' );
		await page.Send( 'Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false } );
		await page.WaitFor( count_of( '.project' ) + ' === 1', 20000 );
		// Wider panes than the defaults, so titles and threads are not cut; the page reads them at load.
		await page.Evaluate( 'localStorage.setItem( "consensus.--sidebar-width", ' + JSON.stringify( SIDEBAR_WIDTH ) + ' ); localStorage.setItem( "consensus.--threads-width", ' + JSON.stringify( THREADS_WIDTH ) + ' ); true' );
		await page.Navigate( running.Url + '/' );
		await page.WaitFor( count_of( '.project' ) + ' === 1', 20000 );
		await wait( 500 );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			files.push( await capture( page, folder, 'first-start', theme ) );
			log( 'first-start ' + theme );
		}

		let demo = await demo_project( running.Url, folder, log );
		for ( let theme of THEMES )
		{
			await set_theme( page, theme );
			for ( let picture of PAGE_PICTURES )
			{
				files.push( await picture.Make( page, running.Url, demo, folder, theme ) );
				log( picture.Name + ' ' + theme );
			}
		}
		if ( with_desktop )
		{
			files = files.concat( await client_pictures( running.Url, demo, folder, log ) );
			files = files.concat( await desktop_pictures( running.Url, folder, log ) );
		}
	}
	finally
	{
		if ( browser )
		{
			await browser.Close();
		}
		await running.Close();
		await service.Close();
		FS.rmSync( DEMO_ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	}
	return files;
}


//---------------------------------------------------------------------
async function main()
{
	let command = process.argv[ 2 ];
	if ( command === 'build' )
	{
		let report = Build();
		console.log( report.Pages.length + ' guide pages rendered' );
		report.Problems.forEach( function ( Problem ) { console.error( 'problem: ' + Problem ); } );
		if ( report.Problems.length )
		{
			process.exit( 1 );
		}
	}
	else if ( command === 'screenshots' )
	{
		let files = await Screenshots( { Log: console.log, Desktop: !process.argv.includes( '--no-desktop' ) } );
		console.log( files.length + ' pictures written to docs/images/' );
	}
	else if ( command === 'publish' )
	{
		Publish();
		console.log( 'published to ' + BUCKET );
	}
	else
	{
		console.log( 'usage: node bin/docs.js build | screenshots [--no-desktop] | publish' );
		process.exit( command ? 1 : 0 );
	}
	return;
}


if ( require.main === module )
{
	main().catch( function ( error )
	{
		console.error( error.stack || error.message );
		process.exit( 1 );
	} );
}


module.exports = {
	DOCS_FOLDER: DOCS_FOLDER,
	BUCKET: BUCKET,
	PAGE_PICTURES: PAGE_PICTURES,
	Build: Build,
	Publish: Publish,
	Screenshots: Screenshots,
	CheckLinks: check_links,
};
