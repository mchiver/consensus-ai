'use strict';

// The Thread of the model (plan The Model's Objects, Step 1; src/model/Thread.js), by itself: over a store in a
// temporary folder, with no server and no operation. Every member is called through a session, as someone: what it
// does, the object it answers with each of its properties, and what it leaves kept. Every refusal is asked from
// both sides, the one who may and each kind who may not, with its sentence. Writes that arrive together on one
// plan come out in order and whole.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const STORE = require( '../src/Store.js' );
const PARTICIPANTS = require( '../src/Participants.js' );
const MODEL = require( '../src/model/Model.js' );
const REFUSAL = require( '../src/model/Refusal.js' );

const TEXT = '# A plan\n\nThe first passage is here.\n\nThe second passage is here.\n';

const EVENTS = [
	'Thread_BeforeOpen', 'Thread_Opened', 'Thread_BeforeReply', 'Thread_Replied', 'Thread_BeforeResolve', 'Thread_Resolved',
	'Thread_BeforeApply', 'Thread_Applied', 'Thread_BeforeMove', 'Thread_Moved', 'Thread_BeforeDelete', 'Thread_Deleted',
	'Thread_WaitingOnPerson', 'Plan_BeforeTextChange', 'Plan_TextChanged',
];


// A model over a store with one project and one plan in it. Answers what a test needs: the model, the store, the
// plan's id, the owner, what the application was told (Changed), and an account for each role of the project.
async function made()
{
	let folder = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-model-' ) );
	let store = STORE.Open( folder );
	let settings = { Name: 'test', Port: 0, Scope: 'Local', States: [ 'Draft', 'Plan', 'Working', 'Finished' ], Owner: { Name: 'user', Display: 'User' } };
	await store.WriteSettings( settings );
	await store.Prepare( settings );
	let project = ( await store.ListProjects() )[ 0 ];
	await store.SetMounted( project.Id, true );
	project = await store.ReadProject( project.Id );
	project.Roles = { Owners: [ 'usr-owner' ], Members: [ 'usr-member' ], Service: [ 'usr-service' ], Watchers: [ 'usr-watcher' ] };
	await store.WriteProject( project );
	let plan = await store.CreatePlan( { Project: project.Id, Title: 'A plan', Text: TEXT, By: 'user', State: 'Draft' } );
	let document = await store.CreatePlan( { Project: project.Id, Title: 'A document', Text: 'Words.\n', By: 'user', Kind: 'document' } );
	let told = [];
	let model = MODEL.Model( { Store: store, Settings: settings, Changed: function ( plan_id, kind, thread_id ) { told.push( kind + ' ' + ( thread_id ? 'thread' : 'plan' ) ); } } );
	for ( let name of EVENTS )
	{
		model.Names.push( name );
	}
	function account( id, login )
	{
		return { Id: id, Name: login, Display: login, Role: 'user', Type: 'user', Admin: false, Manager: false, Service: null, Token: null, Writes: null, Speaker: login };
	}
	return {
		Folder: folder,
		Store: store,
		Model: model,
		Project: project,
		PlanId: plan.Id,
		DocumentId: document.Id,
		Told: told,
		Owner: PARTICIPANTS.Identify( settings, {}, null ),
		Agent: PARTICIPANTS.Identify( settings, { Service: 'Agent' }, null ),
		ProjectOwner: account( 'usr-owner', 'olga' ),
		Member: account( 'usr-member', 'mel' ),
		Service: account( 'usr-service', 'sam' ),
		Watcher: account( 'usr-watcher', 'wim' ),
		Stranger: account( 'usr-stranger', 'stan' ),
	};
}


