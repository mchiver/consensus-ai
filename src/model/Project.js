'use strict';

// Project - a project as an object of the model (plan The Model's Objects, Step 4). What a project is and does is
// here: who may, what is checked, the events raised, the write and what is answered. The operations list_projects,
// create_project, update_project, delete_project, move_project, mount_project, import_project, set_roles,
// read_interaction, write_interaction and export_project are faces over it. Its runs and its tasks are in Run.js, its
// plugins in Plugin.js.
//
//   Projects( Core ) -> { Make, Held, IsProject, Find, List, Change, View, Views, InteractionView }
//     Make( Session, Project, Did? ) -> the Project object, from what the store read; nothing where there is no project
//     Held( Project )           what the object was made from: { Project, Session }, for the model's own files
//     IsProject( Value )        whether a value is a Project of the model
//     Find( Session, Id, Options? )   async: the project with that id, or the one project of a store that holds one
//                               alone when no id is given; refuses when there is none, or the session's participant
//                               may not do to it what it is found for. Options: For, the action of Roles.js it is
//                               found for (read when not given); Missing, the sentence when none is named
//     List( Session )           async: every project the session's participant may see, a collection
//     Change( Participant, Id, Version, Work )   async: one write of a project's settings, in its queue: Work is
//                               handed the project as it is and answers { Changes: the names of what changes, Apply:
//                               the function that changes it }, or refuses. Project_BeforeChange is asked and
//                               Project_Changed told when something changes. Answers { Project, Changes }
//     View( Project )           what the API answers for a project a change was written to: its record
//     Views( Session, Collection )   async: what the API answers for the projects: each with its tree, shown to
//                               the session's participant
//     InteractionView( Project )     what the API answers for a project's switches of interaction
//
//   The collection (Collection.js: Count, Item( Id or Name ), Exists, each in turn), and:
//     Add( Name, Options? )     async: a new project; Options.Path its folder. A folder that holds a project already
//                               is opened instead, under its own name (Did says opened). The Administrator's and the
//                               Managers'
//     Import( Export, Options? )   async: an export file brought in. Options: Mode (copy or merge, for a project
//                               that is here), Preview (nothing is written), Into ({ Project, Parent? }). The owner's.
//                               Answers { Preview, Report, Project }: the Preview alone when that was asked, else the
//                               Report and the Project it was written to
//
//   A Project:
//     Id, Name, Mounted, Version     read
//     States                    its states, or the Server's where it has none of its own
//     Roles                     its role folders: { Owners, Members, Service, Watchers }, each the ids of accounts
//     Did                       what the act that answered this object did, in words (created, opened, changed,
//                               mounted, unmounted, moved, deleted, imported); empty for a project that was only
//                               read, or where the act changed nothing
//     Settings( Name )          one of its settings as it is kept (Include, Exclude, Commands, Tasks, GitSync,
//                               AutoCommit, Llm, Plugins); nothing where it has none
//     Folders()                 async: every folder of the project, in the tree's order, a collection with Add (Folder.js)
//     Plans(), Documents()      async: every plan, every document of the project, in the tree's order; a collection
//                               whose Add makes one in the project (Plan.js)
//     Readme()                  async: its Readme, a Plan
//     Interaction()             async: its switches of interaction: { Switches, Text }
//     Runs()                    async: its runs, newest first, a collection (Run.js)
//     Tasks()                   async: the tasks it enables, a collection (Run.js)
//     SessionToken()            async: a token for the one asking, for an LLM session in it (User.js)
//     Plugins()                 async: the plugins that are on for it, its own and the machine's, in the order
//                               they run: a collection (Plugin.js)
//     Packable( Llm?, Plan? )   async: what a run in it could be given, on that plan where one is named (Run.js)
//     Package( Task, Llm, Options? )    async: the prompt a run would get, without running it. Options: Plan, Text
//                               (the person's instructions), Overrides (the connection's unsaved fields)
//     StartRun( Task, Llm, Options? )   async: a run asked for, on the project or on Options.Plan; answers the Run
//     Update( Changes )         async: its settings: Name, States, Include, Exclude, Commands, Tasks, GitSync,
//                               AutoCommit, Llm, Plugins, and Version (the version the change was made from)
//     SetRoles( Roles, Options? )    async: its role folders, whole; Options.Version as in Update
//     SetInteraction( Switches )     async: the switches given over those kept, null putting one back to its default
//     SetMounted( Mounted )     async: whether the Server shows it; the Administrator's and the Managers'
//     MoveBefore( Before? )     async: its place in the order: just before that project (an object or an id), or
//                               last; the Administrator's and the Managers'
//     Delete()                  async: only an empty project, and never the last; its Readme goes to the trash
//     Export()                  async: the whole project as one object of the export format (ProjectPort.js); the owner's
//
// A property holds what was so when the object was made; an object is frozen. An act is waited for and answers the
// project as it is after the act. A member that will not do what was asked throws a Refusal (Refusal.js). Who may,
// by role, is asked of the session (Session.May) at the start of each act.

