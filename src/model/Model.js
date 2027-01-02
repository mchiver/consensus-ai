'use strict';

// Model - the object model of Consensus (plan Consensus Object Model; plan The Model's Objects, Step 1). It is made
// once, from the store, the settings and the rest of what Consensus runs over, and it knows nothing of what is
// above it: no HTTP, no page, no script. It owns the model's events (Events.js). An application reaches the objects
// through a session, which acts as one participant.
//
//   Model( { Store, Settings, Users?, Git?, Runs?, Runner?, Plugins?, PluginGate?, PluginDebug?, LlmCheck?, People?,
//            Url?, Guide?, ReportStyle?, Versions? } ) -> { As, Check, Events, Names, Ask, Tell, Threads, Plans, Folders, Items, Projects,
//                                  Trash, Runs, Plugins, Users, Llms, Settings }
//     Runs and Runner are the records of runs (Runs.js) and what carries a run out (Runner.js): the model is handed
//     them and uses them as they are. Plugins, PluginGate and PluginDebug are what runs the plugins (Plugins.js),
//     what asks on their behalf (PluginGate.js) and what debugs one (PluginDebug.js): handed in the same way.
//     Users is the registry of accounts (Users.js). LlmCheck asks a connection's service what it answers; a model
//     handed none checks no connection. People says the Server identifies people; Url() answers the address the API
//     is reached at, and Guide() the guide's text, waited for: what the instructions are made with. ReportStyle()
//     answers the stylesheet the report's page carries, and Versions() { Consensus, Engine }.
//     Plan The Model as a Package, Step 2: the model requires nothing of Consensus outside its folder and reads no
//     file by its place. What is outside is handed in: the plugins it is handed say their Moments, the gate its Scopes
//
//   As( Participant ) -> a session, frozen:
//     Participant                  the one it acts as, as the application made it (Participants.js)
//     May( Action, Project, Missing? )   async: whether the participant may do an action of Roles.js in that
//                                  project (a project as the store reads it, or nothing where there is none); refuses
//                                  when not. Missing is the sentence when there is no project
//     Plan( Id )                   async: a Plan (Plan.js); refuses when there is none, or the participant may not read it
//     Plans()                      async: every plan and document the participant may see, a collection (Plan.js)
//     Project( Id?, Options? )     async: a Project (Project.js): the one with that id, or the one project of a store
//                                  that holds one alone; refuses when there is none, or the participant may not do
//                                  what it is found for (Options.For, an action; read when not given)
//     Projects()                   async: every project the participant may see, a collection (Project.js)
//     Item( Id )                   async: the Folder or the Plan with that id, in whichever project holds it (Items.js)
//     Place( Project, Parent? )    a place in a tree by its ids, for MoveTo and CopyTo (Items.js)
//     Trash()                      async: the trashed items of every project, a collection (Trash.js)
//     Run( Id )                    async: a Run (Run.js), read whole; refuses when there is none
//     Runs( Filter? )              async: the runs, newest first, a collection (Run.js); Filter: { Llm, Project, Task, By }
//     Plugins()                    async: what of the plugins belongs to no project: the debugging, the questions
//                                  and the answers (Plugin.js); the Administrator's and the Managers'
//     Tasks( Project? )            async: the tasks a run can be asked for, a collection (Run.js): the Server's, or
//                                  the ones the project with that id enables
//     Me()                         async: who the participant is to this Server, as the API answers it (Settings.js)
//     Users()                      async: the accounts, a collection (User.js)
//     User( Id )                   async: a User (User.js): the participant's own, or any for one who manages
//     Llms()                       async: the LLM connections, a collection (Llm.js)
//     Llm( Id )                    async: an Llm (Llm.js); refuses when there is none
//     Settings()                   async: the Server's settings (Settings.js); the Administrator's and the Managers'
//     View()                       async: the look that is kept (Settings.js)
//     Instructions()               async: what an LLM is told of this Server, a text (Settings.js)
//     Waiting()                    async: the threads that wait on the participant, a collection (Thread.js)
//
//   Check( Account, Action, Find, Missing? )   async: who may, by role (plan User Management, Step 3), in the one place
//     it is asked. The owner account of a Local server passes; anyone else is checked against the action and their
//     role in the project Find() answers (asked only when the action is a project's). The server's own actions are
//     the Administrator's and the Managers'. Answers { Role, ProjectId }, or refuses; the account carries the role
//     found as ProjectRole, for the rules (Rules.js). Missing is the sentence when Find() answers nothing.
//   Events                         the model's events (Events.js)
//   Names                          the names of the events that may be raised; a name not among them is a mistake
//   Ask( Name, Project, Values, Participant )   async: the before event; answers the listener's refusal
//                                  ({ Sentence, Plugin? }), or null
//   Tell( After, Participant )     the after events, in order, each [ Name, Project, Values ]; nothing waits
//   Threads, Plans, Folders, Items, Projects, Trash, Runs, Plugins, Users, Llms, Settings   what the faces need of each object: View and the rest
//   CONTEXT_KEPT, PARENT_REFUSED   two sentences of refusal that more than one object says