function cleaned( t, world )
{
	t.after( function ()
	{
		FS.rmSync( world.Folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
}


// The threads of the plan, as a participant reads them now.
async function threads_of( world, participant )
{
	let plan = await world.Model.As( participant || world.Owner ).Plan( world.PlanId );
	return await plan.Threads();
}


// A refusal of the model, by its number and its sentence.
async function refuses( promise, status, sentence )
{
	let error = null;
	try
	{
		await promise;
	}
	catch ( caught )
	{
		error = caught;
	}
	ASSERT.ok( error, 'it was not refused: ' + sentence );
	ASSERT.ok( REFUSAL.IsRefusal( error ), 'it failed with no refusal: ' + ( error && error.stack ) );
	ASSERT.equal( error.Status + ' ' + error.Error, status + ' ' + sentence );
	return error;
}


//---------------------------------------------------------------------

TEST( 'a thread is opened, replied to, resolved, applied, moved and deleted, and each act answers the thread as it then is', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let threads = await threads_of( world );
	ASSERT.equal( threads.Count, 0 );

	// Opened, on a passage.
	let opened = await threads.Add( 'The first passage', 'Is this right?' );
	ASSERT.match( opened.Id, /^thr-/ );
	ASSERT.deepEqual(
		[ opened.Status, opened.Reopened, opened.Detached, opened.By, opened.Text, opened.Passage, opened.LastBy, opened.LastText, opened.Replies.Count ],
		[ 'contested', false, false, 'user', 'Is this right?', 'The first passage', 'user', 'Is this right?', 1 ] );
	ASSERT.deepEqual( opened.Did, [ 'opened' ] );
	ASSERT.deepEqual( [ opened.Plan.Id, opened.Plan.Title, opened.Plan.Kind, opened.Plan.State, opened.Plan.Revision ], [ world.PlanId, 'A plan', 'plan', 'Draft', 1 ] );
	ASSERT.ok( opened.Created );
	let first = opened.Replies.Item( [ ...opened.Replies ][ 0 ].Id );
	ASSERT.deepEqual( [ first.By, first.Text, first.Objection ], [ 'user', 'Is this right?', false ] );
	ASSERT.ok( first.At );
	ASSERT.equal( ( await world.Store.ReadPlan( world.PlanId ) ).Threads.length, 1, 'the thread is kept' );

	// The agent replies: the thread then waits on the owner.
	let agent_threads = await threads_of( world, world.Agent );
	let replied = await agent_threads.Item( opened.Id ).Reply( 'It is. I recommend leaving it.' );
	ASSERT.deepEqual( [ replied.Id, replied.Status, replied.Replies.Count, replied.LastBy, replied.LastText ], [ opened.Id, 'contested', 2, 'Agent by user', 'It is. I recommend leaving it.' ] );
	ASSERT.deepEqual( replied.Did, [ 'replied' ] );
	ASSERT.ok( replied.WaitingOn.includes( 'user' ) );
	ASSERT.equal( replied.WaitingOn.includes( 'Agent by user' ), false );

	// What was read stays as read: the object of before the reply still says one reply.
	ASSERT.equal( opened.Replies.Count, 1 );
	ASSERT.equal( ( await threads_of( world ) ).Item( opened.Id ).Replies.Count, 2 );

	// Resolved by the owner; a reply to it reopens it; a reply that resolves.
	let resolved = await ( await threads_of( world ) ).Item( opened.Id ).Resolve();
	ASSERT.deepEqual( [ resolved.Status, resolved.Did ], [ 'resolved', [ 'resolved' ] ] );
	let reopened = await resolved.Reply( 'One more thing.' );
	ASSERT.deepEqual( [ reopened.Status, reopened.Reopened, reopened.Did ], [ 'contested', true, [ 'replied', 'reopened' ] ] );
	let settled = await reopened.Reply( 'Leave it.', { Resolve: true } );
	ASSERT.deepEqual( [ settled.Status, settled.Reopened, settled.Replies.Count, settled.Did ], [ 'resolved', false, 4, [ 'replied', 'resolved' ] ] );

	// Applied with a new text, by the agent: a revision more, and the thread on the passage the change produced.
	let new_text = TEXT.replace( 'The first passage is here.', 'The first passage stays here.' );
	let to_apply = ( await threads_of( world, world.Agent ) ).Item( opened.Id );
	let applied = await to_apply.Apply( 'Left as it was, one word changed.', new_text, { Revision: 1, Passage: 'The first passage stays' } );
	ASSERT.deepEqual( [ applied.Status, applied.Passage, applied.Detached, applied.Did, applied.Plan.Revision ], [ 'resolved', 'The first passage stays', false, [ 'applied' ], 2 ] );
	ASSERT.deepEqual( applied.WaitingOn, [] );
	let kept = await world.Store.ReadPlan( world.PlanId );
	ASSERT.equal( kept.Text, new_text );
	ASSERT.equal( kept.Threads[ 0 ].Applied.Outcome, 'Left as it was, one word changed.' );
	ASSERT.equal( kept.Threads[ 0 ].Applied.Revision, 2 );

	// Moved onto another passage.
	let moved = await ( await threads_of( world ) ).Item( opened.Id ).MoveTo( 'The second passage' );
	ASSERT.deepEqual( [ moved.Passage, moved.Did ], [ 'The second passage', [ 'moved' ] ] );

	// Deleted: the thread as it was, and a plan with none.
	let deleted = await moved.Delete();
	ASSERT.deepEqual( [ deleted.Id, deleted.Did ], [ opened.Id, [ 'deleted' ] ] );
	ASSERT.equal( ( await deleted.Plan.Threads() ).Count, 0 );
	ASSERT.equal( ( await world.Store.ReadPlan( world.PlanId ) ).Threads.length, 0 );

	// The application was told of each change, once.
	ASSERT.deepEqual( world.Told, [ 'thread thread', 'reply thread', 'resolved thread', 'reopened thread', 'resolved thread', 'applied thread', 'anchored thread', 'thread-deleted thread' ] );
} );


TEST( 'an object is read only, and what the API answers for it is the thread\'s record with its turn', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let thread = await ( await threads_of( world ) ).Add( null, 'On the whole plan.' );
	ASSERT.equal( thread.Passage, '' );
	ASSERT.ok( Object.isFrozen( thread ) );
	ASSERT.ok( Object.isFrozen( thread.Plan ) );
	ASSERT.ok( Object.isFrozen( thread.Replies ) );
	ASSERT.throws( function () { thread.Status = 'resolved'; }, TypeError );
	ASSERT.equal( thread.Status, 'contested' );

	let view = world.Model.Threads.View( thread );
	let record = ( await world.Store.ReadPlan( world.PlanId ) ).Threads[ 0 ];
	ASSERT.deepEqual( view, Object.assign( {}, record, { Found: null, Turn: [], WaitingOnMe: false, State: 'contested' } ) );
	let plan_view = await world.Model.Plans.View( thread.Plan );
	ASSERT.deepEqual( [ plan_view.Id, plan_view.Title, plan_view.Tally.Total, plan_view.Tally.Contested ], [ world.PlanId, 'A plan', 1, 1 ] );
	ASSERT.equal( typeof plan_view.StateLine, 'string' );

	// The same from the store's records, for the operations that are not moved yet.
	let read = await world.Store.ReadPlan( world.PlanId );
	ASSERT.deepEqual( await world.Model.Threads.Present( world.PlanId, read.Threads, read.Text, world.Owner ), [ view ] );
} );


TEST( 'a collection answers how many, one by its id, whether there is one, each in turn, and the ones of a status', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let threads = await threads_of( world );
	let one = await threads.Add( 'The first passage', 'One.' );
	let two = await threads.Add( 'The second passage', 'Two.', { Resolve: true } );
	ASSERT.deepEqual( [ two.Status, two.Did ], [ 'resolved', [ 'opened', 'resolved' ] ] );
	let three = await ( await threads_of( world, world.Agent ) ).Add( null, 'Three, from the agent.' );

	ASSERT.equal( threads.Count, 0, 'a collection is not kept up to date' );
	threads = await threads_of( world );
	ASSERT.equal( threads.Count, 3 );
	ASSERT.deepEqual( [ ...threads ].map( function ( thread ) { return thread.Text; } ), [ 'One.', 'Two.', 'Three, from the agent.' ], 'oldest first' );
	ASSERT.equal( threads.Item( two.Id ).Text, 'Two.' );
	ASSERT.deepEqual( [ threads.Exists( one.Id ), threads.Exists( 'thr-no-such' ) ], [ true, false ] );
	ASSERT.throws( function () { threads.Item( 'thr-no-such' ); }, function ( error ) { return REFUSAL.IsRefusal( error ) && error.Status === 404 && error.Error === 'no such thread'; } );

	ASSERT.deepEqual( [ ...await threads.Where( 'contested' ) ].map( function ( thread ) { return thread.Id; } ), [ one.Id, three.Id ] );
	ASSERT.deepEqual( [ ...await threads.Where( 'resolved' ) ].map( function ( thread ) { return thread.Id; } ), [ two.Id ] );
	ASSERT.deepEqual( [ ...await threads.Where( 'mine' ) ].map( function ( thread ) { return thread.Id; } ), [ three.Id ], 'the ones that wait on the one who asks' );
	ASSERT.equal( ( await threads.Where() ).Count, 3 );
	ASSERT.equal( ( await ( await threads.Where( 'contested' ) ).Where( 'mine' ) ).Count, 1, 'a part of a collection is a collection again' );
	await refuses( threads.Where( 'purple' ), 400, 'unknown status filter "purple"' );

	// Everything that waits on someone, across the plans, each with its plan.
	let waiting = await world.Model.As( world.Owner ).Waiting();
	ASSERT.deepEqual( [ ...waiting ].map( function ( thread ) { return thread.Plan.Title + ': ' + thread.Text; } ), [ 'A plan: Three, from the agent.' ] );
	let agents = await world.Model.As( world.Agent ).Waiting();
	ASSERT.deepEqual( [ ...agents ].map( function ( thread ) { return thread.Text; } ), [ 'One.', 'Two.' ], 'a contested thread to answer and a resolved one to apply' );
} );


