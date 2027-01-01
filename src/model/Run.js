'use strict';

// Run - a run and a task as objects of the model (plan The Model's Objects, Step 5). What the model knows of a run
// is here: that it was asked for, by whom, on which plan, with which task and package, where it stands and how it
// ended; who may ask, stop and delete, and the events of all of these. The operations list_tasks, run_lists,
// package_run, start_run, list_runs, read_run, stop_run and delete_run are faces over it. Carrying a run out is not
// the model's: it is handed a runner (Runner.js) and the records of runs (Runs.js), and uses them as they are.
//
//   Runs( Core ) -> { Make, IsRun, Find, List, Tasks, Asked, Packable, Package, Start, Stop, Delete, Settled, View,
//                     Views, TasksView }
//     Make( Session, Record, Did? ) -> the Run object, from a record of Runs.js or its summary
//     IsRun( Value )            whether a value is a Run of the model
//     Find( Session, Id )       async: the run with that id, read whole; refuses when there is none
//     List( Session, Filter? )  async: the runs, newest first, a collection. Filter: { Llm, Project, Task, By }, each
//                               an id (By the account that pressed). Its Running is the run that connection (Llm) has
//                               on now, or nothing
//     Tasks( Session, Project? )   async: the tasks a run can be asked for, a collection: the Server's, or the ones
//                               the project with that id enables
//     Asked( Project, Plan, Task, Llm, Options? )   the Request of a member of a Project or a Plan: each an id, or
//                               the object that has it; Options: { Text, Overrides }
//     Packable( Session, Request )   async: what a run could be given: { Documents, Threads, Speaker }.
//                               Request: { Project, Plan?, Llm? }, each an id
//     Package( Session, Request )    async: the prompt a run would get, without running it: { Prompt, Speaker, Task,
//                               Text, Project, Plan, Folder }. Request: { Llm, Task, Project, Plan?, Text?, Overrides? }
//     Start( Session, Request ) async: a run asked for; answers the Run, running or queued (its Did says which).
//                               Request: { Llm, Task, Project, Plan?, Text? }
//     Stop( Session, Id )       async: a running or queued run stopped; the one who pressed it, or who manages
//     Delete( Session, Id )     async: a run's record removed, never a running or a queued one; the same people
//     Settled()                 async: every Run_Started and Run_Ended of what the runs said so far has been told
//     View( Run ), Views( Collection )   what the API answers for a run: its record, whole or as its summary
//     TasksView( Collection )   what the API answers for the tasks: with the levels, the switches and the defaults
//
//   A Run:
//     Id, Status (queued, running, done, failed or stopped), By (the account that pressed), Started, Ended, Error   read
//     Task, Llm                 { Id, Name } of the task and of the connection; nothing where the record has none
//     Plan, Project             { Id, Title } of the plan it is on (nothing for a run on the project), { Id, Name }
//     Given                     the prompt it was given; empty for a run of a list, which is read as a summary
//     Answer                    what it answered so far; empty for a run of a list
//     Did                       what the act that answered this object did, in words (started, queued, stopped,
//                               deleted); empty for a run that was only read
//     Stop(), Delete()          async: as above
//
//   A task: Id, Name, Writes (none, consensus or files), Prompt, Package (its switches), each read.
//
// A run starts and ends in its own time, so Run_Started and Run_Ended are told from what the records say (Runs.js,
// OnChange), each once and in the order they happened; a run that was queued and stopped ends without having
// started. The one who set it going is the one who pressed it.
//
// A property holds what was so when the object was made; an object is frozen. A member that will not do what was
// asked throws a Refusal (Refusal.js). Who may, by role, is asked of the session (Session.May).

