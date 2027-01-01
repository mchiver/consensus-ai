'use strict';

// Plugin - a plugin, a plugin's question and a kept answer as objects of the model (plan The Model's Objects,
// Step 6). What the model knows of plugins is here: which a project has on and off, what each says of itself, the
// questions they ask before reaching outside and the answers people gave, who may see and answer, and the events
// of an answer. The operations list_plugins, plugin_debug, debug_plugin, stop_plugin_debug, list_plugin_questions,
// answer_plugin_question, list_plugin_answers and forget_plugin_answer are faces over it. Running a script is not
// the model's: it is handed what runs the plugins (Plugins.js), what asks on their behalf (PluginGate.js) and what
// debugs one (PluginDebug.js, a Sidecar's alone), and uses them as they are.
//
//   Plugins( Core ) -> { Make, IsPlugin, Of, Server, Debug, StopDebug, Answer, Forget, ListView, DebugView,
//                        QuestionView, QuestionsView, AnswersView }
//     Make( Session, Project, View, On, Did? ) -> the Plugin object, from what Plugins.js says of it
//     IsPlugin( Value )         whether a value is a Plugin of the model
//     Of( Session, Project )    async: the plugins that are on for a project (as the store read it), its own and
//                               the machine's, in the order they run: a collection. Who may read the project
//     Server( Session )         async: what belongs to no project: the debugging, the questions and the answers.
//                               The Administrator's and the Managers'
//     Debug( Session, Request ) async: starts the debugging of one plugin that is on; answers the Plugin.
//                               Request: { Project?, Name, Place? }. A person's alone, in a Sidecar
//     StopDebug( Session )      async: ends it; answers how debugging now stands. A person's alone
//     Answer( Session, Id, Given )   async: a question answered: Given { Allow, Scope }; answers the Question. A
//                               person's alone
//     Forget( Session, Id )     async: a kept answer taken back; answers the Answer as it was. A person's alone
//     ListView( Collection )    what the API answers for a project's plugins
//     DebugView()               what the API answers for how debugging stands: { Offered, Problem, Debugging }
//     QuestionView( Question ), QuestionsView( Collection ), AnswersView( Collection )   the same for those
//
//   A project's plugins (Collection.js: Count, Item( Name ), Exists, each in turn), and:
//     Project                   the project's id
//     Named                     the names the project's list holds, in its order
//     Off                       the project's plugin folders that its list does not name: Plugins, each with On false
//     Debug                     how debugging stands: { Offered, Problem, Debugging }
//     Debugging                 the Plugin of this collection that is being debugged, or nothing
//
//   The Server's part (Server):
//     Debug                     how debugging stands, as above
//     Questions()               async: the open questions, the oldest first: a collection, with Waits (whether a
//                               script waits for an answer here at all) and Scopes (how far an answer may hold)
//     Answers()                 async: the answers kept, the newest first: a collection
//     StopDebug()               async: as above
//
//   A Plugin:
//     Name, Place ('project' or 'machine'), Title, Description, Version      read
//     Scripts, Procedures       its script files, and the procedures it has (none for one that is off)
//     Problem                   why it cannot run; nothing when it can
//     Faults                    what went wrong in it, the newest first
//     On                        whether a list names it
//     Did                       what the act that answered this object did, in words (debugging); empty otherwise
//     Debug()                   async: as above
//
//   A Question: Id, Plugin, Title, Kind, Subject, Words, Target, Project, Plan, By, Agent, Asked, Waiting, Did
//     (answered), and Answer( Allow, HowFar ), async.
//   An Answer: Id, Plugin, Title, Kind, Subject, Words, Allow, Scope, Project, Plan, At, Did (forgotten), and
//     Forget(), async.
//
// An answer to a plugin's question is a person's alone and has no before event: no plugin refuses what a person
// allows a plugin. A property holds what was so when the object was made; an object is frozen. A member that will
// not do what was asked throws a Refusal (Refusal.js). Who may, by role, is asked of the session (Session.May).

