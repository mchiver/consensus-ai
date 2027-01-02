'use strict';

// The parameters of interaction (plan Parameters of Interaction, Step 1): the component on its own, then through the
// API of a server started on port 0 over a temporary folder.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const INTERACTION = require( '../src/model/Interaction.js' );
const SERVER = require( '../src/Server.js' );


function temporary_folder()
{
	return FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-interaction-' ) );
}


async function call( server, method, path, body )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


//---------------------------------------------------------------------

TEST( 'the switches: a missing one is its default, a wrong one is a problem, null puts one back, and each tells the agent one paragraph', function ()
{
	ASSERT.deepEqual( INTERACTION.Filled( null ), { Departures: true, Structure: true, Changes: true } );
	ASSERT.deepEqual( INTERACTION.Filled( { Structure: false } ), { Departures: true, Structure: false, Changes: true } );
	ASSERT.deepEqual( INTERACTION.Clean( { Structure: false, Changes: 'yes', Mood: true } ), { Interaction: { Structure: false }, Problems: [ 'Changes must be true or false', 'Interaction has no switch Mood' ] } );
	ASSERT.deepEqual( INTERACTION.Merge( { Structure: false, Changes: false }, { Structure: null, Departures: false } ), { Interaction: { Changes: false, Departures: false }, Problems: [] } );
	let all_on = INTERACTION.Lines( {} ).split( '\n\n' );
	ASSERT.equal( all_on.length, 3 );
	ASSERT.match( all_on[ 0 ], /^Departure threads are on\./ );
	ASSERT.match( all_on[ 1 ], /^The Structure report is on\./ );
	ASSERT.match( all_on[ 2 ], /^The change log is on\./ );
	let some_off = INTERACTION.Lines( { Departures: false, Changes: false } ).split( '\n\n' );
	ASSERT.match( some_off[ 0 ], /^Departure threads are off\./ );
	ASSERT.match( some_off[ 2 ], /^The change log is off\./ );
} );


TEST( 'the Personality: Partner and Disagreement and haste by default, four positions of Pushback, a wrong value is a problem, and each choice tells the agent one paragraph', function ()
{
	ASSERT.deepEqual( INTERACTION.FilledPersonality( undefined ), { Discretion: 'partner', Pushback: 'haste' } );
	ASSERT.deepEqual( INTERACTION.FilledPersonality( { Pushback: 'debate' } ), { Discretion: 'partner', Pushback: 'debate' } );
	ASSERT.deepEqual( INTERACTION.CleanPersonality( { Discretion: 'boss', Pushback: 'none', Mood: 'fine' } ), { Personality: { Pushback: 'none' }, Problems: [ 'Discretion must be one of assistant, partner, autonomous', 'a Personality has no Mood' ] } );
	ASSERT.deepEqual( INTERACTION.MergePersonality( { Discretion: 'assistant', Pushback: 'none' }, { Pushback: null, Discretion: 'autonomous' } ), { Personality: { Discretion: 'autonomous' }, Problems: [] } );
	let lines = INTERACTION.PersonalityLines( { Discretion: 'assistant', Pushback: 'debate' } ).split( '\n\n' );
	ASSERT.equal( lines.length, 2 );
	ASSERT.match( lines[ 0 ], /^Discretion is Assistant\./ );
	ASSERT.match( lines[ 1 ], /^Pushback is Debate\./ );
	ASSERT.match( lines[ 1 ], /no limit of one objection/ );
	ASSERT.match( INTERACTION.PersonalityLines( { Pushback: 'none' } ), /Do not object\./ );
	ASSERT.match( INTERACTION.PersonalityLines( {} ), /do not object twice on one thread/ );
} );


TEST( 'the Shape, for a form: three switches and two choices, with labels, help and defaults, and no instruction text', function ()
{
	let shape = INTERACTION.Shape();
	ASSERT.deepEqual( shape.Switches.map( function ( item ) { return item.Name; } ), [ 'Departures', 'Structure', 'Changes' ] );
	ASSERT.deepEqual( shape.Choices.map( function ( choice ) { return [ choice.Name, choice.Default, choice.Positions.map( function ( position ) { return position.Value; } ) ]; } ), [ [ 'Discretion', 'partner', [ 'assistant', 'partner', 'autonomous' ] ], [ 'Pushback', 'haste', [ 'none', 'disagreement', 'haste', 'debate' ] ] ] );
	ASSERT.equal( JSON.stringify( shape ).includes( '"Line"' ), false );
	ASSERT.equal( JSON.stringify( shape ).includes( '"On"' ), false );
	ASSERT.ok( shape.Switches.every( function ( item ) { return item.Label && item.Help && item.Default === true; } ) );
} );


