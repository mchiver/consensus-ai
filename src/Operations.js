'use strict';

// Operations - every operation of Consensus defined once and performed by one function (plan MCP Server, Step 1).
// The REST API (Api.js), the MCP server and the run's tools are faces of this one definition: none has an operation
// of its own. Every rule lives here or in Rules.js, none in a client. Writes to one plan run through the store's queue.
// The server holds the core of Consensus only (plan Consensus Desktop, Step 1): projects and their trees, plans with
// their threads and revisions, documents, the turn (waiting), export and import, and the settings. The LLM takes part
// through the operations as a participant, from wherever it runs. Plan Run Shapes, Step 3: the server runs the LLMs
// too: the connections (each a participant of this server) and the runs are operations here, over Llms.js, Runner.js
// and Runs.js. Each project has a Context folder (project.ContextFolder), first in its tree, holding its Readme
// (project.Context) and any other document: a document goes nowhere else, and that folder holds nothing else. Neither
// the folder nor the Readme is renamed, moved, copied or deleted.
//
//   Operations( Context ) -> { List, Get( Name ), Perform( Name, Participant, Arguments ), Shared }
//     Context = { Store, Settings, Events, Runs?, Runner?, Git?, Users?, Clerk?, Plugins? }, as Api.Attach takes it
//     List: the operations, each { Name, Method, Path, Description, Parameters, Action, Status, Perform }:
//       Name        the operation's name, lower_case (read_plan, reply, apply, set_state, create_project ...)
//       Method/Path the REST route it is served at (the path's :params are arguments too, by the names Api.js maps)
//       Description one or two sentences a model can read
//       Parameters  { Field: { Type, Required?, Description? } }: the arguments, by name
//       Action      what Roles.js checks it against (read, write, resolve, state, manage, roles, press, admin, self,
//                   list, open), from the route table, so the two cannot drift
//       Status      the status a plain answer is sent with (200 unless the operation creates something: 201)
//       Perform( Participant, Arguments ) -> the JSON the route answers, or an Answer (below); throws a Refusal
//     Perform( Name, Participant, Arguments ): the same, by name; an unknown name is a Refusal 404
//     Shared: { RolesOf, NeededPlan, ClearRoles }, what the API's identify and Clerk's webhook need of this module;
//             and PluginsSettled(), which resolves when the plugins told of a moment have all run (the tests wait on it)
//   Refusal( Status, Message, Extra? )   the error an operation throws: { Status, Error, Extra }; the route sends it
//   Answer( Status, Body, Type? )        an answer with its own status, or a text with a content type (the reports)
//   IsRefusal( error ), IsAnswer( value )

const RULES = require( './Rules.js' );
const ANCHORS = require( './Anchors.js' );
const PARTICIPANTS = require( './Participants.js' );
const TREE = require( './Tree.js' );
const PORT = require( './ProjectPort.js' );
const IDS = require( './Ids.js' );
const LLMS = require( './Llms.js' );
const TASKS = require( './Tasks.js' );
const ROLES = require( './Roles.js' );
const LLM = require( './Llm.js' );
const REPORT = require( './Report.js' );
const INSTRUCTIONS = require( './Instructions.js' );
const VIEW = require( './View.js' );
const INTERACTION = require( './Interaction.js' );
const PLUGINS = require( './Plugins.js' );
const PLUGIN_GATE = require( './PluginGate.js' );
const MODEL_EVENTS = require( './model/Events.js' );

const CONNECTIONS_HOST_LINE = 'Connections are managed by the Server';		// plan Rearchitecturation, Step 4
const SETTINGS_HOST_LINE = 'The settings are managed by the Server';
const SESSION_TOKEN_PREFIX = 'LLM session: ';		// plan The Server, Step 5
const VERSION = require( '../package.json' ).version;

const ACTIVITY_LIMIT = 200;	// the entries an account's activity page lists
const PARENT_REFUSED = 'Parent is not a folder of the project, or a plan (which holds plans only); a document goes in the Context folder, which holds documents only';
const CONTEXT_KEPT = 'the Context folder and its Readme stay as they are: never renamed, moved, copied or deleted';
const RUN_ID = /^[a-z0-9-]+$/;


//---------------------------------------------------------------------
// Refusal: what an operation throws when it will not do what was asked. Status the HTTP status the route answers,
// Error the sentence, Extra more fields for the answer ({ Revision }, { Problems }, { Plan } ...).

class Refusal extends Error
{
	constructor( Status, Message, Extra )
	{
		super( Message );
		this.Status = Status;
		this.Error = Message;
		this.Extra = Extra || null;
	}
}


function IsRefusal( error )
{
	return error instanceof Refusal;
}


// Answer: a result that is not the plain JSON at the operation's Status: another status (a project opened rather
// than created), or a text with a content type (the reports).
function Answer( Status, Body, Type )
{
	return { Answer: true, Status: Status, Body: Body, Type: Type || null };
}


function IsAnswer( value )
{
	return !!value && value.Answer === true && typeof value.Status === 'number';
}


//---------------------------------------------------------------------
// Operations( Context ): the definition and the implementation over the store, the settings and the rest.