TEST( 'what was handed wrong is refused, with its sentence, and nothing is kept', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let session = world.Model.As( world.Owner );
	await refuses( session.Plan( 'pln-no-such' ), 404, 'no such plan' );
	let threads = await threads_of( world );
	await refuses( threads.Add( null, '   ' ), 400, 'Text is required' );
	await refuses( threads.Add( 'words that are not there', 'A comment.' ), 400, 'the anchor text was not found in the plan' );
	let document_threads = await ( await session.Plan( world.DocumentId ) ).Threads();
	ASSERT.equal( document_threads.Count, 0 );
	await refuses( document_threads.Add( null, 'A comment.' ), 409, 'a Document has no threads' );
	ASSERT.equal( ( await world.Store.ReadPlan( world.PlanId ) ).Threads.length, 0 );

	let thread = await threads.Add( 'The first passage', 'A comment.' );
	await refuses( thread.Reply( '' ), 400, 'Text is required' );
	await refuses( thread.Reply( 'Both.', { Resolve: true, Objection: true } ), 400, 'a reply is an objection or resolves the thread, never both' );
	await refuses( thread.MoveTo( 'words that are not there' ), 400, 'the anchor text was not found in the plan' );
	await refuses( thread.MoveTo(), 400, 'the anchor text was not found in the plan' );
	await refuses( thread.Apply( '' ), 400, 'Outcome is required' );
	await refuses( thread.Apply( 'Done.' ), 409, 'only a resolved thread is applied' );
	let resolved = await thread.Resolve();
	await refuses( resolved.Resolve(), 409, 'the thread is already resolved' );
	let stale = await refuses( resolved.Apply( 'Done.', TEXT + 'More.\n', { Revision: 7 } ), 409, 'the text changed since revision 7; reload and apply again' );
	ASSERT.deepEqual( stale.Extra, { Revision: 1 } );
	await refuses( resolved.Apply( 'Done.', TEXT + 'More.\n', { Revision: 1, Passage: 'words that are not there' } ), 400, 'the anchor text was not found in the plan' );
	let applied = await resolved.Apply( 'Done.' );
	await refuses( applied.Apply( 'Again.' ), 409, 'the thread is already applied' );
	let kept = await world.Store.ReadPlan( world.PlanId );
	ASSERT.deepEqual( [ kept.Plan.Revision, kept.Text, kept.Threads[ 0 ].Replies.length ], [ 1, TEXT, 1 ], 'no refusal left a mark' );

	// A thread that is gone.
	await applied.Delete();
	await refuses( applied.Reply( 'Too late.' ), 404, 'no such thread' );
	await refuses( applied.Resolve(), 404, 'no such thread' );
	await refuses( applied.MoveTo( 'The first passage' ), 404, 'no such thread' );
	await refuses( applied.Apply( 'Too late.' ), 404, 'no such thread' );
	await refuses( applied.Delete(), 404, 'no such thread' );
} );


