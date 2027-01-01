'use strict';

// The Plan of the model (plan The Model's Objects, Step 2; src/model/Plan.js), by itself: over a store in a
// temporary folder, with no server and no operation. Every member is called through a session, as someone: what it
// does, the object it answers with each of its properties, and what it leaves kept. Every refusal is asked from
// both sides, the one who may and each kind who may not, with its sentence. Writes that arrive together on one
// plan are made one after another.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const WORLD = require( './support/Model.js' );

const made = WORLD.Made;
const cleaned = WORLD.Cleaned;
const refuses = WORLD.Refuses;


// A plan made through the model, in the world's project, as the owner unless someone else is given.
async function added( world, title, options, participant )
{
	let plans = await world.Model.As( participant || world.Owner ).Plans();
	return await plans.Add( title, Object.assign( { Project: world.Project.Id }, options || {} ) );
}


async function plan_of( world, id, participant )
{
	return await world.Model.As( participant || world.Owner ).Plan( id );
}


//---------------------------------------------------------------------

TEST( 'a plan is made, read, renamed, written, appended to, moved through its states and given a Personality, and each act answers the plan as it then is', async function ( t )
{
	let world = await made();
	cleaned( t, world );

	// Made: in the project's first state, in the project's tree.
	let plan = await added( world, '  Release 2.1  ', { Text: '# Release\n\nNotes.\n' } );
	ASSERT.match( plan.Id, /^pln-/ );
	ASSERT.deepEqual(
		[ plan.Kind, plan.Title, plan.State, plan.Revision, plan.Text, plan.Contested, plan.Resolved, plan.Applied, plan.Did ],
		[ 'plan', 'Release 2.1', 'Draft', 1, '# Release\n\nNotes.\n', 0, 0, 0, [ 'created' ] ] );
	ASSERT.deepEqual( [ plan.Project.Id, plan.Project.Name ], [ world.Project.Id, world.Project.Name ] );
	ASSERT.deepEqual( plan.Personality, { Discretion: 'partner', Pushback: 'haste' } );
	ASSERT.ok( plan.Created && plan.Updated );
	let project = await world.Store.ReadProject( world.Project.Id );
	ASSERT.ok( project.Items.some( function ( node ) { return node.Id === plan.Id; } ), 'the plan is in the tree' );

	// Read again, the same.
	let read = await plan_of( world, plan.Id );
	ASSERT.deepEqual( [ read.Id, read.Title, read.State, read.Revision, read.Text, read.Did ], [ plan.Id, 'Release 2.1', 'Draft', 1, '# Release\n\nNotes.\n', [] ] );

	// Renamed; the same title again changes nothing and says so.
	let renamed = await read.SetTitle( 'Release 2.2' );
	ASSERT.deepEqual( [ renamed.Title, renamed.Did ], [ 'Release 2.2', [ 'renamed' ] ] );
	ASSERT.deepEqual( ( await renamed.SetTitle( 'Release 2.2' ) ).Did, [] );
	ASSERT.equal( read.Title, 'Release 2.1', 'what was read stays as read' );

	// Written: a revision more.
	let written = await renamed.SetText( '# Release\n\nNotes, and more.\n', 1 );
	ASSERT.deepEqual( [ written.Revision, written.Text, written.Did ], [ 2, '# Release\n\nNotes, and more.\n', [ 'text' ] ] );
	let appended = await written.AppendLine( '- one line more' );
	ASSERT.deepEqual( [ appended.Revision, appended.Text ], [ 3, '# Release\n\nNotes, and more.\n- one line more\n' ] );
	ASSERT.equal( ( await world.Store.ReadPlan( plan.Id ) ).Text, appended.Text );

	// Its state; the state it has changes nothing.
	let working = await appended.SetState( 'Working' );
	ASSERT.deepEqual( [ working.State, working.Did ], [ 'Working', [ 'state' ] ] );
	ASSERT.deepEqual( ( await working.SetState( 'Working' ) ).Did, [] );

	// Its Personality: the ones given over those kept, null putting one back.
	let autonomous = await working.SetPersonality( { Discretion: 'autonomous' } );
	ASSERT.deepEqual( [ autonomous.Personality, autonomous.Did ], [ { Discretion: 'autonomous', Pushback: 'haste' }, [ 'personality' ] ] );
	let debating = await autonomous.SetPersonality( { Pushback: 'debate' } );
	ASSERT.deepEqual( debating.Personality, { Discretion: 'autonomous', Pushback: 'debate' } );
	ASSERT.deepEqual( ( await debating.SetPersonality( { Discretion: null } ) ).Personality, { Discretion: 'partner', Pushback: 'debate' } );
	ASSERT.deepEqual( ( await world.Store.ReadPlan( plan.Id ) ).Plan.Personality, { Pushback: 'debate' } );

	// Its threads are counted on it.
	let threads = await debating.Threads();
	await threads.Add( null, 'One.' );
	await threads.Add( null, 'Two.', { Resolve: true } );
	let counted = await plan_of( world, plan.Id );
	ASSERT.deepEqual( [ counted.Contested, counted.Resolved, counted.Applied ], [ 1, 1, 0 ] );

	// Whoever listens was told of each change, in order.
	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told.filter( function ( name ) { return name.startsWith( 'Plan_' ); } ), [ 'Plan_Created', 'Plan_Renamed', 'Plan_TextChanged', 'Plan_TextChanged', 'Plan_StateChanged', 'Plan_PersonalityChanged', 'Plan_PersonalityChanged', 'Plan_PersonalityChanged' ] );
} );