const PORT = require( './ProjectPort.js' );
const TREE = require( './Tree.js' );
const ROLES = require( './Roles.js' );
const LLMS = require( './Llms.js' );
const INTERACTION = require( './Interaction.js' );
const PARTICIPANTS = require( './Participants.js' );
const REFUSAL = require( './Refusal.js' );

const PLUGIN_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();		// a Project object -> what it was made from

// The settings of a project that Settings( Name ) reads.
const SETTINGS = [ 'Include', 'Exclude', 'Commands', 'Tasks', 'GitSync', 'AutoCommit', 'Llm', 'Plugins' ];

const refuse = REFUSAL.Refuse;


function Projects( Core )
{
	let store = Core.Store;
	let settings = Core.Settings;


	//-----------------------------------------------------------------
	// The objects

	function Make( Session, Project, Did )
	{
		if ( !Project )
		{
			return null;
		}
		let id = Project.Id;
		let roles = ROLES.Clean( Project.Roles || {} );
		for ( let role of Object.keys( roles ) )
		{
			Object.freeze( roles[ role ] );
		}
		let object = {
			Id: id,
			Name: Project.Name || '',
			Mounted: Project.Mounted === true,
			Version: Project.Version || 0,
			States: Object.freeze( Core.ProjectStates( Project ).slice() ),
			Roles: Object.freeze( roles ),
			Did: Object.freeze( ( Did || [] ).slice() ),
			Settings: function ( Name )
			{
				let value = Project[ Name ];
				if ( value === undefined || !SETTINGS.includes( Name ) )
				{
					return null;
				}
				return Array.isArray( value ) ? value.slice() : value;
			},
			Folders: async function ()
			{
				return Core.Folders.Of( Session, Project );
			},
			Plans: async function ()
			{
				return await held_by( Session, Project, 'plan' );
			},
			Documents: async function ()
			{
				return await held_by( Session, Project, 'document' );
			},
			Readme: async function ()
			{
				await Session.May( 'read', Project );
				let read = Project.Context ? await store.ReadPlan( Project.Context ) : null;
				return read ? Core.Plans.Make( Session, read.Plan, read.Threads, read.Text, Project ) : null;
			},
			Interaction: async function ()
			{
				await Session.May( 'read', Project );
				return Object.freeze( { Switches: Object.freeze( INTERACTION.Filled( Project.Interaction ) ), Text: INTERACTION.Lines( Project.Interaction ) } );
			},
			Runs: async function ()
			{
				await Session.May( 'read', Project );
				return await Core.Runs.List( Session, { Project: id } );
			},
			Tasks: async function ()
			{
				await Session.May( 'read', Project );
				return await Core.Runs.Tasks( Session, id );
			},
			SessionToken: async function ()
			{
				return await Core.Accounts.SessionToken( Session, id );
			},
			Plugins: async function ()
			{
				return await Core.Plugins.Of( Session, Project );
			},
			Packable: async function ( Llm, Plan )
			{
				return await Core.Runs.Packable( Session, Core.Runs.Asked( id, Plan, null, Llm ) );
			},
			Package: async function ( Task, Llm, Options )
			{
				return await Core.Runs.Package( Session, Core.Runs.Asked( id, ( Options || {} ).Plan, Task, Llm, Options ) );
			},
			StartRun: async function ( Task, Llm, Options )
			{
				return await Core.Runs.Start( Session, Core.Runs.Asked( id, ( Options || {} ).Plan, Task, Llm, Options ) );
			},
			Update: async function ( Changes )
			{
				return await update( Session, id, Changes );
			},
			SetRoles: async function ( Roles, Options )
			{
				return await set_roles( Session, id, Roles, Options );
			},
			SetInteraction: async function ( Switches )
			{
				return await set_interaction( Session, id, Switches );
			},
			SetMounted: async function ( Mounted )
			{
				return await set_mounted( Session, id, Mounted );
			},
			MoveBefore: async function ( Before )
			{
				return await move_before( Session, id, Before );
			},
			Delete: async function ()
			{
				return await delete_project( Session, id );
			},
			Export: async function ()
			{
				return await export_project( Session, id );
			},
		};
		HELD.set( object, { Project: Project, Session: Session } );
		return Object.freeze( object );
	}


	function IsProject( Value )
	{
		return !!Value && HELD.has( Value );
	}


	function Held( Project )
	{
		let held = HELD.get( Project );
		if ( !held )
		{
			throw new Error( 'not a Project of the model' );
		}
		return held;
	}


	// The project a request names, found for an act: who may not do the act is refused here, before anything of
	// the project is handed over, and each member asks again for itself.
	async function Find( Session, Id, Options )
	{
		let options = Options || {};
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		if ( !id && typeof store.Isolated === 'function' )
		{
			id = store.Isolated() || '';
		}
		let project = id ? await store.ReadProject( id ) : null;
		await Session.May( options.For || 'read', project, options.Missing );
		if ( !id && options.Missing )
		{
			refuse( 400, options.Missing );
		}
		if ( !project )
		{
			refuse( 404, 'no such project' );
		}
		return Make( Session, project );
	}


	async function List( Session )
	{
		let projects = await Core.VisibleProjects( Session.Participant );
		return COLLECTION.Collection( projects.map( function ( project ) { return Make( Session, project ); } ), {
			Keys: [ 'Id', 'Name' ],
			Missing: 'no such project',
			Members: {
				Add: async function ( Name, Options )
				{
					return await add( Session, Name, Options );
				},
				Import: async function ( Export, Options )
				{
					return await import_export( Session, Export, Options );
				},
			},
		} );
	}


	// Every plan, or every document, of a project's tree, in its order.
	async function held_by( session, project, kind )
	{
		await session.May( 'read', project );
		let ids = [];
		function walk( nodes )
		{
			for ( let node of nodes )
			{
				if ( node.Kind === kind )
				{
					ids.push( node.Id );
				}
				walk( node.Items || [] );
			}
		}
		walk( project.Items || [] );
		let items = [];
		for ( let id of ids )
		{
			items.push( await Core.Items.Object( session, project, id ) );
		}
		return Core.Plans.Collection( session, items, { Project: project.Id, Kind: kind } );
	}


	//-----------------------------------------------------------------
	// What the API answers

	function View( Project )
	{
		return Held( Project ).Project;
	}


	function InteractionView( Project )
	{
		let project = Held( Project ).Project;
		return { Project: project.Id, Interaction: INTERACTION.Filled( project.Interaction ), Text: INTERACTION.Lines( project.Interaction ), Shape: INTERACTION.Shape() };
	}


	// The projects as the page shows them: each item with its title, state and tally, the archived ones too; Context
	// names the Readme (and whether it is still empty) and ContextFolder the folder that holds it; States the
	// project's own; Path its folder.
	async function Views( Session, Collection )
	{
		let participant = Session.Participant;
		let projects = [];
		for ( let object of Collection )
		{
			projects.push( Held( object ).Project );
		}
		function shown( summary, archived )
		{
			let view = { Title: summary.Title, State: summary.State, Tally: summary.Tally, StateLine: summary.StateLine, Created: summary.Created, Updated: summary.Updated };
			if ( archived )
			{
				view.Archived = true;
			}
			return view;
		}
		let views = {};
		for ( let plan of await store.ListPlans() )
		{
			let read = await store.ReadPlan( plan.Id );
			views[ plan.Id ] = shown( await Core.Summarize( plan, read ? read.Threads : [], participant ), false );
		}
		for ( let project of projects )
		{
			for ( let id of TREE.ItemIds( project.Archive || [] ) )
			{
				let read = await store.ReadPlan( id );
				if ( read )
				{
					views[ id ] = shown( await Core.Summarize( read.Plan, read.Threads, participant ), true );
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
			return Object.assign( {}, project, {
				Items: item_views( project.Items, views ),
				Archive: item_views( project.Archive || [], views ),
				Context: context,
				ContextFolder: project.ContextFolder || null,
				States: Core.ProjectStates( project ),
				Interaction: INTERACTION.Filled( project.Interaction ),
				InteractionText: INTERACTION.Lines( project.Interaction ),
			} );
		} );
	}


	function item_views( items, views )
	{
		return items.map( function ( node )
		{
			if ( node.Kind === 'folder' )
			{
				return { Kind: 'folder', Id: node.Id, Name: node.Name, Items: item_views( node.Items, views ) };
			}
			let view = views[ node.Id ];
			let presented = view ? Object.assign( { Kind: node.Kind, Id: node.Id }, view ) : { Kind: node.Kind, Id: node.Id, Missing: true };
			if ( node.Kind === 'plan' && Array.isArray( node.Items ) && node.Items.length )
			{
				presented.Items = item_views( node.Items, views );
			}
			return presented;
		} );
	}


	//-----------------------------------------------------------------
	// A change of a project's settings. Before it Project_BeforeChange is asked, handed the project as it is and the
	// names of what changes; after it Project_Changed is told, handed the project as it now is. A change that
	// changes nothing is not asked about and not told, and a change of the list of plugins is not asked about: no
	// script keeps itself, or another, switched on. The project is written either way.

	async function Change( Participant, Id, Version, Work )
	{
		let by = Core.By( Participant );
		let changes = [];
		let written = await Core.ChangedProject( Id, Version, async function ( project )
		{
			let work = await Work( project );
			changes = work.Changes;
			if ( changes.length && !changes.includes( 'Plugins' ) )
			{
				await Core.Ask( 'Project_BeforeChange', project, [ Core.HandedProject( project ), changes.join( ', ' ), by ], Participant );
			}
			work.Apply();
		} );
		if ( changes.length )
		{
			Core.Tell( [ [ 'Project_Changed', written, [ Core.HandedProject( written ), by ] ] ], Participant );
		}
		return { Project: written, Changes: changes };
	}


	function changed( session, done )
	{
		return Make( session, done.Project, done.Changes.length ? [ 'changed' ] : [] );
	}


	//-----------------------------------------------------------------
	// Its settings

	// The project's lists as they are given: States (one or more names, none twice), Include, Exclude and Commands
	// (any lines), Tasks (the enabled ids; null enables them all, the list dropped), the Work options GitSync and
	// AutoCommit (true or false), Llm (a connection's id, or null) and Plugins (their names in the order they run).
	// Returns { Values, Problems }.
	function fields_of( body )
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
		if ( body.Plugins !== undefined )
		{
			let names = Array.isArray( body.Plugins ) ? body.Plugins : null;
			if ( !names || !names.every( ValidPluginName ) || new Set( names ).size !== names.length )
			{
				problems.push( 'Plugins must be a list of plugin names, each a folder of .consensus/plugins and none twice' );
			}
			values.Plugins = names || [];
		}
		return { Values: values, Problems: problems };
	}


	// What a change of the settings changes, as the names of its fields: Name and each of Values that is not what
	// the project has. Nothing, null and false are one; so is an empty list of plugins.
	function changes_of( project, name, values )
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


	// A state still used by one of its plans cannot be removed.
	async function update( session, project_id, Changes )
	{
		await session.May( 'settings', await store.ReadProject( project_id ) );
		let body = ( Changes && typeof Changes === 'object' ) ? Changes : {};
		let name = Core.TextOf( body.Name ).trim();
		let fields = fields_of( body );
		if ( fields.Problems.length )
		{
			refuse( 400, fields.Problems[ 0 ], { Problems: fields.Problems } );
		}
		if ( !name && !Object.keys( fields.Values ).length )
		{
			refuse( 400, 'Name is required' );
		}
		let done = await Change( session.Participant, project_id, body.Version, async function ( project )
		{
			if ( fields.Values.States )
			{
				for ( let id of TREE.ItemIds( project.Items ) )
				{
					let read = await store.ReadPlan( id );
					if ( read && read.Plan.Kind === 'plan' && read.Plan.State && !fields.Values.States.includes( read.Plan.State ) )
					{
						refuse( 400, 'the state "' + read.Plan.State + '" is used by the plan "' + read.Plan.Title + '"' );
					}
				}
			}
			return {
				Changes: changes_of( project, name, fields.Values ),
				Apply: function ()
				{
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
				},
			};
		} );
		return changed( session, done );
	}


	// The role folders, whole: each a list of account ids, an account in one at most; an id that is no account is
	// refused; the owner's record is never in a folder.
	async function set_roles( session, project_id, Roles, Options )
	{
		await session.May( 'roles', await store.ReadProject( project_id ) );
		let users = Core.Users;
		if ( !users )
		{
			refuse( 503, 'this server keeps no users' );
		}
		let roles = ROLES.Clean( ( Roles && typeof Roles === 'object' ) ? Roles : {} );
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
		let done = await Change( session.Participant, project_id, ( Options || {} ).Version, async function ( project )
		{
			let same = ( JSON.stringify( ROLES.Clean( project.Roles || {} ) ) === JSON.stringify( roles ) );
			return {
				Changes: same ? [] : [ 'Roles' ],
				Apply: function ()
				{
					project.Roles = roles;
				},
			};
		} );
		return changed( session, done );
	}


	async function set_interaction( session, project_id, Switches )
	{
		let kept = await store.ReadProject( project_id );
		await session.May( 'settings', kept );
		if ( !Switches || typeof Switches !== 'object' || Array.isArray( Switches ) )
		{
			refuse( 400, 'Interaction must be an object of switches' );
		}
		if ( !kept )
		{
			refuse( 404, 'no such project' );
		}
		let merged = INTERACTION.Merge( kept.Interaction, Switches );
		if ( merged.Problems.length )
		{
			refuse( 400, merged.Problems.join( '; ' ) );
		}
		let done = await Change( session.Participant, project_id, undefined, async function ( project )
		{
			let same = ( JSON.stringify( project.Interaction || {} ) === JSON.stringify( merged.Interaction ) );
			return {
				Changes: same ? [] : [ 'Interaction' ],
				Apply: function ()
				{
					if ( Object.keys( merged.Interaction ).length )
					{
						project.Interaction = merged.Interaction;
					}
					else
					{
						delete project.Interaction;
					}
				},
			};
		} );
		return changed( session, done );
	}


	//-----------------------------------------------------------------
	// The Server's part in a project: made, shown, ordered, deleted. The Administrator's and the Managers'.

	// A folder that holds a project already is opened, and that is a project made here too: the same events.
	async function add( session, Name, Options )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		let options = Options || {};
		let name = Core.TextOf( Name ).trim();
		let path = ( typeof options.Path === 'string' ) ? options.Path.trim() : '';
		if ( !name && !path )
		{
			refuse( 400, 'Name is required' );
		}
		let by = Core.By( participant );
		await Core.Ask( 'Project_BeforeCreate', null, [ name || '', path, by ], participant );
		if ( path )
		{
			let opened = await store.OpenProject( path );
			if ( opened )
			{
				Core.Tell( [ [ 'Project_Created', null, [ Core.HandedProject( opened ), by ] ] ], participant );
				return Make( session, opened, [ 'opened' ] );
			}
		}
		if ( !name )
		{
			refuse( 400, 'Name is required' );
		}
		let project = await store.CreateProject( { Name: name, Path: path || undefined } );
		Core.Tell( [ [ 'Project_Created', null, [ Core.HandedProject( project ), by ] ] ], participant );
		return Make( session, project, [ 'created' ] );
	}


	// Mounted as it was raises nothing.
	async function set_mounted( session, project_id, Mounted )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		if ( typeof Mounted !== 'boolean' )
		{
			refuse( 400, 'Mounted must be true or false' );
		}
		let was = await store.ReadProject( project_id );
		let project = await store.SetMounted( project_id, Mounted );
		if ( !project )
		{
			refuse( 404, 'no such project' );
		}
		let turned = !was || ( was.Mounted === true ) !== ( project.Mounted === true );
		if ( turned )
		{
			Core.Tell( [ [ 'Project_Mounted', null, [ Core.HandedProject( project ), project.Mounted === true, Core.By( participant ) ] ] ], participant );
		}
		return Make( session, project, turned ? [ project.Mounted === true ? 'mounted' : 'unmounted' ] : [] );
	}


	async function move_before( session, project_id, Before )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		let before = IsProject( Before ) ? Before.Id : ( ( typeof Before === 'string' && Before ) ? Before : null );
		let moved = await store.ReadProject( project_id );
		if ( !moved )
		{
			refuse( 404, 'no such project' );
		}
		if ( before !== null && !await store.ReadProject( before ) )
		{
			refuse( 400, 'Before is not a project' );
		}
		await store.MoveProject( project_id, before );
		Core.Tell( [ [ 'Project_Moved', null, [ Core.HandedProject( moved ), Core.By( participant ) ] ] ], participant );
		return Make( session, moved, [ 'moved' ] );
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


	async function delete_project( session, project_id )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		let by = Core.By( participant );
		let deleted = await store.Queue( Core.ProjectQueue( project_id ), async function ()
		{
			let project = await store.ReadProject( project_id );
			if ( !project )
			{
				refuse( 404, 'no such project' );
			}
			if ( ( await store.ListProjects() ).length <= 1 )
			{
				refuse( 409, 'the last project is never deleted' );
			}
			if ( !only_context( project ) || ( project.Archive || [] ).length )
			{
				refuse( 409, 'only an empty project is deleted: move or delete what it holds first' );
			}
			await Core.Ask( 'Project_BeforeDelete', null, [ Core.HandedProject( project ), by ], participant );
			await store.DeleteProject( project_id );
			return project;
		} );
		Core.Tell( [ [ 'Project_Deleted', null, [ Core.HandedProject( deleted ), by ] ] ], participant );
		return Make( session, deleted, [ 'deleted' ] );
	}


	//-----------------------------------------------------------------
	// Export and import: a whole project as one object (ProjectPort.js). The owner's, or the llm participant's (an
	// agent session carrying projects from one Consensus server to another).

	async function export_project( session, project_id )
	{
		await session.May( 'read', await store.ReadProject( project_id ) );
		if ( session.Participant.Role !== 'owner' )
		{
			refuse( 403, 'only the owner or the llm exports a project' );
		}
		let exported = await PORT.Export( store, project_id );
		if ( !exported )
		{
			refuse( 404, 'no such project' );
		}
		return exported;
	}


	// A project that is here needs Mode: copy or merge. Into writes the file's items into that project's root or
	// folder instead, every id new. The file is looked at first, with nothing written: what is wrong with it is said
	// before any listener is asked.
	async function import_export( session, Export, Options )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		if ( participant.Role !== 'owner' )
		{
			refuse( 403, 'only the owner or the llm imports a project' );
		}
		let options = Options || {};
		let context = {
			Participants: PARTICIPANTS.Speakers( settings ).map( function ( speaker ) { return speaker.Name; } ),
			ChangeProject: function ( id, change ) { return Core.ChangeProject( id, null, change ); },
		};
		let looked = await PORT.Import( store, Export, { Mode: options.Mode, Preview: true, Into: options.Into }, context );
		if ( looked.Problems )
		{
			refuse( 400, 'the file cannot be imported: ' + looked.Problems[ 0 ], { Problems: looked.Problems } );
		}
		if ( options.Preview )
		{
			return Object.freeze( { Preview: looked.Preview, Report: null, Project: null } );
		}
		// How it comes in: into a project, as a new one, or as a copy of or merged with the one that is here. A
		// project that is here with no Mode is refused below, and no listener is asked about it.
		let by = Core.By( participant );
		let here = looked.Preview.Project || {};
		let how = options.Into ? 'into' : ( here.Exists ? ( ( options.Mode === undefined || options.Mode === null ) ? '' : String( options.Mode ) ) : 'new' );
		if ( how )
		{
			await Core.Ask( 'Project_BeforeImport', null, [ Core.TextOf( here.Name ), how, by ], participant );
		}
		let result = await PORT.Import( store, Export, { Mode: options.Mode, Preview: false, Into: options.Into }, context );
		if ( result.Problems )
		{
			refuse( 400, 'the file cannot be imported: ' + result.Problems[ 0 ], { Problems: result.Problems } );
		}
		let report = result.Report;
		// The plans it wrote go with it, for a listener that shows what changed.
		Core.Tell( [ [ 'Project_Imported', null, [ Core.HandedProject( report.Project ), by ], { Plans: report.Written || [] } ] ], participant );
		let project = await store.ReadProject( report.Project.Id );
		return Object.freeze( { Preview: null, Report: report, Project: Make( session, project, [ 'imported' ] ) } );
	}


	return {
		Make: Make,
		Held: Held,
		IsProject: IsProject,
		Find: Find,
		List: List,
		Change: Change,
		View: View,
		Views: Views,
		InteractionView: InteractionView,
	};
}


//---------------------------------------------------------------------
// ValidPluginName: a plugin's name is its folder's, one word of letters, digits, dots, dashes and underscores. The
// rule is the model's (plan The Model as a Package, Step 2): a project's record names its plugins, and what runs
// them (Plugins.js) takes the rule from here.

function ValidPluginName( Name )
{
	return typeof Name === 'string' && PLUGIN_NAME_PATTERN.test( Name ) && !Name.includes( '..' );
}


module.exports = {
	Projects: Projects,
	ValidPluginName: ValidPluginName,
};
