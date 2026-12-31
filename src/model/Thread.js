'use strict';

// Thread - a thread of a plan, and its replies, as objects of the model (plan The Model's Objects, Step 1). What a
// thread is and does is here: who may, what is checked, the events raised, the write and what is answered. The
// operations thread, reply, resolve, apply, reanchor, delete_thread, list_threads and waiting are faces over it.
//
//   Threads( Core ) -> { Of, Waiting, View, Views, Present }
//     Of( Session, Plan )            async: the plan's threads, a collection
//     Waiting( Session )             async: every thread that waits on the session's participant, across the plans
//                                    they may see; a collection, each thread with its Plan
//     View( Thread )                 what the API answers for a thread: its record with Found, Turn, WaitingOnMe, State
//     Views( Collection )            the same for each of a collection, in its order
//     Present( PlanId, Threads, Text, Account )   async: the same from the store's records, for the operations of
//                                    a plan that are not moved yet
//
//   A collection of threads (Collection.js: Count, Item( Id ), Exists( Id ), each in turn), and:
//     Add( Passage, Text, Options? )   async: a new thread. Passage the words it is on (a string, or { Text, Prefix?,
//                                      Suffix? }), nothing for the whole document; Options.Resolve posts it resolved
//     Where( Status )                  async: the ones of a status (all, contested, resolved, applied, reopened,
//                                      detached, mine), a collection again
//
//   A Thread:
//     Id, Plan (the Plan object), Status, Reopened, Detached, Created                 read
//     By, Text                       who opened it, and their words
//     Passage                        the words it is on; empty for the whole document
//     LastBy, LastText               who spoke last, and their words
//     WaitingOn                      the names it waits on
//     Replies                        a collection, each reply with Id, By, At, Text, Objection
//     Did                            what the act that answered this object did, in words (opened, replied, reopened,
//                                    resolved, applied, moved, deleted); empty for a thread that was only read
//     Reply( Text, Options? )        async. Options.Resolve resolves it in the same write; Options.Objection makes
//                                    the reply an objection to a resolved thread
//     Resolve( Options? )            async. Options.NoPreference takes the recommendation in the last reply
//     Apply( Outcome, NewText?, Options? )   async. NewText the plan's whole new text, made from Options.Revision;
//                                    Options.Passage moves the thread onto the passage the change produced
//     MoveTo( Passage )              async: onto a passage of the current text
//     Delete()                       async
//
// A property holds what was so when the object was made; an object is frozen. An act is waited for and answers the
// thread as it is after the act (Delete: as it was), with its Plan as it is then. A member that will not do what
// was asked throws a Refusal (Refusal.js). Who may, by role, is asked of the session (Session.May) at the start of
// each act; who may by the thread's own rules is Rules.js.