TEST( 'a document is a plan of another kind; a Subplan starts with the Personality of the plan it is under', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let document = await added( world, 'Glossary', { Kind: 'document', Text: 'Words.\n' } );
	ASSERT.deepEqual( [ document.Kind, document.State, document.Personality ], [ 'document', '', null ] );
	ASSERT.match( document.Id, /^doc-/ );
	let project = await world.Store.ReadProject( world.Project.Id );
	let context = project.Items.find( function ( node ) { return node.Id === project.ContextFolder; } );
	ASSERT.ok( context.Items.some( function ( node ) { return node.Id === document.Id; } ), 'a document goes in the Context folder' );
	ASSERT.equal( ( await document.SetText( 'More words.\n', 1 ) ).Revision, 2 );
	await refuses( document.SetState( 'Working' ), 409, 'a Document has no State' );
	await refuses( document.SetPersonality( { Discretion: 'autonomous' } ), 409, 'a Document has no Personality' );
	await refuses( document.Report(), 400, 'a document has no threads to report; a report is of a plan' );
	await refuses( added( world, 'Another', { Kind: 'document', State: 'Draft' } ), 400, 'a Document has no State' );

	// The Readme is never renamed.
	let readme = await plan_of( world, project.Context );
	await refuses( readme.SetTitle( 'Read me' ), 409, 'the Context folder and its Readme stay as they are: never renamed, moved, copied or deleted' );

	// A Subplan: under its plan in the tree, with its plan's Personality.
	let above = await ( await added( world, 'Above', { State: 'Plan' } ) ).SetPersonality( { Discretion: 'assistant', Pushback: 'none' } );
	let below = await added( world, 'Below', { Parent: above.Id } );
	ASSERT.deepEqual( below.Personality, { Discretion: 'assistant', Pushback: 'none' } );
	project = await world.Store.ReadProject( world.Project.Id );
	let node = project.Items.find( function ( one ) { return one.Id === above.Id; } );
	ASSERT.deepEqual( node.Items.map( function ( one ) { return one.Id; } ), [ below.Id ] );
	ASSERT.equal( above.State, 'Plan', 'a plan made in a state an Owner gave' );
} );