TEST( 'who may, by role, is checked by the member: each act from the one who may and from each who may not', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let model = world.Model;

	// Reading: every role, and nobody without one.
	for ( let reader of [ world.Owner, world.ProjectOwner, world.Member, world.Service, world.Watcher ] )
	{
		ASSERT.equal( ( await threads_of( world, reader ) ).Count, 0, reader.Name + ' reads' );
	}
	await refuses( model.As( world.Stranger ).Plan( world.PlanId ), 403, 'no role in this project' );
	await refuses( model.As( world.Stranger ).Plan( 'pln-no-such' ), 404, 'no such project' );

	// Opening and replying: all who write.
	let by_owner = await ( await threads_of( world, world.ProjectOwner ) ).Add( null, 'From an Owner.' );
	let by_member = await ( await threads_of( world, world.Member ) ).Add( null, 'From a Member.' );
	let by_service = await ( await threads_of( world, world.Service ) ).Add( null, 'From a Service account.' );
	await refuses( ( await threads_of( world, world.Watcher ) ).Add( null, 'From a Watcher.' ), 403, 'a Watcher reads only' );
	let watched = ( await threads_of( world, world.Watcher ) ).Item( by_owner.Id );
	await refuses( watched.Reply( 'A word.' ), 403, 'a Watcher reads only' );
	await refuses( watched.MoveTo( 'The first passage' ), 403, 'a Watcher reads only' );
	await refuses( watched.Apply( 'Done.' ), 403, 'a Watcher reads only' );
	await refuses( watched.Resolve(), 403, 'a Watcher reads only' );
	await refuses( watched.Delete(), 403, 'a Watcher reads only' );

	// Resolving: an Owner any thread, a Member the ones they started, a Service account none.
	let as_service = await threads_of( world, world.Service );
	await refuses( as_service.Item( by_service.Id ).Resolve(), 403, 'a Service account never resolves threads' );
	let as_member = await threads_of( world, world.Member );
	await refuses( as_member.Item( by_owner.Id ).Resolve(), 403, 'a Member resolves the threads they started' );
	await refuses( as_member.Item( by_owner.Id ).Reply( 'Settled.', { Resolve: true } ), 403, 'a Member resolves the threads they started' );
	ASSERT.equal( ( await as_member.Item( by_member.Id ).Resolve() ).Status, 'resolved' );
	ASSERT.equal( ( await ( await threads_of( world, world.ProjectOwner ) ).Item( by_service.Id ).Resolve() ).Status, 'resolved' );

	// Applying: all who write.
	ASSERT.deepEqual( ( await ( await threads_of( world, world.Service ) ).Item( by_member.Id ).Apply( 'Done.' ) ).Did, [ 'applied' ] );

	// Deleting: an Owner alone.
	await refuses( ( await threads_of( world, world.Member ) ).Item( by_member.Id ).Delete(), 403, 'a Member never manages the project' );
	await refuses( ( await threads_of( world, world.Service ) ).Item( by_member.Id ).Delete(), 403, 'a Service account never manages the project' );
	ASSERT.deepEqual( ( await ( await threads_of( world, world.ProjectOwner ) ).Item( by_member.Id ).Delete() ).Did, [ 'deleted' ] );

	// A project that is not mounted is not there to anyone but those who manage.
	await world.Store.SetMounted( world.Project.Id, false );
	await refuses( model.As( world.ProjectOwner ).Plan( world.PlanId ), 404, 'no such project' );
	ASSERT.equal( ( await threads_of( world, world.Owner ) ).Count, 2 );
	let manager = Object.assign( {}, world.Stranger, { Manager: true } );
	await refuses( model.As( manager ).Plan( world.PlanId ), 403, 'no role in this project' );
} );