const RULES = require( './Rules.js' );
const ANCHORS = require( './Anchors.js' );
const PARTICIPANTS = require( './Participants.js' );
const TREE = require( './Tree.js' );
const ROLES = require( './Roles.js' );
const INTERACTION = require( './Interaction.js' );
const MODEL_EVENTS = require( './Events.js' );
const REFUSAL = require( './Refusal.js' );
const THREAD = require( './Thread.js' );
const PLAN = require( './Plan.js' );
const PROJECT = require( './Project.js' );
const FOLDER = require( './Folder.js' );
const ITEMS = require( './Items.js' );
const TRASH = require( './Trash.js' );
const RUN = require( './Run.js' );
const PLUGIN = require( './Plugin.js' );
const USER = require( './User.js' );
const LLM = require( './Llm.js' );
const SETTINGS = require( './Settings.js' );

const CONTEXT_KEPT = 'the Context folder and its Readme stay as they are: never renamed, moved, copied or deleted';
const PARENT_REFUSED = 'Parent is not a folder of the project, or a plan (which holds plans only); a document goes in the Context folder, which holds documents only';

const refuse = REFUSAL.Refuse;


function Model( Context )
{
	let context = Context || {};
	let store = context.Store;
	let settings = context.Settings;
	let users = context.Users || null;
	let model_events = MODEL_EVENTS.Events();
	let event_names = MODEL_EVENTS.NAMES.slice();	// the model's own events (Events.js, NAMES); a model raises no other


	//-----------------------------------------------------------------
	// Small things

	function now()
	{
		return new Date().toISOString();
	}


	// What stands in for what the model was not handed.
	async function no_check()
	{
		throw new Error( 'this model was handed nothing that asks a connection\'s service' );
	}


	function no_text()
	{
		return '';
	}


	function no_versions()
	{
		return { Consensus: null, Engine: null };
	}



	function text_of( value )
	{
		return ( typeof value === 'string' ) ? value : '';
	}


	// A Document is edited and kept like a Plan, but has no threads and no state.
	function is_document( plan )
	{
		return plan.Kind === 'document' || plan.Kind === 'context';
	}


	// The settings' States: the default list for a new project (plan Run Shapes, Step 2: each project keeps its own).
	function states()
	{
		return PARTICIPANTS.States( settings );
	}


	function project_states( project )
	{
		if ( project && Array.isArray( project.States ) && project.States.length )
		{
			return project.States;
		}
		return states();
	}


	// The names of the fields that are not in Given what they are in Kept. Nothing, null, false and no text are one.
	function changed_fields( kept, given, fields )
	{
		function plain( value )
		{
			return ( value === undefined || value === null || value === false || value === '' ) ? 'null' : JSON.stringify( value );
		}
		return fields.filter( function ( field ) { return plain( kept[ field ] ) !== plain( given[ field ] ); } );
	}


	// The Context folder or the Readme of a project.
	function is_context_item( project, id )
	{
		return !!project && ( id === project.Context || id === project.ContextFolder );
	}


	//-----------------------------------------------------------------
	// Projects: each holds a tree of folders and items (Tree.js). Writes to one project run through its queue;
	// a write that names a Version is refused (409) when the project has moved on, as a stale revision is.

	function project_queue( id )
	{
		return 'project:' + id;
	}


	// Change( project ) edits the project in place, or returns a refusal ({ Refused: { Status, Error, Extra } }) to
	// leave it as it was. Returns { Project } or such a refusal, as a value.
	async function change_project( id, version, change )
	{
		return await store.Queue( project_queue( id ), async function ()
		{
			let project = await store.ReadProject( id );
			if ( !project )
			{
				return { Refused: { Status: 404, Error: 'no such project' } };
			}
			if ( version !== null && version !== undefined && version !== project.Version )
			{
				return { Refused: { Status: 409, Error: 'the project changed since version ' + version + '; reload and try again', Extra: { Version: project.Version } } };
			}
			let outcome = await change( project );
			if ( outcome && outcome.Refused )
			{
				return outcome;
			}
			return { Project: await store.WriteProject( project ) };
		} );
	}


	// The same for a member of the model: a refusal is thrown, and the project as it was written is answered.
	async function changed_project( id, version, change )
	{
		let result = await change_project( id, version, change );
		if ( result.Refused )
		{
			refuse( result.Refused.Status, result.Refused.Error, result.Refused.Extra );
		}
		return result.Project;
	}


	// Which project a plan is in, for the plans of every project at once: answers a function of a plan's id.
	async function projects_by_plan()
	{
		let by_plan = {};
		for ( let project of await store.ListProjects() )
		{
			for ( let id of TREE.ItemIds( project.Items || [] ).concat( TREE.ItemIds( project.Archive || [] ) ) )
			{
				by_plan[ id ] = project;
			}
			if ( project.Context )
			{
				by_plan[ project.Context ] = project;
			}
		}
		return function ( plan_id )
		{
			return by_plan[ plan_id ] || null;
		};
	}


	//-----------------------------------------------------------------
	// Who may, by role

	async function Check( Account, Action, Find, Missing )
	{
		if ( Account.Role === 'owner' )
		{
			Account.ProjectRole = 'Owners';
			return { Role: 'Owners', ProjectId: null };
		}
		if ( Action === 'open' || Action === 'list' || Action === 'self' )
		{
			return { Role: null, ProjectId: null };
		}
		let manages = !!( Account.Admin || Account.Manager );
		if ( Action === 'admin' )
		{
			if ( manages )
			{
				return { Role: null, ProjectId: null };
			}
			refuse( 403, 'the Administrator\'s and the Managers\'' );
		}
		let project = await Find();
		if ( !project )
		{
			refuse( 404, Missing || 'no such project' );
		}
		// An unmounted project (plan Rearchitecturation, Step 5) is the Administrator's and the Managers' alone: to
		// anyone else it is not there.
		if ( project.Mounted !== true && !manages )
		{
			refuse( 404, 'no such project' );
		}
		let role = ROLES.RoleOf( project, Account.Id );
		if ( ( Action === 'roles' || Action === 'settings' ) && manages )
		{
			return { Role: role, ProjectId: null };
		}
		if ( !role || !ROLES.Allows( role, Action ) )
		{
			refuse( 403, ROLES.Reason( role, Action ) );
		}
		Account.ProjectRole = role;
		return { Role: role, ProjectId: project.Id };
	}


	// Management (plan The Server, Step 2): the owner, the Administrator and the Managers.
	function may_manage( account )
	{
		return !!account && ( account.Role === 'owner' || account.Admin === true || account.Manager === true );
	}


	// The projects an account sees: every one for the Administrator; for anyone else the mounted ones (plan
	// Rearchitecturation, Step 5: the registry entry's switch) they hold a role in.
	async function visible_projects( account )
	{
		let projects = await store.ListProjects();
		if ( may_manage( account ) )
		{
			return projects;
		}
		return projects.filter( function ( project ) { return project.Mounted === true && !!ROLES.RoleOf( project, account.Id ); } );
	}


	// The ids of the plans in the projects an account sees; null when every plan.
	async function visible_plan_ids( account )
	{
		if ( may_manage( account ) )
		{
			return null;
		}
		let ids = new Set();
		for ( let project of await visible_projects( account ) )
		{
			for ( let id of TREE.ItemIds( project.Items || [] ).concat( TREE.ItemIds( project.Archive || [] ) ) )
			{
				ids.add( id );
			}
			if ( project.Context )
			{
				ids.add( project.Context );
			}
		}
		return ids;
	}


	//-----------------------------------------------------------------
	// The speakers the rules run over (Participants.SeenSpeakers): the owner, one per LLM connection, the Owners of the
	// plan's project (plan Multiuser), and everyone seen in the threads given.

	async function speakers( plan_id, threads, account )
	{
		return PARTICIPANTS.SeenSpeakers( settings, threads || [], account || null, await owners_of( plan_id ) );
	}


	// The accounts in the Owners folder of the project holding a plan, each { Name, Display }; none without a registry.
	async function owners_of( plan_id )
	{
		let project = plan_id ? await store.ProjectOf( plan_id ) : null;
		if ( !project || !users )
		{
			return [];
		}
		let owners = [];
		for ( let id of ROLES.Clean( project.Roles ).Owners )
		{
			let record = users.Get( id );
			if ( record )
			{
				owners.push( { Name: record.Login, Display: record.Display || record.Login } );
			}
		}
		return owners;
	}


	// The people a thread waits on: the names of its turn that are no LLM speaker.
	function persons_waited( thread, participants )
	{
		let turn = RULES.Turn( thread, participants );
		return participants.filter( function ( one ) { return one.Role !== 'llm' && turn.includes( one.Name ); } ).map( function ( one ) { return one.Name; } );
	}


	// A plan's record as the API answers it: with its Tally and its StateLine, for the account asking.
	async function summarize( plan, threads, account )
	{
		let tally = RULES.Tally( plan, threads, await speakers( plan.Id, threads, account ) );
		let line = is_document( plan ) ? 'a document' : RULES.StateLine( tally, account.Speaker );
		return Object.assign( {}, plan, { Tally: tally, StateLine: line } );
	}


	//-----------------------------------------------------------------
	// Anchors

	// After any text change: every anchor is re-found. A context match moves the anchor to the new words.
	function refind( threads, text )
	{
		let plain = ANCHORS.PlainText( text );
		for ( let thread of threads )
		{
			if ( !thread.Anchor )
			{
				continue;
			}
			let found = ANCHORS.Find( plain, thread.Anchor );
			if ( !found )
			{
				thread.Detached = true;
				continue;
			}
			thread.Detached = false;
			if ( found.Method === 'context' )
			{
				thread.Anchor = ANCHORS.Make( plain, found.Start, found.End );
			}
		}
	}


	// An anchor as it was handed: at least Text, found in the current text. Returns the stored anchor or null.
	function place_anchor( anchor, text )
	{
		if ( !anchor || !anchor.Text )
		{
			return null;
		}
		let plain = ANCHORS.PlainText( text );
		let found = ANCHORS.Find( plain, { Text: anchor.Text, Prefix: text_of( anchor.Prefix ), Suffix: text_of( anchor.Suffix ) } );
		if ( !found || found.Method !== 'exact' )
		{
			return null;
		}
		return ANCHORS.Make( plain, found.Start, found.End );
	}


	//-----------------------------------------------------------------
	// What an event is handed (plan The Model's Events): each thing as a listener reads it, last the one who did it.

	// A plan: what it is, its count of threads by status, and its project.
	function handed_plan( plan, threads, project )
	{
		let tally = RULES.Tally( plan, threads || [], [] );
		let personality = INTERACTION.FilledPersonality( plan.Personality );
		return {
			Id: plan.Id,
			Title: plan.Title,
			State: plan.State || '',
			Revision: plan.Revision || 0,
			Created: plan.Created || '',
			Updated: plan.Updated || '',
			Threads: tally.Total,
			Contested: tally.Contested,
			Reopened: tally.Reopened,
			Resolved: tally.Resolved,
			Applied: tally.Applied,
			Detached: tally.Detached,
			Kind: is_document( plan ) ? 'document' : 'plan',
			Discretion: personality.Discretion,
			Pushback: personality.Pushback,
			Project: handed_project( project ),
		};
	}


	function handed_project( project )
	{
		return { Id: project ? project.Id : '', Name: project ? project.Name : '' };
	}


	// A folder as an event is handed it: Items is how many it holds itself.
	function handed_folder( node, project )
	{
		return { Id: node.Id || '', Name: node.Name || '', Items: Array.isArray( node.Items ) ? node.Items.length : 0, Project: handed_project( project ) };
	}


	// A place in a project's tree: the folder or the plan with the id Parent, or the project itself for its root.
	// Kind is folder, plan or project; a plan's Name is its title where the place was read with it.
	function handed_place( project, parent, title )
	{
		let found = ( project && parent ) ? TREE.Find( project.Items, parent ) : null;
		if ( !found )
		{
			return { Kind: 'project', Id: project ? project.Id : '', Name: project ? project.Name : '' };
		}
		return { Kind: ( found.Node.Kind === 'folder' ) ? 'folder' : 'plan', Id: found.Node.Id, Name: found.Node.Name || title || '' };
	}


	// The place with the id Parent in a project's tree, read with its title when it is a plan.
	async function place_at( project, parent )
	{
		let place = handed_place( project, parent, '' );
		if ( place.Kind === 'plan' )
		{
			let read = await store.ReadPlan( place.Id );
			place.Name = read ? read.Plan.Title : '';
		}
		return place;
	}


	function handed_reply( reply )
	{
		return { Id: reply.Id || '', By: RULES.SpeakerOf( reply ) || '', At: reply.At || '', Text: text_of( reply.Text ), Objection: reply.Objection === true };
	}


	// A thread: its status, the passage it is on, who opened it and who spoke last.
	function handed_thread( thread )
	{
		let replies = thread.Replies || [];
		let first = replies[ 0 ] || {};
		let last = replies[ replies.length - 1 ] || {};
		return {
			Id: thread.Id,
			Status: thread.Status,
			Reopened: !!thread.Reopened,
			Detached: !!thread.Detached,
			Anchor: thread.Anchor ? text_of( thread.Anchor.Text ) : '',
			Created: thread.Created || '',
			By: RULES.SpeakerOf( first ) || '',
			Text: text_of( first.Text ),
			Replies: replies.length,
			LastBy: RULES.SpeakerOf( last ) || '',
			LastText: text_of( last.Text ),
		};
	}


	// Who did it, as a listener is told: the speaker.
	function by_of( participant )
	{
		return participant.Speaker || participant.Name || '';
	}


	// Who set an event going, for a question a plugin may come to ask: the speaker, and whether it is an agent.
	function cause_of( participant )
	{
		return { By: participant ? by_of( participant ) : '', Agent: !!( participant && participant.Service ) };
	}


	// What an event is handed: the project it happens in (null for what belongs to no project), the values a
	// listener's procedure is called with, and who set it going.
	function handed_of( project, values, participant )
	{
		return { Project: project, Values: values, Cause: cause_of( participant ), With: null };
	}


	// The after events of a thread that came to wait on people: one for each person.
	function waiting_events( project, plan, thread, came )
	{
		return came.map( function ( person ) { return [ 'Thread_WaitingOnPerson', project, [ plan, thread, person ] ]; } );
	}


	//-----------------------------------------------------------------
	// Raising the events

	function known_event( name )
	{
		if ( !event_names.includes( name ) )
		{
			throw new Error( 'the event ' + name + ' is raised and no operation names it in its Events' );
		}
	}


	// Before an act: its before event is asked, once what was handed is checked and before anything is written.
	async function Ask( Name, Project, Values, Participant )
	{
		known_event( Name );
		return await model_events.Ask( Name, handed_of( Project, Values, Participant ) );
	}


	// The same for a member of the model: a listener's refusal is thrown, 409 with its sentence.
	async function ask_or_refuse( name, project, values, participant )
	{
		let stopped = await Ask( name, project, values, participant );
		if ( stopped )
		{
			refuse( 409, stopped.Sentence, { Plugin: stopped.Plugin } );
		}
	}


	// After an act: its after events are told, in the order given. Nothing waits for the listeners. An event is
	// [ Name, Project, Values ], and may have a fourth: what else changed with it ({ Plans: ids, Projects: ids }),
	// handed as With beside the values, for a listener that shows what changed.
	function Tell( After, Participant )
	{
		for ( let event of After )
		{
			known_event( event[ 0 ] );
			let handed = handed_of( event[ 1 ], event[ 2 ], Participant );
			handed.With = event[ 3 ] || null;
			model_events.Tell( event[ 0 ], handed );
		}
	}


	//-----------------------------------------------------------------
	// The objects, and what each is given of the model

	let core = {
		Store: store,
		Settings: settings,
		CONTEXT_KEPT: CONTEXT_KEPT,
		PARENT_REFUSED: PARENT_REFUSED,
		ProjectStates: project_states,
		ProjectQueue: project_queue,
		VisibleProjects: visible_projects,
		Users: users,
		IsContextItem: is_context_item,
		ChangeProject: change_project,
		ChangedProject: changed_project,
		HandedFolder: handed_folder,
		HandedPlace: handed_place,
		Folders: null,
		Items: null,
		Trash: null,
		ProjectsByPlan: projects_by_plan,
		HandedProject: handed_project,
		PlaceAt: place_at,
		Projects: null,
		Git: context.Git || null,
		RunRecords: context.Runs || null,
		Runner: context.Runner || null,
		MayManage: may_manage,
		Runs: null,
		PluginsHost: context.Plugins || null,
		PluginGate: context.PluginGate || null,
		PluginDebug: context.PluginDebug || null,
		Names: event_names,
		Plugins: null,
		LlmCheck: context.LlmCheck || no_check,
		People: context.People === true,
		Url: context.Url || null,
		Guide: context.Guide || no_text,
		ReportStyle: context.ReportStyle || no_text,
		Versions: context.Versions || no_versions,
		PluginMoments: ( context.Plugins && context.Plugins.Moments ) || {},
		PluginScopes: ( context.PluginGate && context.PluginGate.Scopes ) || [],
		Events: model_events,
		States: states,
		ChangedFields: changed_fields,
		HandedOf: handed_of,
		Accounts: null,
		Llms: null,
		ServerSettings: null,
		Now: now,
		TextOf: text_of,
		IsDocument: is_document,
		By: by_of,
		Speakers: speakers,
		PersonsWaited: persons_waited,
		Summarize: summarize,
		VisiblePlanIds: visible_plan_ids,
		PlaceAnchor: place_anchor,
		Refind: refind,
		HandedPlan: handed_plan,
		HandedThread: handed_thread,
		HandedReply: handed_reply,
		WaitingEvents: waiting_events,
		Ask: ask_or_refuse,
		Tell: Tell,
		Threads: null,
		Plans: null,
	};
	core.Projects = PROJECT.Projects( core );
	core.Plans = PLAN.Plans( core );
	core.Folders = FOLDER.Folders( core );
	core.Items = ITEMS.Items( core );
	core.Trash = TRASH.Trash( core );
	core.Threads = THREAD.Threads( core );
	core.Runs = RUN.Runs( core );
	core.Plugins = PLUGIN.Plugins( core );
	core.Accounts = USER.Users( core );
	core.Llms = LLM.Llms( core );
	core.ServerSettings = SETTINGS.Settings( core );


	//-----------------------------------------------------------------
	// A session

	function As( Participant )
	{
		let session = {
			Participant: Participant,
			May: async function ( Action, Project, Missing )
			{
				return await Check( Participant, Action, async function () { return Project || null; }, Missing );
			},
			Plan: async function ( Id )
			{
				let id = ( Id === undefined || Id === null ) ? '' : String( Id );
				let project = await store.ProjectOf( id );
				await session.May( 'read', project );
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				return core.Plans.Make( session, read.Plan, read.Threads, read.Text, project );
			},
			Plans: async function ()
			{
				return await core.Plans.List( session );
			},
			Project: async function ( Id, Options )
			{
				return await core.Projects.Find( session, Id, Options );
			},
			Projects: async function ()
			{
				return await core.Projects.List( session );
			},
			Item: async function ( Id )
			{
				return await core.Items.Find( session, Id );
			},
			Place: function ( Project, Parent )
			{
				return core.Items.Place( Project, Parent );
			},
			Trash: async function ()
			{
				return await core.Trash.Of( session );
			},
			Run: async function ( Id )
			{
				return await core.Runs.Find( session, Id );
			},
			Runs: async function ( Filter )
			{
				return await core.Runs.List( session, Filter );
			},
			Plugins: async function ()
			{
				return await core.Plugins.Server( session );
			},
			Tasks: async function ( Project )
			{
				return await core.Runs.Tasks( session, Project );
			},
			Me: async function ()
			{
				return await core.ServerSettings.Me( session );
			},
			Users: async function ()
			{
				return await core.Accounts.List( session );
			},
			User: async function ( Id )
			{
				return await core.Accounts.Find( session, Id );
			},
			Llms: async function ()
			{
				return await core.Llms.List( session );
			},
			Llm: async function ( Id )
			{
				return await core.Llms.Find( session, Id );
			},
			Settings: async function ()
			{
				return await core.ServerSettings.Read( session );
			},
			View: async function ()
			{
				return await core.ServerSettings.Look( session );
			},
			Instructions: async function ()
			{
				return await core.ServerSettings.Instructions( session );
			},
			Waiting: async function ()
			{
				return await core.Threads.Waiting( session );
			},
		};
		return Object.freeze( session );
	}


	return {
		As: As,
		Check: Check,
		Events: model_events,
		Names: event_names,
		Ask: Ask,
		Tell: Tell,
		Threads: core.Threads,
		Plans: core.Plans,
		Folders: core.Folders,
		Items: core.Items,
		Projects: core.Projects,
		Trash: core.Trash,
		Runs: core.Runs,
		Plugins: core.Plugins,
		Users: core.Accounts,
		Llms: core.Llms,
		Settings: core.ServerSettings,
	};
}


module.exports = {
	Model: Model,
	CONTEXT_KEPT: CONTEXT_KEPT,
	PARENT_REFUSED: PARENT_REFUSED,
};