TEST( 'the plans are a collection: how many, one by its id or its title, whether there is one, and each in turn', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let one = await added( world, 'One' );
	let two = await added( world, 'Two', { State: 'Working' } );
	let three = await added( world, 'Three', { State: 'Working' } );
	let plans = await world.Model.As( world.Owner ).Plans();
	let titles = [ ...plans ].map( function ( plan ) { return plan.Title; } );
	ASSERT.equal( plans.Count, titles.length );
	for ( let title of [ 'One', 'Two', 'Three', 'A plan', 'A document', 'Readme' ] )
	{
		ASSERT.ok( titles.includes( title ), title + ' is among ' + titles.join( ', ' ) );
	}
	ASSERT.equal( plans.Item( two.Id ).Title, 'Two' );
	ASSERT.equal( plans.Item( 'Three' ).Id, three.Id, 'by its title' );
	ASSERT.deepEqual( [ plans.Exists( one.Id ), plans.Exists( 'One' ), plans.Exists( 'Four' ) ], [ true, true, false ] );
	ASSERT.throws( function () { plans.Item( 'Four' ); }, function ( error ) { return error.Status === 404 && error.Error === 'no such plan'; } );

	// Someone with a role sees the plans of the projects they have a role in; someone with none sees none.
	let members = await world.Model.As( world.Member ).Plans();
	ASSERT.deepEqual( [ members.Exists( one.Id ), members.Exists( two.Id ) ], [ true, true ] );
	ASSERT.equal( ( await world.Model.As( world.Stranger ).Plans() ).Count, 0 );

	// What the API answers for a plan, and for a plan read whole.
	let view = await world.Model.Plans.View( plans.Item( two.Id ) );
	let record = ( await world.Store.ReadPlan( two.Id ) ).Plan;
	ASSERT.deepEqual( Object.keys( view ).sort(), Object.keys( record ).concat( [ 'Tally', 'StateLine' ] ).sort() );
	ASSERT.deepEqual( [ view.Id, view.Title, view.State, view.Tally.Total ], [ two.Id, 'Two', 'Working', 0 ] );
	let whole = await world.Model.Plans.Whole( await plan_of( world, two.Id ) );
	ASSERT.deepEqual( Object.keys( whole ), [ 'Participants', 'Project', 'Context', 'Plan', 'Text', 'Threads', 'Personality', 'PersonalityText' ] );
	ASSERT.deepEqual( [ whole.Project, whole.Context, whole.Text, whole.Threads, whole.Personality ], [ { Id: world.Project.Id, Name: world.Project.Name }, false, '', [], { Discretion: 'partner', Pushback: 'haste' } ] );
	let readme = await world.Model.Plans.Whole( await plan_of( world, ( await world.Store.ReadProject( world.Project.Id ) ).Context ) );
	ASSERT.deepEqual( [ readme.Context, 'Personality' in readme ], [ true, false ] );
} );


TEST( 'its revisions are a collection by number, and one is read with its text; its report is a page or markdown', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let plan = await added( world, 'Revised', { Text: 'First.\n' } );
	plan = await plan.SetText( 'Second.\n', 1 );
	let agent = await plan_of( world, plan.Id, world.Agent );
	await agent.SetText( 'Third.\n', 2 );

	let revisions = await plan.Revisions();
	ASSERT.equal( revisions.Count, 3 );
	ASSERT.deepEqual( [ ...revisions ].map( function ( revision ) { return [ revision.Number, revision.By, revision.Why, revision.Text ]; } ), [ [ 1, 'user', 'create', null ], [ 2, 'user', 'edit', null ], [ 3, 'Agent by user', 'edit', null ] ] );
	ASSERT.ok( revisions.Item( 2 ).At );
	let second = await revisions.Item( 2 ).Read();
	ASSERT.deepEqual( [ second.Number, second.Text ], [ 2, 'Second.\n' ] );
	ASSERT.deepEqual( [ revisions.Exists( 3 ), revisions.Exists( 4 ) ], [ true, false ] );
	ASSERT.throws( function () { revisions.Item( 4 ); }, function ( error ) { return error.Status === 404 && error.Error === 'no such revision'; } );
	ASSERT.deepEqual( world.Model.Plans.RevisionViews( revisions ), await world.Store.ListRevisions( plan.Id ) );
	ASSERT.deepEqual( world.Model.Plans.RevisionView( second ), await world.Store.ReadRevision( plan.Id, 2 ) );

	await ( await plan.Threads() ).Add( null, 'A comment for the report.' );
	let page = await plan.Report();
	ASSERT.match( page, /<html/i );
	ASSERT.ok( page.includes( 'A comment for the report.' ) );
	let markdown = await plan.Report( 'markdown' );
	ASSERT.ok( markdown.includes( 'Revised' ) && !/<html/i.test( markdown ) );
	ASSERT.ok( markdown.includes( 'A comment for the report.' ) );
} );


