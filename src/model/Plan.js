'use strict';

// Plan - a plan or a document, and its revisions, as objects of the model (plan The Model's Objects, Step 2). What
// a plan is and does is here: who may, what is checked, the events raised, the write and what is answered. The
// operations list_plans, create_plan, read_plan, rename_plan, write_text, set_state, write_personality,
// list_revisions, read_revision, report and report_markdown are faces over it. What it does in its project's tree
// (moved, copied, exported, archived, restored, sent to the trash) is in Items.js. Its runs are in Run.js.
//
//   Plans( Core ) -> { Make, Held, IsPlan, List, Inside, Collection, View, Whole, PersonalityView, RevisionView,
//                      RevisionViews }
//     Make( Session, Plan, Threads, Text, Project, Did? ) -> the Plan object, from what the store read
//     Held( Plan )            what the object was made from: { Plan, Threads, Text, Project, Session }
//     IsPlan( Value )         whether a value is a Plan of the model
//     List( Session )         async: every plan and document the session's participant may see, a collection
//     Inside( Session, Project, Id )   async: the plans and documents a folder or a plan holds itself, a collection
//                             whose Add makes the new one there
//     Collection( Session, Plans, Place )   some plans as a collection; Place ({ Project, Parent, Kind }) is where
//                             a plan made through it goes, and of which kind it is
//     View( Plan )            async: what the API answers for a plan: its record with its Tally and StateLine
//     Whole( Plan )           async: what the API answers for a plan read whole: its speakers, its project, whether
//                             it is the project's Readme, its View, its text, its threads, and a plan's Personality
//     PersonalityView( Plan ) what the API answers for a plan's Personality: { Personality, PersonalityText }
//     RevisionView( Revision ), RevisionViews( Collection )   a revision's record, as the API answers it
//
//   A collection of plans (Collection.js: Count, Item( Id or Title ), Exists, each in turn), and:
//     Add( Title, Options? )  async: a new plan or document. Options: Text, Kind (plan or document), State (one of the
//                             project's; an Owner's to give), Project (the first project without it), Parent (a folder,
//                             or a plan for a Subplan; a document goes in the project's Context folder without it)
//
//   A Plan:
//     Id, Kind ('plan' or 'document'), Title, State, Revision, Created, Updated      read
//     Text                    its text at that revision
//     Project                 the Project it is in (Project.js); nothing where it is in none
//     Personality             a plan's { Discretion, Pushback }, the defaults filled in; nothing for a document
//     Contested, Resolved, Applied   how many of its threads are so; Resolved counts the ones still to be applied
//     Did                     what the act that answered this object did, in words (created, renamed, text, state,
//                             personality); empty for a plan that was only read, or where the act changed nothing
//     Threads()               async: its threads, a collection (Thread.js)
//     Parent()                async: the Folder or the Plan it sits in, or the Project at its root
//     Subplans()              async: the plans it holds itself, a collection whose Add makes a Subplan
//     MoveTo( Place, Before? ), CopyTo( Place ), Export()   async: as Items.js says
//     Archive(), Restore()    async: out of the tree into the project's archive, with its Subplans, and back
//     Trash()                 async: to the trash, its Subplans with it; never the Readme
//     Revisions()             async: its revisions, a collection by number, oldest first; each has Number, By, At,
//                             Why, Thread, and Read(), async, which answers the revision with its Text
//     SetTitle( Title )       async: renames it; never the Readme
//     SetState( State )       async: one of its project's states; an Owner's
//     SetText( Text, Revision )   async: its whole new text as a new revision, made from Revision (refused when stale)
//     AppendLine( Line )      async: its text with one line more, as a new revision
//     SetPersonality( Personality )   async: Discretion, Pushback or both, over those kept; an Owner's
//     Report( Format? )       async: the plan, its Subplans and their threads as one page, or as 'markdown'
//     Packable( Llm? )        async: what a run on it could be given (Run.js)
//     Package( Task, Llm, Options? )    async: the prompt a run on it would get, without running it. Options: Text,
//                             Overrides
//     StartRun( Task, Llm, Options? )   async: a run asked for on it; answers the Run (Run.js)
//
// A property holds what was so when the object was made; an object is frozen. An act is waited for and answers the
// plan as it is after the act. What a script writes as plan.State = "Finished" is SetState here: setting a property
// cannot be waited for. A member that will not do what was asked throws a Refusal (Refusal.js). Who may, by role,
// is asked of the session (Session.May) at the start of each act.