function Operations( Context )
{
	let store = Context.Store;
	let settings = Context.Settings;
	let events = Context.Events;
	let runs = Context.Runs || null;
	let runner = Context.Runner || null;
	let git = Context.Git || null;
	let users = Context.Users || null;
	let plugins = Context.Plugins || null;	// plan Plugins, Step 1 (Plugins.js)
	let model_events = MODEL_EVENTS.Events();	// plan The Model's Events, Step 1 (model/Events.js)
	let plugin_gate = Context.PluginGate || null;	// plan Plugins, Step 2 (PluginGate.js)
	let plugin_debug = Context.PluginDebug || null;	// plan Debugging Plugins, Step 2 (PluginDebug.js): a Sidecar's alone
	let event_names = [];		// every event an operation says it raises (its Events), each once, in the order defined
	let list = [];
	let by_name = {};

	// The plugins are a listener of the model's events, and the only one so far. They are given the names of the
	// events too, which fill as the operations are defined: a plugin's procedures are found by them.
	if ( plugins )
	{
		plugins.Listen( model_events, event_names );
	}

	// A run starts and ends in its own time (Runs.js), so its two after events are told from what the runs say
	// (plan The Model's Events, Step 3): run_changed, below.
	let runs_running = {};		// run id -> true, for each run whose start was told
	let runs_told = Promise.resolve();
	if ( runs )
	{
		runs.OnChange( run_changed );
	}


	// define: one operation into the list, its Action read from the route table over a sample of its path (every
	// :param an id that matches each pattern, run-x), so the action is the one the API checks.
	function define( operation )
	{
		if ( by_name[ operation.Name ] )
		{
			throw new Error( 'the operation ' + operation.Name + ' is defined twice' );
		}
		let sample = operation.Path.replace( /:[a-z]+/g, 'run-x' );
		operation.Action = ROLES.Rule( operation.Method, sample ).Action;
		operation.Status = operation.Status || 200;
		operation.Parameters = operation.Parameters || {};
		operation.Events = operation.Events || [];
		for ( let name of operation.Events )
		{
			if ( !event_names.includes( name ) )
			{
				event_names.push( name );
			}
		}
		list.push( operation );
		by_name[ operation.Name ] = operation;
	}


	function Get( Name )
	{
		return by_name[ Name ] || null;
	}


	async function Perform( Name, Participant, Arguments )
	{
		let operation = Get( Name );
		if ( !operation )
		{
			throw new Refusal( 404, 'no such operation: ' + Name );
		}
		return await operation.Perform( Participant, Arguments || {} );
	}


	//-----------------------------------------------------------------
	// Helpers

	// refuse: the operation stops here with a Refusal.
	function refuse( status, message, extra )
	{
		throw new Refusal( status, message, extra );
	}


	// A refusal from a function the operations share, as a value: sent() turns it into a Refusal.
	function refused( status, message, extra )
	{
		return { Refused: { Status: status, Error: message, Extra: extra } };
	}


	function sent( result )
	{
		if ( result && result.Refused )
		{
			throw new Refusal( result.Refused.Status, result.Refused.Error, result.Refused.Extra );
		}
		return result;
	}


	function find_thread( read, thread_id )
	{
		return read.Threads.find( function ( candidate ) { return candidate.Id === thread_id; } ) || null;
	}


	function now()
	{
		return new Date().toISOString();
	}


	// A new global id of Kind (Ids.js).
	function new_id( Kind )
	{
		return IDS.New( Kind );
	}


	function text_of( value )
	{
		return ( typeof value === 'string' ) ? value : '';
	}


	function string_of( value )
	{
		return ( value === undefined || value === null ) ? '' : String( value );
	}


	// A change happened: tell the listeners.
	function changed( id, kind, thread_id )
	{
		let event = { Plan: id, Kind: kind };
		if ( thread_id )
		{
			event.Thread = thread_id;
		}
		events.Send( event );
	}


	//-----------------------------------------------------------------
	// The model's events (plan The Model's Events; model/Events.js). An operation that changes something raises them
	// from inside itself, and names them in its Events: once the request is checked and before anything is written
	// its before event is asked, and a listener may refuse it (the operation answers 409 with the listener's
	// sentence); once it is written its after events are told, and the operation does not wait for the listeners.
	// Step 2: every change of a plan and of a thread raises its events; folders, runs, projects and what belongs to no
	// project raise none yet. The plugins (plan Plugins, Step 1; Plugins.js) are a listener: an event has the name of
	// the procedure a plugin answers it with, and is handed the values that procedure is called with, last the one
	// who did it.

	// A plan as a script reads it: what it is, its count of threads by status, and its project.
	function plugin_plan( plan, threads, project )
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
			Project: plugin_project( project ),
		};
	}


	// A project as a script reads it.
	function plugin_project( project )
	{
		return { Id: project ? project.Id : '', Name: project ? project.Name : '' };
	}


	// A place in a project's tree as a script reads it: the folder or the plan with the id Parent, or the project
	// itself for its root. Kind is folder, plan or project; a plan's Name is its title where the place was read with it.
	function plugin_place( project, parent, title )
	{
		let found = ( project && parent ) ? TREE.Find( project.Items, parent ) : null;
		if ( !found )
		{
			return { Kind: 'project', Id: project ? project.Id : '', Name: project ? project.Name : '' };
		}
		return { Kind: ( found.Node.Kind === 'folder' ) ? 'folder' : 'plan', Id: found.Node.Id, Name: found.Node.Name || title || '' };
	}


	// A folder as a script reads it: Items is how many it holds itself.
	function plugin_folder( node, project )
	{
		return { Id: node.Id || '', Name: node.Name || '', Items: Array.isArray( node.Items ) ? node.Items.length : 0, Project: plugin_project( project ) };
	}


	// A run as a script reads it, from its record or its summary. Task and Llm are the names a person sees; PlanId
	// and PlanTitle are empty for a run on the project.
	function plugin_run( run, project )
	{
		return {
			Id: run.Id || '',
			Status: run.Status || '',
			Task: run.Task ? ( run.Task.Name || '' ) : '',
			Llm: run.Llm ? ( run.Llm.Name || '' ) : '',
			PlanId: run.Plan ? ( run.Plan.Id || '' ) : '',
			PlanTitle: run.Plan ? ( run.Plan.Title || '' ) : '',
			By: run.By || '',
			Started: run.Started || '',
			Ended: run.Ended || '',
			Error: run.Error || '',
			Project: plugin_project( project ),
		};
	}


	// An account as a script reads it.
	function plugin_user( record )
	{
		return { Id: record.Id || '', Login: record.Login || '', Display: record.Display || '', Type: record.Type || '', Manager: record.Manager === true };
	}


	// An LLM connection as a script reads it: never its Key.
	function plugin_llm( llm )
	{
		return { Id: llm.Id || '', Name: llm.Name || '', Kind: llm.Kind || '', Model: llm.Model || '', Url: llm.Url || '' };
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


	// The id of the folder or plan an item sits in, in a project's tree; null at the root or when it is not there.
	function parent_of( items, id, holder )
	{
		for ( let node of items )
		{
			if ( node.Id === id )
			{
				return holder || null;
			}
			if ( Array.isArray( node.Items ) )
			{
				let found = parent_of( node.Items, id, node.Id );
				if ( found !== undefined )
				{
					return found;
				}
			}
		}
		return undefined;
	}


	// A reply as a script reads it.
	function plugin_reply( reply )
	{
		return { Id: reply.Id || '', By: RULES.SpeakerOf( reply ) || '', At: reply.At || '', Text: text_of( reply.Text ), Objection: reply.Objection === true };
	}


	// A thread as a script reads it: its status, the passage it is on, who opened it and who spoke last.
	function plugin_thread( thread )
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


	// Who asked for a moment, as a script is told: the speaker.
	function plugin_by( participant )
	{
		return participant.Speaker || participant.Name || '';
	}


	// The people a thread waits on: the names of its turn that are no LLM speaker.
	function persons_waited( thread, participants )
	{
		let turn = RULES.Turn( thread, participants );
		return participants.filter( function ( one ) { return one.Role !== 'llm' && turn.includes( one.Name ); } ).map( function ( one ) { return one.Name; } );
	}


	// Who set a moment going, for a question a plugin may come to ask: the speaker, and whether it is an agent.
	function plugin_cause( participant )
	{
		return { By: participant ? plugin_by( participant ) : '', Agent: !!( participant && participant.Service ) };
	}


	// What an event of a moment is handed: the project it happens in, the values a procedure of the event's name is
	// called with, and who set it going.
	function handed_of( project, values, participant )
	{
		return { Project: project, Values: values, Cause: plugin_cause( participant ) };
	}


	// The place with the id Parent in a project's tree, read with its title when it is a plan.
	async function place_at( project, parent )
	{
		let place = plugin_place( project, parent, '' );
		if ( place.Kind === 'plan' )
		{
			let read = await store.ReadPlan( place.Id );
			place.Name = read ? read.Plan.Title : '';
		}
		return place;
	}


	// An event is raised by an operation that names it in its Events: a name no operation gives is a mistake here.
	function known_event( name )
	{
		if ( !event_names.includes( name ) )
		{
			throw new Error( 'the event ' + name + ' is raised and no operation names it in its Events' );
		}
	}


	// Before an act: its before event is asked, once the request is checked and before anything is written. Answers
	// the first listener's refusal as a value (409 with its sentence; sent() throws it), or null.
	async function asked( name, project, values, participant )
	{
		known_event( name );
		let stopped = await model_events.Ask( name, handed_of( project, values, participant ) );
		if ( !stopped )
		{
			return null;
		}
		return refused( 409, stopped.Sentence, { Plugin: stopped.Plugin } );
	}


	// After an act: its after events are told, in the order given, each [ name, project, values ]. Nothing waits for
	// the listeners; plugins_settled says when they are done.
	function tell( after, participant )
	{
		for ( let event of after )
		{
			known_event( event[ 0 ] );
			model_events.Tell( event[ 0 ], handed_of( event[ 1 ], event[ 2 ], participant ) );
		}
	}


	async function plugins_settled()
	{
		await runs_told;
		await model_events.Settled();
	}


	// While the LLM Instructions are made (plan The Model's Events, Step 5): Instructions_Requested is raised, handed
	// the project (one with no Id where the instructions are of no project) and who asked (the owner where nobody
	// is known). Answers the text to add: what each plugin returned, under a heading that names the plugin.
	async function instructions_added( project, participant )
	{
		known_event( 'Instructions_Requested' );
		let asker = participant || { Name: PARTICIPANTS.Owner( settings ).Name };
		let gathered = await model_events.Gather( 'Instructions_Requested', handed_of( project || null, [ plugin_project( project ), plugin_by( asker ) ], asker ) );
		let lines = [];
		for ( let answers of gathered )
		{
			for ( let answer of ( Array.isArray( answers ) ? answers : [] ) )
			{
				lines.push( '# From the plugin ' + answer.Plugin, '', answer.Text, '' );
			}
		}
		return lines.length ? lines.join( '\n' ) + '\n' : '';
	}


	// What the runs say (Runs.OnChange): a run that begins to run is told as Run_Started, one that ends as Run_Ended,
	// each once and in the order they happened. A run that was queued and stopped ends without having started. The
	// one who set it going is the one who pressed it.
	function run_changed( summary )
	{
		let name = null;
		if ( summary.Status === 'running' && !runs_running[ summary.Id ] )
		{
			runs_running[ summary.Id ] = true;
			name = 'Run_Started';
		}
		else if ( summary.Status === 'done' || summary.Status === 'failed' || summary.Status === 'stopped' )
		{
			delete runs_running[ summary.Id ];
			name = 'Run_Ended';
		}
		if ( !name || !summary.Project )
		{
			return;
		}
		runs_told = runs_told.then( async function ()
		{
			let project = await store.ReadProject( summary.Project.Id );
			if ( !project )
			{
				return;
			}
			let presser = { Name: summary.By || '' };
			let run = plugin_run( summary, project );
			let values = ( name === 'Run_Started' ) ? [ run, plugin_by( presser ) ] : [ run ];
			tell( [ [ name, project, values ] ], presser );
		} ).catch( function ()
		{
			// a run's event that could not be told breaks no run
		} );
	}


	// What a change of a project's settings changes, as the names of its fields: Name and each of Values that is
	// not what the project has. Nothing, null and false are one; so is an empty list of plugins.
	function project_changes( project, name, values )
	{
		function plain( value, field )
		{
			if ( value === undefined || value === null || value === false )
			{
				return 'null';
			}
			if ( field === 'Plugins' && Array.isArray( value ) && !value.length )
			{
				return 'null';
			}
			return JSON.stringify( value );
		}
		let changes = [];
		if ( name && name !== project.Name )
		{
			changes.push( 'Name' );
		}
		for ( let field of Object.keys( values ) )
		{
			if ( plain( project[ field ], field ) !== plain( values[ field ], field ) )
			{
				changes.push( field );
			}
		}
		return changes;
	}


	// Before a project's settings change: Project_BeforeChange, handed the project as it is and the names of what
	// changes. A change that changes nothing is not asked about, and neither is one of the list of plugins: no
	// script keeps itself, or another, switched on.
	async function asked_change( project, changes, participant )
	{
		if ( !changes.length || changes.includes( 'Plugins' ) )
		{
			return null;
		}
		return await asked( 'Project_BeforeChange', project, [ plugin_project( project ), changes.join( ', ' ), plugin_by( participant ) ], participant );
	}


	// After it: Project_Changed, handed the project as it now is.
	function tell_change( project, changes, participant )
	{
		if ( changes.length )
		{
			tell( [ [ 'Project_Changed', project, [ plugin_project( project ), plugin_by( participant ) ] ] ], participant );
		}
	}


	// The after events of a thread that came to wait on people: one for each person.
	function waiting_events( project, plan, thread, came )
	{
		return came.map( function ( person ) { return [ 'Thread_WaitingOnPerson', project, [ plan, thread, person ] ]; } );
	}


	// Management (plan The Server, Step 2): the owner, the Administrator and the Managers.
	function may_manage( account )
	{
		return !!account && ( account.Role === 'owner' || account.Admin === true || account.Manager === true );
	}


	// The Administrator alone (the owner of a Local server is it): assigning Managers, the Clerk section.
	function is_administrator( account )
	{
		return !!account && ( account.Role === 'owner' || account.Admin === true );
	}


	// An account a Manager may not change or delete: the Administrator's and the Managers' (theirs to the Administrator).
	function guarded( record )
	{
		return users.IsAdmin( settings, record ) || users.IsManager( settings, record );
	}


	function may_see( account, id )
	{
		return may_manage( account ) || ( !!account && account.Id === id );
	}


	// The projects an account sees: every one for the owner and the Administrator, else those with a role; and the
	// ids of the plans in them (null when every plan).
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


	// An account's roles by project id, for me; empty for the owner, who needs none.
	async function roles_of( account )
	{
		let roles = {};
		if ( account.Role === 'owner' )
		{
			return roles;
		}
		for ( let project of await store.ListProjects() )
		{
			let role = ROLES.RoleOf( project, account.Id );
			if ( role )
			{
				roles[ project.Id ] = role;
			}
		}
		return roles;
	}


	// The plan a person needs (plan Clerk, Step 5): Personal for the Administrator (plan The Server, Step 2;
	// Professional before), none for anyone else whatever their roles (plan The Server, Step 4: the Server runs under
	// the Administrator's license); the owner of a Local server needs none.
	async function needed_plan( account )
	{
		if ( account.Type === 'owner' )
		{
			return null;
		}
		if ( account.Admin )
		{
			return 'personal';
		}
		return null;
	}


	// An account out of every project's role folders (an account deleted, or removed by Clerk).
	async function clear_roles( account_id )
	{
		for ( let project of await store.ListProjects() )
		{
			if ( ROLES.RoleOf( project, account_id ) )
			{
				await change_project( project.Id, undefined, async function ( held )
				{
					let roles = ROLES.Clean( held.Roles );
					for ( let role of ROLES.ROLES )
					{
						roles[ role ] = roles[ role ].filter( function ( id ) { return id !== account_id; } );
					}
					held.Roles = roles;
				} );
			}
		}
	}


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


	//-----------------------------------------------------------------
	// Views: what a plan looks like to the account asking.

	async function present_threads( plan_id, threads, text, account )
	{
		let plain = ANCHORS.PlainText( text );
		let name = account.Speaker;
		let all = await speakers( plan_id, threads, account );
		return threads.map( function ( thread )
		{
			let view = Object.assign( {}, thread );
			view.Found = thread.Anchor ? ANCHORS.Find( plain, thread.Anchor ) : null;
			view.Turn = RULES.Turn( thread, all );
			view.WaitingOnMe = view.Turn.includes( name );
			view.State = state_of( thread );
			return view;
		} );
	}


	// One word for the page: contested | reopened | resolved (waiting to be applied) | applied
	function state_of( thread )
	{
		if ( thread.Status === 'contested' )
		{
			return thread.Reopened ? 'reopened' : 'contested';
		}
		return RULES.IsWaiting( thread ) ? 'resolved' : 'applied';
	}


	async function summarize( plan, threads, account )
	{
		let tally = RULES.Tally( plan, threads, await speakers( plan.Id, threads, account ) );
		let line = is_document( plan ) ? 'a document' : RULES.StateLine( tally, account.Speaker );
		return Object.assign( {}, plan, { Tally: tally, StateLine: line } );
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


	// The ids of the plans a node holds: itself when it is one, and everything under it.
	function plan_ids_of( node )
	{
		let ids = ( node.Kind === 'folder' ) ? [] : [ node.Id ];
		return ids.concat( TREE.ItemIds( node.Items || [] ) );
	}


	// The Context folder or the Readme of a project.
	function is_context_item( project, id )
	{
		return !!project && ( id === project.Context || id === project.ContextFolder );
	}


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


	// An anchor sent by a client: at least Text, found in the current text. Returns the stored anchor or null.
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
	// Me

	define( {
		Name: 'me',
		Method: 'GET',
		Path: '/me',
		Description: 'Who you are to this server: your account, your roles by project, the speakers the rules run over, the default states and the server\'s version, the version of its BasicScript engine, and its name.',
		Parameters: {},
		Perform: async function ( participant )
		{
			let account = ( users && participant.Id ) ? users.Public( users.Get( participant.Id ), false ) : null;
			// Sidecar (plan The Server, Step 4): the Desktop's sidecar mode, over the Server's file read-only: no
			// connections, no tasks, and the page shows no LLMs, Users or roles.
			let sidecar = !!( store && store.ReadOnly );
			// The engine that runs the plugins' scripts, as it is installed: the copy this process loads.
			let engine_version = require( '@mchiver/basic-script/package.json' ).version;
			return { Me: PARTICIPANTS.Public( participant ), Account: account, Admin: is_administrator( participant ), Manager: !is_administrator( participant ) && participant.Manager === true, Manage: may_manage( participant ), Roles: await roles_of( participant ), Participants: await speakers( null, [], participant ), States: states(), Version: VERSION, EngineVersion: engine_version, Server: settings.Name || null, Sidecar: sidecar, People: !!Context.People, View: await view_now(), ViewWritable: may_manage( participant ) };
		},
	} );


	//-----------------------------------------------------------------
	// The look (plan Project settings, Step 2, View.js): a project's own server (the Desktop's sidecar, or
	// `consensus <folder>`) keeps it in the project's project.json; a Server keeps its own in consensus.json, one for
	// everyone on it, and never reads a project's. On a Server only the Administrator and the Managers change it.

	function view_project()
	{
		return ( store && typeof store.Isolated === 'function' ) ? store.Isolated() : null;
	}


	async function view_now()
	{
		let isolated = view_project();
		if ( isolated )
		{
			let project = await store.ReadProject( isolated );
			return VIEW.Clean( project ? project.View : null ).View;
		}
		return VIEW.Clean( settings.View ).View;
	}


	define( {
		Name: 'read_view',
		Method: 'GET',
		Path: '/view',
		Description: 'The look: the project\'s in the Sidecar, the Server\'s on a Server (Margins, Highlight, Editor, PreviewHidden, Source, ThreadsHidden, TreeHidden, ShowUpdated, SidebarWidth, ThreadsWidth, PreviewWidth), whether you may change it, where it is kept, and its Shape (the choices, the switches, the widths and the defaults, for a form).',
		Parameters: {},
		Perform: async function ( participant )
		{
			return { View: await view_now(), Writable: may_manage( participant ), Kept: view_project() ? 'project' : 'server', Shape: VIEW.Shape() };
		},
	} );


	define( {
		Name: 'write_view',
		Method: 'PUT',
		Path: '/view',
		Description: 'Changes the look: the fields given over the look as it is, null clearing one; in the Sidecar it is saved to the project\'s project.json, on a Server to its settings, by the Administrator and the Managers alone.',
		Parameters: {
			View: { Type: 'object', Required: true, Description: 'the fields to change' },
		},
		Events: [ 'Project_BeforeChange', 'Project_Changed', 'Settings_BeforeChange', 'Settings_Changed' ],
		Perform: async function ( participant, args )
		{
			if ( !may_manage( participant ) )
			{
				refuse( 403, 'only the Administrator and the Managers change the look on a Server' );
			}
			let body = object_of( args );
			if ( !body.View || typeof body.View !== 'object' || Array.isArray( body.View ) )
			{
				refuse( 400, 'View must be an object of the look\'s fields' );
			}
			let isolated = view_project();
			let merged = VIEW.Merge( await view_now(), body.View );
			if ( merged.Problems.length )
			{
				refuse( 400, merged.Problems.join( '; ' ) );
			}
			// The look is the project's in a Sidecar and the server's settings elsewhere: its events are the one's or
			// the other's. The look it has raises nothing.
			let by = plugin_by( participant );
			if ( isolated )
			{
				let changes = [];
				let result = sent( await change_project( isolated, undefined, async function ( project )
				{
					changes = ( JSON.stringify( project.View || {} ) === JSON.stringify( merged.View ) ) ? [] : [ 'View' ];
					let stopped = await asked_change( project, changes, participant );
					if ( stopped )
					{
						return stopped;
					}
					if ( Object.keys( merged.View ).length )
					{
						project.View = merged.View;
					}
					else
					{
						delete project.View;
					}
				} ) );
				tell_change( result.Project, changes, participant );
			}
			else
			{
				host_only( SETTINGS_HOST_LINE );
				let differs = JSON.stringify( settings.View || {} ) !== JSON.stringify( merged.View );
				if ( differs )
				{
					sent( await asked( 'Settings_BeforeChange', null, [ 'View', by ], participant ) );
				}
				if ( Object.keys( merged.View ).length )
				{
					settings.View = merged.View;
				}
				else
				{
					delete settings.View;
				}
				await store.WriteSettings( settings );
				if ( differs )
				{
					tell( [ [ 'Settings_Changed', null, [ 'View', by ] ] ], participant );
				}
			}
			return { View: merged.View, Writable: true, Kept: isolated ? 'project' : 'server' };
		},
	} );


	// The instructions (plan MCP Server, Step 3): the page an agent session reads at /instructions, served here for a
	// client that has the operations alone (an MCP client), with This server first when the server knows its address.
	define( {
		Name: 'instructions',
		Method: 'GET',
		Path: '/instructions',
		Description: 'The instructions for an LLM working with this server: what Consensus is, how to call it, what your user\'s words mean ("check consensus", "your turn", "build it"), the turn and the build loop; This server first, with the API\'s address and how to say who you are; then what the plugins add, each under a heading that names it. Read it first.',
		Parameters: {},
		Events: [ 'Instructions_Requested' ],
		Perform: async function ( participant )
		{
			let base = ( typeof Context.Url === 'function' ) ? String( Context.Url() || '' ).replace( /\/+$/, '' ) : '';
			// a sidecar's one project (plan Rearchitecturation, Step 3), named first
			let isolated = ( store && typeof store.Isolated === 'function' ) ? store.Isolated() : null;
			let project = isolated ? await store.ReadProject( isolated ) : null;
			let added = await instructions_added( project, participant );
			return Answer( 200, INSTRUCTIONS.Make( settings, base || 'http://<server>:<port>', await INSTRUCTIONS.Guide( Context.Guide || null ), null, project, !!Context.People, added ), 'text/plain; charset=utf-8' );
		},
	} );


	// The LLM session's token (plan The Server, Step 5): the LLM Instructions popup asks for one for the person and the
	// project, named "LLM session: <project name>"; asked again, the token of that name is replaced. Its value is
	// answered this once and goes into the copied text; it is listed and revoked on the account's page.
	define( {
		Name: 'instructions_token',
		Method: 'POST',
		Path: '/instructions/token',
		Status: 201,
		Description: 'Mints a token for you for an LLM session in a project, named "LLM session: <project name>", replacing the one of that name; its value answered this once, for the LLM Instructions\' copied text.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
		},
		Events: [ 'Token_BeforeMint', 'Token_Minted' ],
		Perform: async function ( participant, args )
		{
			if ( !users || !participant.Id || !users.Get( participant.Id ) )
			{
				refuse( 400, 'this request has no account to mint a token for' );
			}
			let project = await store.ReadProject( string_of( object_of( args ).Project ) );
			if ( !project )
			{
				refuse( 404, 'no project with the id ' + string_of( object_of( args ).Project ) );
			}
			let name = session_token_name( project );
			let by = plugin_by( participant );
			let user = plugin_user( users.Get( participant.Id ) );
			sent( await asked( 'Token_BeforeMint', null, [ user, name, by ], participant ) );
			users.RevokeToken( participant.Id, name );
			let value = users.MintToken( participant.Id, name );
			tell( [ [ 'Token_Minted', null, [ user, name, by ] ] ], participant );
			return { Name: name, Token: value };
		},
	} );


	// "LLM session: " and the project's name in the letters a token name takes, up to 40 in all.
	function session_token_name( project )
	{
		let kept = String( project.Name || '' ).replace( /[^A-Za-z0-9 ._:-]+/g, ' ' ).replace( /\s+/g, ' ' ).trim();
		return ( SESSION_TOKEN_PREFIX + ( kept || project.Id ) ).slice( 0, 40 ).trim();
	}


	//-----------------------------------------------------------------
	// Settings: consensus.json, read whole and written by the Administrator (the settings modal; the owner on a Local
	// server): the server's fields (Name, Port, Scope, States, Owner, Clerk, Tasks) replace what the file has, and any
	// other field (the registry Projects with each entry's Mounted, the Llms) stays as it is; the desktop's fields left the
	// file for desktop.json with plan Rearchitecturation, Step 1. Everything applies at once but Scope and Port, which
	// take effect at the next start; the answer says when a restart is needed.

	define( {
		Name: 'read_settings',
		Method: 'GET',
		Path: '/settings',
		Description: 'The server\'s settings file, whole, and its path; the Administrator\'s and the Managers\'.',
		Parameters: {},
		Perform: async function ( participant )
		{
			if ( !may_manage( participant ) )
			{
				refuse( 403, 'only the Administrator and the Managers read the settings' );
			}
			return { Settings: settings_shown(), Path: store.SettingsPath() };
		},
	} );


	define( {
		Name: 'write_settings',
		Method: 'PUT',
		Path: '/settings',
		Description: 'Writes the server\'s settings (Name, Port, Scope, States, Owner, Tasks, Llms; the Administrator\'s and the Managers\', the Clerk section the Administrator\'s alone): the fields given replace the file\'s, any other field stays. Answers whether a restart is needed (Scope and Port take effect at the next start).',
		Parameters: {
			Settings: { Type: 'object', Description: 'the settings to write; the fields may also be given at the top level' },
		},
		Events: [ 'Settings_BeforeChange', 'Settings_Changed' ],
		Perform: async function ( participant, args )
		{
			if ( !may_manage( participant ) )
			{
				refuse( 403, 'only the Administrator and the Managers write the settings' );
			}
			host_only( SETTINGS_HOST_LINE );
			let body = args || {};
			let clean = PARTICIPANTS.Clean( body.Settings || body );
			// The Clerk section is the file's since 2026-10-20 (it left the Settings popup): a body without one keeps it.
			// Plan The Server, Step 2: the Clerk section (its AdminEmail names the Administrator) is the Administrator's alone;
			// the file's is kept cleaned, so an old SecretKey goes at this save.
			let keep_clerk = ( ( body.Settings || body ).Clerk === undefined ) || !is_administrator( participant );
			if ( keep_clerk )
			{
				let kept = PARTICIPANTS.Clean( { Clerk: settings.Clerk } ).Clerk;
				clean.Clerk = kept;
				if ( kept === undefined )
				{
					delete clean.Clerk;
				}
			}
			let problems = PARTICIPANTS.Validate( clean );
			if ( problems.length )
			{
				refuse( 400, 'the settings have problems: ' + problems[ 0 ], { Problems: problems } );
			}
			let before = { Scope: PARTICIPANTS.Scope( settings ), Port: settings.Port };
			// Plan Clerk, Step 5: a server goes Public from a session with a Professional license alone (the tiers of plan Rearchitecturation, Step 6).
			if ( clean.Scope === 'Public' && before.Scope !== 'Public' && ROLES.PlanRank( participant.Plan ) < ROLES.PlanRank( 'professional' ) )
			{
				refuse( 403, 'a Professional license is required to run a Public server: sign in with one first', { Plan: 'professional' } );
			}
			// The settings as they are raise nothing.
			let by = plugin_by( participant );
			let changes = changed_fields( settings, clean, PARTICIPANTS.SETTINGS_FIELDS ).join( ', ' );
			if ( changes )
			{
				sent( await asked( 'Settings_BeforeChange', null, [ changes, by ], participant ) );
			}
			for ( let field of PARTICIPANTS.SETTINGS_FIELDS )
			{
				delete settings[ field ];
			}
			Object.assign( settings, clean );
			TASKS.Prepare( settings );
			let restart = ( settings.Scope !== before.Scope ) || ( settings.Port !== before.Port );
			await store.WriteSettings( settings );
			if ( changes )
			{
				tell( [ [ 'Settings_Changed', null, [ changes, by ] ] ], participant );
			}
			events.Send( { Settings: true, Kind: 'settings' } );
			return { Settings: settings_shown(), Restart: restart };
		},
	} );


	// The settings as an answer carries them: every connection without its Key (plan Tool calls only, Step 2).
	function settings_shown()
	{
		let shown = Object.assign( {}, settings );
		if ( Array.isArray( settings.Llms ) )
		{
			shown.Llms = settings.Llms.map( LLMS.Hidden );
		}
		return shown;
	}


	//-----------------------------------------------------------------
	// Plans

	define( {
		Name: 'list_plans',
		Method: 'GET',
		Path: '/plans',
		Description: 'Every plan and document you may see, across projects, each with its state and the tally of its threads; State keeps the plans in that state.',
		Parameters: {
			State: { Type: 'string', Description: 'only the plans in this state' },
		},
		Perform: async function ( participant, args )
		{
			let plans = await store.ListPlans();
			let state = args.State;
			let visible = await visible_plan_ids( participant );
			let result = [];
			for ( let plan of plans )
			{
				if ( state && plan.State !== state )
				{
					continue;
				}
				if ( visible && !visible.has( plan.Id ) )
				{
					continue;
				}
				let read = await store.ReadPlan( plan.Id );
				result.push( await summarize( plan, read ? read.Threads : [], participant ) );
			}
			return { Plans: result };
		},
	} );


	define( {
		Name: 'create_plan',
		Method: 'POST',
		Path: '/plans',
		Status: 201,
		Description: 'A new plan, or a document (Kind document), in a project: at Parent (a folder, or a plan for a Subplan), else at the project\'s root (a document: in its Context folder). A plan starts in the project\'s first state unless State says otherwise.',
		Parameters: {
			Title: { Type: 'string', Required: true },
			Text: { Type: 'string', Description: 'the markdown; empty when not given' },
			Project: { Type: 'string', Description: 'the project\'s id; the first project when not given' },
			Parent: { Type: 'string', Description: 'a folder\'s id, or a plan\'s id for a Subplan' },
			Kind: { Type: 'string', Description: 'plan (the default) or document' },
			State: { Type: 'string', Description: 'one of the project\'s states; an Owner\'s to give' },
		},
		Events: [ 'Plan_BeforeCreate', 'Plan_Created' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let title = text_of( body.Title ).trim();
			if ( !title )
			{
				refuse( 400, 'Title is required' );
			}
			let kind = ( body.Kind === undefined ) ? 'plan' : body.Kind;
			if ( kind !== 'plan' && kind !== 'document' )
			{
				refuse( 400, 'Kind must be plan or document' );
			}
			if ( kind === 'document' && body.State !== undefined && body.State !== null )
			{
				refuse( 400, 'a Document has no State' );
			}
			// Where it goes: a project (the first when not named) and a folder in it, or a plan for a Subplan (its root
			// when not named). A document with no Parent goes in the project's Context folder.
			let project_id = body.Project;
			if ( project_id === undefined || project_id === null )
			{
				let first = ( await store.ListProjects() )[ 0 ];
				project_id = first ? first.Id : null;
			}
			let parent = ( body.Parent === undefined ) ? null : body.Parent;
			let result = sent( await create_plan( participant, { Title: title, Text: text_of( body.Text ), Kind: kind, State: body.State, Project: project_id, Parent: parent } ) );
			return { Plan: await summarize( result.Plan, [], participant ), Project: result.Project };
		},
	} );


	// A new plan or document in a project, at Parent (a folder, or a plan for a Subplan), else at its root (a
	// document: in its Context folder). Fields = { Title, Text, Kind, State, Project, Parent }; a plan's State is one
	// of the project's, the first when not given. Returns { Plan, Project } or a refusal.
	async function create_plan( participant, fields )
	{
		let target = await store.ReadProject( fields.Project );
		if ( !target )
		{
			return refused( 404, 'no such project' );
		}
		let state = project_states( target )[ 0 ];
		if ( fields.Kind === 'plan' && fields.State !== undefined )
		{
			let may = RULES.MaySetState( participant );
			if ( !may.Ok )
			{
				return refused( 403, may.Reason );
			}
			let can = RULES.CanSetState( fields.State, project_states( target ) );
			if ( !can.Ok )
			{
				return refused( 400, can.Reason );
			}
			state = fields.State;
		}
		let parent = fields.Parent;
		if ( fields.Kind === 'document' && ( parent === null || parent === undefined ) )
		{
			parent = target.ContextFolder || null;
		}
		if ( !TREE.CanHold( target.Items, parent, fields.Kind, target.ContextFolder ) )
		{
			return refused( 400, PARENT_REFUSED );
		}
		let by = plugin_by( participant );
		let stopped = await asked( 'Plan_BeforeCreate', target, [ plugin_project( target ), fields.Title, fields.Kind, await place_at( target, parent ), by ], participant );
		if ( stopped )
		{
			return stopped;
		}
		let plan = await store.CreatePlan( { Project: target.Id, Title: fields.Title, Text: fields.Text, By: participant.Name, Service: participant.Service, Token: participant.Token, Kind: fields.Kind, State: state } );
		let placed = await change_project( target.Id, null, function ( project )
		{
			let node = { Kind: fields.Kind, Id: plan.Id };
			if ( !TREE.Insert( project.Items, parent, node, undefined, project.ContextFolder ) )
			{
				TREE.Insert( project.Items, ( fields.Kind === 'document' ) ? project.ContextFolder : null, node, undefined, project.ContextFolder );
			}
		} );
		if ( placed.Refused )
		{
			console.error( 'projects: ' + plan.Id + ' was created but not placed: ' + placed.Refused.Error );
		}
		plan = await inherit_personality( target, parent, plan );
		changed( plan.Id, 'created' );
		tell( [ [ 'Plan_Created', target, [ plugin_plan( plan, [], target ), by ] ] ], participant );
		return { Plan: plan, Project: target.Id };
	}


	define( {
		Name: 'read_plan',
		Method: 'GET',
		Path: '/plans/:id',
		Description: 'A plan or document whole: its text at its current revision, its summary with the tally of its threads, its threads with their status, anchor and replies, its project, and whether it is the project\'s Readme (Context). A plan comes with its Personality (Discretion and Pushback) and PersonalityText, what those two tell you to do: read them at the start of each turn on the plan, since they may have changed.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s or document\'s id' },
		},
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				refuse( 404, 'no such plan' );
			}
			let holder = await store.ProjectOf( id );
			let answer = {
				Me: PARTICIPANTS.Public( participant ),
				Participants: await speakers( id, read.Threads, participant ),
				Project: holder ? { Id: holder.Id, Name: holder.Name } : null,
				Context: !!( holder && holder.Context === id ),
				Plan: await summarize( read.Plan, read.Threads, participant ),
				Text: read.Text,
				Threads: await present_threads( id, read.Threads, read.Text, participant ),
			};
			if ( !is_document( read.Plan ) )
			{
				answer.Personality = INTERACTION.FilledPersonality( read.Plan.Personality );
				answer.PersonalityText = INTERACTION.PersonalityLines( read.Plan.Personality );
			}
			return answer;
		},
	} );


	//-----------------------------------------------------------------
	// The parameters of interaction (plan Parameters of Interaction, Step 1, Interaction.js): a project's switches,
	// kept in its project.json under Interaction, and a plan's Personality (Discretion and Pushback), kept with the
	// plan in its content.json. A missing value is its default. The switches are changed by those who change the
	// project's settings, the Personality by those who set the plan's State: the user in the Sidecar, the project's
	// Owners on a Server.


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


	// The project the switches are asked of: the one named, or the one project of a server that has only one.
	async function interaction_project( given )
	{
		let id = ( given === undefined || given === null || given === '' ) ? view_project() : string_of( given );
		if ( !id )
		{
			refuse( 400, 'a Project is needed' );
		}
		let project = await store.ReadProject( id );
		if ( !project )
		{
			refuse( 404, 'no such project' );
		}
		return project;
	}


	function present_interaction( project )
	{
		return { Project: project.Id, Interaction: INTERACTION.Filled( project.Interaction ), Text: INTERACTION.Lines( project.Interaction ), Shape: INTERACTION.Shape() };
	}


	define( {
		Name: 'read_interaction',
		Method: 'GET',
		Path: '/interaction',
		Description: 'A project\'s switches of interaction (Departures, Structure, Changes), each on or off; Text, what they tell you to do in this project; and the Shape of the switches and of a plan\'s Personality, for a form.',
		Parameters: {
			Project: { Type: 'string', Description: 'the project\'s id; the one project of a Sidecar when not given' },
		},
		Perform: async function ( participant, args )
		{
			return present_interaction( await interaction_project( ( args || {} ).Project ) );
		},
	} );


	// The plugins named for a project and for this machine, in the order they run (plan Plugins, Step 1): each with
	// what its plugin.json says, its scripts, the procedures it has, why it cannot run if it cannot, and its faults.
	define( {
		Name: 'list_plugins',
		Method: 'GET',
		Path: '/plugins',
		Description: 'The plugins of a project and of this machine, in the order they run: each with its Name, its Place (project or machine), its Title, Description and Version, its Scripts, the Procedures it has, a Problem when it cannot run, and its Faults. Moments names the procedure run before and after each of the first three moments; Events names every event an operation raises, each answered by a procedure of its name. A plugin runs when a list names it: Plugins of the project (update_project), or Plugins of the machine\'s plugins.json. Off holds the project\'s plugin folders that its list does not name: they do nothing, and naming one turns it on. Debug says whether a plugin can be debugged here (Offered: in a Sidecar), why the Studio cannot be started (Problem), and the plugin being debugged (Debugging: its Name and Place, and whether the Studio is Connected).',
		Parameters: {
			Project: { Type: 'string', Description: 'the project\'s id; the one project of a Sidecar when not given' },
		},
		Perform: async function ( participant, args )
		{
			let project = await interaction_project( ( args || {} ).Project );
			return {
				Project: project.Id,
				Named: Array.isArray( project.Plugins ) ? project.Plugins : [],
				Plugins: plugins ? await plugins.List( project ) : [],
				Off: plugins ? plugins.Unnamed( project ) : [],
				Moments: PLUGINS.MOMENTS,
				Events: event_names.slice(),
				Debug: plugin_debug_view(),
			};
		},
	} );


	// Debugging a plugin (plan Debugging Plugins, Step 2; PluginDebug.js): the plugin's running program is offered to
	// the Studio, which is started on it. A person's press only, in a Sidecar; one plugin at a time.
	function plugin_debug_view()
	{
		if ( !plugin_debug )
		{
			return { Offered: false, Problem: null, Debugging: null };
		}
		return { Offered: true, Problem: plugin_debug.Studio().Problem, Debugging: plugin_debug.State() };
	}


	function plugin_debug_person( participant )
	{
		if ( participant && participant.Service )
		{
			refuse( 403, 'a plugin is debugged by a person, in the window: an agent neither starts nor stops it' );
		}
		if ( !plugin_debug )
		{
			refuse( 409, 'a plugin is debugged in a Sidecar, where the Studio can open beside it; this is a Server' );
		}
	}


	define( {
		Name: 'plugin_debug',
		Method: 'GET',
		Path: '/plugins/debug',
		Description: 'Whether a plugin can be debugged here and which one is: Offered (in a Sidecar), Problem (why the Studio cannot be started: where to name its folder, or what it lacks), and Debugging (the plugin being debugged: its Name, Place and Title, when it Started, and whether the Studio is Connected), or null.',
		Parameters: {},
		Perform: async function ()
		{
			return { Debug: plugin_debug_view() };
		},
	} );


	define( {
		Name: 'debug_plugin',
		Method: 'POST',
		Path: '/plugins/debug',
		Description: 'Starts debugging one plugin that is on: the Studio, the BasicScript engine\'s debugger, is started on it and holds its procedures at breakpoints; a moment whose procedure is held waits with it. In a Sidecar only, one plugin at a time, started by a person only; an agent is refused.',
		Parameters: {
			Project: { Type: 'string', Description: 'the project\'s id; the one project of a Sidecar when not given' },
			Name: { Type: 'string', Required: true, Description: 'the plugin\'s name, its folder\'s' },
			Place: { Type: 'string', Description: 'project (the default) or machine: whose plugin it is' },
		},
		Perform: async function ( participant, args )
		{
			plugin_debug_person( participant );
			let project = await interaction_project( ( args || {} ).Project );
			let name = string_of( args.Name );
			let place = ( args.Place === 'machine' ) ? 'machine' : 'project';
			let plugin = ( plugins ? await plugins.List( project ) : [] ).find( function ( other ) { return other.Name === name && other.Place === place; } );
			if ( !plugin )
			{
				refuse( 404, 'no plugin of that name is on: a plugin that is off has no program to hold' );
			}
			if ( plugin.Problem )
			{
				refuse( 409, 'the plugin "' + name + '" cannot run (' + plugin.Problem + '), so there is nothing to debug' );
			}
			try
			{
				await plugin_debug.Start( { Name: plugin.Name, Place: plugin.Place, Folder: plugin.Folder, Project: project.Path, Title: plugin.Title } );
			}
			catch ( error )
			{
				refuse( 409, error.message );
			}
			return { Debug: plugin_debug_view() };
		},
	} );


	define( {
		Name: 'stop_plugin_debug',
		Method: 'DELETE',
		Path: '/plugins/debug',
		Description: 'Ends the debugging of a plugin: the Studio is closed, and a script held at that time is stopped. Done by a person only; an agent is refused.',
		Parameters: {},
		Perform: async function ( participant )
		{
			plugin_debug_person( participant );
			await plugin_debug.Stop();
			return { Debug: plugin_debug_view() };
		},
	} );

	// The questions of plugins (plan Plugins, Step 2; PluginGate.js): before a project's plugin reaches outside, the
	// person is asked. The open questions, the answer to one, the answers that are kept, and one taken back. They
	// are the Administrator's (the owner of a Sidecar), and an answer is a person's: a caller under a service name
	// is refused.
	define( {
		Name: 'list_plugin_questions',
		Method: 'GET',
		Path: '/plugins/questions',
		Description: 'The open questions of plugins: each a plugin of a project asking to reach outside (Kind: file.read, file.write, program.run or web.send; Words says it plainly; Target is the act that raised it), with its Project, its Plan, who set it going (By, Agent) and whether a script waits on it (Waiting). Waits says whether a script waits for an answer here at all.',
		Parameters: {},
		Perform: async function ()
		{
			return { Questions: plugin_gate ? plugin_gate.Questions() : [], Waits: plugin_gate ? plugin_gate.Waits : false, Scopes: PLUGIN_GATE.SCOPES };
		},
	} );


	define( {
		Name: 'answer_plugin_question',
		Method: 'POST',
		Path: '/plugins/questions/:id/answer',
		Description: 'Answers a plugin\'s question: Allow or deny, and how far the answer holds. Answered by a person only; an agent is refused.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Allow: { Type: 'boolean', Required: true, Description: 'true allows the act, false denies it' },
			Scope: { Type: 'string', Required: true, Description: 'how far the answer holds: once (this time only), plan, project or always; each until the plugin\'s scripts change' },
		},
		Events: [ 'Plugin_Answered' ],
		Perform: async function ( participant, args )
		{
			if ( participant && participant.Service )
			{
				refuse( 403, 'a plugin\'s question is answered by a person, in the window: an agent neither answers it nor takes an answer back' );
			}
			let question = null;
			try
			{
				question = plugin_gate ? plugin_gate.Answer( string_of( args.Id ), { Allow: args.Allow, Scope: args.Scope } ) : null;
			}
			catch ( error )
			{
				refuse( 400, error.message );
			}
			if ( !question )
			{
				refuse( 404, 'no such question' );
			}
			tell( [ [ 'Plugin_Answered', null, [ text_of( question.Plugin ), text_of( question.Words ), args.Allow === true, plugin_by( participant ) ] ] ], participant );
			return { Question: question, Questions: plugin_gate.Questions() };
		},
	} );


	define( {
		Name: 'list_plugin_answers',
		Method: 'GET',
		Path: '/plugins/answers',
		Description: 'The answers to plugins\' questions that are kept on this machine, the newest first: each with its Plugin, what was asked (Kind, Subject, Words), Allow, its Scope (plan, project or always), and the Project and Plan it holds for.',
		Parameters: {},
		Perform: async function ()
		{
			return { Answers: plugin_gate ? plugin_gate.Answers() : [] };
		},
	} );


	define( {
		Name: 'forget_plugin_answer',
		Method: 'DELETE',
		Path: '/plugins/answers/:id',
		Description: 'Takes back a kept answer to a plugin\'s question, so the plugin asks again. Done by a person only; an agent is refused.',
		Parameters: {
			Id: { Type: 'string', Required: true },
		},
		Events: [ 'Plugin_AnswerForgotten' ],
		Perform: async function ( participant, args )
		{
			if ( participant && participant.Service )
			{
				refuse( 403, 'a plugin\'s question is answered by a person, in the window: an agent neither answers it nor takes an answer back' );
			}
			let answer = plugin_gate ? plugin_gate.Answers().find( function ( one ) { return one.Id === string_of( args.Id ); } ) : null;
			if ( !plugin_gate || !plugin_gate.Forget( string_of( args.Id ) ) )
			{
				refuse( 404, 'no such answer' );
			}
			if ( answer )
			{
				tell( [ [ 'Plugin_AnswerForgotten', null, [ text_of( answer.Plugin ), text_of( answer.Words ), plugin_by( participant ) ] ] ], participant );
			}
			return { Answers: plugin_gate.Answers() };
		},
	} );


	define( {
		Name: 'write_interaction',
		Method: 'PUT',
		Path: '/interaction',
		Description: 'Changes a project\'s switches of interaction: the switches given over those kept, null putting one back to its default; saved to the project\'s project.json. The user\'s in the Sidecar; on a Server the project\'s Owners\', the Administrator\'s and the Managers\'.',
		Parameters: {
			Interaction: { Type: 'object', Required: true, Description: 'the switches to change, each true or false' },
			Project: { Type: 'string', Description: 'the project\'s id; the one project of a Sidecar when not given' },
		},
		Events: [ 'Project_BeforeChange', 'Project_Changed' ],
		Perform: async function ( participant, args )
		{
			let body = object_of( args );
			if ( !body.Interaction || typeof body.Interaction !== 'object' || Array.isArray( body.Interaction ) )
			{
				refuse( 400, 'Interaction must be an object of switches' );
			}
			let project = await interaction_project( body.Project );
			let merged = INTERACTION.Merge( project.Interaction, body.Interaction );
			if ( merged.Problems.length )
			{
				refuse( 400, merged.Problems.join( '; ' ) );
			}
			let changes = [];
			let result = sent( await change_project( project.Id, undefined, async function ( kept )
			{
				changes = ( JSON.stringify( kept.Interaction || {} ) === JSON.stringify( merged.Interaction ) ) ? [] : [ 'Interaction' ];
				let stopped = await asked_change( kept, changes, participant );
				if ( stopped )
				{
					return stopped;
				}
				if ( Object.keys( merged.Interaction ).length )
				{
					kept.Interaction = merged.Interaction;
				}
				else
				{
					delete kept.Interaction;
				}
			} ) );
			tell_change( result.Project, changes, participant );
			return present_interaction( result.Project );
		},
	} );


	define( {
		Name: 'write_personality',
		Method: 'PUT',
		Path: '/plans/:id/personality',
		Description: 'Changes a plan\'s Personality: Discretion (assistant, partner, autonomous) and Pushback (none, disagreement, haste, debate), the ones given over those kept, null putting one back to its default. It makes no revision of the text and may be changed at any time; an Owner\'s.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Personality: { Type: 'object', Required: true, Description: 'Discretion, Pushback, or both' },
		},
		Events: [ 'Plan_BeforePersonalityChange', 'Plan_PersonalityChanged' ],
		Perform: async function ( participant, args )
		{
			let body = object_of( args );
			let id = string_of( body.Id );
			let may = RULES.MaySetState( participant );
			if ( !may.Ok )
			{
				refuse( 403, 'only an Owner sets a plan\'s Personality' );
			}
			if ( !body.Personality || typeof body.Personality !== 'object' || Array.isArray( body.Personality ) )
			{
				refuse( 400, 'Personality must be an object holding Discretion, Pushback, or both' );
			}
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				if ( is_document( read.Plan ) )
				{
					refuse( 409, 'a Document has no Personality' );
				}
				let merged = INTERACTION.MergePersonality( read.Plan.Personality, body.Personality );
				if ( merged.Problems.length )
				{
					refuse( 400, merged.Problems.join( '; ' ) );
				}
				let kept = Object.keys( merged.Personality ).length ? merged.Personality : undefined;
				let project = await store.ProjectOf( id );
				let by = plugin_by( participant );
				sent( await asked( 'Plan_BeforePersonalityChange', project, [ plugin_plan( read.Plan, read.Threads, project ), INTERACTION.FilledPersonality( kept ), by ], participant ) );
				let plan = await store.UpdatePlan( id, { Personality: kept } );
				after.push( [ 'Plan_PersonalityChanged', project, [ plugin_plan( plan, read.Threads, project ), by ] ] );
				return { Plan: await summarize( plan, read.Threads, participant ), Personality: INTERACTION.FilledPersonality( plan.Personality ), PersonalityText: INTERACTION.PersonalityLines( plan.Personality ) };
			} );
			changed( id, 'personality' );
			tell( after, participant );
			return result;
		},
	} );


	// The report (plan Printing and Reporting): the plan, its Subplans and all their threads as one page made for
	// printing, or the same as markdown; any participant reads it, as they read the plan.
	define( {
		Name: 'report',
		Method: 'GET',
		Path: '/plans/:id/report',
		Description: 'The plan, its Subplans and all their threads as one HTML page made for printing: the passages marked and numbered, every reply with who and when.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
		},
		Perform: async function ( participant, args )
		{
			return await make_report( string_of( args.Id ), 'html' );
		},
	} );


	define( {
		Name: 'report_markdown',
		Method: 'GET',
		Path: '/plans/:id/report.md',
		Description: 'The same report as markdown.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
		},
		Perform: async function ( participant, args )
		{
			return await make_report( string_of( args.Id ), 'markdown' );
		},
	} );


	async function make_report( id, form )
	{
		let composed = await REPORT.Compose( store, settings, id );
		if ( composed.Error )
		{
			refuse( composed.Status, composed.Error );
		}
		if ( form === 'markdown' )
		{
			return Answer( 200, REPORT.Markdown( composed.Report ), 'text/markdown; charset=utf-8' );
		}
		return Answer( 200, REPORT.Html( composed.Report ), 'html' );
	}


	define( {
		Name: 'rename_plan',
		Method: 'PUT',
		Path: '/plans/:id',
		Description: 'A plan\'s or document\'s new Title; never the Readme\'s.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Title: { Type: 'string', Required: true },
		},
		Events: [ 'Plan_BeforeRename', 'Plan_Renamed' ],
		Perform: async function ( participant, args )
		{
			let title = text_of( args.Title ).trim();
			if ( !title )
			{
				refuse( 400, 'Title is required' );
			}
			let id = string_of( args.Id );
			let project = await store.ProjectOf( id );
			if ( is_context_item( project, id ) )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				let from = read.Plan.Title;
				let by = plugin_by( participant );
				if ( from !== title )
				{
					sent( await asked( 'Plan_BeforeRename', project, [ plugin_plan( read.Plan, read.Threads, project ), title, by ], participant ) );
				}
				let plan = await store.UpdatePlan( id, { Title: title } );
				if ( from !== title )
				{
					after.push( [ 'Plan_Renamed', project, [ plugin_plan( plan, read.Threads, project ), from, by ] ] );
				}
				return summarize( plan, read.Threads, participant );
			} );
			changed( id, 'title' );
			tell( after, participant );
			return { Plan: result };
		},
	} );


	// A manual edit: a new revision; no thread's status changes. Refused when made from a stale revision.
	define( {
		Name: 'write_text',
		Method: 'PUT',
		Path: '/plans/:id/text',
		Description: 'The plan\'s or document\'s whole new text as a new revision, made from Revision (refused with the current revision when the text changed since); the threads stay where they were, an anchor no longer found marking its thread detached.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Text: { Type: 'string', Required: true, Description: 'the whole markdown' },
			Revision: { Type: 'integer', Required: true, Description: 'the revision the text was made from' },
		},
		Events: [ 'Plan_BeforeTextChange', 'Plan_TextChanged' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			if ( typeof body.Text !== 'string' )
			{
				refuse( 400, 'Text is required' );
			}
			let id = string_of( args.Id );
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				if ( body.Revision !== read.Plan.Revision )
				{
					refuse( 409, 'the text changed since revision ' + body.Revision + '; reload and edit again', { Revision: read.Plan.Revision } );
				}
				let project = await store.ProjectOf( id );
				let by = plugin_by( participant );
				sent( await asked( 'Plan_BeforeTextChange', project, [ plugin_plan( read.Plan, read.Threads, project ), body.Text, by ], participant ) );
				let plan = await store.WriteText( id, { Text: body.Text, By: participant.Name, Service: participant.Service, Token: participant.Token, Reason: 'edit' } );
				refind( read.Threads, body.Text );
				await store.WriteThreads( id, read.Threads );
				after.push( [ 'Plan_TextChanged', project, [ plugin_plan( plan, read.Threads, project ), by ] ] );
				return summarize( plan, read.Threads, participant );
			} );
			changed( id, 'text' );
			tell( after, participant );
			return { Plan: result };
		},
	} );


	define( {
		Name: 'delete_plan',
		Method: 'DELETE',
		Path: '/plans/:id',
		Description: 'A plan or document to the trash, its Subplans with it; never the Readme.',
		Parameters: {
			Id: { Type: 'string', Required: true },
		},
		Events: [ 'Plan_BeforeTrash', 'Plan_Trashed' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let holder = await store.ProjectOf( id );
			if ( is_context_item( holder, id ) )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			// A plan's Subplans go to the trash with it.
			let found = holder ? TREE.Find( holder.Items, id ) : null;
			let subplans = ( found && Array.isArray( found.Node.Items ) ) ? TREE.ItemIds( found.Node.Items ) : [];
			let by = plugin_by( participant );
			let after = [];
			let moved = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					return null;
				}
				// The events are of the plan named; its Subplans go with it and raise none of their own.
				let plan = plugin_plan( read.Plan, read.Threads, holder );
				sent( await asked( 'Plan_BeforeTrash', holder, [ plan, by ], participant ) );
				let trashed = await store.TrashPlan( id );
				if ( trashed )
				{
					after.push( [ 'Plan_Trashed', holder, [ plan, by ] ] );
				}
				return trashed;
			} );
			if ( !moved )
			{
				refuse( 404, 'no such plan' );
			}
			let trashed = [ id ];
			for ( let subplan of subplans )
			{
				if ( await store.Queue( subplan, function () { return store.TrashPlan( subplan ); } ) )
				{
					trashed.push( subplan );
				}
			}
			if ( holder )
			{
				await change_project( holder.Id, null, function ( project )
				{
					TREE.Remove( project.Items, id );
				} );
			}
			for ( let gone of trashed )
			{
				changed( gone, 'trashed' );
			}
			tell( after, participant );
			return { Trashed: id, Subplans: trashed.slice( 1 ) };
		},
	} );


	define( {
		Name: 'list_trash',
		Method: 'GET',
		Path: '/trash',
		Description: 'The trashed plans and documents of every project.',
		Parameters: {},
		Perform: async function ()
		{
			return { Plans: await store.ListTrash() };
		},
	} );


	// Empty Trash (the owner's): every trashed item of every project removed for good; the pages hear { Kind: "trash" }.
	define( {
		Name: 'empty_trash',
		Method: 'DELETE',
		Path: '/trash',
		Description: 'Removes every trashed item of every project for good; the owner\'s.',
		Parameters: {},
		Events: [ 'Trash_BeforeEmpty', 'Trash_Emptied' ],
		Perform: async function ( participant )
		{
			if ( participant.Role !== 'owner' )
			{
				refuse( 403, 'only the owner empties the trash' );
			}
			// The events are raised once for each project that has something in its trash; one refusal and no
			// project's trash is emptied.
			let by = plugin_by( participant );
			let holders = [];
			for ( let trashed of await store.ListTrash() )
			{
				if ( !holders.some( function ( project ) { return project.Id === trashed.Project; } ) )
				{
					let project = await store.ReadProject( trashed.Project );
					if ( project )
					{
						holders.push( project );
					}
				}
			}
			for ( let project of holders )
			{
				sent( await asked( 'Trash_BeforeEmpty', project, [ plugin_project( project ), by ], participant ) );
			}
			let emptied = await store.EmptyTrash();
			tell( holders.map( function ( project ) { return [ 'Trash_Emptied', project, [ plugin_project( project ), by ] ]; } ), participant );
			events.Send( { Kind: 'trash' } );
			return { Emptied: emptied };
		},
	} );


	// A plan's state: one of its project's States, set by an Owner at any time (plan Multiuser).
	define( {
		Name: 'set_state',
		Method: 'PUT',
		Path: '/plans/:id/state',
		Description: 'Sets a plan\'s state to one of its project\'s (Draft, Plan, Working, Finished by default); an Owner\'s.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			State: { Type: 'string', Required: true },
		},
		Events: [ 'Plan_BeforeStateChange', 'Plan_StateChanged' ],
		Perform: async function ( participant, args )
		{
			let wanted = args.State;
			let id = string_of( args.Id );
			let may = RULES.MaySetState( participant );
			if ( !may.Ok )
			{
				refuse( 403, may.Reason );
			}
			let project = await store.ProjectOf( id );
			let can = RULES.CanSetState( wanted, project_states( project ) );
			if ( !can.Ok )
			{
				refuse( 400, can.Reason );
			}
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				if ( is_document( read.Plan ) )
				{
					refuse( 409, 'a Document has no State' );
				}
				let from = read.Plan.State || '';
				let by = plugin_by( participant );
				if ( from !== wanted )
				{
					sent( await asked( 'Plan_BeforeStateChange', project, [ plugin_plan( read.Plan, read.Threads, project ), from, wanted, by ], participant ) );
				}
				let plan = await store.UpdatePlan( id, { State: wanted } );
				if ( from !== wanted )
				{
					after.push( [ 'Plan_StateChanged', project, [ plugin_plan( plan, read.Threads, project ), from, wanted, by ] ] );
				}
				return summarize( plan, read.Threads, participant );
			} );
			changed( id, 'state' );
			tell( after, participant );
			return { Plan: result };
		},
	} );


	//-----------------------------------------------------------------
	// Projects: each holds a tree of folders and items (Tree.js). Writes to one project run through its queue;
	// a write that names a Version is refused (409) when the project has moved on, as a stale revision is.

	function project_queue( id )
	{
		return 'project:' + id;
	}


	// Change( project ) edits the project in place, or returns a refusal to leave it as it was.
	// Returns { Project } or { Refused: { Status, Error, Extra } }.
	async function change_project( id, version, change )
	{
		let result = await store.Queue( project_queue( id ), async function ()
		{
			let project = await store.ReadProject( id );
			if ( !project )
			{
				return refused( 404, 'no such project' );
			}
			if ( version !== null && version !== undefined && version !== project.Version )
			{
				return refused( 409, 'the project changed since version ' + version + '; reload and try again', { Version: project.Version } );
			}
			let outcome = await change( project );
			if ( outcome && outcome.Refused )
			{
				return outcome;
			}
			return { Project: await store.WriteProject( project ) };
		} );
		if ( !result.Refused )
		{
			events.Send( { Project: id, Kind: 'project' } );
		}
		return result;
	}


	// The projects as the page shows them: each item with its title, state and tally, the archived ones too (plan Run
	// Shapes, Step 2: Archive, read-only); Context names the Context document (and whether it is still empty) and
	// ContextFolder the folder that holds it; States the project's own; Path its folder.
	async function present_projects( projects, name )
	{
		let views = {};
		for ( let plan of await store.ListPlans() )
		{
			let read = await store.ReadPlan( plan.Id );
			let summary = await summarize( plan, read ? read.Threads : [], name );
			views[ plan.Id ] = { Title: summary.Title, State: summary.State, Tally: summary.Tally, StateLine: summary.StateLine, Created: summary.Created, Updated: summary.Updated };
		}
		for ( let project of projects )
		{
			for ( let id of TREE.ItemIds( project.Archive || [] ) )
			{
				let read = await store.ReadPlan( id );
				if ( read )
				{
					let summary = await summarize( read.Plan, read.Threads, name );
					views[ id ] = { Title: summary.Title, State: summary.State, Tally: summary.Tally, StateLine: summary.StateLine, Created: summary.Created, Updated: summary.Updated, Archived: true };
				}
			}
		}
		let empty = {};
		for ( let project of projects )
		{
			let read = project.Context ? await store.ReadPlan( project.Context ) : null;
			empty[ project.Id ] = !read || !read.Text.trim();
		}
		return projects.map( function ( project )
		{
			let context = project.Context ? { Id: project.Context, Empty: empty[ project.Id ] } : null;
			return Object.assign( {}, project, { Items: present_items( project.Items, views ), Archive: present_items( project.Archive || [], views ), Context: context, ContextFolder: project.ContextFolder || null, States: project_states( project ), Interaction: INTERACTION.Filled( project.Interaction ), InteractionText: INTERACTION.Lines( project.Interaction ) } );
		} );
	}


	function present_items( items, views )
	{
		return items.map( function ( node )
		{
			if ( node.Kind === 'folder' )
			{
				return { Kind: 'folder', Id: node.Id, Name: node.Name, Items: present_items( node.Items, views ) };
			}
			let view = views[ node.Id ];
			let presented = view ? Object.assign( { Kind: node.Kind, Id: node.Id }, view ) : { Kind: node.Kind, Id: node.Id, Missing: true };
			if ( node.Kind === 'plan' && Array.isArray( node.Items ) && node.Items.length )
			{
				presented.Items = present_items( node.Items, views );
			}
			return presented;
		} );
	}


	function name_of_body( body )
	{
		return text_of( ( body || {} ).Name ).trim();
	}


	// A project is empty when its tree holds only the Context folder with only the Readme.
	function only_context( project )
	{
		if ( project.Items.length !== 1 )
		{
			return project.Items.length === 0;
		}
		let first = project.Items[ 0 ];
		if ( first.Id !== project.ContextFolder || !Array.isArray( first.Items ) )
		{
			return false;
		}
		return first.Items.every( function ( node ) { return node.Id === project.Context; } );
	}


	define( {
		Name: 'list_projects',
		Method: 'GET',
		Path: '/projects',
		Description: 'Every project you may see with its tree: the folders, the plans with their states and the tally of their threads, the documents of its Context folder, the archive; the id of its Readme (Context) and of its Context folder.',
		Parameters: {},
		Perform: async function ( participant )
		{
			let projects = await visible_projects( participant );
			return { Projects: await present_projects( projects, participant ) };
		},
	} );


	// Mount and unmount (plan Rearchitecturation, Step 5): the registry entry's switch, the Administrator's; an unmounted
	// project is the Administrator's alone, every other account sees the mounted ones.
	define( {
		Name: 'mount_project',
		Method: 'PUT',
		Path: '/projects/:pid/mount',
		Description: 'Mounts or unmounts a project on this Server ({ Mounted: true | false }); the Administrator\'s. An unmounted project is read and written by the Administrator alone; every other account sees the mounted ones only.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Mounted: { Type: 'boolean', Required: true },
		},
		Events: [ 'Project_Mounted' ],
		Perform: async function ( participant, args )
		{
			if ( !may_manage( participant ) )
			{
				refuse( 403, 'the Administrator\'s' );
			}
			if ( typeof args.Mounted !== 'boolean' )
			{
				refuse( 400, 'Mounted must be true or false' );
			}
			let was = await store.ReadProject( string_of( args.Project ) );
			let project = await store.SetMounted( string_of( args.Project ), args.Mounted );
			if ( !project )
			{
				refuse( 404, 'no such project' );
			}
			// Mounted as it was raises nothing.
			if ( !was || ( was.Mounted === true ) !== ( project.Mounted === true ) )
			{
				tell( [ [ 'Project_Mounted', null, [ plugin_project( project ), project.Mounted === true, plugin_by( participant ) ] ] ], participant );
			}
			events.Send( { Kind: 'projects', Project: project.Id } );
			return { Project: { Id: project.Id, Name: project.Name, Mounted: project.Mounted } };
		},
	} );


	// A new project: { Name, Path? }. Path is the project's folder, <config>/projects/<name>/ when not given; a folder
	// that holds a project already (its .consensus) is opened instead, under its own name (plan Run Shapes, Step 2).
	define( {
		Name: 'create_project',
		Method: 'POST',
		Path: '/projects',
		Status: 201,
		Description: 'A new project named Name, its folder at Path (<config>/projects/<name>/ when not given); a Path that holds a project already is opened instead, under its own name.',
		Parameters: {
			Name: { Type: 'string', Description: 'required unless Path holds a project' },
			Path: { Type: 'string', Description: 'the project\'s folder' },
		},
		Events: [ 'Project_BeforeCreate', 'Project_Created' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let name = name_of_body( body );
			let path = ( typeof body.Path === 'string' ) ? body.Path.trim() : '';
			if ( !name && !path )
			{
				refuse( 400, 'Name is required' );
			}
			// A folder that holds a project already is opened, and that is a project made here too: the same events.
			let by = plugin_by( participant );
			sent( await asked( 'Project_BeforeCreate', null, [ name || '', path, by ], participant ) );
			if ( path )
			{
				let opened = await store.OpenProject( path );
				if ( opened )
				{
					tell( [ [ 'Project_Created', null, [ plugin_project( opened ), by ] ] ], participant );
					events.Send( { Project: opened.Id, Kind: 'project' } );
					return Answer( 200, { Project: opened, Opened: true } );
				}
			}
			if ( !name )
			{
				refuse( 400, 'Name is required' );
			}
			let project = await store.CreateProject( { Name: name, Path: path || undefined } );
			tell( [ [ 'Project_Created', null, [ plugin_project( project ), by ] ] ], participant );
			events.Send( { Project: project.Id, Kind: 'project' } );
			return { Project: project };
		},
	} );


	// A project's Name, its own States, Include, Exclude and Commands (each a list, or lines of text), its Tasks, and
	// its GitSync and AutoCommit (Step 3; false is dropped from the file) and its Llm (Step 6: the connection the plan
	// page's buttons run through; null drops it); a state still used by one of its plans cannot be removed.
	define( {
		Name: 'update_project',
		Method: 'PUT',
		Path: '/projects/:pid',
		Description: 'A project\'s settings: its Name, its States, the Include, Exclude and Commands lists a run works within, the Tasks it enables, the Work options GitSync and AutoCommit, and the Llm connection its buttons run through; a state still used by a plan cannot be removed.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Name: { Type: 'string' },
			States: { Type: 'array', Description: 'the state names, or lines of text' },
			Include: { Type: 'array' },
			Exclude: { Type: 'array' },
			Commands: { Type: 'array' },
			Tasks: { Type: 'array', Description: 'the enabled task ids; null enables them all' },
			GitSync: { Type: 'boolean' },
			AutoCommit: { Type: 'boolean' },
			Llm: { Type: 'string', Description: 'a connection\'s id, or null' },
			Plugins: { Type: 'array', Description: 'the names of the project\'s plugins, in the order they run (plan Plugins); each a folder of .consensus/plugins' },
			Version: { Type: 'integer', Description: 'the project version the change was made from; refused when it moved on' },
		},
		Events: [ 'Project_BeforeChange', 'Project_Changed' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let name = name_of_body( body );
			let fields = project_fields( body );
			if ( fields.Problems.length )
			{
				refuse( 400, fields.Problems[ 0 ], { Problems: fields.Problems } );
			}
			if ( !name && !Object.keys( fields.Values ).length )
			{
				refuse( 400, 'Name is required' );
			}
			let changes = [];
			let result = sent( await change_project( string_of( body.Project ), body.Version, async function ( project )
			{
				if ( fields.Values.States )
				{
					for ( let id of TREE.ItemIds( project.Items ) )
					{
						let read = await store.ReadPlan( id );
						if ( read && read.Plan.Kind === 'plan' && read.Plan.State && !fields.Values.States.includes( read.Plan.State ) )
						{
							return refused( 400, 'the state "' + read.Plan.State + '" is used by the plan "' + read.Plan.Title + '"' );
						}
					}
				}
				changes = project_changes( project, name, fields.Values );
				let stopped = await asked_change( project, changes, participant );
				if ( stopped )
				{
					return stopped;
				}
				if ( name )
				{
					project.Name = name;
				}
				Object.assign( project, fields.Values );
				if ( project.Tasks === null )
				{
					delete project.Tasks;
				}
				if ( project.Llm === null )
				{
					delete project.Llm;
				}
				if ( Array.isArray( project.Plugins ) && !project.Plugins.length )
				{
					delete project.Plugins;
				}
				for ( let flag of [ 'GitSync', 'AutoCommit' ] )
				{
					if ( project[ flag ] === false )
					{
						delete project[ flag ];
					}
				}
			} ) );
			tell_change( result.Project, changes, participant );
			return { Project: result.Project };
		},
	} );


	// The project's lists as a body gives them: States (one or more names, none twice), Include, Exclude and Commands
	// (any lines), Tasks (plan LLM Tasks, Step 1: the enabled ids; null enables them all, the list dropped), and the
	// Work options GitSync and AutoCommit (Step 3: true or false), and Llm (Step 6: a connection's id, or null). Returns
	// { Values, Problems }.
	function project_fields( body )
	{
		let values = {};
		let problems = [];
		for ( let field of [ 'States', 'Include', 'Exclude', 'Commands' ] )
		{
			if ( body[ field ] === undefined )
			{
				continue;
			}
			let lines = Array.isArray( body[ field ] ) ? body[ field ] : String( body[ field ] || '' ).split( /\r?\n/ );
			lines = lines.map( function ( line ) { return String( line ).trim(); } ).filter( function ( line ) { return line; } );
			if ( field === 'States' && !lines.length )
			{
				problems.push( 'States must be a list of one or more names' );
			}
			if ( field === 'States' && new Set( lines ).size !== lines.length )
			{
				problems.push( 'States names a state twice' );
			}
			values[ field ] = lines;
		}
		if ( body.Tasks === null )
		{
			values.Tasks = null;
		}
		else if ( body.Tasks !== undefined )
		{
			let ids = ( Array.isArray( body.Tasks ) ? body.Tasks : [] ).map( function ( id ) { return String( id ).trim(); } );
			values.Tasks = ids.filter( function ( id, index ) { return id && ids.indexOf( id ) === index; } );
		}
		for ( let flag of [ 'GitSync', 'AutoCommit' ] )
		{
			if ( body[ flag ] !== undefined )
			{
				values[ flag ] = ( body[ flag ] === true );
			}
		}
		// The project's LLM connection (plan LLM Tasks, Step 6): one of the server's, by id; null clears it.
		if ( body.Llm === null )
		{
			values.Llm = null;
		}
		else if ( body.Llm !== undefined )
		{
			let id = ( typeof body.Llm === 'string' ) ? body.Llm.trim() : '';
			if ( !id || !LLMS.ById( settings, id ) )
			{
				problems.push( 'Llm names no connection of this server' );
			}
			values.Llm = id;
		}
		// The project's plugins (plan Plugins, Step 1): their names in the order they run; an empty list drops it.
		if ( body.Plugins !== undefined )
		{
			let names = Array.isArray( body.Plugins ) ? body.Plugins : null;
			if ( !names || !names.every( PLUGINS.ValidName ) || new Set( names ).size !== names.length )
			{
				problems.push( 'Plugins must be a list of plugin names, each a folder of .consensus/plugins and none twice' );
			}
			values.Plugins = names || [];
		}
		return { Values: values, Problems: problems };
	}


	// Only an empty project is deleted, and never the last one. Its Readme goes to the trash with it.
	define( {
		Name: 'delete_project',
		Method: 'DELETE',
		Path: '/projects/:pid',
		Description: 'Deletes an empty project (its Readme goes to the trash with it); never the last project, and never one that still holds items.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
		},
		Events: [ 'Project_BeforeDelete', 'Project_Deleted' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Project );
			let by = plugin_by( participant );
			let deleted = null;
			let result = await store.Queue( project_queue( id ), async function ()
			{
				let project = await store.ReadProject( id );
				if ( !project )
				{
					return refused( 404, 'no such project' );
				}
				if ( ( await store.ListProjects() ).length <= 1 )
				{
					return refused( 409, 'the last project is never deleted' );
				}
				if ( !only_context( project ) || ( project.Archive || [] ).length )
				{
					return refused( 409, 'only an empty project is deleted: move or delete what it holds first' );
				}
				let stopped = await asked( 'Project_BeforeDelete', null, [ plugin_project( project ), by ], participant );
				if ( stopped )
				{
					return stopped;
				}
				deleted = plugin_project( project );
				await store.DeleteProject( id );
				return { Deleted: id };
			} );
			sent( result );
			tell( [ [ 'Project_Deleted', null, [ deleted, by ] ] ], participant );
			events.Send( { Project: id, Kind: 'project' } );
			return result;
		},
	} );


	// A project moves in the display order: just before the project Before, or to the end when Before is null.
	define( {
		Name: 'move_project',
		Method: 'POST',
		Path: '/projects/:pid/move',
		Description: 'Moves a project in the display order: just before the project Before, or to the end without it. Answers every project as list_projects does.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Before: { Type: 'string', Description: 'the id of the project it goes just before' },
		},
		Events: [ 'Project_Moved' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let id = string_of( body.Project );
			let before = ( typeof body.Before === 'string' && body.Before ) ? body.Before : null;
			let moved = await store.ReadProject( id );
			if ( !moved )
			{
				refuse( 404, 'no such project' );
			}
			if ( before !== null && !await store.ReadProject( before ) )
			{
				refuse( 400, 'Before is not a project' );
			}
			await store.MoveProject( id, before );
			tell( [ [ 'Project_Moved', null, [ plugin_project( moved ), plugin_by( participant ) ] ] ], participant );
			events.Send( { Project: id, Kind: 'project' } );
			return { Projects: await present_projects( await store.ListProjects(), participant ) };
		},
	} );


	//-----------------------------------------------------------------
	// Export and import: a whole project as one json object (ProjectPort.js). The owner, or the llm participant (an
	// agent session carrying projects from one Consensus server to another).

	function may_port( participant )
	{
		return !!participant && participant.Role === 'owner';
	}


	define( {
		Name: 'export_project',
		Method: 'GET',
		Path: '/projects/:pid/export',
		Description: 'A whole project as one JSON object: its tree, every plan and document with its threads and every revision (the export format); the owner\'s.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
		},
		Perform: async function ( participant, args )
		{
			if ( !may_port( participant ) )
			{
				refuse( 403, 'only the owner or the llm exports a project' );
			}
			let exported = await PORT.Export( store, string_of( args.Project ) );
			if ( !exported )
			{
				refuse( 404, 'no such project' );
			}
			return exported;
		},
	} );


	// A folder, a plan or a document as one file of the same format (plan UI Tweaks V); the Readme and the Context
	// folder are not exported on their own.
	define( {
		Name: 'export_item',
		Method: 'GET',
		Path: '/items/:id/export',
		Description: 'A folder, a plan or a document as one JSON object of the export format, with everything under it; never the Readme or the Context folder on their own; the owner\'s.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the item\'s id' },
		},
		Perform: async function ( participant, args )
		{
			if ( !may_port( participant ) )
			{
				refuse( 403, 'only the owner or the llm exports an item' );
			}
			let exported = await PORT.ExportItem( store, string_of( args.Id ) );
			if ( !exported )
			{
				refuse( 404, 'no such item in any project' );
			}
			if ( exported.Context )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			return exported;
		},
	} );


	// Body = { Export, Mode?, Preview?, Into? }  Preview: true writes nothing and answers whether the project is
	// here. A project that is here needs Mode: 'copy' or 'merge'. Into: { Project, Parent? } writes the file's items
	// into that project's root or folder instead, every id new (plan UI Tweaks V). Without Preview the import is
	// written and answered with its report.
	define( {
		Name: 'import_project',
		Method: 'POST',
		Path: '/projects/import',
		Status: 201,
		Description: 'Imports an export file: as a project (one that is here already needs Mode copy or merge), or with Into its items into a project\'s root or folder with every id new; Preview writes nothing and says what would happen; the owner\'s.',
		Parameters: {
			Export: { Type: 'object', Required: true, Description: 'the export file\'s content' },
			Mode: { Type: 'string', Description: 'copy or merge, for a project that is here already' },
			Preview: { Type: 'boolean' },
			Into: { Type: 'object', Description: '{ Project, Parent? }: the project and folder the items go into' },
		},
		Events: [ 'Project_BeforeImport', 'Project_Imported' ],
		Perform: async function ( participant, args )
		{
			if ( !may_port( participant ) )
			{
				refuse( 403, 'only the owner or the llm imports a project' );
			}
			let body = args || {};
			let options = { Mode: body.Mode, Preview: !!body.Preview, Into: body.Into };
			let names = PARTICIPANTS.Speakers( settings ).map( function ( speaker ) { return speaker.Name; } );
			let context = {
				Participants: names,
				ChangeProject: function ( id, change ) { return change_project( id, null, change ); },
			};
			// The file is looked at first, with nothing written: what is wrong with it is said before any plugin is asked.
			let looked = await PORT.Import( store, body.Export, { Mode: body.Mode, Preview: true, Into: body.Into }, context );
			if ( looked.Problems )
			{
				refuse( 400, 'the file cannot be imported: ' + looked.Problems[ 0 ], { Problems: looked.Problems } );
			}
			if ( options.Preview )
			{
				return Answer( 200, { Preview: looked.Preview } );
			}
			// How it comes in: into a project, as a new one, or as a copy of or merged with the one that is here. A
			// project that is here with no Mode is refused below, and no plugin is asked about it.
			let by = plugin_by( participant );
			let here = looked.Preview.Project || {};
			let how = body.Into ? 'into' : ( here.Exists ? string_of( body.Mode ) : 'new' );
			if ( how )
			{
				sent( await asked( 'Project_BeforeImport', null, [ text_of( here.Name ), how, by ], participant ) );
			}
			let result = await PORT.Import( store, body.Export, options, context );
			if ( result.Problems )
			{
				refuse( 400, 'the file cannot be imported: ' + result.Problems[ 0 ], { Problems: result.Problems } );
			}
			let report = result.Report;
			for ( let id of report.Written )
			{
				changed( id, 'imported' );
			}
			tell( [ [ 'Project_Imported', null, [ plugin_project( report.Project ), by ] ] ], participant );
			events.Send( { Project: report.Project.Id, Kind: 'project' } );
			return { Report: report };
		},
	} );


	//-----------------------------------------------------------------
	// Folders

	define( {
		Name: 'create_folder',
		Method: 'POST',
		Path: '/projects/:pid/folders',
		Status: 201,
		Description: 'A new folder in a project, at Parent (a folder) or at the root; never in the Context folder.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Name: { Type: 'string', Required: true },
			Parent: { Type: 'string', Description: 'a folder\'s id; the root when not given' },
			Version: { Type: 'integer', Description: 'the project version the change was made from' },
		},
		Events: [ 'Folder_BeforeCreate', 'Folder_Created' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let name = name_of_body( body );
			if ( !name )
			{
				refuse( 400, 'Name is required' );
			}
			let by = plugin_by( participant );
			let parent = ( body.Parent === undefined ) ? null : body.Parent;
			let folder = { Kind: 'folder', Id: new_id( IDS.FOLDER ), Name: name, Items: [] };
			let result = sent( await change_project( string_of( body.Project ), body.Version, async function ( project )
			{
				if ( !TREE.CanHold( project.Items, parent, 'folder', project.ContextFolder ) )
				{
					return refused( 400, 'Parent is not a folder of the project (the Context folder holds documents only)' );
				}
				let stopped = await asked( 'Folder_BeforeCreate', project, [ plugin_project( project ), name, plugin_place( project, parent, '' ), by ], participant );
				if ( stopped )
				{
					return stopped;
				}
				if ( !TREE.Insert( project.Items, parent, folder, undefined, project.ContextFolder ) )
				{
					return refused( 400, 'Parent is not a folder of the project (the Context folder holds documents only)' );
				}
			} ) );
			tell( [ [ 'Folder_Created', result.Project, [ plugin_folder( folder, result.Project ), by ] ] ], participant );
			return { Folder: folder, Project: result.Project };
		},
	} );


	define( {
		Name: 'rename_folder',
		Method: 'PUT',
		Path: '/projects/:pid/folders/:fid',
		Description: 'A folder\'s new Name; never the Context folder\'s.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Folder: { Type: 'string', Required: true, Description: 'the folder\'s id' },
			Name: { Type: 'string', Required: true },
			Version: { Type: 'integer', Description: 'the project version the change was made from' },
		},
		Events: [ 'Folder_BeforeRename', 'Folder_Renamed' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let name = name_of_body( body );
			if ( !name )
			{
				refuse( 400, 'Name is required' );
			}
			let folder_id = string_of( body.Folder );
			let by = plugin_by( participant );
			let renamed = null;		// { Node, Old } once the folder has its new name
			let result = sent( await change_project( string_of( body.Project ), body.Version, async function ( project )
			{
				if ( folder_id === project.ContextFolder )
				{
					return refused( 409, CONTEXT_KEPT );
				}
				let found = TREE.Find( project.Items, folder_id );
				if ( !found || found.Node.Kind !== 'folder' )
				{
					return refused( 404, 'no such folder' );
				}
				// The name it has raises nothing.
				if ( found.Node.Name !== name )
				{
					let stopped = await asked( 'Folder_BeforeRename', project, [ plugin_folder( found.Node, project ), name, by ], participant );
					if ( stopped )
					{
						return stopped;
					}
					renamed = { Node: found.Node, Old: found.Node.Name };
				}
				found.Node.Name = name;
			} ) );
			if ( renamed )
			{
				tell( [ [ 'Folder_Renamed', result.Project, [ plugin_folder( renamed.Node, result.Project ), renamed.Old, by ] ] ], participant );
			}
			return { Project: result.Project };
		},
	} );


	// Only an empty folder is deleted, and never the Context folder.
	define( {
		Name: 'delete_folder',
		Method: 'DELETE',
		Path: '/projects/:pid/folders/:fid',
		Description: 'Deletes an empty folder; never the Context folder, and never one that still holds items.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Folder: { Type: 'string', Required: true, Description: 'the folder\'s id' },
		},
		Events: [ 'Folder_BeforeDelete', 'Folder_Deleted' ],
		Perform: async function ( participant, args )
		{
			let folder_id = string_of( args.Folder );
			let by = plugin_by( participant );
			let deleted = null;
			let result = sent( await change_project( string_of( args.Project ), null, async function ( project )
			{
				if ( folder_id === project.ContextFolder )
				{
					return refused( 409, CONTEXT_KEPT );
				}
				let found = TREE.Find( project.Items, folder_id );
				if ( !found || found.Node.Kind !== 'folder' )
				{
					return refused( 404, 'no such folder' );
				}
				if ( found.Node.Items.length )
				{
					return refused( 409, 'only an empty folder is deleted: move or delete what it holds first' );
				}
				let stopped = await asked( 'Folder_BeforeDelete', project, [ plugin_folder( found.Node, project ), by ], participant );
				if ( stopped )
				{
					return stopped;
				}
				deleted = found.Node;
				TREE.Remove( project.Items, found.Node.Id );
			} ) );
			tell( [ [ 'Folder_Deleted', result.Project, [ plugin_folder( deleted, result.Project ), by ] ] ], participant );
			return { Project: result.Project };
		},
	} );


	//-----------------------------------------------------------------
	// Items: any node of a tree (a folder, a plan, a document) moved or copied, within a project or into another.
	// Arguments = { Project, Parent? }  Parent is a folder of Project; without it, the project's root.

	// Where an item goes: { Project, Parent (a folder's id, or null for the root), Before (the id of the child it
	// goes just before, or null for the end) }.
	function where_of( body )
	{
		let where = body || {};
		let before = ( typeof where.Before === 'string' && where.Before ) ? where.Before : null;
		return { Project: where.Project, Parent: ( where.Parent === undefined ) ? null : where.Parent, Before: before };
	}


	// The target is a project, and Parent (when given) one of its folders, or one of its plans for a plan. Returns
	// null or a refusal.
	async function check_target( where, kind )
	{
		if ( typeof where.Project !== 'string' || !where.Project )
		{
			return refused( 400, 'Project is required' );
		}
		let project = await store.ReadProject( where.Project );
		if ( !project )
		{
			return refused( 404, 'no such project' );
		}
		if ( !TREE.CanHold( project.Items, where.Parent, kind, project.ContextFolder ) )
		{
			return refused( 400, PARENT_REFUSED );
		}
		return null;
	}


	// The kind of the node Id in the project, or null.
	function kind_in( project, id )
	{
		let found = project ? TREE.Find( project.Items, id ) : null;
		return found ? found.Node.Kind : null;
	}


	// Where a root move lands: the Context folder stays first, so "just before it" means just after it.
	function root_before( project, parent, before )
	{
		if ( parent !== null || !before || before !== project.ContextFolder )
		{
			return before;
		}
		let index = project.Items.findIndex( function ( node ) { return node.Id === before; } );
		let next = ( index >= 0 && index + 1 < project.Items.length ) ? project.Items[ index + 1 ] : null;
		return next ? next.Id : null;
	}


	// Move: into a folder or a project's root, at the end or just before a child of it; within a project or
	// into another. The Context folder and the Readme stay where they are.
	define( {
		Name: 'move_item',
		Method: 'POST',
		Path: '/items/:id/move',
		Description: 'Moves a folder, plan or document into a project\'s root or one of its folders (a plan into a plan as a Subplan), at the end or just before a child of it, within its project or into another; never the Readme or the Context folder.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the item\'s id' },
			Project: { Type: 'string', Required: true, Description: 'the project it goes into' },
			Parent: { Type: 'string', Description: 'a folder\'s id (or a plan\'s, for a Subplan); the root when not given' },
			Before: { Type: 'string', Description: 'the id of the child it goes just before; the end when not given' },
		},
		Events: [ 'Plan_BeforeMove', 'Plan_Moved', 'Folder_BeforeMove', 'Folder_Moved' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let where = where_of( args );
			if ( where.Before === id )
			{
				refuse( 400, 'an item cannot go just before itself' );
			}
			let source = await store.ProjectOf( id );
			if ( !source )
			{
				refuse( 404, 'no such item in any project' );
			}
			if ( is_context_item( source, id ) )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			let kind = kind_in( source, id );
			sent( await check_target( where, kind ) );
			// The events of what moves: a plan's or a document's are the plan's, a folder's the folder's. They are of the
			// item named; what it holds raises none of its own.
			let by = plugin_by( participant );
			let moving = null;
			let read = ( kind === 'plan' || kind === 'document' ) ? await store.ReadPlan( id ) : null;
			if ( read || kind === 'folder' )
			{
				let target = ( source.Id === where.Project ) ? source : await store.ReadProject( where.Project );
				let parent = parent_of( source.Items, id );
				let item = read ? plugin_plan( read.Plan, read.Threads, source ) : plugin_folder( TREE.Find( source.Items, id ).Node, source );
				moving = { Object: read ? 'Plan' : 'Folder', Item: item, Place: await place_at( target, where.Parent ), From: await place_at( source, parent || null ), Target: target };
			}
			let result = null;
			if ( source.Id === where.Project )
			{
				result = await change_project( source.Id, null, async function ( project )
				{
					let found = TREE.Find( project.Items, id );
					if ( !found )
					{
						return refused( 404, 'no such item in the project' );
					}
					if ( where.Parent !== null && TREE.Contains( found.Node, where.Parent ) )
					{
						return refused( 400, 'an item cannot go inside itself' );
					}
					if ( !TREE.CanHold( project.Items, where.Parent, found.Node.Kind, project.ContextFolder ) )
					{
						return refused( 400, PARENT_REFUSED );
					}
					let stopped = moving ? await asked( moving.Object + '_BeforeMove', source, [ moving.Item, moving.Place, by ], participant ) : null;
					if ( stopped )
					{
						return stopped;
					}
					TREE.Remove( project.Items, id );
					TREE.Insert( project.Items, where.Parent, found.Node, root_before( project, where.Parent, where.Before ), project.ContextFolder );
				} );
			}
			else
			{
				// Out of one project, into the other; if the second step is refused, the item goes back to its first project's root.
				let node = null;
				sent( await change_project( source.Id, null, async function ( project )
				{
					if ( !TREE.Find( project.Items, id ) )
					{
						return refused( 404, 'no such item in the project' );
					}
					let stopped = moving ? await asked( moving.Object + '_BeforeMove', source, [ moving.Item, moving.Place, by ], participant ) : null;
					if ( stopped )
					{
						return stopped;
					}
					node = TREE.Remove( project.Items, id );
				} ) );
				result = await change_project( where.Project, null, function ( project )
				{
					if ( !TREE.Insert( project.Items, where.Parent, node, root_before( project, where.Parent, where.Before ), project.ContextFolder ) )
					{
						return refused( 400, PARENT_REFUSED );
					}
				} );
				if ( result.Refused )
				{
					await change_project( source.Id, null, function ( project )
					{
						TREE.Insert( project.Items, ( node.Kind === 'document' ) ? project.ContextFolder : null, node, undefined, project.ContextFolder );
					} );
				}
				else
				{
					// The items' folders follow into the other project's .consensus (plan Run Shapes, Step 2).
					for ( let moved of plan_ids_of( node ) )
					{
						await store.Queue( moved, function () { return store.MovePlan( moved, where.Project ); } );
					}
				}
			}
			sent( result );
			if ( moving )
			{
				// The item as it is after: in the project it went into.
				let item = Object.assign( {}, moving.Item, { Project: plugin_project( moving.Target ) } );
				tell( [ [ moving.Object + '_Moved', moving.Target, [ item, moving.From, by ] ] ], participant );
			}
			return { Project: result.Project };
		},
	} );


	// A copy of a plan or document is whole (text, threads, revisions) under a new id; a folder's copy holds a
	// copy of everything in it, and a plan's copy a copy of its Subplans, with new ids throughout. The Context
	// folder and the Readme are not copied.
	define( {
		Name: 'copy_item',
		Method: 'POST',
		Path: '/items/:id/copy',
		Status: 201,
		Description: 'Copies a folder, plan or document into a project\'s root or one of its folders, whole (text, threads, revisions, Subplans, everything under a folder) with every id new; never the Readme or the Context folder.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the item\'s id' },
			Project: { Type: 'string', Required: true, Description: 'the project the copy goes into' },
			Parent: { Type: 'string', Description: 'a folder\'s id; the root when not given' },
		},
		Events: [ 'Plan_BeforeCopy', 'Plan_Copied', 'Folder_BeforeCopy', 'Folder_Copied' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let where = where_of( args );
			let source = await store.ProjectOf( id );
			let found = source ? TREE.Find( source.Items, id ) : null;
			if ( !found )
			{
				refuse( 404, 'no such item in any project' );
			}
			if ( is_context_item( source, id ) )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			sent( await check_target( where, found.Node.Kind ) );
			// The events of what is copied: a plan's or a document's are the plan's, a folder's the folder's. They are of
			// the item named: what is copied with it raises none of its own.
			let by = plugin_by( participant );
			let read = ( found.Node.Kind === 'plan' || found.Node.Kind === 'document' ) ? await store.ReadPlan( id ) : null;
			let is_folder = ( found.Node.Kind === 'folder' );
			let target = ( read || is_folder ) ? await store.ReadProject( where.Project ) : null;
			let original = read ? plugin_plan( read.Plan, read.Threads, source ) : null;
			if ( read )
			{
				sent( await asked( 'Plan_BeforeCopy', source, [ original, await place_at( target, where.Parent ), by ], participant ) );
			}
			if ( is_folder )
			{
				original = plugin_folder( found.Node, source );
				sent( await asked( 'Folder_BeforeCopy', source, [ original, await place_at( target, where.Parent ), by ], participant ) );
			}
			let copy = sent( await copy_node( found.Node, where.Project ) );
			let result = sent( await change_project( where.Project, null, function ( project )
			{
				if ( !TREE.Insert( project.Items, where.Parent, copy, undefined, project.ContextFolder ) )
				{
					return refused( 400, PARENT_REFUSED );
				}
			} ) );
			let copied = read ? await store.ReadPlan( copy.Id ) : null;
			if ( copied )
			{
				tell( [ [ 'Plan_Copied', target, [ original, plugin_plan( copied.Plan, copied.Threads, target ), by ] ] ], participant );
			}
			if ( is_folder )
			{
				tell( [ [ 'Folder_Copied', target, [ original, plugin_folder( copy, target ), by ] ] ], participant );
			}
			return { Node: copy, Project: result.Project };
		},
	} );


	// The copy of one node and everything under it, into the project (its folder), or a refusal.
	async function copy_node( node, project_id )
	{
		if ( node.Kind === 'folder' )
		{
			let folder = { Kind: 'folder', Id: new_id( IDS.FOLDER ), Name: node.Name, Items: [] };
			for ( let child of node.Items )
			{
				let copied = await copy_node( child, project_id );
				if ( copied.Refused )
				{
					return copied;
				}
				folder.Items.push( copied );
			}
			return folder;
		}
		if ( node.Kind === 'plan' || node.Kind === 'document' )
		{
			let plan = await store.Queue( node.Id, function () { return store.CopyPlan( node.Id, project_id ); } );
			if ( !plan )
			{
				return refused( 404, 'no such plan: ' + node.Id );
			}
			changed( plan.Id, 'created' );
			let copied = { Kind: node.Kind, Id: plan.Id };
			if ( Array.isArray( node.Items ) && node.Items.length )
			{
				copied.Items = [];
				for ( let child of node.Items )
				{
					let subplan = await copy_node( child, project_id );
					if ( subplan.Refused )
					{
						return subplan;
					}
					copied.Items.push( subplan );
				}
			}
			return copied;
		}
		return refused( 409, 'a ' + node.Kind + ' item cannot be copied' );
	}


	//-----------------------------------------------------------------
	// Archive (plan Run Shapes, Step 2): a plan, with its Subplans, leaves the tree for the project's Archive, where it
	// is read and never written, until Restore puts it back at the root.

	define( {
		Name: 'archive_item',
		Method: 'POST',
		Path: '/items/:id/archive',
		Description: 'Archives a plan with its Subplans: out of the tree into the project\'s archive, where it is read and never written.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
		},
		Events: [ 'Plan_BeforeArchive', 'Plan_Archived' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let holder = await store.ProjectOf( id );
			if ( !holder )
			{
				refuse( 404, 'no such item in any project' );
			}
			if ( is_context_item( holder, id ) )
			{
				refuse( 409, CONTEXT_KEPT );
			}
			let node = null;
			let by = plugin_by( participant );
			let read = null;
			let result = sent( await change_project( holder.Id, null, async function ( project )
			{
				let found = TREE.Find( project.Items, id );
				if ( !found )
				{
					return refused( TREE.Find( project.Archive, id ) ? 409 : 404, TREE.Find( project.Archive, id ) ? 'the item is archived already' : 'no such item in the project' );
				}
				if ( found.Node.Kind !== 'plan' )
				{
					return refused( 409, 'only a plan is archived' );
				}
				// The events are of the plan named; its Subplans go with it and raise none of their own.
				read = await store.ReadPlan( id );
				let stopped = read ? await asked( 'Plan_BeforeArchive', holder, [ plugin_plan( read.Plan, read.Threads, holder ), by ], participant ) : null;
				if ( stopped )
				{
					return stopped;
				}
				node = TREE.Remove( project.Items, id );
				project.Archive.push( node );
			} ) );
			for ( let archived of plan_ids_of( node ) )
			{
				await store.Queue( archived, function () { return store.ArchivePlan( archived ); } );
				changed( archived, 'archived' );
			}
			if ( read )
			{
				tell( [ [ 'Plan_Archived', holder, [ plugin_plan( read.Plan, read.Threads, holder ), by ] ] ], participant );
			}
			return { Project: result.Project, Node: node };
		},
	} );


	define( {
		Name: 'restore_item',
		Method: 'POST',
		Path: '/items/:id/restore',
		Description: 'Restores an archived plan, with its Subplans, to the root of its project\'s tree.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
		},
		Events: [ 'Plan_BeforeRestore', 'Plan_Restored' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let holder = await store.ProjectOf( id );
			if ( !holder )
			{
				refuse( 404, 'no such item in any project' );
			}
			let node = null;
			let by = plugin_by( participant );
			let read = null;
			let result = sent( await change_project( holder.Id, null, async function ( project )
			{
				let index = project.Archive.findIndex( function ( candidate ) { return candidate.Id === id; } );
				if ( index < 0 )
				{
					return refused( TREE.Find( project.Archive, id ) ? 409 : 404, TREE.Find( project.Archive, id ) ? 'a Subplan is restored with its plan' : 'the item is not archived' );
				}
				// The events are of the plan named; its Subplans come back with it and raise none of their own.
				read = await store.ReadPlan( id );
				let stopped = read ? await asked( 'Plan_BeforeRestore', holder, [ plugin_plan( read.Plan, read.Threads, holder ), by ], participant ) : null;
				if ( stopped )
				{
					return stopped;
				}
				node = project.Archive.splice( index, 1 )[ 0 ];
				TREE.Insert( project.Items, null, node, undefined, project.ContextFolder );
			} ) );
			for ( let restored of plan_ids_of( node ) )
			{
				await store.Queue( restored, function () { return store.RestorePlan( restored ); } );
				changed( restored, 'restored' );
			}
			if ( read )
			{
				tell( [ [ 'Plan_Restored', holder, [ plugin_plan( read.Plan, read.Threads, holder ), by ] ] ], participant );
			}
			return { Project: result.Project, Node: node };
		},
	} );


	//-----------------------------------------------------------------
	// Revisions: the record.

	define( {
		Name: 'list_revisions',
		Method: 'GET',
		Path: '/plans/:id/revisions',
		Description: 'The revisions of a plan or document: each with its number, who made it, when and why (an edit, an apply with its thread, an import).',
		Parameters: {
			Id: { Type: 'string', Required: true },
		},
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				refuse( 404, 'no such plan' );
			}
			return { Revisions: await store.ListRevisions( id ) };
		},
	} );


	define( {
		Name: 'read_revision',
		Method: 'GET',
		Path: '/plans/:id/revisions/:n',
		Description: 'One revision of a plan or document, with its text as it was.',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Revision: { Type: 'integer', Required: true, Description: 'the revision\'s number' },
		},
		Perform: async function ( participant, args )
		{
			let revision = await store.ReadRevision( string_of( args.Id ), parseInt( args.Revision, 10 ) );
			if ( !revision )
			{
				refuse( 404, 'no such revision' );
			}
			return { Revision: revision };
		},
	} );


	//-----------------------------------------------------------------
	// Threads

	define( {
		Name: 'list_threads',
		Method: 'GET',
		Path: '/plans/:id/threads',
		Description: 'The threads of a plan, each with its status, its anchor and where it is found, its replies, whom it waits on and whether it waits on you; Status keeps one state (contested, resolved, applied, mine ...).',
		Parameters: {
			Id: { Type: 'string', Required: true },
			Status: { Type: 'string', Description: 'a status filter, as Rules.Filter knows them' },
		},
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				refuse( 404, 'no such plan' );
			}
			let filtered = RULES.Filter( read.Threads, args.Status, await speakers( id, read.Threads, participant ), participant.Speaker );
			if ( !filtered )
			{
				refuse( 400, 'unknown status filter "' + args.Status + '"' );
			}
			return { Threads: await present_threads( id, filtered, read.Text, participant ) };
		},
	} );


	// A new thread: the first reply is the comment. Anchor is { Text, Prefix?, Suffix? } or null for the whole document.
	// With Resolve (the owner's Comment and resolve), it is posted resolved, the comment being its outcome.
	define( {
		Name: 'thread',
		Method: 'POST',
		Path: '/plans/:id/threads',
		Status: 201,
		Description: 'A new thread of yours on a plan: on the passage Anchor ({ Text, Prefix?, Suffix? }, plain words of the text, no markdown marks), or on the whole document without it; Resolve posts it resolved, the comment its outcome (Comment and resolve).',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Text: { Type: 'string', Required: true, Description: 'the comment, markdown' },
			Anchor: { Type: 'object', Description: '{ Text, Prefix?, Suffix? }: the passage; the whole document without it' },
			Resolve: { Type: 'boolean', Description: 'post it resolved' },
		},
		Events: [ 'Thread_BeforeOpen', 'Thread_Opened', 'Thread_BeforeResolve', 'Thread_Resolved', 'Thread_WaitingOnPerson' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let text = text_of( body.Text ).trim();
			if ( !text )
			{
				refuse( 400, 'Text is required' );
			}
			let result = sent( await create_thread( string_of( args.Id ), participant, text, body.Anchor || null, !!body.Resolve ) );
			return { Thread: result.Thread };
		},
	} );


	// A new thread on a plan, on Anchor ({ Text, Prefix?, Suffix? }, found in the text) or the whole document.
	// With Resolve (the owner's Comment and resolve), resolved as it is posted. Returns { Thread } or a refusal.
	async function create_thread( id, participant, text, anchor_given, resolve )
	{
		let after = [];
		let result = await store.Queue( id, async function ()
		{
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				return refused( 404, 'no such plan' );
			}
			if ( is_document( read.Plan ) )
			{
				return refused( 409, 'a Document has no threads' );
			}
			let project = await store.ProjectOf( id );
			let by = plugin_by( participant );
			let anchor = null;
			if ( anchor_given )
			{
				anchor = place_anchor( anchor_given, read.Text );
				if ( !anchor )
				{
					return refused( 400, 'the anchor text was not found in the plan' );
				}
			}
			let at = now();
			let thread = {
				Id: new_id( IDS.THREAD ),
				Anchor: anchor,
				Detached: false,
				Status: 'contested',
				Reopened: false,
				Resolved: null,
				Applied: null,
				Created: at,
				Replies: [ Object.assign( { Id: new_id( IDS.REPLY ) }, RULES.Stamp( participant, at ), { Text: text } ) ],
			};
			if ( resolve )
			{
				let can = RULES.CanResolve( participant, thread );
				if ( !can.Ok )
				{
					return refused( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
				}
			}
			// The thread about to be opened is handed as it would be, with no Id: it does not exist yet.
			let stopped = await asked( 'Thread_BeforeOpen', project, [ plugin_plan( read.Plan, read.Threads, project ), Object.assign( plugin_thread( thread ), { Id: '' } ), by ], participant );
			if ( stopped )
			{
				return stopped;
			}
			if ( resolve )
			{
				stopped = await asked( 'Thread_BeforeResolve', project, [ plugin_plan( read.Plan, read.Threads.concat( [ thread ] ), project ), plugin_thread( thread ), by ], participant );
				if ( stopped )
				{
					return stopped;
				}
				Object.assign( thread, RULES.ResolveEffect( participant, at ) );
			}
			read.Threads.push( thread );
			await store.WriteThreads( id, read.Threads );
			await store.UpdatePlan( id, {} );
			let came = persons_waited( thread, await speakers( id, read.Threads, participant ) );
			let plan_after = plugin_plan( read.Plan, read.Threads, project );
			let thread_after = plugin_thread( thread );
			after.push( [ 'Thread_Opened', project, [ plan_after, thread_after, by ] ] );
			if ( resolve )
			{
				after.push( [ 'Thread_Resolved', project, [ plan_after, thread_after, by ] ] );
			}
			after = after.concat( waiting_events( project, plan_after, thread_after, came ) );
			return { Thread: ( await present_threads( id, [ thread ], read.Text, participant ) )[ 0 ] };
		} );
		if ( !result.Refused )
		{
			tell( after, participant );
			changed( id, ( result.Thread.Status === 'resolved' ) ? 'resolved' : 'thread', result.Thread.Id );
		}
		return result;
	}


	// A reply. To a resolved thread it reopens it; a change already applied stays applied. With Resolve (the owner's
	// Reply and resolve), the thread is resolved in the same write, the reply being its outcome.
	// Returns { Thread, Reopened, Resolved } or { Refused: { Status, Error } }.
	// With objection (plan Parameters of Interaction, Step 4), the reply is an objection to a resolved thread, made in
	// place of applying it and marked Objection; the plan's Pushback says whether it may be made (Rules.CanObject).
	async function add_reply( id, thread_id, participant, text, resolve, objection )
	{
		let after = [];
		let result = await store.Queue( id, async function ()
		{
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				return refused( 404, 'no such plan' );
			}
			let thread = find_thread( read, thread_id );
			if ( !thread )
			{
				return refused( 404, 'no such thread' );
			}
			if ( objection )
			{
				let may = RULES.CanObject( thread, INTERACTION.FilledPersonality( read.Plan.Personality ).Pushback );
				if ( !may.Ok )
				{
					return refused( 409, may.Reason );
				}
			}
			let project = await store.ProjectOf( id );
			let by = plugin_by( participant );
			let waited = persons_waited( thread, await speakers( id, read.Threads, participant ) );
			let stopped = await asked( 'Thread_BeforeReply', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), text, by ], participant );
			if ( stopped )
			{
				return stopped;
			}
			let effect = RULES.ReplyEffect( thread );
			if ( effect.Reopen )
			{
				thread.Status = effect.Status;
				thread.Reopened = effect.Reopened;
				thread.Resolved = effect.Resolved;
			}
			let reply = Object.assign( { Id: new_id( IDS.REPLY ) }, RULES.Stamp( participant, now() ), { Text: text } );
			if ( objection )
			{
				reply.Objection = true;
			}
			thread.Replies.push( reply );
			if ( resolve )
			{
				let can = RULES.CanResolve( participant, thread );
				if ( !can.Ok )
				{
					return refused( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
				}
				stopped = await asked( 'Thread_BeforeResolve', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), by ], participant );
				if ( stopped )
				{
					return stopped;
				}
				Object.assign( thread, RULES.ResolveEffect( participant, now() ) );
			}
			await store.WriteThreads( id, read.Threads );
			await store.UpdatePlan( id, {} );
			let came = persons_waited( thread, await speakers( id, read.Threads, participant ) ).filter( function ( person ) { return !waited.includes( person ); } );
			let plan_after = plugin_plan( read.Plan, read.Threads, project );
			let thread_after = plugin_thread( thread );
			after.push( [ 'Thread_Replied', project, [ plan_after, thread_after, plugin_reply( reply ), by ] ] );
			if ( resolve )
			{
				after.push( [ 'Thread_Resolved', project, [ plan_after, thread_after, by ] ] );
			}
			after = after.concat( waiting_events( project, plan_after, thread_after, came ) );
			return { Thread: ( await present_threads( id, [ thread ], read.Text, participant ) )[ 0 ], Reopened: effect.Reopen, Resolved: !!resolve };
		} );
		if ( !result.Refused )
		{
			tell( after, participant );
			let kind = result.Resolved ? 'resolved' : ( result.Reopened ? 'reopened' : 'reply' );
			changed( id, kind, result.Thread.Id );
			if ( result.Resolved )
			{
				let record = await after_resolve( id, result.Thread );
				if ( record )
				{
					result.Thread.Git = record;
				}
			}
		}
		return result;
	}


	// Arguments = { Text, Resolve? }  Resolve: true is the owner's Reply and resolve.
	define( {
		Name: 'reply',
		Method: 'POST',
		Path: '/plans/:id/threads/:tid/replies',
		Status: 201,
		Description: 'A reply of yours on a thread; a reply to a settled thread reopens it. Resolve resolves it in the same write, the reply being its outcome (Reply and resolve). Objection makes it an objection to a resolved thread, in place of applying it: say what you hold to be wrong, what you would do instead and what would change your mind; the thread is then resolved again only with an answer in words or with No preference. The plan\'s Pushback says whether you may: None refuses it, Debate allows more than one to a thread.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Thread: { Type: 'string', Required: true, Description: 'the thread\'s id' },
			Text: { Type: 'string', Required: true, Description: 'the reply, markdown' },
			Resolve: { Type: 'boolean' },
			Objection: { Type: 'boolean', Description: 'an objection to a resolved thread, where the plan\'s Pushback allows one' },
		},
		Events: [ 'Thread_BeforeReply', 'Thread_Replied', 'Thread_BeforeResolve', 'Thread_Resolved', 'Thread_WaitingOnPerson' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let text = text_of( body.Text ).trim();
			if ( !text )
			{
				refuse( 400, 'Text is required' );
			}
			if ( body.Objection === true && body.Resolve === true )
			{
				refuse( 400, 'a reply is an objection or resolves the thread, never both' );
			}
			let result = await add_reply( string_of( args.Id ), string_of( args.Thread ), participant, text, body.Resolve === true, body.Objection === true );
			if ( result.Refused )
			{
				refuse( result.Refused.Status, result.Refused.Error );
			}
			return result;
		},
	} );


	// Re-anchor a thread, detached or not, to a passage of the current text.
	define( {
		Name: 'reanchor',
		Method: 'POST',
		Path: '/plans/:id/threads/:tid/anchor',
		Description: 'Moves a thread, detached or not, onto a passage of the current text: Anchor { Text, Prefix?, Suffix? }, plain words found exactly once.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Thread: { Type: 'string', Required: true, Description: 'the thread\'s id' },
			Anchor: { Type: 'object', Required: true, Description: '{ Text, Prefix?, Suffix? }' },
		},
		Events: [ 'Thread_BeforeMove', 'Thread_Moved' ],
		Perform: async function ( participant, args )
		{
			let body = args || {};
			let id = string_of( args.Id );
			let thread_id = string_of( args.Thread );
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				let thread = find_thread( read, thread_id );
				if ( !thread )
				{
					refuse( 404, 'no such thread' );
				}
				let anchor = place_anchor( body.Anchor, read.Text );
				if ( !anchor )
				{
					refuse( 400, 'the anchor text was not found in the plan' );
				}
				let project = await store.ProjectOf( id );
				let by = plugin_by( participant );
				sent( await asked( 'Thread_BeforeMove', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), text_of( anchor.Text ), by ], participant ) );
				thread.Anchor = anchor;
				thread.Detached = false;
				await store.WriteThreads( id, read.Threads );
				after.push( [ 'Thread_Moved', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), by ] ] );
				return ( await present_threads( id, [ thread ], read.Text, participant ) )[ 0 ];
			} );
			changed( id, 'anchored', result.Id );
			tell( after, participant );
			return { Thread: result };
		},
	} );


	// Resolve: the starter or an Owner (plan Multiuser), contested threads only. Resolving accepts the outcome stated in
	// the last reply. Plan Parameters of Interaction, Step 4: after an objection a resolve with no reply is refused
	// (the answer is Reply and resolve), unless it is No preference, which takes the recommendation in the last reply,
	// someone else's, and is kept with the resolve as NoPreference (Rules.CanSettle).
	define( {
		Name: 'resolve',
		Method: 'POST',
		Path: '/plans/:id/threads/:tid/resolve',
		Description: 'Resolves a contested thread, accepting the outcome stated in its last reply; the starter\'s or an Owner\'s. NoPreference marks it "take the recommendation; this one did not matter to me", on someone else\'s last word. After an objection a resolve needs an answer: reply with Resolve, or NoPreference. A build log resolved with the project\'s Work options on is committed.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Thread: { Type: 'string', Required: true, Description: 'the thread\'s id' },
			NoPreference: { Type: 'boolean', Description: 'take the recommendation in the last reply; the one resolve with no reply that answers an objection' },
		},
		Events: [ 'Thread_BeforeResolve', 'Thread_Resolved' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let thread_id = string_of( args.Thread );
			let no_preference = ( args || {} ).NoPreference === true;
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
				let thread = find_thread( read, thread_id );
				if ( !thread )
				{
					refuse( 404, 'no such thread' );
				}
				let can = RULES.CanSettle( participant, thread, no_preference );
				if ( !can.Ok )
				{
					refuse( ( participant.Role === 'owner' ) ? 409 : 403, can.Reason );
				}
				let project = await store.ProjectOf( id );
				let by = plugin_by( participant );
				sent( await asked( 'Thread_BeforeResolve', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), by ], participant ) );
				Object.assign( thread, no_preference ? RULES.NoPreferenceEffect( participant, now() ) : RULES.ResolveEffect( participant, now() ) );
				await store.WriteThreads( id, read.Threads );
				after.push( [ 'Thread_Resolved', project, [ plugin_plan( read.Plan, read.Threads, project ), plugin_thread( thread ), by ] ] );
				return ( await present_threads( id, [ thread ], read.Text, participant ) )[ 0 ];
			} );
			tell( after, participant );
			changed( id, 'resolved', result.Id );
			let record = await after_resolve( id, result );
			if ( record )
			{
				result.Git = record;
			}
			return { Thread: result };
		},
	} );


	// The Work options (plan LLM Tasks, Step 3): a build log the owner resolves is committed when the project's
	// AutoCommit is on (git add -A, git commit: the plan's title the subject, the log's opening reply the body) and
	// pushed after when its GitSync is on; the thread keeps the record as Git. A build log is a whole-document thread
	// opened by a run of a task with Writes files on this plan: the opening reply's Service and Token name match a
	// run record of the plan. A failure leaves the resolve standing. Returns the record, or null when nothing applies.
	async function after_resolve( id, thread )
	{
		if ( !git || !runs || thread.Anchor || !thread.Replies.length )
		{
			return null;
		}
		let opener = thread.Replies[ 0 ];
		if ( !opener.Service || !opener.Token )
		{
			return null;
		}
		let run = runs.List().find( function ( record )
		{
			return record.Plan && record.Plan.Id === id && record.Writes === 'files' && record.Service === opener.Service && record.Token === opener.Token;
		} );
		if ( !run )
		{
			return null;
		}
		let project = await store.ProjectOf( id );
		if ( !project || !project.AutoCommit || !project.Path )
		{
			return null;
		}
		let read = await store.ReadPlan( id );
		let message = read.Plan.Title + '\n\n' + String( opener.Text || '' ).trim() + '\n';
		let committed = await git.Commit( project.Path, message );
		let record = { Commit: committed.Commit, Branch: committed.Branch, Pushed: null, Error: committed.Ok ? null : last_lines( committed.Output ), At: now() };
		if ( committed.Ok && committed.Commit && project.GitSync )
		{
			let pushed = await git.Push( project.Path );
			record.Pushed = pushed.Ok;
			if ( !pushed.Ok )
			{
				record.Error = 'push failed: ' + last_lines( pushed.Output );
			}
		}
		await store.Queue( id, async function ()
		{
			let again = await store.ReadPlan( id );
			let kept = again ? find_thread( again, thread.Id ) : null;
			if ( kept )
			{
				kept.Git = record;
				await store.WriteThreads( id, again.Threads );
			}
		} );
		changed( id, 'committed', thread.Id );
		return record;
	}


	// The last lines of git's words, for the record.
	function last_lines( text )
	{
		let lines = String( text || '' ).trim().split( /\r?\n/ );
		return lines.slice( -3 ).join( ' ' ) || 'no output';
	}


	// Delete: owner only, any thread. The revisions that applied it keep their text and their Thread id.
	define( {
		Name: 'delete_thread',
		Method: 'DELETE',
		Path: '/plans/:id/threads/:tid',
		Description: 'Deletes a thread; the owner\'s. The revisions that applied it keep their text.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Thread: { Type: 'string', Required: true, Description: 'the thread\'s id' },
		},
		Events: [ 'Thread_BeforeDelete', 'Thread_Deleted' ],
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let thread_id = string_of( args.Thread );
			let after = [];
			let result = await store.Queue( id, async function ()
			{
				let read = await store.ReadPlan( id );
				if ( !read )
				{
					refuse( 404, 'no such plan' );
				}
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
				let project = await store.ProjectOf( id );
				let by = plugin_by( participant );
				let thread = plugin_thread( read.Threads[ index ] );
				sent( await asked( 'Thread_BeforeDelete', project, [ plugin_plan( read.Plan, read.Threads, project ), thread, by ], participant ) );
				read.Threads.splice( index, 1 );
				await store.WriteThreads( id, read.Threads );
				await store.UpdatePlan( id, {} );
				after.push( [ 'Thread_Deleted', project, [ plugin_plan( read.Plan, read.Threads, project ), thread, by ] ] );
				return { Id: thread_id };
			} );
			changed( id, 'thread-deleted', result.Id );
			tell( after, participant );
			return { Deleted: result.Id };
		},
	} );


	// Apply: a resolved thread's outcome goes into the text. Arguments = { Text?, Outcome, Revision, Anchor? }
	// With Text: a new revision tied to the thread, made from Revision (409 when stale). Without: the outcome alone.
	// Anchor, when given, points the thread at the passage the change produced. Returns { Thread, Plan } or
	// { Refused: { Status, Error, Extra } }.
	async function apply_outcome( id, thread_id, participant, body )
	{
		let outcome = text_of( body.Outcome ).trim();
		if ( !outcome )
		{
			return refused( 400, 'Outcome is required' );
		}
		let after = [];
		let result = await store.Queue( id, async function ()
		{
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				return refused( 404, 'no such plan' );
			}
			let thread = find_thread( read, thread_id );
			if ( !thread )
			{
				return refused( 404, 'no such thread' );
			}
			let may = RULES.MayApply( participant );
			if ( !may.Ok )
			{
				return refused( 403, may.Reason );
			}
			let can = RULES.CanApply( participant, thread );
			if ( !can.Ok )
			{
				return refused( 409, can.Reason );
			}
			let plan = read.Plan;
			let changed_text = ( typeof body.Text === 'string' && body.Text !== read.Text );
			let text = changed_text ? body.Text : read.Text;
			if ( changed_text && body.Revision !== plan.Revision )
			{
				return refused( 409, 'the text changed since revision ' + body.Revision + '; reload and apply again', { Revision: plan.Revision } );
			}
			// The anchor is placed in the text it will point into before anything is written, so a refusal leaves
			// the plan as it was.
			let anchor = body.Anchor ? place_anchor( body.Anchor, text ) : null;
			if ( body.Anchor && !anchor )
			{
				return refused( 400, 'the anchor text was not found in the plan' );
			}
			// An apply that changes the text is two things, and raises the events of both.
			let project = await store.ProjectOf( id );
			let by = plugin_by( participant );
			let plan_before = plugin_plan( plan, read.Threads, project );
			let stopped = await asked( 'Thread_BeforeApply', project, [ plan_before, plugin_thread( thread ), outcome, changed_text ? body.Text : '', by ], participant );
			if ( !stopped && changed_text )
			{
				stopped = await asked( 'Plan_BeforeTextChange', project, [ plan_before, body.Text, by ], participant );
			}
			if ( stopped )
			{
				return stopped;
			}
			if ( changed_text )
			{
				plan = await store.WriteText( id, { Text: body.Text, By: participant.Name, Service: participant.Service, Token: participant.Token, Reason: 'apply', Thread: thread.Id } );
				refind( read.Threads, text );
			}
			if ( anchor )
			{
				thread.Anchor = anchor;
				thread.Detached = false;
			}
			Object.assign( thread, RULES.ApplyEffect( participant, now(), plan.Revision, plan.Head || null, outcome ) );
			await store.WriteThreads( id, read.Threads );
			let plan_after = plugin_plan( plan, read.Threads, project );
			after.push( [ 'Thread_Applied', project, [ plan_after, plugin_thread( thread ), by ] ] );
			if ( changed_text )
			{
				after.push( [ 'Plan_TextChanged', project, [ plan_after, by ] ] );
			}
			return { Thread: ( await present_threads( id, [ thread ], text, participant ) )[ 0 ], Plan: await summarize( plan, read.Threads, participant ) };
		} );
		if ( !result.Refused )
		{
			changed( id, 'applied', result.Thread.Id );
			tell( after, participant );
		}
		return result;
	}


	define( {
		Name: 'apply',
		Method: 'POST',
		Path: '/plans/:id/threads/:tid/apply',
		Description: 'Applies a resolved thread: Outcome says what was decided; Text is the plan\'s whole new text when it changes, made from Revision (refused when stale); Anchor moves the thread onto the passage the change produced. Answers the thread and the plan.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the plan\'s id' },
			Thread: { Type: 'string', Required: true, Description: 'the thread\'s id' },
			Outcome: { Type: 'string', Required: true, Description: 'what was decided and done, recorded on the thread' },
			Text: { Type: 'string', Description: 'the whole new text; the outcome alone without it' },
			Revision: { Type: 'integer', Description: 'the revision Text was made from; required with Text' },
			Anchor: { Type: 'object', Description: '{ Text, Prefix?, Suffix? }: the passage the thread points at after' },
		},
		Events: [ 'Thread_BeforeApply', 'Thread_Applied', 'Plan_BeforeTextChange', 'Plan_TextChanged' ],
		Perform: async function ( participant, args )
		{
			return sent( await apply_outcome( string_of( args.Id ), string_of( args.Thread ), participant, args || {} ) );
		},
	} );


	//-----------------------------------------------------------------
	// Waiting: everything waiting on the caller, across plans.

	define( {
		Name: 'waiting',
		Method: 'GET',
		Path: '/waiting',
		Description: 'Every thread waiting on you, across every plan and project you may see: the contested threads whose last word is not yours, and the resolved ones to apply; each with its plan.',
		Parameters: {},
		Perform: async function ( participant )
		{
			let waiting = [];
			let visible = await visible_plan_ids( participant );
			for ( let plan of await store.ListPlans() )
			{
				if ( visible && !visible.has( plan.Id ) )
				{
					continue;
				}
				let read = await store.ReadPlan( plan.Id );
				if ( !read )
				{
					continue;
				}
				let threads = RULES.WaitingOn( participant.Speaker, read.Threads, await speakers( plan.Id, read.Threads, participant ) );
				for ( let thread of await present_threads( plan.Id, threads, read.Text, participant ) )
				{
					waiting.push( { Plan: { Id: plan.Id, Title: plan.Title, State: plan.State, Revision: plan.Revision }, Thread: thread } );
				}
			}
			return { Me: PARTICIPANTS.Public( participant ), Waiting: waiting };
		},
	} );


	//-----------------------------------------------------------------
	// The LLM connections (plan Run Shapes, Step 3): the settings' Llms, each a tool a run goes through, its posts
	// reading "<Name> by <owner>" (plan User Management, Step 2). Everyone sees the list (its public part); the owner
	// writes it and sees the whole records. A connection's Check asks its service or its Ollama, saved or not.

	function llm_running( llm )
	{
		return runs ? runs.Running( llm.Id ) : null;
	}


	function present_llm( llm, participant )
	{
		let shown = LLMS.Public( llm, settings, may_manage( participant ) );
		shown.Running = llm_running( llm );
		return shown;
	}


	// The LLM connections are managed by the Administrator and the Managers (the owner of a Local server is the
	// Administrator), as the settings are (plan The Server: the fix after Step 4).
	function manages_llms( participant )
	{
		if ( !may_manage( participant ) )
		{
			refuse( 403, 'only the Administrator and the Managers change the LLM connections' );
		}
	}


	function llm_of( id )
	{
		let llm = LLMS.ById( settings, id );
		if ( !llm )
		{
			refuse( 404, 'no LLM connection with the id ' + id );
		}
		return llm;
	}


	function object_of( args )
	{
		return ( args && typeof args === 'object' ) ? args : {};
	}


	// The Desktop reads the Server's file and never writes it (plan Rearchitecturation, Step 4): a write is refused.
	function host_only( line )
	{
		if ( store && store.ReadOnly )
		{
			refuse( 403, line || CONNECTIONS_HOST_LINE );
		}
	}


	// A connection saved: the given fields over the record (a new one: over the defaults, with a new id),
	// filled and checked with the rest; a new one goes to the end of the list. An empty Key keeps the one it has.
	async function save_llm( participant, fields, existing )
	{
		host_only();
		let given = LLMS.Given( fields );
		let filled = existing ? LLMS.Fill( Object.assign( {}, existing, given, { Id: existing.Id } ) ) : LLMS.Fill( Object.assign( {}, given, { Id: undefined } ) );
		let kept = ( settings.Llms || [] ).filter( function ( one ) { return one.Id !== filled.Id; } );
		let index = ( settings.Llms || [] ).findIndex( function ( one ) { return one.Id === filled.Id; } );
		kept.splice( ( index < 0 ) ? kept.length : index, 0, filled );
		let problems = LLMS.Problems( Object.assign( {}, settings, { Llms: kept } ) );
		if ( problems.length )
		{
			refuse( 400, problems.join( '; ' ), { Problems: problems } );
		}
		// A new connection is asked about by its name and kind, a saved one by what changes in it (the names of the
		// fields, never a Key); one saved as it is raises nothing.
		let by = plugin_by( participant );
		let changes = existing ? changed_fields( existing, filled, Object.keys( filled ) ).join( ', ' ) : '';
		if ( !existing )
		{
			sent( await asked( 'Llm_BeforeCreate', null, [ filled.Name || '', filled.Kind || '', by ], participant ) );
		}
		else if ( changes )
		{
			sent( await asked( 'Llm_BeforeChange', null, [ plugin_llm( existing ), changes, by ], participant ) );
		}
		settings.Llms = kept;
		await store.WriteSettings( settings );
		if ( !existing )
		{
			tell( [ [ 'Llm_Created', null, [ plugin_llm( filled ), by ] ] ], participant );
		}
		else if ( changes )
		{
			tell( [ [ 'Llm_Changed', null, [ plugin_llm( filled ), by ] ] ], participant );
		}
		events.Send( { Kind: 'llms', Llm: filled.Id } );
		return Answer( existing ? 200 : 201, { Llm: present_llm( filled, participant ) } );
	}


	// The tasks (plan LLM Tasks, Step 1): the server's list in the buttons' order, or those a project enables with
	// Project; the levels, the switches and the shipped defaults for the Settings popup.
	define( {
		Name: 'list_tasks',
		Method: 'GET',
		Path: '/tasks',
		Description: 'The tasks a run can be asked for (Answer, Enhance, Work, Explain, Session and any of your own): the server\'s list, or the ones a project enables with Project; with the Writes levels, the package switches and the shipped defaults.',
		Parameters: {
			Project: { Type: 'string', Description: 'a project\'s id: its enabled tasks only' },
		},
		Perform: async function ( participant, args )
		{
			let project = args.Project ? await store.ReadProject( args.Project ) : null;
			if ( args.Project && !project )
			{
				refuse( 404, 'no project with the id ' + args.Project );
			}
			return { Tasks: project ? TASKS.Enabled( settings, project ) : ( settings.Tasks || [] ), Writes: TASKS.WRITES, Package: TASKS.PACKAGE_ITEMS, Off: TASKS.OFF_BY_DEFAULT, Defaults: TASKS.Defaults() };
		},
	} );


	define( {
		Name: 'list_llms',
		Method: 'GET',
		Path: '/llms',
		Description: 'The server\'s LLM connections (their public part; the whole records for the Administrator and the Managers), each with its running run; the kinds and the default prompts; whether this server runs LLMs at all.',
		Parameters: {},
		Perform: async function ( participant )
		{
			let llms = ( settings.Llms || [] ).map( function ( llm ) { return present_llm( llm, participant ); } );
			return { Llms: llms, Kinds: LLMS.KINDS, DefaultPrompts: LLMS.DEFAULT_PROMPTS, Runs: !!runner };
		},
	} );


	define( {
		Name: 'create_llm',
		Method: 'POST',
		Path: '/llms',
		Status: 201,
		Description: 'A new LLM connection from the fields given (Name, Kind, Model, Url, Key, the prompts), filled with the defaults and checked; the Key is never answered; the Administrator\'s and the Managers\'.',
		Parameters: {
			Name: { Type: 'string' },
			Kind: { Type: 'string', Description: 'one of the kinds list_llms names' },
		},
		Events: [ 'Llm_BeforeCreate', 'Llm_Created' ],
		Perform: async function ( participant, args )
		{
			manages_llms( participant );
			return await save_llm( participant, object_of( args ), null );
		},
	} );


	// Check of a connection as typed, saved or not: { Ok, Result } or { Ok: false, Error }.
	define( {
		Name: 'check_llm',
		Method: 'POST',
		Path: '/llms/check',
		Description: 'Checks a connection as given, saved or not: asks its service for the models its Key may use (an Ollama for its models), and answers them as Models; the Administrator\'s and the Managers\'.',
		Parameters: {
			Kind: { Type: 'string' },
		},
		Perform: async function ( participant, args )
		{
			manages_llms( participant );
			return await LLM.Check( LLMS.Fill( LLMS.Given( object_of( args ) ) ) );
		},
	} );


	define( {
		Name: 'update_llm',
		Method: 'PUT',
		Path: '/llms/:id',
		Description: 'A saved LLM connection changed: the fields given over its record, filled and checked; the Administrator\'s and the Managers\'.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the connection\'s id' },
		},
		Events: [ 'Llm_BeforeChange', 'Llm_Changed' ],
		Perform: async function ( participant, args )
		{
			manages_llms( participant );
			let llm = llm_of( string_of( args.Id ) );
			return await save_llm( participant, object_of( args ), llm );
		},
	} );


	define( {
		Name: 'check_saved_llm',
		Method: 'POST',
		Path: '/llms/:id/check',
		Description: 'Checks a saved connection, the fields given over its record (the popup\'s unsaved ones); the Administrator\'s and the Managers\'.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the connection\'s id' },
		},
		Perform: async function ( participant, args )
		{
			manages_llms( participant );
			let llm = llm_of( string_of( args.Id ) );
			return await LLM.Check( LLMS.Fill( Object.assign( {}, llm, LLMS.Given( object_of( args ) ), { Id: llm.Id } ) ) );
		},
	} );


	define( {
		Name: 'delete_llm',
		Method: 'DELETE',
		Path: '/llms/:id',
		Description: 'Deletes a saved LLM connection; not while it is running; the Administrator\'s and the Managers\'.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the connection\'s id' },
		},
		Events: [ 'Llm_BeforeDelete', 'Llm_Deleted' ],
		Perform: async function ( participant, args )
		{
			manages_llms( participant );
			host_only();
			let llm = llm_of( string_of( args.Id ) );
			if ( llm_running( llm ) )
			{
				refuse( 409, 'the connection "' + llm.Name + '" is running; stop it first' );
			}
			let by = plugin_by( participant );
			sent( await asked( 'Llm_BeforeDelete', null, [ plugin_llm( llm ), by ], participant ) );
			settings.Llms = settings.Llms.filter( function ( one ) { return one.Id !== llm.Id; } );
			await store.WriteSettings( settings );
			tell( [ [ 'Llm_Deleted', null, [ plugin_llm( llm ), by ] ] ], participant );
			events.Send( { Kind: 'llms', Llm: llm.Id } );
			return { Deleted: llm.Id };
		},
	} );


	//-----------------------------------------------------------------
	// The runs (plan Run Shapes, Step 3): a one-shot asked of a connection by the presser, run by this server in the
	// project's folder as the presser through the connection (Runner.js, Runs.js); the records are read by everyone.
	// A run's start, progress and end go out as { Kind: run } events.

	function may_run()
	{
		if ( !runner || !runs )
		{
			refuse( 503, 'this server runs no LLMs' );
		}
	}


	// The packaging popup's lists: the other Context documents of the project, the plan's threads waiting on the
	// connection.
	define( {
		Name: 'run_lists',
		Method: 'GET',
		Path: '/runs/lists',
		Description: 'What a run of a connection on a plan could package: the project\'s other Context documents and the plan\'s threads waiting on the connection, for the packaging popup.',
		Parameters: {
			Project: { Type: 'string', Required: true },
			Plan: { Type: 'string' },
			Llm: { Type: 'string', Description: 'the connection\'s id' },
		},
		Perform: async function ( participant, args )
		{
			if ( !runner )
			{
				refuse( 503, 'this server runs no LLMs' );
			}
			let made = await runner.Lists( { Project: args.Project, Plan: args.Plan, Llm: args.Llm } );
			if ( made.Error )
			{
				refuse( 400, made.Error );
			}
			return made;
		},
	} );


	// The prompt a run would get: { Llm, Task, Project, Plan?, Text?, Overrides? } (Text the person's instructions for a
	// task with a Box; Overrides the popup's unsaved fields of the connection).
	define( {
		Name: 'package_run',
		Method: 'POST',
		Path: '/runs/package',
		Description: 'The prompt a run would get, without running it: the task\'s package over the project and the plan, with the person\'s instructions (Text) and the connection\'s unsaved fields (Overrides).',
		Parameters: {
			Llm: { Type: 'string', Required: true, Description: 'the connection\'s id' },
			Task: { Type: 'string', Required: true, Description: 'the task\'s id' },
			Project: { Type: 'string', Required: true },
			Plan: { Type: 'string' },
			Text: { Type: 'string', Description: 'the instructions for a task with a box' },
			Overrides: { Type: 'object' },
		},
		Perform: async function ( participant, args )
		{
			may_run();
			let made = await runner.Package( object_of( args ), participant );
			if ( made.Error )
			{
				refuse( 400, made.Error );
			}
			return { Prompt: made.Prompt, Speaker: made.Speaker, Task: made.Task, Text: made.Text, Project: made.Project, Plan: made.Plan, Folder: made.Folder ? made.Folder.Path : null };
		},
	} );


	// A run started: { Llm, Task, Project, Plan?, Text? }; its record, with Status running, comes back at once.
	define( {
		Name: 'start_run',
		Method: 'POST',
		Path: '/runs',
		Status: 201,
		Description: 'Starts a run: the task pressed on a plan (or the project) through a connection, as you, in the project\'s folder, its tools performed inside the Server as you through the connection, as far as the task\'s Writes allows; its record comes back at once (Status running), or queued behind a run of the same plan or connection when there is one (Status queued, Behind which run), to start when its turn comes, packaged afresh; a run that writes files pulls first when the project\'s GitSync is on.',
		Parameters: {
			Llm: { Type: 'string', Required: true, Description: 'the connection\'s id' },
			Task: { Type: 'string', Required: true, Description: 'the task\'s id' },
			Project: { Type: 'string', Required: true },
			Plan: { Type: 'string' },
			Text: { Type: 'string', Description: 'the instructions for a task with a box' },
		},
		Events: [ 'Run_BeforeStart', 'Run_Started', 'Run_Ended' ],
		Perform: async function ( participant, args )
		{
			may_run();
			if ( participant.Role !== 'owner' )
			{
				let task = TASKS.ById( settings, object_of( args ).Task );
				if ( task && !ROLES.MayPress( participant.ProjectRole, task.Writes ) )
				{
					refuse( 403, ROLES.Reason( participant.ProjectRole, 'press' ) );
				}
			}
			// Run_BeforeStart is asked by the runner once the run is packaged, so once the request is known to be good,
			// and before anything is pulled or begun. Run_Started and Run_Ended follow in the run's own time (run_changed).
			let by = plugin_by( participant );
			let started = sent( await runner.Start( object_of( args ), participant, async function ( made )
			{
				let project = await store.ReadProject( made.Project.Id );
				let read = made.Plan ? await store.ReadPlan( made.Plan.Id ) : null;
				let plan = read ? plugin_plan( read.Plan, read.Threads, project ) : plugin_plan( { Id: '', Title: '', Kind: 'plan' }, [], project );
				return await asked( 'Run_BeforeStart', project, [ plan, made.Task.Name, made.Llm.Name, by ], participant );
			} ) );
			if ( started.Error )
			{
				refuse( started.Status || 400, started.Error );
			}
			return { Run: started.Run };
		},
	} );


	// The summaries, newest first; of one connection with Llm, with its running one; of a project, a task or an asker
	// with Project, Task and By (plan LLM Tasks, Step 4: a person's Explain runs of a project are the conversation).
	define( {
		Name: 'list_runs',
		Method: 'GET',
		Path: '/runs',
		Description: 'The run records, newest first: of one connection (Llm, with its running one), of a project, a task or an asker (Project, Task, By).',
		Parameters: {
			Llm: { Type: 'string' },
			Project: { Type: 'string' },
			Task: { Type: 'string' },
			By: { Type: 'string', Description: 'the account that pressed' },
		},
		Perform: async function ( participant, args )
		{
			if ( !runs )
			{
				refuse( 503, 'this server runs no LLMs' );
			}
			let llm_id = args.Llm || undefined;
			let filter = { Llm: llm_id, Project: args.Project || undefined, Task: args.Task || undefined, By: args.By || undefined };
			return { Runs: runs.List( filter ), Running: llm_id ? runs.Running( llm_id ) : null };
		},
	} );


	define( {
		Name: 'read_run',
		Method: 'GET',
		Path: '/runs/:id',
		Description: 'One run\'s whole record: what it was given, what it answered, its status.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the run\'s id' },
		},
		Perform: async function ( participant, args )
		{
			let id = string_of( args.Id );
			let run = ( runs && RUN_ID.test( id ) ) ? runs.Read( id ) : null;
			if ( !run )
			{
				refuse( 404, 'no run with the id ' + id );
			}
			return { Run: run };
		},
	} );


	define( {
		Name: 'stop_run',
		Method: 'POST',
		Path: '/runs/:id/stop',
		Description: 'Stops a running or queued run; the one who pressed it, or the Administrator.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the run\'s id' },
		},
		Events: [ 'Run_Ended' ],
		Perform: async function ( participant, args )
		{
			may_run();
			let id = string_of( args.Id );
			own_run( participant, id );
			if ( !runs.Stop( id ) )
			{
				refuse( 404, 'no running run with the id ' + id );
			}
			return { Stopped: true };
		},
	} );


	// A record removed (plan LLM Tasks, Step 4: Clear in the Explain tab); not a running one.
	define( {
		Name: 'delete_run',
		Method: 'DELETE',
		Path: '/runs/:id',
		Description: 'Removes a run\'s record; not a running one; the one who pressed it, or the Administrator.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the run\'s id' },
		},
		Events: [ 'Run_BeforeDelete', 'Run_Deleted' ],
		Perform: async function ( participant, args )
		{
			may_run();
			let id = string_of( args.Id );
			if ( !RUN_ID.test( id ) )
			{
				refuse( 404, 'no run with the id ' + id );
			}
			own_run( participant, id );
			// The events of a record that can be removed: one that is there, of a project that is, and neither running
			// nor queued (that one is refused below, and no plugin is asked about it).
			let by = plugin_by( participant );
			let record = runs.Read( id );
			let over = !!record && record.Status !== 'running' && record.Status !== 'queued';
			let project = ( over && record.Project ) ? await store.ReadProject( record.Project.Id ) : null;
			let run = project ? plugin_run( record, project ) : null;
			if ( run )
			{
				sent( await asked( 'Run_BeforeDelete', project, [ run, by ], participant ) );
			}
			try
			{
				if ( !runs.Delete( id ) )
				{
					refuse( 404, 'no run with the id ' + id );
				}
			}
			catch ( error )
			{
				if ( IsRefusal( error ) )
				{
					throw error;
				}
				refuse( 409, error.message );
			}
			if ( run )
			{
				tell( [ [ 'Run_Deleted', project, [ run, by ] ] ], participant );
			}
			return { Deleted: id };
		},
	} );


	// A run is stopped or deleted by the one who asked for it, or the Administrator (plan User Management, Step 3).
	function own_run( participant, id )
	{
		if ( may_manage( participant ) )
		{
			return;
		}
		let run = RUN_ID.test( id ) ? runs.Read( id ) : null;
		if ( run && run.By === participant.Name )
		{
			return;
		}
		refuse( 403, 'another account\'s run' );
	}


	//-----------------------------------------------------------------
	// Users and roles (plan User Management, Step 3): the registry (Users.js), every account seeing the list, an
	// account's own page or the Administrator's seeing a page; the tokens minted and revoked there, the value shown
	// once; the activity read from what the threads and revisions record; and a project's role folders (Roles.js).

	function needs_users()
	{
		if ( !users )
		{
			refuse( 503, 'this server keeps no users' );
		}
	}


	function user_of( id )
	{
		let record = users.Get( id );
		if ( !record )
		{
			refuse( 404, 'no account with the id ' + id );
		}
		return record;
	}


	define( {
		Name: 'list_users',
		Method: 'GET',
		Path: '/users',
		Description: 'The server\'s accounts (the owner, the users, the Service accounts), their public part; whether you are the Administrator, and whether you manage (the Administrator or a Manager).',
		Parameters: {},
		Perform: async function ( participant )
		{
			needs_users();
			return { Users: users.List().map( function ( record ) { return users.Public( record, false ); } ), Admin: is_administrator( participant ), Manage: may_manage( participant ) };
		},
	} );


	// A user (Type user, with an email: the record Clerk completes at the first sign-in) or a Service account (Type service).
	define( {
		Name: 'create_user',
		Method: 'POST',
		Path: '/users',
		Status: 201,
		Description: 'A new account: a user (Type user, with the email Clerk will match at the first sign-in) or a Service account (Type service); the Administrator\'s.',
		Parameters: {
			Type: { Type: 'string', Required: true, Description: 'user or service' },
			Login: { Type: 'string', Required: true },
			Display: { Type: 'string' },
			Email: { Type: 'string' },
		},
		Events: [ 'User_BeforeCreate', 'User_Created' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let body = object_of( args );
			let record = null;
			// The account's own checks (a login that is taken, an email that is missing) are made as it is written,
			// in Users.js: the before is asked ahead of them.
			let by = plugin_by( participant );
			sent( await asked( 'User_BeforeCreate', null, [ text_of( body.Login ).trim(), text_of( body.Type ), by ], participant ) );
			try
			{
				record = users.Create( { Type: body.Type, Login: body.Login, Display: body.Display, Email: body.Email } );
			}
			catch ( error )
			{
				refuse( 400, error.message );
			}
			tell( [ [ 'User_Created', null, [ plugin_user( record ), by ] ] ], participant );
			events.Send( { Kind: 'users' } );
			return { User: users.Public( record, true ) };
		},
	} );


	define( {
		Name: 'read_user',
		Method: 'GET',
		Path: '/users/:id',
		Description: 'An account\'s page: its record with its token names; your own, or any for the Administrator.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
		},
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( !may_see( participant, record.Id ) )
			{
				refuse( 403, 'another account\'s page' );
			}
			return { User: users.Public( record, true ), Admin: users.IsAdmin( settings, record ), Manager: users.IsManager( settings, record ) };
		},
	} );


	// The Administrator changes a login, a display and an email; an account its own display. Plan The Server, Step 2: a
	// Manager changes them too, except the Administrator's and the Managers' accounts; Manager is the Administrator's alone.
	define( {
		Name: 'update_user',
		Method: 'PUT',
		Path: '/users/:id',
		Description: 'Changes an account: the Administrator and the Managers its Login, Display and Email (a Manager not the Administrator\'s or another Manager\'s), an account its own Display; Manager (a user made a Manager, or no longer one) the Administrator\'s alone.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
			Login: { Type: 'string' },
			Display: { Type: 'string' },
			Email: { Type: 'string' },
			Manager: { Type: 'boolean', Description: 'whether the user is a Manager; the Administrator sets it' },
		},
		Events: [ 'User_BeforeChange', 'User_Changed' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( !may_see( participant, record.Id ) )
			{
				refuse( 403, 'another account\'s page' );
			}
			let body = object_of( args );
			let administrator = is_administrator( participant );
			let details = administrator || ( may_manage( participant ) && !guarded( record ) );
			let fields = details ? { Login: body.Login, Display: body.Display, Email: body.Email } : { Display: body.Display };
			if ( body.Manager !== undefined )
			{
				if ( !administrator )
				{
					refuse( 403, 'only the Administrator assigns Managers' );
				}
				fields.Manager = body.Manager;
			}
			// What changes, by the names of the fields given that are not what the account has; none, and nothing is
			// raised. As for a new account, the before is asked ahead of the account's own checks.
			let by = plugin_by( participant );
			let given = Object.keys( fields ).filter( function ( field ) { return fields[ field ] !== undefined; } );
			let changes = changed_fields( record, fields, given ).join( ', ' );
			if ( changes )
			{
				sent( await asked( 'User_BeforeChange', null, [ plugin_user( record ), changes, by ], participant ) );
			}
			let changed_record = null;
			try
			{
				changed_record = users.Update( record.Id, fields );
			}
			catch ( error )
			{
				refuse( 400, error.message );
			}
			if ( changes )
			{
				tell( [ [ 'User_Changed', null, [ plugin_user( changed_record ), by ] ] ], participant );
			}
			events.Send( { Kind: 'users' } );
			return { User: users.Public( changed_record, true ) };
		},
	} );


	// An account deleted: out of every project's role folders, its tokens gone with it; never the owner.
	define( {
		Name: 'delete_user',
		Method: 'DELETE',
		Path: '/users/:id',
		Description: 'Deletes an account, out of every project\'s role folders and its tokens with it; never the owner; the Administrator\'s and the Managers\' (a Manager not the Administrator\'s or a Manager\'s account).',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
		},
		Events: [ 'User_BeforeDelete', 'User_Deleted' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( record.Type === 'owner' )
			{
				refuse( 409, 'the owner is not deleted' );
			}
			if ( !is_administrator( participant ) && guarded( record ) )
			{
				refuse( 403, 'the Administrator\'s and the Managers\' accounts are the Administrator\'s to delete' );
			}
			let by = plugin_by( participant );
			let user = plugin_user( record );
			sent( await asked( 'User_BeforeDelete', null, [ user, by ], participant ) );
			await clear_roles( record.Id );
			users.Delete( record.Id );
			tell( [ [ 'User_Deleted', null, [ user, by ] ] ], participant );
			events.Send( { Kind: 'users' } );
			return { Deleted: record.Id };
		},
	} );


	// A token minted: its value answered once. An account mints its own; the Administrator a Service account's.
	define( {
		Name: 'mint_token',
		Method: 'POST',
		Path: '/users/:id/tokens',
		Status: 201,
		Description: 'Mints a token named Name for an account, its value answered this once; an account mints its own, the Administrator a Service account\'s.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
			Name: { Type: 'string', Required: true, Description: 'the token\'s name, unique for the account' },
		},
		Events: [ 'Token_BeforeMint', 'Token_Minted' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( !may_see( participant, record.Id ) || ( record.Type === 'service' && !may_manage( participant ) ) )
			{
				refuse( 403, 'another account\'s tokens' );
			}
			let name = text_of( object_of( args ).Name ).trim();
			let value = null;
			// A token's value is handed to no plugin: its account and its name are. The before is asked ahead of the
			// account's own checks (a name that is taken).
			let by = plugin_by( participant );
			let user = plugin_user( record );
			sent( await asked( 'Token_BeforeMint', null, [ user, name, by ], participant ) );
			try
			{
				value = users.MintToken( record.Id, name );
			}
			catch ( error )
			{
				refuse( 400, error.message );
			}
			tell( [ [ 'Token_Minted', null, [ user, name, by ] ] ], participant );
			return { Token: value, Name: name };
		},
	} );


	define( {
		Name: 'revoke_token',
		Method: 'DELETE',
		Path: '/users/:id/tokens/:name',
		Description: 'Revokes an account\'s token by its name; your own, or any for the Administrator.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
			Name: { Type: 'string', Required: true, Description: 'the token\'s name' },
		},
		Events: [ 'Token_Revoked' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( !may_see( participant, record.Id ) )
			{
				refuse( 403, 'another account\'s tokens' );
			}
			let name = string_of( args.Name );
			if ( !users.RevokeToken( record.Id, name ) )
			{
				refuse( 404, 'no token named ' + name );
			}
			tell( [ [ 'Token_Revoked', null, [ plugin_user( record ), name, plugin_by( participant ) ] ] ], participant );
			return { Revoked: name };
		},
	} );


	// The activity of an account on the server: the threads it opened, its replies, resolves, applies and revisions,
	// newest first, as the plans record them (a state change leaves no record today).
	define( {
		Name: 'activity',
		Method: 'GET',
		Path: '/users/:id/activity',
		Description: 'An account\'s activity on the server, newest first: the threads it opened, its replies, resolves, applies and revisions, each with its project and plan; your own, or any for the Administrator.',
		Parameters: {
			Id: { Type: 'string', Required: true, Description: 'the account\'s id' },
		},
		Perform: async function ( participant, args )
		{
			needs_users();
			let record = user_of( string_of( args.Id ) );
			if ( !may_see( participant, record.Id ) )
			{
				refuse( 403, 'another account\'s page' );
			}
			let entries = [];
			function note( kind, at, project, plan, more )
			{
				entries.push( Object.assign( { Kind: kind, At: at, Project: { Id: project.Id, Name: project.Name }, Plan: { Id: plan.Id, Title: plan.Title } }, more || {} ) );
			}
			for ( let project of await store.ListProjects() )
			{
				let ids = TREE.ItemIds( project.Items || [] ).concat( TREE.ItemIds( project.Archive || [] ) );
				for ( let id of ids )
				{
					let read = await store.ReadPlan( id );
					if ( !read )
					{
						continue;
					}
					for ( let thread of read.Threads || [] )
					{
						( thread.Replies || [] ).forEach( function ( reply, index )
						{
							if ( reply.By === record.Login )
							{
								note( index ? 'reply' : 'thread', reply.At, project, read.Plan, { Thread: thread.Id, Text: String( reply.Text || '' ).slice( 0, 160 ) } );
							}
						} );
						if ( thread.Resolved && thread.Resolved.By === record.Login )
						{
							note( 'resolved', thread.Resolved.At, project, read.Plan, { Thread: thread.Id } );
						}
						if ( thread.Applied && thread.Applied.By === record.Login )
						{
							note( 'applied', thread.Applied.At, project, read.Plan, { Thread: thread.Id, Text: String( thread.Applied.Outcome || '' ).slice( 0, 160 ) } );
						}
					}
					for ( let revision of await store.ListRevisions( id ) )
					{
						if ( revision.By === record.Login )
						{
							note( 'revision', revision.At, project, read.Plan, { Revision: revision.Revision, Reason: revision.Reason || null } );
						}
					}
				}
			}
			entries.sort( function ( a, b ) { return ( a.At < b.At ) ? 1 : ( ( a.At > b.At ) ? -1 : 0 ); } );
			return { User: users.Public( record, false ), Activity: entries.slice( 0, ACTIVITY_LIMIT ) };
		},
	} );


	// A project's role folders: { Owners, Members, Service, Watchers }, each a list of account ids, an account in one
	// at most; an id that is no account is refused; the owner's record is never in a folder.
	define( {
		Name: 'set_roles',
		Method: 'PUT',
		Path: '/projects/:pid/roles',
		Description: 'A project\'s role folders, whole: Owners, Members, Service and Watchers, each a list of account ids, an account in one at most; a person needs the license the folder asks for; an Owner\'s or the Administrator\'s.',
		Parameters: {
			Project: { Type: 'string', Required: true, Description: 'the project\'s id' },
			Owners: { Type: 'array' },
			Members: { Type: 'array' },
			Service: { Type: 'array' },
			Watchers: { Type: 'array' },
			Version: { Type: 'integer', Description: 'the project version the change was made from' },
		},
		Events: [ 'Project_BeforeChange', 'Project_Changed' ],
		Perform: async function ( participant, args )
		{
			needs_users();
			let body = object_of( args );
			let roles = ROLES.Clean( body );
			for ( let role of ROLES.ROLES )
			{
				for ( let id of roles[ role ] )
				{
					let record = users.Get( id );
					if ( !record )
					{
						refuse( 400, 'no account with the id ' + id );
					}
					if ( record.Type === 'owner' )
					{
						refuse( 400, 'the owner needs no role folder' );
					}
					if ( ( record.Type === 'service' ) !== ( role === 'Service' ) )
					{
						refuse( 400, ( record.Type === 'service' ) ? 'a Service account goes in the Service folder only' : 'the Service folder takes Service accounts only' );
					}
				}
			}
			let changes = [];
			let result = sent( await change_project( string_of( body.Project ), body.Version, async function ( project )
			{
				changes = ( JSON.stringify( ROLES.Clean( project.Roles || {} ) ) === JSON.stringify( roles ) ) ? [] : [ 'Roles' ];
				let stopped = await asked_change( project, changes, participant );
				if ( stopped )
				{
					return stopped;
				}
				project.Roles = roles;
			} ) );
			tell_change( result.Project, changes, participant );
			return { Project: result.Project };
		},
	} );


	//-----------------------------------------------------------------

	return {
		List: list,
		Get: Get,
		Perform: Perform,
		Shared: {
			RolesOf: roles_of,
			NeededPlan: needed_plan,
			ClearRoles: clear_roles,
			PluginsSettled: plugins_settled,
			InstructionsAdded: instructions_added,
		},
	};
}