TEST( 'what was handed wrong is refused, with its sentence, and nothing is kept', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let before = ( await world.Model.As( world.Owner ).Plans() ).Count;
	await refuses( added( world, '   ' ), 400, 'Title is required' );
	await refuses( added( world, 'A', { Kind: 'folder' } ), 400, 'Kind must be plan or document' );
	await refuses( added( world, 'A', { State: 'Purple' } ), 400, 'State must be one of Draft, Plan, Working, Finished' );
	await refuses( added( world, 'A', { Project: 'prj-no-such' } ), 404, 'no such project' );
	await refuses( added( world, 'A', { Parent: 'fld-no-such' } ), 400, 'Parent is not a folder of the project, or a plan (which holds plans only); a document goes in the Context folder, which holds documents only' );
	await refuses( added( world, 'A', { Kind: 'document', Parent: world.PlanId } ), 400, 'Parent is not a folder of the project, or a plan (which holds plans only); a document goes in the Context folder, which holds documents only' );
	ASSERT.equal( ( await world.Model.As( world.Owner ).Plans() ).Count, before, 'no refusal made a plan' );

	// With no project named, the first project it is.
	let first = await ( await world.Model.As( world.Owner ).Plans() ).Add( 'In the first project' );
	ASSERT.equal( first.Project.Id, world.Project.Id );

	let plan = await added( world, 'Kept', { Text: 'Kept.\n' } );
	await refuses( plan.SetTitle( '' ), 400, 'Title is required' );
	await refuses( plan.SetState( 'Purple' ), 400, 'State must be one of Draft, Plan, Working, Finished' );
	await refuses( plan.SetState(), 400, 'State must be one of Draft, Plan, Working, Finished' );
	await refuses( plan.SetText(), 400, 'Text is required' );
	let stale = await refuses( plan.SetText( 'New.\n', 5 ), 409, 'the text changed since revision 5; reload and edit again' );
	ASSERT.deepEqual( stale.Extra, { Revision: 1 } );
	await refuses( plan.AppendLine(), 400, 'Line is required' );
	await refuses( plan.SetPersonality( 'autonomous' ), 400, 'Personality must be an object holding Discretion, Pushback, or both' );
	await refuses( plan.SetPersonality( [ 'autonomous' ] ), 400, 'Personality must be an object holding Discretion, Pushback, or both' );
	let wrong = null;
	try
	{
		await plan.SetPersonality( { Discretion: 'reckless' } );
	}
	catch ( error )
	{
		wrong = error;
	}
	ASSERT.equal( wrong && wrong.Status, 400 );
	ASSERT.match( wrong.Error, /Discretion/ );
	let kept = await world.Store.ReadPlan( plan.Id );
	ASSERT.deepEqual( [ kept.Plan.Title, kept.Plan.State, kept.Plan.Revision, kept.Text, kept.Plan.Personality ], [ 'Kept', 'Draft', 1, 'Kept.\n', undefined ], 'no refusal left a mark' );
	await refuses( plan_of( world, 'pln-no-such' ), 404, 'no such plan' );
} );