const ROLES = require( '../Roles.js' );
const TASKS = require( '../Tasks.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();		// a Run object -> the record it was made from
const TASK_RECORDS = new WeakMap();	// a task object -> its record

const RUN_ID = /^[a-z0-9-]+$/;
const NO_RUNS = 'this server runs no LLMs';

const refuse = REFUSAL.Refuse;


function Runs( Core )
{
	let store = Core.Store;
	let settings = Core.Settings;
	let records = Core.RunRecords || null;
	let runner = Core.Runner || null;
	let running = {};		// run id -> true, for each run whose start was told
	let told = Promise.resolve();


	//-----------------------------------------------------------------
	// Small things

	function text_of( value )
	{
		return ( value === undefined || value === null ) ? '' : String( value );
	}


	// An id as it was handed: itself, or the Id of an object that has one (a task, a Plan, a Project).
	function id_of( value )
	{
		if ( value && typeof value === 'object' )
		{
			return value.Id;
		}
		return value;
	}


	function named( pair, name )
	{
		if ( !pair )
		{
			return null;
		}
		let made = { Id: pair.Id || '' };
		made[ name ] = pair[ name ] || '';
		return Object.freeze( made );
	}


	function may_run()
	{
		if ( !runner || !records )
		{
			refuse( 503, NO_RUNS );
		}
	}


	// The project a request names, and whether the session's participant may do that there. The owner is asked
	// nothing, so a request of theirs that names no project goes on, and is refused for what else it lacks.
	async function project_for( session, request, action )
	{
		let id = request.Project;
		let project = id ? await store.ReadProject( String( id ) ) : null;
		await session.May( action, project, 'a Project is needed' );
		return project;
	}


	function request_of( Request )
	{
		return ( Request && typeof Request === 'object' && !Array.isArray( Request ) ) ? Request : {};
	}


	function Asked( Project, Plan, Task, Llm, Options )
	{
		let options = request_of( Options );
		return { Project: id_of( Project ) || undefined, Plan: id_of( Plan ) || undefined, Task: id_of( Task ), Llm: id_of( Llm ), Text: options.Text, Overrides: options.Overrides };
	}


	//-----------------------------------------------------------------
	// The objects

	function Make( Session, Record, Did )
	{
		let record = Record || {};
		let id = record.Id || '';
		let object = {
			Id: id,
			Status: record.Status || '',
			By: record.By || '',
			Started: record.Started || '',
			Ended: record.Ended || '',
			Error: record.Error || '',
			Task: named( record.Task, 'Name' ),
			Llm: named( record.Llm, 'Name' ),
			Plan: named( record.Plan, 'Title' ),
			Project: named( record.Project, 'Name' ),
			Given: record.Prompt || '',
			Answer: record.Output || '',
			Did: Object.freeze( ( Did || [] ).slice() ),
			Stop: async function ()
			{
				return await Stop( Session, id );
			},
			Delete: async function ()
			{
				return await Delete( Session, id );
			},
		};
		HELD.set( object, record );
		return Object.freeze( object );
	}


	function IsRun( Value )
	{
		return !!Value && HELD.has( Value );
	}


	function held( Run )
	{
		let record = HELD.get( Run );
		if ( !record )
		{
			throw new Error( 'not a Run of the model' );
		}
		return record;
	}


	function read( id )
	{
		return ( records && RUN_ID.test( id ) ) ? records.Read( id ) : null;
	}


	async function Find( Session, Id )
	{
		let id = text_of( Id );
		let record = read( id );
		if ( !record )
		{
			refuse( 404, 'no run with the id ' + id );
		}
		return Make( Session, record );
	}


	async function List( Session, Filter )
	{
		if ( !records )
		{
			refuse( 503, NO_RUNS );
		}
		let given = request_of( Filter );
		let llm_id = given.Llm || undefined;
		let filter = { Llm: llm_id, Project: given.Project || undefined, Task: given.Task || undefined, By: given.By || undefined };
		let runs = records.List( filter ).map( function ( record ) { return Make( Session, record ); } );
		let now = llm_id ? records.Running( llm_id ) : null;
		return COLLECTION.Collection( runs, {
			Keys: [ 'Id' ],
			Missing: 'no such run',
			Members: {
				Running: now ? Make( Session, now ) : null,
			},
		} );
	}


	//-----------------------------------------------------------------
	// The tasks: the Server's list in the buttons' order, or those a project enables.

	function task_of( record )
	{
		let task = {
			Id: record.Id || '',
			Name: record.Name || '',
			Writes: record.Writes || '',
			Prompt: record.Prompt || '',
			Package: Object.freeze( Object.assign( {}, record.Package || {} ) ),
		};
		TASK_RECORDS.set( task, record );
		return Object.freeze( task );
	}


	async function Tasks( Session, Project )
	{
		let id = id_of( Project );
		let project = id ? await store.ReadProject( id ) : null;
		if ( id && !project )
		{
			refuse( 404, 'no project with the id ' + id );
		}
		let tasks = project ? TASKS.Enabled( settings, project ) : ( settings.Tasks || [] );
		return COLLECTION.Collection( tasks.map( task_of ), { Keys: [ 'Id', 'Name' ], Missing: 'no such task' } );
	}


	function TasksView( Collection )
	{
		let tasks = [];
		for ( let task of Collection )
		{
			tasks.push( TASK_RECORDS.get( task ) );
		}
		return { Tasks: tasks, Writes: TASKS.WRITES, Package: TASKS.PACKAGE_ITEMS, Off: TASKS.OFF_BY_DEFAULT, Defaults: TASKS.Defaults() };
	}


	//-----------------------------------------------------------------
	// What a run could be given, and what it would be given

	// The packaging popup's lists: the other Context documents of the project, and the plan's threads waiting on
	// the connection.
	async function Packable( Session, Request )
	{
		let request = request_of( Request );
		await project_for( Session, request, 'read' );
		if ( !runner )
		{
			refuse( 503, NO_RUNS );
		}
		let made = await runner.Lists( { Project: request.Project, Plan: request.Plan, Llm: request.Llm } );
		if ( made.Error )
		{
			refuse( 400, made.Error );
		}
		return Object.freeze( { Documents: Object.freeze( made.Documents ), Threads: Object.freeze( made.Threads ), Speaker: made.Speaker } );
	}


	// Text is the person's instructions for a task with a box; Overrides the unsaved fields of the connection.
	async function Package( Session, Request )
	{
		let request = request_of( Request );
		await project_for( Session, request, 'read' );
		may_run();
		let made = await runner.Package( request, Session.Participant );
		if ( made.Error )
		{
			refuse( 400, made.Error );
		}
		return Object.freeze( { Prompt: made.Prompt, Speaker: made.Speaker, Task: made.Task, Text: made.Text, Project: made.Project, Plan: made.Plan, Folder: made.Folder ? made.Folder.Path : null } );
	}


	//-----------------------------------------------------------------
	// A run asked for. Which tasks a role may press is read from the task's Writes (Roles.MayPress). Run_BeforeStart
	// is asked once the run is packaged, so once the request is known to be good, and before anything is pulled or
	// begun; it is handed the plan (one with no Id for a run on the project), the names of the task and of the
	// connection, and who pressed. Run_Started and Run_Ended follow in the run's own time (run_changed).

	async function Start( Session, Request )
	{
		let participant = Session.Participant;
		let request = request_of( Request );
		await project_for( Session, request, 'press' );
		may_run();
		if ( participant.Role !== 'owner' )
		{
			let task = TASKS.ById( settings, request.Task );
			if ( task && !ROLES.MayPress( participant.ProjectRole, task.Writes ) )
			{
				refuse( 403, ROLES.Reason( participant.ProjectRole, 'press' ) );
			}
		}
		let by = Core.By( participant );
		let started = await runner.Start( request, participant, async function ( made )
		{
			let project = await store.ReadProject( made.Project.Id );
			let kept = made.Plan ? await store.ReadPlan( made.Plan.Id ) : null;
			let plan = kept ? Core.HandedPlan( kept.Plan, kept.Threads, project ) : Core.HandedPlan( { Id: '', Title: '', Kind: 'plan' }, [], project );
			await Core.Ask( 'Run_BeforeStart', project, [ plan, made.Task.Name, made.Llm.Name, by ], participant );
			return null;
		} );
		if ( started.Error )
		{
			refuse( started.Status || 400, started.Error );
		}
		return Make( Session, started.Run, [ ( started.Run.Status === 'queued' ) ? 'queued' : 'started' ] );
	}


	// A run is stopped or deleted by the one who asked for it, or by who manages the Server.
	function own_run( participant, id )
	{
		if ( Core.MayManage( participant ) )
		{
			return;
		}
		let record = read( id );
		if ( record && record.By === participant.Name )
		{
			return;
		}
		refuse( 403, 'another account\'s run' );
	}


	// Its end is told as Run_Ended when the records say so (run_changed).
	async function Stop( Session, Id )
	{
		let id = text_of( Id );
		may_run();
		own_run( Session.Participant, id );
		let record = read( id );
		if ( !records.Stop( id ) )
		{
			refuse( 404, 'no running run with the id ' + id );
		}
		return Make( Session, read( id ) || record || { Id: id }, [ 'stopped' ] );
	}


	// The events are of a record that can be removed: one that is there, of a project that is, and neither running
	// nor queued (that one is refused, and no listener is asked about it).
	async function Delete( Session, Id )
	{
		let participant = Session.Participant;
		let id = text_of( Id );
		may_run();
		if ( !RUN_ID.test( id ) )
		{
			refuse( 404, 'no run with the id ' + id );
		}
		own_run( participant, id );
		let by = Core.By( participant );
		let record = records.Read( id );
		let over = !!record && record.Status !== 'running' && record.Status !== 'queued';
		let project = ( over && record.Project ) ? await store.ReadProject( record.Project.Id ) : null;
		let handed = project ? handed_run( record, project ) : null;
		if ( handed )
		{
			await Core.Ask( 'Run_BeforeDelete', project, [ handed, by ], participant );
		}
		let deleted = false;
		try
		{
			deleted = records.Delete( id );
		}
		catch ( error )
		{
			refuse( 409, error.message );
		}
		if ( !deleted )
		{
			refuse( 404, 'no run with the id ' + id );
		}
		if ( handed )
		{
			Core.Tell( [ [ 'Run_Deleted', project, [ handed, by ] ] ], participant );
		}
		return Make( Session, record || { Id: id }, [ 'deleted' ] );
	}


	//-----------------------------------------------------------------
	// The events of a run's own time

	// A run as an event is handed it, from its record or its summary. Task and Llm are the names a person sees;
	// PlanId and PlanTitle are empty for a run on the project.
	function handed_run( run, project )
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
			Project: Core.HandedProject( project ),
		};
	}


	function run_changed( summary )
	{
		let name = null;
		if ( summary.Status === 'running' && !running[ summary.Id ] )
		{
			running[ summary.Id ] = true;
			name = 'Run_Started';
		}
		else if ( summary.Status === 'done' || summary.Status === 'failed' || summary.Status === 'stopped' )
		{
			delete running[ summary.Id ];
			name = 'Run_Ended';
		}
		if ( !name || !summary.Project )
		{
			return;
		}
		told = told.then( async function ()
		{
			let project = await store.ReadProject( summary.Project.Id );
			if ( !project )
			{
				return;
			}
			let presser = { Name: summary.By || '' };
			let run = handed_run( summary, project );
			let values = ( name === 'Run_Started' ) ? [ run, Core.By( presser ) ] : [ run ];
			Core.Tell( [ [ name, project, values ] ], presser );
		} ).catch( function ()
		{
			// a run's event that could not be told breaks no run
		} );
	}


	async function Settled()
	{
		await told;
	}


	if ( records && typeof records.OnChange === 'function' )
	{
		records.OnChange( run_changed );
	}


	//-----------------------------------------------------------------
	// What the API answers

	function View( Run )
	{
		return held( Run );
	}


	function Views( Collection )
	{
		let views = [];
		for ( let run of Collection )
		{
			views.push( held( run ) );
		}
		return views;
	}


	return {
		Make: Make,
		IsRun: IsRun,
		Find: Find,
		List: List,
		Tasks: Tasks,
		Asked: Asked,
		Packable: Packable,
		Package: Package,
		Start: Start,
		Stop: Stop,
		Delete: Delete,
		Settled: Settled,
		View: View,
		Views: Views,
		TasksView: TasksView,
	};
}


module.exports = {
	Runs: Runs,
};