TEST( 'the one check of roles answers for the server\'s own actions too', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let model = world.Model;
	async function no_project()
	{
		return null;
	}
	async function the_project()
	{
		return await world.Store.ReadProject( world.Project.Id );
	}
	ASSERT.deepEqual( await model.Check( world.Owner, 'admin', no_project ), { Role: 'Owners', ProjectId: null } );
	ASSERT.deepEqual( await model.Check( world.Member, 'list', no_project ), { Role: null, ProjectId: null } );
	await refuses( model.Check( world.Member, 'admin', no_project ), 403, 'the Administrator\'s and the Managers\'' );
	ASSERT.deepEqual( await model.Check( Object.assign( {}, world.Member, { Manager: true } ), 'admin', no_project ), { Role: null, ProjectId: null } );
	await refuses( model.Check( world.Member, 'write', no_project, 'a Project is needed' ), 404, 'a Project is needed' );
	let member = Object.assign( {}, world.Member );
	ASSERT.deepEqual( await model.Check( member, 'write', the_project ), { Role: 'Members', ProjectId: world.Project.Id } );
	ASSERT.equal( member.ProjectRole, 'Members', 'the account carries the role found, for the rules' );
	await refuses( model.Check( world.Member, 'state', the_project ), 403, 'a Member never sets a plan\'s state' );
	ASSERT.deepEqual( await model.Check( Object.assign( {}, world.Stranger, { Admin: true } ), 'settings', the_project ), { Role: null, ProjectId: null } );
	await refuses( model.As( world.Watcher ).May( 'write', await the_project() ), 403, 'a Watcher reads only' );
} );