TEST( 'who may, by role, is checked by the member: each act from the one who may and from each who may not', async function ( t )
{
	let world = await made();
	cleaned( t, world );

	// Making a plan: all who write, in a project that is named.
	let by_owner = await added( world, 'From an Owner', { State: 'Plan' }, world.ProjectOwner );
	ASSERT.equal( by_owner.State, 'Plan' );
	let by_member = await added( world, 'From a Member', null, world.Member );
	let by_service = await added( world, 'From a Service account', null, world.Service );
	await refuses( added( world, 'From a Watcher', null, world.Watcher ), 403, 'a Watcher reads only' );
	await refuses( added( world, 'From a stranger', null, world.Stranger ), 403, 'no role in this project' );
	await refuses( ( await world.Model.As( world.Member ).Plans() ).Add( 'No project named' ), 404, 'a Project is needed' );
	await refuses( added( world, 'In no project', { Project: 'prj-no-such' }, world.Member ), 404, 'a Project is needed' );
	await refuses( added( world, 'In a state', { State: 'Working' }, world.Member ), 403, 'only an Owner sets a plan\'s State' );

	// Reading: every role, and nobody without one.
	for ( let reader of [ world.ProjectOwner, world.Member, world.Service, world.Watcher ] )
	{
		let read = await plan_of( world, by_member.Id, reader );
		ASSERT.equal( read.Title, 'From a Member', reader.Name + ' reads' );
		ASSERT.equal( ( await read.Revisions() ).Count, 1 );
		ASSERT.ok( ( await read.Report( 'markdown' ) ).includes( 'From a Member' ) );
	}
	await refuses( plan_of( world, by_member.Id, world.Stranger ), 403, 'no role in this project' );

	// Writing the text: all who write.
	ASSERT.equal( ( await ( await plan_of( world, by_owner.Id, world.Service ) ).SetText( 'By a Service account.\n', 1 ) ).Revision, 2 );
	ASSERT.equal( ( await ( await plan_of( world, by_owner.Id, world.Member ) ).AppendLine( 'By a Member.' ) ).Revision, 3 );
	let watched = await plan_of( world, by_owner.Id, world.Watcher );
	await refuses( watched.SetText( 'By a Watcher.\n', 3 ), 403, 'a Watcher reads only' );
	await refuses( watched.AppendLine( 'By a Watcher.' ), 403, 'a Watcher reads only' );
	await refuses( watched.SetTitle( 'Watched' ), 403, 'a Watcher reads only' );
	await refuses( watched.SetState( 'Working' ), 403, 'a Watcher reads only' );
	await refuses( watched.SetPersonality( { Discretion: 'autonomous' } ), 403, 'a Watcher reads only' );

	// Renaming, its state and its Personality: an Owner alone.
	let as_member = await plan_of( world, by_member.Id, world.Member );
	await refuses( as_member.SetTitle( 'Mine' ), 403, 'a Member never manages the project' );
	await refuses( as_member.SetState( 'Working' ), 403, 'a Member never sets a plan\'s state' );
	await refuses( as_member.SetPersonality( { Discretion: 'autonomous' } ), 403, 'a Member never sets a plan\'s state' );
	let as_service = await plan_of( world, by_service.Id, world.Service );
	await refuses( as_service.SetTitle( 'Mine' ), 403, 'a Service account never manages the project' );
	await refuses( as_service.SetState( 'Working' ), 403, 'a Service account never sets a plan\'s state' );
	let as_owner = await plan_of( world, by_member.Id, world.ProjectOwner );
	ASSERT.equal( ( await as_owner.SetTitle( 'Theirs' ) ).Title, 'Theirs' );
	ASSERT.equal( ( await as_owner.SetState( 'Working' ) ).State, 'Working' );
	ASSERT.deepEqual( ( await as_owner.SetPersonality( { Pushback: 'none' } ) ).Personality, { Discretion: 'partner', Pushback: 'none' } );
} );