//---------------------------------------------------------------------
// For a client of the definition (plan MCP Server, Step 2: the MCP server, the stdio relay, the run's tools).

// The path's parameters by the names the operations take their arguments under: Api.js maps a route's :id to Id on
// the way in, and Route maps Id back onto the path on the way out.
const PARAM_NAMES = { id: 'Id', pid: 'Project', fid: 'Folder', tid: 'Thread', n: 'Revision', name: 'Name' };


// Route( Operation, Arguments ): the HTTP request a call of the operation is, for a client building it: the Method,
// the Path with its :params filled from the arguments (encoded), and the other arguments as the Query of a GET or
// the Body of anything else.
function Route( Operation, Arguments )
{
	let args = Object.assign( {}, Arguments || {} );
	let path = Operation.Path.replace( /:([a-z]+)/g, function ( whole, param )
	{
		let name = PARAM_NAMES[ param ] || param;
		let value = args[ name ];
		delete args[ name ];
		return encodeURIComponent( ( value === undefined || value === null ) ? '' : String( value ) );
	} );
	if ( Operation.Method === 'GET' )
	{
		let query = {};
		for ( let key of Object.keys( args ) )
		{
			if ( args[ key ] !== undefined && args[ key ] !== null )
			{
				query[ key ] = String( args[ key ] );
			}
		}
		return { Method: Operation.Method, Path: path, Query: query, Body: null };
	}
	return { Method: Operation.Method, Path: path, Query: null, Body: args };
}


// Definition(): the list alone, with no store behind it: the names, descriptions, parameters and actions, for a
// client that needs them without a server.
function Definition()
{
	return Operations( {} ).List;
}


module.exports = {
	Operations: Operations,
	Refusal: Refusal,
	Answer: Answer,
	IsRefusal: IsRefusal,
	IsAnswer: IsAnswer,
	PARAM_NAMES: PARAM_NAMES,
	Route: Route,
	Definition: Definition,
};