const PLUGINS = require( '../Plugins.js' );
const PLUGIN_GATE = require( '../PluginGate.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();			// a Plugin object -> the view it was made from
const ASKED = new WeakMap();		// a Question or an Answer object -> its record
const LISTS = new WeakMap();		// a project's collection of plugins -> the project it is of

const DEBUG_PERSON = 'a plugin is debugged by a person, in the window: an agent neither starts nor stops it';
const DEBUG_SIDECAR = 'a plugin is debugged in a Sidecar, where the Studio can open beside it; this is a Server';
const ANSWER_PERSON = 'a plugin\'s question is answered by a person, in the window: an agent neither answers it nor takes an answer back';

const refuse = REFUSAL.Refuse;


function Plugins( Core )
{
	let store = Core.Store;
	let host = Core.PluginsHost || null;
	let gate = Core.PluginGate || null;
	let debug = Core.PluginDebug || null;


	//-----------------------------------------------------------------
	// Small things

	function text_of( value )
	{
		return ( value === undefined || value === null ) ? '' : String( value );
	}


	function list_of( value )
	{
		return Object.freeze( Array.isArray( value ) ? value.slice() : [] );
	}


	// How debugging stands: whether a plugin can be debugged here, why the Studio cannot be started, and the
	// plugin being debugged.
	function DebugView()
	{
		if ( !debug )
		{
			return { Offered: false, Problem: null, Debugging: null };
		}
		return { Offered: true, Problem: debug.Studio().Problem, Debugging: debug.State() };
	}


	function debug_person( participant )
	{
		if ( participant && participant.Service )
		{
			refuse( 403, DEBUG_PERSON );
		}
		if ( !debug )
		{
			refuse( 409, DEBUG_SIDECAR );
		}
	}


	function answer_person( participant )
	{
		if ( participant && participant.Service )
		{
			refuse( 403, ANSWER_PERSON );
		}
	}


	//-----------------------------------------------------------------
	// The objects

	function Make( Session, Project, View, On, Did )
	{
		let view = View || {};
		let project_id = Project ? Project.Id : null;
		let object = {
			Name: view.Name || '',
			Place: view.Place || '',
			Title: view.Title || '',
			Description: view.Description || '',
			Version: view.Version || '',
			Scripts: list_of( view.Scripts ),
			Procedures: list_of( view.Procedures ),
			Problem: view.Problem || null,
			Faults: list_of( view.Faults ),
			On: On === true,
			Did: Object.freeze( ( Did || [] ).slice() ),
			Debug: async function ()
			{
				return await Debug( Session, { Project: project_id, Name: view.Name, Place: view.Place } );
			},
		};
		HELD.set( object, view );
		return Object.freeze( object );
	}


	function IsPlugin( Value )
	{
		return !!Value && HELD.has( Value );
	}


	async function Of( Session, Project )
	{
		await Session.May( 'read', Project );
		let on = host ? await host.List( Project ) : [];
		let off = host ? host.Unnamed( Project ) : [];
		let plugins = on.map( function ( view ) { return Make( Session, Project, view, true ); } );
		let state = DebugView();
		let held = state.Debugging ? plugins.find( function ( plugin ) { return plugin.Name === state.Debugging.Name && plugin.Place === state.Debugging.Place; } ) : null;
		let collection = COLLECTION.Collection( plugins, {
			Keys: [ 'Name' ],
			Missing: 'no such plugin',
			Members: {
				Project: Project.Id,
				Named: list_of( Project.Plugins ),
				Off: Object.freeze( off.map( function ( view ) { return Make( Session, Project, view, false ); } ) ),
				Debug: Object.freeze( state ),
				Debugging: held || null,
			},
		} );
		LISTS.set( collection, Project );
		return collection;
	}


	function asked_of( object, record )
	{
		ASKED.set( object, record );
		return Object.freeze( object );
	}


	function question_of( Session, record, Did )
	{
		let id = record.Id || '';
		return asked_of( {
			Id: id,
			Plugin: record.Plugin || '',
			Title: record.Title || '',
			Kind: record.Kind || '',
			Subject: record.Subject || '',
			Words: record.Words || '',
			Target: record.Target || '',
			Project: record.Project || null,
			Plan: record.Plan || null,
			By: record.By || '',
			Agent: record.Agent === true,
			Asked: record.Asked || '',
			Waiting: record.Waiting === true,
			Did: Object.freeze( ( Did || [] ).slice() ),
			Answer: async function ( Allow, HowFar )
			{
				return await Answer( Session, id, { Allow: Allow, Scope: HowFar } );
			},
		}, record );
	}


	function answer_of( Session, record, Did )
	{
		let id = record.Id || '';
		return asked_of( {
			Id: id,
			Plugin: record.Plugin || '',
			Title: record.Title || '',
			Kind: record.Kind || '',
			Subject: record.Subject || '',
			Words: record.Words || '',
			Allow: record.Allow === true,
			Scope: record.Scope || '',
			Project: record.Project || null,
			Plan: record.Plan || null,
			At: record.At || '',
			Did: Object.freeze( ( Did || [] ).slice() ),
			Forget: async function ()
			{
				return await Forget( Session, id );
			},
		}, record );
	}


	async function Server( Session )
	{
		await Session.May( 'admin', null );
		return Object.freeze( {
			Debug: Object.freeze( DebugView() ),
			Questions: async function ()
			{
				await Session.May( 'admin', null );
				let questions = gate ? gate.Questions() : [];
				return COLLECTION.Collection( questions.map( function ( record ) { return question_of( Session, record ); } ), {
					Keys: [ 'Id' ],
					Missing: 'no such question',
					Members: {
						Waits: gate ? gate.Waits : false,
						Scopes: list_of( PLUGIN_GATE.SCOPES ),
					},
				} );
			},
			Answers: async function ()
			{
				await Session.May( 'admin', null );
				let answers = gate ? gate.Answers() : [];
				return COLLECTION.Collection( answers.map( function ( record ) { return answer_of( Session, record ); } ), { Keys: [ 'Id' ], Missing: 'no such answer' } );
			},
			StopDebug: async function ()
			{
				return await StopDebug( Session );
			},
		} );
	}


	//-----------------------------------------------------------------
	// Debugging a plugin: its running program is offered to the Studio, which is started on it. A person's press
	// only, in a Sidecar; one plugin at a time.

	// The project a request names, or the one project of a store that holds one alone.
	async function project_named( given )
	{
		let id = text_of( given );
		if ( !id && typeof store.Isolated === 'function' )
		{
			id = store.Isolated() || '';
		}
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


	async function Debug( Session, Request )
	{
		let request = ( Request && typeof Request === 'object' ) ? Request : {};
		await Session.May( 'admin', null );
		debug_person( Session.Participant );
		let project = await project_named( request.Project );
		let name = text_of( request.Name );
		let place = ( request.Place === 'machine' ) ? 'machine' : 'project';
		let on = host ? await host.List( project ) : [];
		let plugin = on.find( function ( other ) { return other.Name === name && other.Place === place; } );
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
			await debug.Start( { Name: plugin.Name, Place: plugin.Place, Folder: plugin.Folder, Project: project.Path, Title: plugin.Title } );
		}
		catch ( error )
		{
			refuse( 409, error.message );
		}
		return Make( Session, project, plugin, true, [ 'debugging' ] );
	}


	async function StopDebug( Session )
	{
		await Session.May( 'admin', null );
		debug_person( Session.Participant );
		await debug.Stop();
		return Object.freeze( DebugView() );
	}


	//-----------------------------------------------------------------
	// The questions of plugins: before a project's plugin reaches outside, the person is asked.

	async function Answer( Session, Id, Given )
	{
		let participant = Session.Participant;
		let given = Given || {};
		await Session.May( 'admin', null );
		answer_person( participant );
		let question = null;
		try
		{
			question = gate ? gate.Answer( text_of( Id ), { Allow: given.Allow, Scope: given.Scope } ) : null;
		}
		catch ( error )
		{
			refuse( 400, error.message );
		}
		if ( !question )
		{
			refuse( 404, 'no such question' );
		}
		Core.Tell( [ [ 'Plugin_Answered', null, [ Core.TextOf( question.Plugin ), Core.TextOf( question.Words ), given.Allow === true, Core.By( participant ) ] ] ], participant );
		return question_of( Session, question, [ 'answered' ] );
	}


	async function Forget( Session, Id )
	{
		let participant = Session.Participant;
		let id = text_of( Id );
		await Session.May( 'admin', null );
		answer_person( participant );
		let answer = gate ? gate.Answers().find( function ( one ) { return one.Id === id; } ) : null;
		if ( !gate || !gate.Forget( id ) )
		{
			refuse( 404, 'no such answer' );
		}
		if ( answer )
		{
			Core.Tell( [ [ 'Plugin_AnswerForgotten', null, [ Core.TextOf( answer.Plugin ), Core.TextOf( answer.Words ), Core.By( participant ) ] ] ], participant );
		}
		return answer_of( Session, answer || { Id: id }, [ 'forgotten' ] );
	}


	//-----------------------------------------------------------------
	// What the API answers

	function views_of( Collection, held )
	{
		let views = [];
		for ( let item of Collection )
		{
			views.push( held.get( item ) );
		}
		return views;
	}


	// Moments names the procedure run before and after each of the first three moments; Events every event an
	// operation raises.
	function ListView( Collection )
	{
		let project = LISTS.get( Collection );
		if ( !project )
		{
			throw new Error( 'not the plugins of a project' );
		}
		return {
			Project: project.Id,
			Named: Array.isArray( project.Plugins ) ? project.Plugins : [],
			Plugins: views_of( Collection, HELD ),
			Off: views_of( Collection.Off, HELD ),
			Moments: PLUGINS.MOMENTS,
			Events: Core.Names.slice(),
			Debug: Collection.Debug,
		};
	}


	function QuestionView( Question )
	{
		return ASKED.get( Question );
	}


	function QuestionsView( Collection )
	{
		return { Questions: views_of( Collection, ASKED ), Waits: Collection.Waits, Scopes: PLUGIN_GATE.SCOPES };
	}


	function AnswersView( Collection )
	{
		return { Answers: views_of( Collection, ASKED ) };
	}


	return {
		Make: Make,
		IsPlugin: IsPlugin,
		Of: Of,
		Server: Server,
		Debug: Debug,
		StopDebug: StopDebug,
		Answer: Answer,
		Forget: Forget,
		ListView: ListView,
		DebugView: DebugView,
		QuestionView: QuestionView,
		QuestionsView: QuestionsView,
		AnswersView: AnswersView,
	};
}


module.exports = {
	Plugins: Plugins,
};