TEST( 'each act asks its before event, which may refuse it, and tells its after events; a change that changes nothing raises none', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let heard = [];
	let refusing = '';
	world.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name + ' ' + handed.Values.map( function ( value ) { return ( value && typeof value === 'object' ) ? ( value.Title || value.Name || value.Discretion ) : String( value ).trim(); } ).join( ' | ' ) );
		if ( name === refusing )
		{
			return { Sentence: 'Not today.', Plugin: 'house-rules' };
		}
	} );
	world.Model.Events.On( '*', function ( handed, name )
	{
		heard.push( name + ' ' + handed.Values.map( function ( value ) { return ( value && typeof value === 'object' ) ? value.Title : value; } ).join( ' | ' ) );
	} );
	async function listened( act )
	{
		heard.length = 0;
		let answer = await act();
		await world.Model.Events.Settled();
		return answer;
	}
	let name = world.Project.Name;

	let plan = await listened( function () { return added( world, 'Heard', { Text: 'One.\n' } ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforeCreate ' + name + ' | Heard | plan | ' + name + ' | user', 'Plan_Created Heard | user' ] );
	plan = await listened( function () { return plan.SetTitle( 'Heard again' ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforeRename Heard | Heard again | user', 'Plan_Renamed Heard again | Heard | user' ] );
	await listened( function () { return plan.SetTitle( 'Heard again' ); } );
	ASSERT.deepEqual( heard, [], 'the title it has' );
	plan = await listened( function () { return plan.SetText( 'Two.\n', 1 ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforeTextChange Heard again | Two. | user', 'Plan_TextChanged Heard again | user' ] );
	plan = await listened( function () { return plan.SetState( 'Working' ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforeStateChange Heard again | Draft | Working | user', 'Plan_StateChanged Heard again | Draft | Working | user' ] );
	await listened( function () { return plan.SetState( 'Working' ); } );
	ASSERT.deepEqual( heard, [], 'the state it is in' );
	plan = await listened( function () { return plan.SetPersonality( { Discretion: 'autonomous' } ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforePersonalityChange Heard again | autonomous | user', 'Plan_PersonalityChanged Heard again | user' ] );

	// A listener that refuses: 409 with its sentence and who refused, and nothing is written.
	for ( let refusal of [
		[ 'Plan_BeforeCreate', function () { return added( world, 'Refused' ); } ],
		[ 'Plan_BeforeRename', function () { return plan.SetTitle( 'Refused' ); } ],
		[ 'Plan_BeforeTextChange', function () { return plan.SetText( 'Refused.\n', 2 ); } ],
		[ 'Plan_BeforeTextChange', function () { return plan.AppendLine( 'Refused.' ); } ],
		[ 'Plan_BeforeStateChange', function () { return plan.SetState( 'Finished' ); } ],
		[ 'Plan_BeforePersonalityChange', function () { return plan.SetPersonality( { Pushback: 'none' } ); } ],
	] )
	{
		refusing = refusal[ 0 ];
		let error = await refuses( refusal[ 1 ](), 409, 'Not today.' );
		ASSERT.deepEqual( error.Extra, { Plugin: 'house-rules' }, refusal[ 0 ] );
	}
	refusing = '';
	let kept = await world.Store.ReadPlan( plan.Id );
	ASSERT.deepEqual( [ kept.Plan.Title, kept.Plan.State, kept.Plan.Revision, kept.Text, kept.Plan.Personality ], [ 'Heard again', 'Working', 2, 'Two.\n', { Discretion: 'autonomous' } ] );
	ASSERT.equal( ( await world.Model.As( world.Owner ).Plans() ).Exists( 'Refused' ), false );
} );


TEST( 'writes that arrive together on one plan are made one after another, and each comes out whole', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let plan = await added( world, 'Busy', { Text: 'Start.\n' } );

	// Ten lines appended at once: every line is kept, once, and each is a revision of its own.
	let acts = [];
	for ( let index = 0; index < 10; index++ )
	{
		acts.push( plan.AppendLine( 'Line ' + index ) );
	}
	let answers = await Promise.all( acts );
	let kept = await world.Store.ReadPlan( plan.Id );
	let lines = kept.Text.split( '\n' ).filter( Boolean );
	ASSERT.equal( lines[ 0 ], 'Start.' );
	ASSERT.deepEqual( lines.slice( 1 ).sort(), [ ...Array( 10 ).keys() ].map( function ( index ) { return 'Line ' + index; } ).sort() );
	ASSERT.equal( kept.Plan.Revision, 11 );
	ASSERT.deepEqual( answers.map( function ( answer ) { return answer.Revision; } ).sort( function ( a, b ) { return a - b; } ), [ 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ] );
	ASSERT.equal( ( await plan.Revisions() ).Count, 11 );

	// Two edits made from the same revision: one is written, the other is told the text changed.
	let results = await Promise.allSettled( [ plan.SetText( 'One.\n', 11 ), plan.SetText( 'Another.\n', 11 ) ] );
	ASSERT.deepEqual( results.map( function ( result ) { return result.status; } ).sort(), [ 'fulfilled', 'rejected' ] );
	let refused = results.find( function ( result ) { return result.status === 'rejected'; } ).reason;
	ASSERT.equal( refused.Error, 'the text changed since revision 11; reload and edit again' );
	ASSERT.deepEqual( refused.Extra, { Revision: 12 } );

	// A rename, a state and a line at once: all three are kept.
	await Promise.all( [ plan.SetTitle( 'Busier' ), plan.SetState( 'Working' ), plan.AppendLine( 'Last.' ) ] );
	kept = await world.Store.ReadPlan( plan.Id );
	ASSERT.deepEqual( [ kept.Plan.Title, kept.Plan.State, kept.Plan.Revision, kept.Text.endsWith( 'Last.\n' ) ], [ 'Busier', 'Working', 13, true ] );
} );