const RULES = require( '../Rules.js' );
const ANCHORS = require( '../Anchors.js' );
const IDS = require( '../Ids.js' );
const INTERACTION = require( '../Interaction.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();		// a Thread object -> { Record, Speakers }: what it was made from

const refuse = REFUSAL.Refuse;


function Threads( Core )
{
	let store = Core.Store;


	//-----------------------------------------------------------------
	// The objects

	function reply_object( reply )
	{
		return Object.freeze( { Id: reply.Id || '', By: RULES.SpeakerOf( reply ) || '', At: reply.At || '', Text: Core.TextOf( reply.Text ), Objection: reply.Objection === true } );
	}


	// A Thread object from its record. Speakers are the ones its turn is read over, as the one who made it gives them.
	function make( session, plan, record, speakers, did )
	{
		let replies = record.Replies || [];
		let first = replies[ 0 ] || {};
		let last = replies[ replies.length - 1 ] || {};
		let plan_id = plan.Id;
		let thread_id = record.Id;
		let object = {
			Id: record.Id,
			Plan: plan,
			Status: record.Status,
			Reopened: !!record.Reopened,
			Detached: !!record.Detached,
			Created: record.Created || '',
			By: RULES.SpeakerOf( first ) || '',
			Text: Core.TextOf( first.Text ),
			Passage: record.Anchor ? Core.TextOf( record.Anchor.Text ) : '',
			LastBy: RULES.SpeakerOf( last ) || '',
			LastText: Core.TextOf( last.Text ),
			WaitingOn: Object.freeze( RULES.Turn( record, speakers ) ),
			Replies: COLLECTION.Collection( replies.map( reply_object ), { Missing: 'no such reply' } ),
			Did: Object.freeze( ( did || [] ).slice() ),
			Reply: async function ( Text, Options )
			{
				return await reply( session, plan_id, thread_id, Text, Options );
			},
			Resolve: async function ( Options )
			{
				return await resolve( session, plan_id, thread_id, Options );
			},
			Apply: async function ( Outcome, NewText, Options )
			{
				return await apply( session, plan_id, thread_id, Outcome, NewText, Options );
			},
			MoveTo: async function ( Passage )
			{
				return await move_to( session, plan_id, thread_id, Passage );
			},
			Delete: async function ()
			{
				return await delete_thread( session, plan_id, thread_id );
			},
		};
		HELD.set( object, { Record: record, Speakers: speakers } );
		return Object.freeze( object );
	}


	function held_of( Thread )
	{
		let held = HELD.get( Thread );
		if ( !held )
		{
			throw new Error( 'not a Thread of the model' );
		}
		return held;
	}


	// A collection of the threads with these records, on a plan. Its turn is read over the speakers seen in them.
	async function collection_of( session, plan, records )
	{
		let speakers = await Core.Speakers( plan.Id, records, session.Participant );
		let items = records.map( function ( record ) { return make( session, plan, record, speakers, [] ); } );
		return COLLECTION.Collection( items, {
			Missing: 'no such thread',
			Members: {
				Add: async function ( Passage, Text, Options )
				{
					return await add( session, plan.Id, Passage, Text, Options );
				},
				Where: async function ( Status )
				{
					let filtered = RULES.Filter( records, Status, speakers, session.Participant.Speaker );
					if ( !filtered )
					{
						refuse( 400, 'unknown status filter "' + Status + '"' );
					}
					return await collection_of( session, plan, filtered );
				},
			},
		} );
	}


	async function Of( Session, Plan )
	{
		return await collection_of( Session, Plan, Core.Plans.Held( Plan ).Threads );
	}


	// Everything waiting on the session's participant, across the plans they may see.
	async function Waiting( Session )
	{
		let participant = Session.Participant;
		let waiting = [];
		let visible = await Core.VisiblePlanIds( participant );
		for ( let listed of await store.ListPlans() )
		{
			if ( visible && !visible.has( listed.Id ) )
			{
				continue;
			}
			let read = await store.ReadPlan( listed.Id );
			if ( !read )
			{
				continue;
			}
			let records = RULES.WaitingOn( participant.Speaker, read.Threads, await Core.Speakers( listed.Id, read.Threads, participant ) );
			if ( !records.length )
			{
				continue;
			}
			let plan = Core.Plans.Make( Session, listed, read.Threads, read.Text, null );
			let speakers = await Core.Speakers( listed.Id, records, participant );
			for ( let record of records )
			{
				waiting.push( make( Session, plan, record, speakers, [] ) );
			}
		}
		return COLLECTION.Collection( waiting, { Missing: 'no such thread' } );
	}


	//-----------------------------------------------------------------
	// What the API answers for a thread

	// One word for the page: contested | reopened | resolved (waiting to be applied) | applied
	function state_of( record )
	{
		if ( record.Status === 'contested' )
		{
			return record.Reopened ? 'reopened' : 'contested';
		}
		return RULES.IsWaiting( record ) ? 'resolved' : 'applied';
	}


	function view_of( record, plain, speakers, name )
	{
		let view = Object.assign( {}, record );
		view.Found = record.Anchor ? ANCHORS.Find( plain, record.Anchor ) : null;
		view.Turn = RULES.Turn( record, speakers );
		view.WaitingOnMe = view.Turn.includes( name );
		view.State = state_of( record );
		return view;
	}


	function View( Thread )
	{
		let held = held_of( Thread );
		let plan = Core.Plans.Held( Thread.Plan );
		return view_of( held.Record, ANCHORS.PlainText( plan.Text ), held.Speakers, plan.Session.Participant.Speaker );
	}


	function Views( Collection )
	{
		let views = [];
		for ( let thread of Collection )
		{
			views.push( View( thread ) );
		}
		return views;
	}


	async function Present( PlanId, Records, Text, Account )
	{
		let plain = ANCHORS.PlainText( Text );
		let speakers = await Core.Speakers( PlanId, Records, Account );
		return Records.map( function ( record ) { return view_of( record, plain, speakers, Account.Speaker ); } );
	}


	//-----------------------------------------------------------------
	// The acts. Each asks the session who may, checks what it was handed, and then, in the plan's queue so that two
	// writes never interleave: reads the plan as it is now, checks the thread's own rules, asks the before event,
	// writes, and gathers the after events. Once written the events are told and the application is told of the change.

	function find_record( read, thread_id )
	{
		return read.Threads.find( function ( candidate ) { return candidate.Id === thread_id; } ) || null;
	}


	// The plan as the store has it now, or a refusal.
	async function read_plan( plan_id )
	{
		let read = await store.ReadPlan( plan_id );
		if ( !read )
		{
			refuse( 404, 'no such plan' );
		}
		return read;
	}


	// The thread answered by an act: made from what the act left, its turn read over the speakers seen in it alone.
	async function answered( session, plan_record, read, text, project, record, did )
	{
		let plan = Core.Plans.Make( session, plan_record, read.Threads, text, project );
		let speakers = await Core.Speakers( plan_record.Id, [ record ], session.Participant );
		return make( session, plan, record, speakers, did );
	}


	// A new thread on a plan, on a passage found in the text or on the whole document. With Resolve (the owner's
	// Comment and resolve), resolved as it is posted, the comment being its outcome.
	async function add( session, plan_id, Passage, Text, Options )
	{
		let participant = session.Participant;
		let options = Options || {};
		let resolve_it = options.Resolve === true;
		let anchor_given = ( typeof Passage === 'string' ) ? ( Passage ? { Text: Passage } : null ) : ( Passage || null );
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		let text = Core.TextOf( Text ).trim();
		if ( !text )
		{
			refuse( 400, 'Text is required' );
		}
		let after = [];
		let made = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			if ( Core.IsDocument( read.Plan ) )
			{
				refuse( 409, 'a Document has no threads' );
			}
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			let anchor = null;
			if ( anchor_given )
			{
				anchor = Core.PlaceAnchor( anchor_given, read.Text );
				if ( !anchor )
				{
					refuse( 400, 'the anchor text was not found in the plan' );
				}
			}
			let at = Core.Now();
			let record = {
				Id: IDS.New( IDS.THREAD ),
				Anchor: anchor,
				Detached: false,
				Status: 'contested',
				Reopened: false,
				Resolved: null,
				Applied: null,
				Created: at,
				Replies: [ Object.assign( { Id: IDS.New( IDS.REPLY ) }, RULES.Stamp( participant, at ), { Text: text } ) ],
			};
			if ( resolve_it )
			{
				let can = RULES.CanResolve( participant, record );
				if ( !can.Ok )
				{
					refuse( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
				}
			}
			// The thread about to be opened is handed as it would be, with no Id: it does not exist yet.
			await Core.Ask( 'Thread_BeforeOpen', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Object.assign( Core.HandedThread( record ), { Id: '' } ), by ], participant );
			if ( resolve_it )
			{
				await Core.Ask( 'Thread_BeforeResolve', project, [ Core.HandedPlan( read.Plan, read.Threads.concat( [ record ] ), project ), Core.HandedThread( record ), by ], participant );
				Object.assign( record, RULES.ResolveEffect( participant, at ) );
			}
			read.Threads.push( record );
			await store.WriteThreads( plan_id, read.Threads );
			await store.UpdatePlan( plan_id, {} );
			let came = Core.PersonsWaited( record, await Core.Speakers( plan_id, read.Threads, participant ) );
			let plan_after = Core.HandedPlan( read.Plan, read.Threads, project );
			let thread_after = Core.HandedThread( record );
			after.push( [ 'Thread_Opened', project, [ plan_after, thread_after, by ] ] );
			if ( resolve_it )
			{
				after.push( [ 'Thread_Resolved', project, [ plan_after, thread_after, by ] ] );
			}
			after = after.concat( Core.WaitingEvents( project, plan_after, thread_after, came ) );
			return await answered( session, read.Plan, read, read.Text, project, record, resolve_it ? [ 'opened', 'resolved' ] : [ 'opened' ] );
		} );
		Core.Tell( after, participant );
		Core.Changed( plan_id, ( made.Status === 'resolved' ) ? 'resolved' : 'thread', made.Id );
		return made;
	}


	// A reply. To a resolved thread it reopens it; a change already applied stays applied. With Resolve (the owner's
	// Reply and resolve), the thread is resolved in the same write, the reply being its outcome. With Objection (plan
	// Parameters of Interaction, Step 4), the reply is an objection to a resolved thread, made in place of applying it
	// and marked Objection; the plan's Pushback says whether it may be made (Rules.CanObject).
	async function reply( session, plan_id, thread_id, Text, Options )
	{
		let participant = session.Participant;
		let options = Options || {};
		let resolve_it = options.Resolve === true;
		let objection = options.Objection === true;
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		let text = Core.TextOf( Text ).trim();
		if ( !text )
		{
			refuse( 400, 'Text is required' );
		}
		if ( objection && resolve_it )
		{
			refuse( 400, 'a reply is an objection or resolves the thread, never both' );
		}
		let after = [];
		let left = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let record = find_record( read, thread_id );
			if ( !record )
			{
				refuse( 404, 'no such thread' );
			}
			if ( objection )
			{
				let may = RULES.CanObject( record, INTERACTION.FilledPersonality( read.Plan.Personality ).Pushback );
				if ( !may.Ok )
				{
					refuse( 409, may.Reason );
				}
			}
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			let waited = Core.PersonsWaited( record, await Core.Speakers( plan_id, read.Threads, participant ) );
			await Core.Ask( 'Thread_BeforeReply', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), text, by ], participant );
			let effect = RULES.ReplyEffect( record );
			if ( effect.Reopen )
			{
				record.Status = effect.Status;
				record.Reopened = effect.Reopened;
				record.Resolved = effect.Resolved;
			}
			let added = Object.assign( { Id: IDS.New( IDS.REPLY ) }, RULES.Stamp( participant, Core.Now() ), { Text: text } );
			if ( objection )
			{
				added.Objection = true;
			}
			record.Replies.push( added );
			if ( resolve_it )
			{
				let can = RULES.CanResolve( participant, record );
				if ( !can.Ok )
				{
					refuse( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
				}
				await Core.Ask( 'Thread_BeforeResolve', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), by ], participant );
				Object.assign( record, RULES.ResolveEffect( participant, Core.Now() ) );
			}
			await store.WriteThreads( plan_id, read.Threads );
			await store.UpdatePlan( plan_id, {} );
			let came = Core.PersonsWaited( record, await Core.Speakers( plan_id, read.Threads, participant ) ).filter( function ( person ) { return !waited.includes( person ); } );
			let plan_after = Core.HandedPlan( read.Plan, read.Threads, project );
			let thread_after = Core.HandedThread( record );
			after.push( [ 'Thread_Replied', project, [ plan_after, thread_after, Core.HandedReply( added ), by ] ] );
			if ( resolve_it )
			{
				after.push( [ 'Thread_Resolved', project, [ plan_after, thread_after, by ] ] );
			}
			after = after.concat( Core.WaitingEvents( project, plan_after, thread_after, came ) );
			let did = [ 'replied' ];
			if ( effect.Reopen )
			{
				did.push( 'reopened' );
			}
			if ( resolve_it )
			{
				did.push( 'resolved' );
			}
			return { Read: read, Project: project, Record: record, Did: did };
		} );
		Core.Tell( after, participant );
		Core.Changed( plan_id, resolve_it ? 'resolved' : ( left.Did.includes( 'reopened' ) ? 'reopened' : 'reply' ), thread_id );
		if ( resolve_it )
		{
			await committed( plan_id, left.Record );
		}
		return await answered( session, left.Read.Plan, left.Read, left.Read.Text, left.Project, left.Record, left.Did );
	}


	// Resolve: the starter or an Owner (plan Multiuser), contested threads only. Resolving accepts the outcome stated
	// in the last reply. Plan Parameters of Interaction, Step 4: after an objection a resolve with no reply is refused
	// (the answer is Reply and resolve), unless it is No preference, which takes the recommendation in the last reply,
	// someone else's, and is kept with the resolve as NoPreference (Rules.CanSettle).
	async function resolve( session, plan_id, thread_id, Options )
	{
		let participant = session.Participant;
		let no_preference = ( Options || {} ).NoPreference === true;
		await session.May( 'resolve', await store.ProjectOf( plan_id ) );
		let after = [];
		let left = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let record = find_record( read, thread_id );
			if ( !record )
			{
				refuse( 404, 'no such thread' );
			}
			let can = RULES.CanSettle( participant, record, no_preference );
			if ( !can.Ok )
			{
				refuse( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
			}
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			await Core.Ask( 'Thread_BeforeResolve', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), by ], participant );
			Object.assign( record, no_preference ? RULES.NoPreferenceEffect( participant, Core.Now() ) : RULES.ResolveEffect( participant, Core.Now() ) );
			await store.WriteThreads( plan_id, read.Threads );
			after.push( [ 'Thread_Resolved', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), by ] ] );
			return { Read: read, Project: project, Record: record };
		} );
		Core.Tell( after, participant );
		Core.Changed( plan_id, 'resolved', thread_id );
		await committed( plan_id, left.Record );
		return await answered( session, left.Read.Plan, left.Read, left.Read.Text, left.Project, left.Record, [ 'resolved' ] );
	}


	// The Work options (plan LLM Tasks, Step 3): a build log the owner resolves is committed when the project's
	// AutoCommit is on (git add -A, git commit: the plan's title the subject, the log's opening reply the body) and
	// pushed after when its GitSync is on; the thread keeps the record as Git. A build log is a whole-document thread
	// opened by a run of a task with Writes files on this plan: the opening reply's Service and Token name match a
	// run record of the plan. A failure leaves the resolve standing. The record is put on the thread's record given.
	async function committed( plan_id, record )
	{
		let git = Core.Git;
		let runs = Core.Runs;
		if ( !git || !runs || record.Anchor || !record.Replies.length )
		{
			return;
		}
		let opener = record.Replies[ 0 ];
		if ( !opener.Service || !opener.Token )
		{
			return;
		}
		let run = runs.List().find( function ( candidate )
		{
			return candidate.Plan && candidate.Plan.Id === plan_id && candidate.Writes === 'files' && candidate.Service === opener.Service && candidate.Token === opener.Token;
		} );
		if ( !run )
		{
			return;
		}
		let project = await store.ProjectOf( plan_id );
		if ( !project || !project.AutoCommit || !project.Path )
		{
			return;
		}
		let read = await store.ReadPlan( plan_id );
		let message = read.Plan.Title + '\n\n' + String( opener.Text || '' ).trim() + '\n';
		let commit = await git.Commit( project.Path, message );
		let kept_record = { Commit: commit.Commit, Branch: commit.Branch, Pushed: null, Error: commit.Ok ? null : last_lines( commit.Output ), At: Core.Now() };
		if ( commit.Ok && commit.Commit && project.GitSync )
		{
			let pushed = await git.Push( project.Path );
			kept_record.Pushed = pushed.Ok;
			if ( !pushed.Ok )
			{
				kept_record.Error = 'push failed: ' + last_lines( pushed.Output );
			}
		}
		await store.Queue( plan_id, async function ()
		{
			let again = await store.ReadPlan( plan_id );
			let kept = again ? find_record( again, record.Id ) : null;
			if ( kept )
			{
				kept.Git = kept_record;
				await store.WriteThreads( plan_id, again.Threads );
			}
		} );
		Core.Changed( plan_id, 'committed', record.Id );
		record.Git = kept_record;
	}


	// The last lines of git's words, for the record.
	function last_lines( text )
	{
		let lines = String( text || '' ).trim().split( /\r?\n/ );
		return lines.slice( -3 ).join( ' ' ) || 'no output';
	}


	// A thread, detached or not, onto a passage of the current text.
	async function move_to( session, plan_id, thread_id, Passage )
	{
		let participant = session.Participant;
		let anchor_given = ( typeof Passage === 'string' ) ? { Text: Passage } : Passage;
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		let after = [];
		let moved = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let record = find_record( read, thread_id );
			if ( !record )
			{
				refuse( 404, 'no such thread' );
			}
			let anchor = Core.PlaceAnchor( anchor_given, read.Text );
			if ( !anchor )
			{
				refuse( 400, 'the anchor text was not found in the plan' );
			}
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			await Core.Ask( 'Thread_BeforeMove', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), Core.TextOf( anchor.Text ), by ], participant );
			record.Anchor = anchor;
			record.Detached = false;
			await store.WriteThreads( plan_id, read.Threads );
			after.push( [ 'Thread_Moved', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), Core.HandedThread( record ), by ] ] );
			return await answered( session, read.Plan, read, read.Text, project, record, [ 'moved' ] );
		} );
		Core.Changed( plan_id, 'anchored', thread_id );
		Core.Tell( after, participant );
		return moved;
	}


	// Delete: the owner's, any thread. The revisions that applied it keep their text and their Thread id.
	async function delete_thread( session, plan_id, thread_id )
	{
		let participant = session.Participant;
		await session.May( 'manage', await store.ProjectOf( plan_id ) );
		let after = [];
		let deleted = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let can = RULES.CanDeleteThread( participant );
			if ( !can.Ok )
			{
				refuse( 403, can.Reason );
			}
			let index = read.Threads.findIndex( function ( candidate ) { return candidate.Id === thread_id; } );
			if ( index < 0 )
			{
				refuse( 404, 'no such thread' );
			}
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			let record = read.Threads[ index ];
			let handed = Core.HandedThread( record );
			await Core.Ask( 'Thread_BeforeDelete', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), handed, by ], participant );
			read.Threads.splice( index, 1 );
			await store.WriteThreads( plan_id, read.Threads );
			await store.UpdatePlan( plan_id, {} );
			after.push( [ 'Thread_Deleted', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), handed, by ] ] );
			return await answered( session, read.Plan, read, read.Text, project, record, [ 'deleted' ] );
		} );
		Core.Changed( plan_id, 'thread-deleted', thread_id );
		Core.Tell( after, participant );
		return deleted;
	}


	// Apply: a resolved thread's outcome goes into the text. With NewText: a new revision tied to the thread, made
	// from Options.Revision (refused when stale). Without: the outcome alone. Options.Passage, when given, points
	// the thread at the passage the change produced.
	async function apply( session, plan_id, thread_id, Outcome, NewText, Options )
	{
		let participant = session.Participant;
		let options = Options || {};
		let passage = ( typeof options.Passage === 'string' ) ? ( options.Passage ? { Text: options.Passage } : null ) : ( options.Passage || null );
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		let outcome = Core.TextOf( Outcome ).trim();
		if ( !outcome )
		{
			refuse( 400, 'Outcome is required' );
		}
		let after = [];
		let applied = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let record = find_record( read, thread_id );
			if ( !record )
			{
				refuse( 404, 'no such thread' );
			}
			let may = RULES.MayApply( participant );
			if ( !may.Ok )
			{
				refuse( 403, may.Reason );
			}
			let can = RULES.CanApply( participant, record );
			if ( !can.Ok )
			{
				refuse( 409, can.Reason );
			}
			let plan = read.Plan;
			let changed_text = ( typeof NewText === 'string' && NewText !== read.Text );
			let text = changed_text ? NewText : read.Text;
			if ( changed_text && options.Revision !== plan.Revision )
			{
				refuse( 409, 'the text changed since revision ' + options.Revision + '; reload and apply again', { Revision: plan.Revision } );
			}
			// The anchor is placed in the text it will point into before anything is written, so a refusal leaves
			// the plan as it was.
			let anchor = passage ? Core.PlaceAnchor( passage, text ) : null;
			if ( passage && !anchor )
			{
				refuse( 400, 'the anchor text was not found in the plan' );
			}
			// An apply that changes the text is two things, and raises the events of both.
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			let plan_before = Core.HandedPlan( plan, read.Threads, project );
			await Core.Ask( 'Thread_BeforeApply', project, [ plan_before, Core.HandedThread( record ), outcome, changed_text ? NewText : '', by ], participant );
			if ( changed_text )
			{
				await Core.Ask( 'Plan_BeforeTextChange', project, [ plan_before, NewText, by ], participant );
			}
			if ( changed_text )
			{
				plan = await store.WriteText( plan_id, { Text: NewText, By: participant.Name, Service: participant.Service, Token: participant.Token, Reason: 'apply', Thread: record.Id } );
				Core.Refind( read.Threads, text );
			}
			if ( anchor )
			{
				record.Anchor = anchor;
				record.Detached = false;
			}
			Object.assign( record, RULES.ApplyEffect( participant, Core.Now(), plan.Revision, plan.Head || null, outcome ) );
			await store.WriteThreads( plan_id, read.Threads );
			let plan_after = Core.HandedPlan( plan, read.Threads, project );
			after.push( [ 'Thread_Applied', project, [ plan_after, Core.HandedThread( record ), by ] ] );
			if ( changed_text )
			{
				after.push( [ 'Plan_TextChanged', project, [ plan_after, by ] ] );
			}
			return await answered( session, plan, read, text, project, record, [ 'applied' ] );
		} );
		Core.Changed( plan_id, 'applied', thread_id );
		Core.Tell( after, participant );
		return applied;
	}


	return {
		Of: Of,
		Waiting: Waiting,
		View: View,
		Views: Views,
		Present: Present,
	};
}


module.exports = {
	Threads: Threads,
};