//---------------------------------------------------------------------

TEST( 'a project\'s switches through the API: read with their text, changed into the project\'s own file, a wrong one refused; on a server of several projects the Project is named', async function ()
{
	let server = await SERVER.Start( { Data: temporary_folder(), Port: 0 } );
	try
	{
		let project = ( await server.Store.ListProjects() )[ 0 ];
		let unnamed = await call( server, 'GET', '/api/interaction' );
		ASSERT.deepEqual( [ unnamed.Status, unnamed.Body.Error ], [ 400, 'a Project is needed' ] );
		let first = await call( server, 'GET', '/api/interaction?Project=' + project.Id );
		ASSERT.equal( first.Status, 200 );
		ASSERT.deepEqual( [ first.Body.Project, first.Body.Interaction ], [ project.Id, { Departures: true, Structure: true, Changes: true } ] );
		ASSERT.match( first.Body.Text, /^Departure threads are on\./ );
		ASSERT.equal( first.Body.Shape.Switches.length, 3 );
		let changed = await call( server, 'PUT', '/api/interaction', { Project: project.Id, Interaction: { Structure: false } } );
		ASSERT.deepEqual( [ changed.Status, changed.Body.Interaction ], [ 200, { Departures: true, Structure: false, Changes: true } ] );
		ASSERT.match( changed.Body.Text, /The Structure report is off\./ );
		let file = JSON.parse( FS.readFileSync( PATH.join( project.Path, '.consensus', 'project.json' ), 'utf8' ) );
		ASSERT.deepEqual( file.Interaction, { Structure: false } );
		let wrong = await call( server, 'PUT', '/api/interaction', { Project: project.Id, Interaction: { Structure: 'no', Mood: true } } );
		ASSERT.deepEqual( [ wrong.Status, wrong.Body.Error ], [ 400, 'Structure must be true or false; Interaction has no switch Mood' ] );
		ASSERT.equal( ( await call( server, 'PUT', '/api/interaction', { Project: project.Id, Interaction: 'off' } ) ).Status, 400 );
		ASSERT.equal( ( await call( server, 'GET', '/api/interaction?Project=prj-none' ) ).Status, 404 );
		let back = await call( server, 'PUT', '/api/interaction', { Project: project.Id, Interaction: { Structure: null } } );
		ASSERT.deepEqual( back.Body.Interaction, { Departures: true, Structure: true, Changes: true } );
		file = JSON.parse( FS.readFileSync( PATH.join( project.Path, '.consensus', 'project.json' ), 'utf8' ) );
		ASSERT.equal( 'Interaction' in file, false );
	}
	finally
	{
		await server.Close();
	}
} );


TEST( 'a server over one project folder answers its switches with no Project named', async function ()
{
	let folder = PATH.join( temporary_folder(), 'one' );
	FS.mkdirSync( folder );
	let server = await SERVER.Start( { Config: temporary_folder(), Port: 0, Project: folder } );
	try
	{
		let read = await call( server, 'GET', '/api/interaction' );
		ASSERT.equal( read.Status, 200 );
		let changed = await call( server, 'PUT', '/api/interaction', { Interaction: { Changes: false } } );
		ASSERT.deepEqual( [ changed.Status, changed.Body.Project, changed.Body.Interaction.Changes ], [ 200, read.Body.Project, false ] );
		let file = JSON.parse( FS.readFileSync( PATH.join( folder, '.consensus', 'project.json' ), 'utf8' ) );
		ASSERT.deepEqual( file.Interaction, { Changes: false } );
	}
	finally
	{
		await server.Close();
	}
} );