TEST( 'each act asks its before event, which may refuse it, and tells its after events', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let heard = [];
	let refusing = '';
	world.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name );
		if ( name === refusing )
		{
			return { Sentence: 'Not today.', Plugin: 'house-rules' };
		}
	} );
	world.Model.Events.On( '*', function ( handed, name )
	{
		heard.push( name + ' ' + handed.Values.map( function ( value ) { return ( value && typeof value === 'object' ) ? ( value.Title || value.Text ) : value; } ).join( ' | ' ) );
	} );
	async function listened( act )
	{
		heard.length = 0;
		let answer = await act();
		await world.Model.Events.Settled();
		return answer;
	}

	let threads = await threads_of( world );
	let thread = await listened( function () { return threads.Add( 'The first passage', 'A comment.' ); } );
	ASSERT.deepEqual( heard, [ 'Thread_BeforeOpen', 'Thread_Opened A plan | A comment. | user' ] );
	let from_agent = await threads_of( world, world.Agent );
	await listened( function () { return from_agent.Item( thread.Id ).Reply( 'An answer.' ); } );
	ASSERT.deepEqual( heard, [ 'Thread_BeforeReply', 'Thread_Replied A plan | A comment. | An answer. | Agent by user', 'Thread_WaitingOnPerson A plan | A comment. | user' ] );
	await listened( function () { return thread.Reply( 'Settled.', { Resolve: true } ); } );
	ASSERT.deepEqual( heard, [ 'Thread_BeforeReply', 'Thread_BeforeResolve', 'Thread_Replied A plan | A comment. | Settled. | user', 'Thread_Resolved A plan | A comment. | user' ] );
	await listened( function () { return thread.MoveTo( 'The second passage' ); } );
	ASSERT.deepEqual( heard, [ 'Thread_BeforeMove', 'Thread_Moved A plan | A comment. | user' ] );
	await listened( function () { return thread.Apply( 'Done.', TEXT + 'More.\n', { Revision: 1 } ); } );
	ASSERT.deepEqual( heard, [ 'Thread_BeforeApply', 'Plan_BeforeTextChange', 'Thread_Applied A plan | A comment. | user', 'Plan_TextChanged A plan | user' ] );

	// A listener that refuses: 409 with its sentence and who refused, and nothing is written.
	for ( let refusal of [
		[ 'Thread_BeforeOpen', function () { return threads.Add( null, 'Another.' ); } ],
		[ 'Thread_BeforeReply', function () { return thread.Reply( 'More.' ); } ],
		[ 'Thread_BeforeMove', function () { return thread.MoveTo( 'The first passage' ); } ],
		[ 'Thread_BeforeDelete', function () { return thread.Delete(); } ],
	] )
	{
		refusing = refusal[ 0 ];
		let error = await refuses( refusal[ 1 ](), 409, 'Not today.' );
		ASSERT.deepEqual( error.Extra, { Plugin: 'house-rules' }, refusal[ 0 ] );
	}
	let other = null;
	refusing = '';
	other = await threads.Add( null, 'To be resolved.' );
	refusing = 'Thread_BeforeResolve';
	await refuses( other.Resolve(), 409, 'Not today.' );
	await refuses( other.Reply( 'Settled.', { Resolve: true } ), 409, 'Not today.' );
	await refuses( threads.Add( null, 'Posted resolved.', { Resolve: true } ), 409, 'Not today.' );
	refusing = '';
	let resolved = await other.Resolve();
	refusing = 'Plan_BeforeTextChange';
	await refuses( resolved.Apply( 'Done.', TEXT + 'Even more.\n', { Revision: 2 } ), 409, 'Not today.' );
	refusing = 'Thread_BeforeApply';
	await refuses( resolved.Apply( 'Done.' ), 409, 'Not today.' );
	refusing = '';
	let kept = await world.Store.ReadPlan( world.PlanId );
	ASSERT.deepEqual( [ kept.Plan.Revision, kept.Threads.length, kept.Threads[ 0 ].Replies.length, kept.Threads[ 1 ].Replies.length, kept.Threads[ 1 ].Applied ], [ 2, 2, 3, 1, null ] );

	// An event that no operation names is a mistake, and says so.
	world.Model.Names.length = 0;
	await ASSERT.rejects( threads.Add( null, 'Unnamed.' ), /the event Thread_BeforeOpen is raised and no operation names it/ );
} );