const RULES = require( './Rules.js' );
const TREE = require( './Tree.js' );
const INTERACTION = require( './Interaction.js' );
const REPORT = require( './Report.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();			// a Plan object -> what it was made from
const REVISIONS = new WeakMap();	// a revision object -> its record

const refuse = REFUSAL.Refuse;


function Plans( Core )
{
	let store = Core.Store;


	//-----------------------------------------------------------------
	// The objects

	function Make( Session, Plan, Threads, Text, Project, Did )
	{
		let threads = Threads || [];
		let tally = RULES.Tally( Plan, threads, [] );
		let document = Core.IsDocument( Plan );
		let plan_id = Plan.Id;
		let object = {
			Id: Plan.Id,
			Kind: document ? 'document' : 'plan',
			Title: Plan.Title || '',
			State: Plan.State || '',
			Revision: Plan.Revision || 0,
			Created: Plan.Created || '',
			Updated: Plan.Updated || '',
			Text: Text || '',
			Project: Core.Projects.Make( Session, Project ),
			Personality: document ? null : Object.freeze( INTERACTION.FilledPersonality( Plan.Personality ) ),
			Contested: tally.Contested,
			Resolved: tally.Resolved,
			Applied: tally.Applied,
			Did: Object.freeze( ( Did || [] ).slice() ),
			Threads: async function ()
			{
				return await Core.Threads.Of( Session, object );
			},
			Parent: async function ()
			{
				return await Core.Items.ParentOf( Session, Project || null, plan_id );
			},
			Subplans: async function ()
			{
				return await Inside( Session, Project || null, plan_id );
			},
			MoveTo: async function ( Place, Before )
			{
				return await Core.Items.Move( Session, plan_id, Place, Before );
			},
			CopyTo: async function ( Place )
			{
				return await Core.Items.Copy( Session, plan_id, Place );
			},
			Export: async function ()
			{
				return await Core.Items.Export( Session, plan_id );
			},
			Archive: async function ()
			{
				return await Core.Items.Archive( Session, plan_id );
			},
			Restore: async function ()
			{
				return await Core.Items.Restore( Session, plan_id );
			},
			Trash: async function ()
			{
				return await Core.Items.Trash( Session, plan_id );
			},
			Packable: async function ( Llm )
			{
				return await Core.Runs.Packable( Session, Core.Runs.Asked( Project, plan_id, null, Llm ) );
			},
			Package: async function ( Task, Llm, Options )
			{
				return await Core.Runs.Package( Session, Core.Runs.Asked( Project, plan_id, Task, Llm, Options ) );
			},
			StartRun: async function ( Task, Llm, Options )
			{
				return await Core.Runs.Start( Session, Core.Runs.Asked( Project, plan_id, Task, Llm, Options ) );
			},
			Revisions: async function ()
			{
				return await revisions( Session, plan_id );
			},
			SetTitle: async function ( Title )
			{
				return await set_title( Session, plan_id, Title );
			},
			SetState: async function ( State )
			{
				return await set_state( Session, plan_id, State );
			},
			SetText: async function ( NewText, Revision )
			{
				return await set_text( Session, plan_id, NewText, Revision );
			},
			AppendLine: async function ( Line )
			{
				return await append_line( Session, plan_id, Line );
			},
			SetPersonality: async function ( Personality )
			{
				return await set_personality( Session, plan_id, Personality );
			},
			Report: async function ( Format )
			{
				return await report( Session, plan_id, Format );
			},
		};
		HELD.set( object, { Plan: Plan, Threads: threads, Text: Text || '', Project: Project || null, Session: Session } );
		return Object.freeze( object );
	}


	function IsPlan( Value )
	{
		return !!Value && HELD.has( Value );
	}


	function Held( Plan )
	{
		let held = HELD.get( Plan );
		if ( !held )
		{
			throw new Error( 'not a Plan of the model' );
		}
		return held;
	}


	// Every plan and document the session's participant may see, newest change first.
	async function List( Session )
	{
		let participant = Session.Participant;
		let visible = await Core.VisiblePlanIds( participant );
		let project_of = await Core.ProjectsByPlan();
		let items = [];
		for ( let listed of await store.ListPlans() )
		{
			if ( visible && !visible.has( listed.Id ) )
			{
				continue;
			}
			let read = await store.ReadPlan( listed.Id );
			items.push( Make( Session, listed, read ? read.Threads : [], read ? read.Text : '', project_of( listed.Id ) ) );
		}
		return collection_of( Session, items, {} );
	}


	// The plans and documents a folder or a plan holds itself. A new one made through it goes there.
	async function Inside( Session, Project, Id )
	{
		let items = Project ? await Core.Items.Under( Session, Project, Id, [ 'plan', 'document' ] ) : [];
		return collection_of( Session, items, { Project: Project ? Project.Id : undefined, Parent: Id } );
	}


	// Place: where a plan made through the collection goes, over what Add is handed.
	function collection_of( session, items, place )
	{
		return COLLECTION.Collection( items, {
			Keys: [ 'Id', 'Title' ],
			Missing: 'no such plan',
			Members: {
				Add: async function ( Title, Options )
				{
					return await add( session, Title, Object.assign( {}, Options || {}, place ) );
				},
			},
		} );
	}


	//-----------------------------------------------------------------
	// What the API answers for a plan

	async function View( Plan )
	{
		let held = Held( Plan );
		return await Core.Summarize( held.Plan, held.Threads, held.Session.Participant );
	}


	function PersonalityView( Plan )
	{
		let held = Held( Plan );
		return { Personality: INTERACTION.FilledPersonality( held.Plan.Personality ), PersonalityText: INTERACTION.PersonalityLines( held.Plan.Personality ) };
	}


	async function Whole( Plan )
	{
		let held = Held( Plan );
		let participant = held.Session.Participant;
		let project = held.Project;
		let whole = {
			Participants: await Core.Speakers( Plan.Id, held.Threads, participant ),
			Project: project ? { Id: project.Id, Name: project.Name } : null,
			Context: !!( project && project.Context === Plan.Id ),
			Plan: await View( Plan ),
			Text: held.Text,
			Threads: await Core.Threads.Present( Plan.Id, held.Threads, held.Text, participant ),
		};
		if ( !Core.IsDocument( held.Plan ) )
		{
			Object.assign( whole, PersonalityView( Plan ) );
		}
		return whole;
	}


	//-----------------------------------------------------------------
	// Revisions: the record

	function revision_object( session, plan_id, record )
	{
		let object = {
			Number: record.Revision,
			By: RULES.SpeakerOf( record ) || '',
			At: record.At || '',
			Why: record.Reason || '',
			Thread: record.Thread || '',
			Text: ( typeof record.Text === 'string' ) ? record.Text : null,
			Read: async function ()
			{
				let project = await store.ProjectOf( plan_id );
				await session.May( 'read', project );
				let whole = await store.ReadRevision( plan_id, record.Revision );
				if ( !whole )
				{
					refuse( 404, 'no such revision' );
				}
				return revision_object( session, plan_id, whole );
			},
		};
		REVISIONS.set( object, record );
		return Object.freeze( object );
	}


	async function revisions( session, plan_id )
	{
		let project = await store.ProjectOf( plan_id );
		await session.May( 'read', project );
		let records = await store.ListRevisions( plan_id );
		return COLLECTION.Collection( records.map( function ( record ) { return revision_object( session, plan_id, record ); } ), { Keys: [ 'Number' ], Missing: 'no such revision' } );
	}


	function RevisionView( Revision )
	{
		let record = REVISIONS.get( Revision );
		if ( !record )
		{
			throw new Error( 'not a revision of the model' );
		}
		return record;
	}


	function RevisionViews( Collection )
	{
		let views = [];
		for ( let revision of Collection )
		{
			views.push( RevisionView( revision ) );
		}
		return views;
	}


	//-----------------------------------------------------------------
	// The acts. Each asks the session who may, checks what it was handed, and then, in the plan's queue so that two
	// writes never interleave: reads the plan as it is now, asks the before event, writes, and gathers the after
	// events, which are told once it is written. A change that changes nothing raises no event.

	async function read_plan( plan_id )
	{
		let read = await store.ReadPlan( plan_id );
		if ( !read )
		{
			refuse( 404, 'no such plan' );
		}
		return read;
	}


	// A new plan or document in a project, at Parent (a folder, or a plan for a Subplan), else at the project's root
	// (a document: in its Context folder). A plan's State is one of the project's, the first when not given.
	async function add( session, Title, Options )
	{
		let participant = session.Participant;
		let options = Options || {};
		let given = ( options.Project === undefined || options.Project === null ) ? null : String( options.Project );
		await session.May( 'write', given ? await store.ReadProject( given ) : null, 'a Project is needed' );
		let title = Core.TextOf( Title ).trim();
		if ( !title )
		{
			refuse( 400, 'Title is required' );
		}
		let kind = ( options.Kind === undefined ) ? 'plan' : options.Kind;
		if ( kind !== 'plan' && kind !== 'document' )
		{
			refuse( 400, 'Kind must be plan or document' );
		}
		if ( kind === 'document' && options.State !== undefined && options.State !== null )
		{
			refuse( 400, 'a Document has no State' );
		}
		// Where it goes: a project (the first when not named) and a folder in it, or a plan for a Subplan (its root
		// when not named). A document with no Parent goes in the project's Context folder.
		let project_id = given;
		if ( project_id === null )
		{
			let first = ( await store.ListProjects() )[ 0 ];
			project_id = first ? first.Id : null;
		}
		let target = await store.ReadProject( project_id );
		if ( !target )
		{
			refuse( 404, 'no such project' );
		}
		let state = Core.ProjectStates( target )[ 0 ];
		if ( kind === 'plan' && options.State !== undefined )
		{
			let may = RULES.MaySetState( participant );
			if ( !may.Ok )
			{
				refuse( 403, may.Reason );
			}
			let can = RULES.CanSetState( options.State, Core.ProjectStates( target ) );
			if ( !can.Ok )
			{
				refuse( 400, can.Reason );
			}
			state = options.State;
		}
		let parent = ( options.Parent === undefined ) ? null : options.Parent;
		if ( kind === 'document' && parent === null )
		{
			parent = target.ContextFolder || null;
		}
		if ( !TREE.CanHold( target.Items, parent, kind, target.ContextFolder ) )
		{
			refuse( 400, Core.PARENT_REFUSED );
		}
		let by = Core.By( participant );
		await Core.Ask( 'Plan_BeforeCreate', target, [ Core.HandedProject( target ), title, kind, await Core.PlaceAt( target, parent ), by ], participant );
		let plan = await store.CreatePlan( { Project: target.Id, Title: title, Text: Core.TextOf( options.Text ), By: participant.Name, Service: participant.Service, Token: participant.Token, Kind: kind, State: state } );
		let placed = await Core.ChangeProject( target.Id, null, function ( project )
		{
			let node = { Kind: kind, Id: plan.Id };
			if ( !TREE.Insert( project.Items, parent, node, undefined, project.ContextFolder ) )
			{
				TREE.Insert( project.Items, ( kind === 'document' ) ? project.ContextFolder : null, node, undefined, project.ContextFolder );
			}
		} );
		if ( placed.Refused )
		{
			console.error( 'projects: ' + plan.Id + ' was created but not placed: ' + placed.Refused.Error );
		}
		plan = await inherit_personality( target, parent, plan );
		Core.Tell( [ [ 'Plan_Created', target, [ Core.HandedPlan( plan, [], target ), by ] ] ], participant );
		return Make( session, plan, [], Core.TextOf( options.Text ), placed.Refused ? target : placed.Project, [ 'created' ] );
	}


	// A Subplan starts with the Personality of the plan it is under; any other plan starts at the defaults.
	async function inherit_personality( project, parent, plan )
	{
		let found = ( plan.Kind === 'plan' && parent ) ? TREE.Find( project.Items, parent ) : null;
		if ( !found || found.Node.Kind !== 'plan' )
		{
			return plan;
		}
		let above = await store.ReadPlan( parent );
		let personality = INTERACTION.CleanPersonality( above ? above.Plan.Personality : null ).Personality;
		if ( !Object.keys( personality ).length )
		{
			return plan;
		}
		return await store.UpdatePlan( plan.Id, { Personality: personality } );
	}


	// A plan's or document's new title; never the Readme's.
	async function set_title( session, plan_id, Title )
	{
		let participant = session.Participant;
		let project = await store.ProjectOf( plan_id );
		await session.May( 'manage', project );
		let title = Core.TextOf( Title ).trim();
		if ( !title )
		{
			refuse( 400, 'Title is required' );
		}
		if ( Core.IsContextItem( project, plan_id ) )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		let after = [];
		let renamed = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let from = read.Plan.Title;
			let by = Core.By( participant );
			if ( from !== title )
			{
				await Core.Ask( 'Plan_BeforeRename', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), title, by ], participant );
			}
			let plan = await store.UpdatePlan( plan_id, { Title: title } );
			if ( from !== title )
			{
				after.push( [ 'Plan_Renamed', project, [ Core.HandedPlan( plan, read.Threads, project ), from, by ] ] );
			}
			return Make( session, plan, read.Threads, read.Text, project, ( from !== title ) ? [ 'renamed' ] : [] );
		} );
		Core.Tell( after, participant );
		return renamed;
	}


	// A plan's state: one of its project's States, set by an Owner at any time (plan Multiuser).
	async function set_state( session, plan_id, State )
	{
		let participant = session.Participant;
		let project = await store.ProjectOf( plan_id );
		await session.May( 'state', project );
		let may = RULES.MaySetState( participant );
		if ( !may.Ok )
		{
			refuse( 403, may.Reason );
		}
		let can = RULES.CanSetState( State, Core.ProjectStates( project ) );
		if ( !can.Ok )
		{
			refuse( 400, can.Reason );
		}
		let after = [];
		let set = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			if ( Core.IsDocument( read.Plan ) )
			{
				refuse( 409, 'a Document has no State' );
			}
			let from = read.Plan.State || '';
			let by = Core.By( participant );
			if ( from !== State )
			{
				await Core.Ask( 'Plan_BeforeStateChange', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), from, State, by ], participant );
			}
			let plan = await store.UpdatePlan( plan_id, { State: State } );
			if ( from !== State )
			{
				after.push( [ 'Plan_StateChanged', project, [ Core.HandedPlan( plan, read.Threads, project ), from, State, by ] ] );
			}
			return Make( session, plan, read.Threads, read.Text, project, ( from !== State ) ? [ 'state' ] : [] );
		} );
		Core.Tell( after, participant );
		return set;
	}


	// A new revision of the text: no thread's status changes, and an anchor no longer found marks its thread
	// detached. NewText( read ) answers the whole new text from the plan as it is now, or refuses.
	async function write_text( session, plan_id, new_text )
	{
		let participant = session.Participant;
		let after = [];
		let written = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			let text = new_text( read );
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			await Core.Ask( 'Plan_BeforeTextChange', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), text, by ], participant );
			let plan = await store.WriteText( plan_id, { Text: text, By: participant.Name, Service: participant.Service, Token: participant.Token, Reason: 'edit' } );
			Core.Refind( read.Threads, text );
			await store.WriteThreads( plan_id, read.Threads );
			after.push( [ 'Plan_TextChanged', project, [ Core.HandedPlan( plan, read.Threads, project ), by ] ] );
			return Make( session, plan, read.Threads, text, project, [ 'text' ] );
		} );
		Core.Tell( after, participant );
		return written;
	}


	// A manual edit: refused when made from a stale revision.
	async function set_text( session, plan_id, NewText, Revision )
	{
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		if ( typeof NewText !== 'string' )
		{
			refuse( 400, 'Text is required' );
		}
		return await write_text( session, plan_id, function ( read )
		{
			if ( Revision !== read.Plan.Revision )
			{
				refuse( 409, 'the text changed since revision ' + Revision + '; reload and edit again', { Revision: read.Plan.Revision } );
			}
			return NewText;
		} );
	}


	// The text with one line more, whatever its revision is by then.
	async function append_line( session, plan_id, Line )
	{
		await session.May( 'write', await store.ProjectOf( plan_id ) );
		if ( typeof Line !== 'string' )
		{
			refuse( 400, 'Line is required' );
		}
		return await write_text( session, plan_id, function ( read )
		{
			let ended = ( read.Text === '' || read.Text.endsWith( '\n' ) ) ? read.Text : read.Text + '\n';
			return ended + Line + '\n';
		} );
	}


	// A plan's Personality (plan Parameters of Interaction, Step 1): Discretion and Pushback, the ones given over
	// those kept, null putting one back to its default. It makes no revision of the text.
	async function set_personality( session, plan_id, Personality )
	{
		let participant = session.Participant;
		await session.May( 'state', await store.ProjectOf( plan_id ) );
		let may = RULES.MaySetState( participant );
		if ( !may.Ok )
		{
			refuse( 403, 'only an Owner sets a plan\'s Personality' );
		}
		if ( !Personality || typeof Personality !== 'object' || Array.isArray( Personality ) )
		{
			refuse( 400, 'Personality must be an object holding Discretion, Pushback, or both' );
		}
		let after = [];
		let set = await store.Queue( plan_id, async function ()
		{
			let read = await read_plan( plan_id );
			if ( Core.IsDocument( read.Plan ) )
			{
				refuse( 409, 'a Document has no Personality' );
			}
			let merged = INTERACTION.MergePersonality( read.Plan.Personality, Personality );
			if ( merged.Problems.length )
			{
				refuse( 400, merged.Problems.join( '; ' ) );
			}
			let kept = Object.keys( merged.Personality ).length ? merged.Personality : undefined;
			let project = await store.ProjectOf( plan_id );
			let by = Core.By( participant );
			await Core.Ask( 'Plan_BeforePersonalityChange', project, [ Core.HandedPlan( read.Plan, read.Threads, project ), INTERACTION.FilledPersonality( kept ), by ], participant );
			let plan = await store.UpdatePlan( plan_id, { Personality: kept } );
			after.push( [ 'Plan_PersonalityChanged', project, [ Core.HandedPlan( plan, read.Threads, project ), by ] ] );
			return Make( session, plan, read.Threads, read.Text, project, [ 'personality' ] );
		} );
		Core.Tell( after, participant );
		return set;
	}


	// The report (plan Printing and Reporting): the plan, its Subplans and all their threads as one page made for
	// printing, or the same as markdown; anyone who reads the plan reads it.
	async function report( session, plan_id, Format )
	{
		await session.May( 'read', await store.ProjectOf( plan_id ) );
		let composed = await REPORT.Compose( store, Core.Settings, plan_id );
		if ( composed.Error )
		{
			refuse( composed.Status, composed.Error );
		}
		return ( Format === 'markdown' ) ? REPORT.Markdown( composed.Report ) : REPORT.Html( composed.Report, Core.ReportStyle() );
	}


	return {
		Make: Make,
		Held: Held,
		IsPlan: IsPlan,
		List: List,
		Inside: Inside,
		Collection: collection_of,
		View: View,
		Whole: Whole,
		PersonalityView: PersonalityView,
		RevisionView: RevisionView,
		RevisionViews: RevisionViews,
	};
}


module.exports = {
	Plans: Plans,
};