TEST( 'a plan\'s Personality through the API: the defaults when read, changed at any time with no revision, kept with the plan, a wrong value refused, a document has none, and a Subplan starts with its parent\'s', async function ()
{
	let server = await SERVER.Start( { Data: temporary_folder(), Port: 0 } );
	try
	{
		let project = ( await server.Store.ListProjects() )[ 0 ];
		let plan = ( await call( server, 'POST', '/api/plans', { Title: 'Above', Text: 'Some text.', Project: project.Id } ) ).Body.Plan;
		let read = await call( server, 'GET', '/api/plans/' + plan.Id );
		ASSERT.deepEqual( read.Body.Personality, { Discretion: 'partner', Pushback: 'haste' } );
		ASSERT.match( read.Body.PersonalityText, /^Discretion is Partner\./ );
		ASSERT.equal( 'Personality' in read.Body.Plan, false );

		let changed = await call( server, 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Pushback: 'debate' } } );
		ASSERT.deepEqual( [ changed.Status, changed.Body.Personality, changed.Body.Plan.Revision ], [ 200, { Discretion: 'partner', Pushback: 'debate' }, 1 ] );
		ASSERT.match( changed.Body.PersonalityText, /Pushback is Debate\./ );
		read = await call( server, 'GET', '/api/plans/' + plan.Id );
		ASSERT.deepEqual( [ read.Body.Personality, read.Body.Plan.Personality ], [ { Discretion: 'partner', Pushback: 'debate' }, { Pushback: 'debate' } ] );

		let wrong = await call( server, 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Pushback: 'always' } } );
		ASSERT.deepEqual( [ wrong.Status, wrong.Body.Error ], [ 400, 'Pushback must be one of none, disagreement, haste, debate' ] );
		ASSERT.equal( ( await call( server, 'PUT', '/api/plans/' + plan.Id + '/personality', {} ) ).Status, 400 );
		ASSERT.equal( ( await call( server, 'PUT', '/api/plans/pln-none/personality', { Personality: { Pushback: 'none' } } ) ).Status, 404 );

		// a Subplan starts with the Personality of the plan it is under; a plan beside it starts at the defaults
		let under = ( await call( server, 'POST', '/api/plans', { Title: 'Under', Text: '', Project: project.Id, Parent: plan.Id } ) ).Body.Plan;
		ASSERT.deepEqual( ( await call( server, 'GET', '/api/plans/' + under.Id ) ).Body.Personality, { Discretion: 'partner', Pushback: 'debate' } );
		let beside = ( await call( server, 'POST', '/api/plans', { Title: 'Beside', Text: '', Project: project.Id } ) ).Body.Plan;
		ASSERT.deepEqual( ( await call( server, 'GET', '/api/plans/' + beside.Id ) ).Body.Personality, { Discretion: 'partner', Pushback: 'haste' } );

		// null puts a choice back to its default, and nothing is then kept with the plan
		let back = await call( server, 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Pushback: null } } );
		ASSERT.deepEqual( [ back.Body.Personality, 'Personality' in back.Body.Plan ], [ { Discretion: 'partner', Pushback: 'haste' }, false ] );

		// a document has none
		let document = ( await call( server, 'POST', '/api/plans', { Title: 'Notes', Text: '', Project: project.Id, Kind: 'document' } ) ).Body.Plan;
		ASSERT.equal( 'Personality' in ( await call( server, 'GET', '/api/plans/' + document.Id ) ).Body, false );
		let refused = await call( server, 'PUT', '/api/plans/' + document.Id + '/personality', { Personality: { Pushback: 'none' } } );
		ASSERT.deepEqual( [ refused.Status, refused.Body.Error ], [ 409, 'a Document has no Personality' ] );
	}
	finally
	{
		await server.Close();
	}
} );


//---------------------------------------------------------------------
// Step 2: how an agent is told.

const PACKAGE = require( '../src/Package.js' );
const TASKS = require( '../src/model/Tasks.js' );


TEST( 'the switches are told with the project in every edition: GET /api/projects answers them filled, with their text', async function ()
{
	let server = await SERVER.Start( { Data: temporary_folder(), Port: 0 } );
	try
	{
		let project = ( await server.Store.ListProjects() )[ 0 ];
		await call( server, 'PUT', '/api/interaction', { Project: project.Id, Interaction: { Departures: false } } );
		let listed = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
		ASSERT.deepEqual( listed.Interaction, { Departures: false, Structure: true, Changes: true } );
		ASSERT.match( listed.InteractionText, /^Departure threads are off\./ );
		ASSERT.match( listed.InteractionText, /The change log is on\./ );
		// a server of several projects has no This project section: its instructions belong to no project
		let page = await ( await fetch( server.Url + '/instructions' ) ).text();
		ASSERT.equal( page.includes( '# This project' ), false );
	}
	finally
	{
		await server.Close();
	}
} );