TEST( 'writes that arrive together on one plan are made one after another, and each comes out whole', async function ( t )
{
	let world = await made();
	cleaned( t, world );
	let threads = await threads_of( world );
	let thread = await threads.Add( 'The first passage', 'The first word.' );

	// Twelve replies and four new threads at once.
	let acts = [];
	for ( let index = 0; index < 12; index++ )
	{
		acts.push( thread.Reply( 'Reply ' + index ) );
	}
	for ( let index = 0; index < 4; index++ )
	{
		acts.push( threads.Add( null, 'Thread ' + index ) );
	}
	let answers = await Promise.all( acts );
	let kept = await world.Store.ReadPlan( world.PlanId );
	ASSERT.equal( kept.Threads.length, 5 );
	let texts = kept.Threads[ 0 ].Replies.map( function ( reply ) { return reply.Text; } );
	ASSERT.equal( texts[ 0 ], 'The first word.' );
	ASSERT.deepEqual( texts.slice( 1 ).sort(), [ ...Array( 12 ).keys() ].map( function ( index ) { return 'Reply ' + index; } ).sort(), 'every reply is kept, once' );
	// One after another: each answer is the thread with one reply more than the one written before it, and its
	// last word is the reply that act wrote.
	let counts = answers.slice( 0, 12 ).map( function ( answer ) { return answer.Replies.Count; } );
	ASSERT.deepEqual( counts.slice().sort( function ( a, b ) { return a - b; } ), [ 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 ], 'each answered as it then was' );
	for ( let index = 0; index < 12; index++ )
	{
		ASSERT.equal( answers[ index ].LastText, 'Reply ' + index );
		ASSERT.equal( texts[ answers[ index ].Replies.Count - 1 ], 'Reply ' + index );
	}
	ASSERT.equal( new Set( kept.Threads.map( function ( one ) { return one.Id; } ) ).size, 5 );

	// Two applies with a new text made from the same revision: one is written, the other is told the text changed.
	let first = await ( await threads.Add( null, 'One change.' ) ).Resolve();
	let second = await ( await threads.Add( null, 'Another change.' ) ).Resolve();
	let results = await Promise.allSettled( [
		first.Apply( 'One.', TEXT + 'One.\n', { Revision: 1 } ),
		second.Apply( 'Another.', TEXT + 'Another.\n', { Revision: 1 } ),
	] );
	ASSERT.deepEqual( results.map( function ( result ) { return result.status; } ), [ 'fulfilled', 'rejected' ] );
	ASSERT.equal( results[ 1 ].reason.Error, 'the text changed since revision 1; reload and apply again' );
	kept = await world.Store.ReadPlan( world.PlanId );
	ASSERT.deepEqual( [ kept.Plan.Revision, kept.Text ], [ 2, TEXT + 'One.\n' ] );
} );