TEST( 'a one-project server\'s instructions carry This project after This server and before the guide, and follow a switch as it is changed', async function ()
{
	let folder = PATH.join( temporary_folder(), 'told' );
	FS.mkdirSync( folder );
	let server = await SERVER.Start( { Config: temporary_folder(), Port: 0, Project: folder } );
	try
	{
		let page = await ( await fetch( server.Url + '/instructions' ) ).text();
		let server_at = page.indexOf( '# This server' );
		let project_at = page.indexOf( '# This project' );
		let guide_at = page.indexOf( '# Build with Consensus' );
		ASSERT.ok( server_at === 0 && project_at > server_at && guide_at > project_at, 'the three parts in order' );
		ASSERT.match( page, /How told is worked in, as its user set it in the project's Settings\./ );
		ASSERT.match( page, /The Structure report is on\./ );
		await call( server, 'PUT', '/api/interaction', { Interaction: { Structure: false } } );
		page = await ( await fetch( server.Url + '/instructions' ) ).text();
		ASSERT.match( page, /The Structure report is off\./ );
		// the same through the operation an MCP client reads
		let operation = await ( await fetch( server.Url + '/api/instructions' ) ).text();
		ASSERT.match( operation, /# This project\n\nHow told is worked in/ );
		ASSERT.match( operation, /The Structure report is off\./ );
	}
	finally
	{
		await server.Close();
	}
} );


TEST( 'a run\'s package carries This project, the switches and the plan\'s Personality as text, after the tool instructions', function ()
{
	let request = {
		Task: TASKS.DefaultOf( 'answer' ),
		Llm: { Name: 'echo', Unchecked: { Documents: [], Threads: [] } },
		Server: { Name: 'Test' },
		Project: { Id: 'prj-1', Name: 'Recipes' },
		Plan: { Id: 'pln-1', Title: 'Soup', State: 'Draft' },
		Owner: { Name: 'user', Display: 'User', Role: 'owner' },
		Service: 'echo',
		Instructions: 'Use your tools.',
		Interaction: INTERACTION.Lines( { Changes: false } ) + '\n\n' + INTERACTION.PersonalityLines( { Pushback: 'none' } ),
		Documents: [],
		Threads: [],
	};
	let text = PACKAGE.Build( request );
	ASSERT.ok( text.indexOf( '## This project' ) > text.indexOf( '## Tool instructions' ) );
	ASSERT.match( text, /The change log is off\./ );
	ASSERT.match( text, /Discretion is Partner\./ );
	ASSERT.match( text, /Pushback is None\./ );
	ASSERT.equal( PACKAGE.Build( Object.assign( {}, request, { Interaction: null } ) ).includes( '## This project' ), false );
} );


//---------------------------------------------------------------------
// Step 4: the agent's say, through the API. The agent is a service acting for the owner, named by the header.

async function agent( server, method, path, body )
{
	let response = await fetch( server.Url + path, { method: method, headers: { Connection: 'close', 'Content-Type': 'application/json', 'X-Consensus-Service': 'agent' }, body: JSON.stringify( body || {} ) } );
	return { Status: response.status, Body: await response.json() };
}


// A thread the agent opened with a recommendation, on a new plan with the Pushback given; resolved by the owner when asked.
async function asked( server, pushback, resolved )
{
	let project = ( await server.Store.ListProjects() )[ 0 ];
	let plan = ( await call( server, 'POST', '/api/plans', { Title: 'Asked ' + pushback, Text: 'Some text.', Project: project.Id } ) ).Body.Plan;
	await call( server, 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Pushback: pushback } } );
	let thread = ( await agent( server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Recommendation: (a).' } ) ).Body.Thread;
	let path = '/api/plans/' + plan.Id + '/threads/' + thread.Id;
	if ( resolved )
	{
		ASSERT.equal( ( await call( server, 'POST', path + '/resolve' ) ).Status, 200 );
	}
	return { Plan: plan.Id, Path: path };
}


TEST( 'an objection through the API: made to a resolved thread, it reopens it marked; a resolve with no reply is then refused, a reply and resolve answers it, and a second objection is refused unless the plan is in Debate', async function ()
{
	let server = await SERVER.Start( { Data: temporary_folder(), Port: 0 } );
	try
	{
		let one = await asked( server, 'haste', true );
		let objected = await agent( server, 'POST', one.Path + '/replies', { Text: 'I hold this to be a mistake: the clock stops when the tab is hidden.', Objection: true } );
		ASSERT.deepEqual( [ objected.Status, objected.Body.Thread.Status, objected.Body.Reopened ], [ 201, 'contested', true ] );
		ASSERT.equal( objected.Body.Thread.Replies[ 1 ].Objection, true );
		let bare = await call( server, 'POST', one.Path + '/resolve' );
		ASSERT.deepEqual( [ bare.Status, bare.Body.Error ], [ 409, 'the last reply is an objection: answer it with a reply, or with No preference' ] );
		let answered = await call( server, 'POST', one.Path + '/replies', { Text: 'It stands: the tab is never hidden in the kiosk.', Resolve: true } );
		ASSERT.deepEqual( [ answered.Status, answered.Body.Thread.Status ], [ 201, 'resolved' ] );
		let second = await agent( server, 'POST', one.Path + '/replies', { Text: 'Still a mistake.', Objection: true } );
		ASSERT.deepEqual( [ second.Status, second.Body.Error ], [ 409, 'one objection to a thread: this plan\'s Pushback is not Debate' ] );
		// the Personality is changed in the middle of things: in Debate the next round is allowed
		await call( server, 'PUT', '/api/plans/' + one.Plan + '/personality', { Personality: { Pushback: 'debate' } } );
		ASSERT.equal( ( await agent( server, 'POST', one.Path + '/replies', { Text: 'The kiosk is one of three places it runs.', Objection: true } ) ).Status, 201 );
		// the report shows the mark
		let report = await ( await fetch( server.Url + '/api/plans/' + one.Plan + '/report.md' ) ).text();
		ASSERT.match( report, /\(objection\):/ );

		// not to a contested thread; not where the Pushback is None; never together with Resolve
		let open = await asked( server, 'haste', false );
		let early = await agent( server, 'POST', open.Path + '/replies', { Text: 'Too soon.', Objection: true } );
		ASSERT.deepEqual( [ early.Status, early.Body.Error ], [ 409, 'an objection is made to a resolved thread, in place of applying it' ] );
		let none = await asked( server, 'none', true );
		let silenced = await agent( server, 'POST', none.Path + '/replies', { Text: 'I disagree.', Objection: true } );
		ASSERT.equal( silenced.Status, 409 );
		ASSERT.match( silenced.Body.Error, /Pushback is None/ );
		ASSERT.equal( ( await call( server, 'GET', '/api/plans/' + none.Plan ) ).Body.Threads[ 0 ].Status, 'resolved' );
		let both = await agent( server, 'POST', none.Path + '/replies', { Text: 'Both.', Objection: true, Resolve: true } );
		ASSERT.deepEqual( [ both.Status, both.Body.Error ], [ 400, 'a reply is an objection or resolves the thread, never both' ] );
	}
	finally
	{
		await server.Close();
	}
} );


TEST( 'No preference through the API: it resolves on the agent\'s last word and is kept with the resolve; it may be objected to once, and pressed again after the objection it stands, in Debate too', async function ()
{
	let server = await SERVER.Start( { Data: temporary_folder(), Port: 0 } );
	try
	{
		let one = await asked( server, 'debate', false );
		let pressed = await call( server, 'POST', one.Path + '/resolve', { NoPreference: true } );
		ASSERT.deepEqual( [ pressed.Status, pressed.Body.Thread.Status, pressed.Body.Thread.Resolved.NoPreference ], [ 200, 'resolved', true ] );
		ASSERT.equal( ( await agent( server, 'POST', one.Path + '/replies', { Text: 'This one is large: are you sure?', Objection: true } ) ).Status, 201 );
		let again = await call( server, 'POST', one.Path + '/resolve', { NoPreference: true } );
		ASSERT.deepEqual( [ again.Status, again.Body.Thread.Resolved.NoPreference ], [ 200, true ] );
		let stands = await agent( server, 'POST', one.Path + '/replies', { Text: 'Once more.', Objection: true } );
		ASSERT.deepEqual( [ stands.Status, stands.Body.Error ], [ 409, 'No preference after an objection stands: apply your recommendation' ] );
		let report = await ( await fetch( server.Url + '/api/plans/' + one.Plan + '/report.md' ) ).text();
		ASSERT.match( report, /\(no preference\)/ );
		// the agent applies it as any resolved thread
		let applied = await agent( server, 'POST', one.Path + '/apply', { Outcome: 'No preference: the recommendation went in.', Revision: 1 } );
		ASSERT.equal( applied.Status, 200 );

		// on the owner's own last word there is no recommendation to take
		let project = ( await server.Store.ListProjects() )[ 0 ];
		let plan = ( await call( server, 'POST', '/api/plans', { Title: 'Own word', Text: 'Some text.', Project: project.Id } ) ).Body.Plan;
		let thread = ( await call( server, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'A note of my own.' } ) ).Body.Thread;
		let own = await call( server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve', { NoPreference: true } );
		ASSERT.deepEqual( [ own.Status, own.Body.Error ], [ 409, 'No preference answers someone else\'s recommendation: the last word here is yours' ] );
	}
	finally
	{
		await server.Close();
	}
} );
