'use strict';

// Settings - what the Server keeps of itself, as objects of the model (plan Consensus Object Model, Consensus and
// The Server's own; plan The Model's Objects, Step 7): who the one asking is to it, its settings, the look, and
// what an LLM is told of it.
//
// The settings are consensus.json, read whole and written by the Administrator and the Managers: the Server's
// fields (Name, Port, Scope, States, Owner, Clerk, Tasks) replace what the file has, and any other field stays as
// it is. Everything applies at once but Scope and Port, which take effect at the next start.
//
// The look (View.js) is the project's in a store that holds one project alone (a Sidecar, which keeps it in the
// project's project.json), and the Server's own elsewhere, one for everyone on it. On a Server only the
// Administrator and the Managers change it.
//
//   Settings( Core ) -> { Me, Read, Write, Look, WriteLook, Instructions, InstructionsAdded }
//     Me( Session )             async: who the one asking is to this Server, as the API answers it: the account, the
//                               roles by project, the speakers, the default states, the versions, the look
//     Read( Session )           async: the Settings; the Administrator's and the Managers'
//     Write( Session, Fields )  async: the settings written: { Settings: the fields } or the fields themselves
//     Look( Session )           async: the Look
//     WriteLook( Session, Fields )   async: the look changed: the fields given over the look as it is, null clearing one
//     Instructions( Session )   async: what an LLM is told of this Server, a text: This server first, then what the
//                               listeners of Instructions_Requested add
//     InstructionsAdded( Project, Participant )   async: what the listeners add, for a project as the store reads
//                               it (or none) and the one asking (the owner where nobody is known)
//
//   The Settings, frozen:
//     Settings                  the file, whole, every connection without its Key
//     Path                      where the file is, as the store tells it
//     Restart                   on the one a write answers: whether a restart is needed
//     Did                       changed
//     Update( Fields )          async: as Write
//
//   The Look, frozen:
//     View                      the look's fields
//     Writable                  whether the one asking may change it
//     Kept                      project or server
//     Project                   the id of the project it is kept in, or nothing
//     Shape                     the choices, the switches, the widths and the defaults, for a form
//     Did                       changed
//     Update( Fields )          async: as WriteLook

const PARTICIPANTS = require( '../Participants.js' );
const LLMS = require( '../Llms.js' );
const TASKS = require( '../Tasks.js' );
const ROLES = require( '../Roles.js' );
const VIEW = require( '../View.js' );
const INSTRUCTIONS = require( '../Instructions.js' );
const REFUSAL = require( './Refusal.js' );

const SETTINGS_HOST_LINE = 'The settings are managed by the Server';		// plan Rearchitecturation, Step 4
const VERSION = require( '../../package.json' ).version;

const refuse = REFUSAL.Refuse;


function Settings( Core )
{
	let store = Core.Store;
	let settings = Core.Settings;
	let users = Core.Users || null;


	//-----------------------------------------------------------------
	// Small things

	function object_of( value )
	{
		return ( value && typeof value === 'object' ) ? value : {};
	}


	// The Sidecar reads the Server's file and never writes it (plan Rearchitecturation, Step 4): a write is refused.
	function host_only()
	{
		if ( store && store.ReadOnly )
		{
			refuse( 403, SETTINGS_HOST_LINE );
		}
	}


	// The one project of a store that holds one alone, by its id; nothing elsewhere.
	function one_project()
	{
		return ( store && typeof store.Isolated === 'function' ) ? store.Isolated() : null;
	}


	// The settings as an answer carries them: every connection without its Key (plan Tool calls only, Step 2).
	function shown()
	{
		let copy = Object.assign( {}, settings );
		if ( Array.isArray( settings.Llms ) )
		{
			copy.Llms = settings.Llms.map( LLMS.Hidden );
		}
		return copy;
	}


	async function look_now()
	{
		let isolated = one_project();
		if ( isolated )
		{
			let project = await store.ReadProject( isolated );
			return VIEW.Clean( project ? project.View : null ).View;
		}
		return VIEW.Clean( settings.View ).View;
	}


	//-----------------------------------------------------------------
	// Who the one asking is to this Server

	async function Me( Session )
	{
		await Session.May( 'open', null );
		let participant = Session.Participant;
		let account = ( users && participant.Id ) ? users.Public( users.Get( participant.Id ), false ) : null;
		let administrator = Core.Accounts.IsAdministrator( participant );
		// The engine that runs the plugins' scripts, as it is installed: the copy this process loads.
		let engine_version = require( '@mchiver/basic-script/package.json' ).version;
		return {
			Me: PARTICIPANTS.Public( participant ),
			Account: account,
			Admin: administrator,
			Manager: !administrator && participant.Manager === true,
			Manage: Core.MayManage( participant ),
			Roles: await Core.Accounts.RolesOf( participant ),
			Participants: await Core.Speakers( null, [], participant ),
			States: Core.States(),
			Version: VERSION,
			EngineVersion: engine_version,
			Server: settings.Name || null,
			// Sidecar (plan The Server, Step 4): over the Server's file read-only: no connections, no tasks.
			Sidecar: !!( store && store.ReadOnly ),
			People: !!Core.People,
			View: await look_now(),
			ViewWritable: Core.MayManage( participant ),
		};
	}


	//-----------------------------------------------------------------
	// The settings

	function make_settings( session, did, restart )
	{
		return Object.freeze( {
			Settings: shown(),
			Path: store.SettingsPath(),
			Restart: restart === true,
			Did: Object.freeze( ( did || [] ).slice() ),
			Update: async function ( Fields )
			{
				return await Write( session, Fields );
			},
		} );
	}


	async function Read( Session )
	{
		await Session.May( 'admin', null );
		return make_settings( Session, [], false );
	}


	async function Write( Session, Fields )
	{
		await Session.May( 'admin', null );
		host_only();
		let participant = Session.Participant;
		let body = object_of( Fields );
		let clean = PARTICIPANTS.Clean( body.Settings || body );
		// The Clerk section is the file's (it left the Settings popup): a body without one keeps it. It is the
		// Administrator's alone (its AdminEmail names the Administrator); the file's is kept cleaned.
		let keep_clerk = ( ( body.Settings || body ).Clerk === undefined ) || !Core.Accounts.IsAdministrator( participant );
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
		// Plan Clerk, Step 5: a server goes Public from a session with a Professional license alone.
		if ( clean.Scope === 'Public' && before.Scope !== 'Public' && ROLES.PlanRank( participant.Plan ) < ROLES.PlanRank( 'professional' ) )
		{
			refuse( 403, 'a Professional license is required to run a Public server: sign in with one first', { Plan: 'professional' } );
		}
		// The settings as they are raise nothing.
		let by = Core.By( participant );
		let changes = Core.ChangedFields( settings, clean, PARTICIPANTS.SETTINGS_FIELDS ).join( ', ' );
		if ( changes )
		{
			await Core.Ask( 'Settings_BeforeChange', null, [ changes, by ], participant );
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
			Core.Tell( [ [ 'Settings_Changed', null, [ changes, by ] ] ], participant );
		}
		return make_settings( Session, changes ? [ 'changed' ] : [], restart );
	}


	//-----------------------------------------------------------------
	// The look

	function make_look( session, view, did )
	{
		let isolated = one_project();
		return Object.freeze( {
			View: view,
			Writable: Core.MayManage( session.Participant ),
			Kept: isolated ? 'project' : 'server',
			Project: isolated || null,
			Shape: VIEW.Shape(),
			Did: Object.freeze( ( did || [] ).slice() ),
			Update: async function ( Fields )
			{
				return await WriteLook( session, Fields );
			},
		} );
	}


	async function Look( Session )
	{
		await Session.May( 'open', null );
		return make_look( Session, await look_now(), [] );
	}


	// The look is the project's where the store holds one project alone and the Server's settings elsewhere: its
	// events are the one's or the other's. The look it has raises nothing.
	async function WriteLook( Session, Fields )
	{
		await Session.May( 'open', null );
		let participant = Session.Participant;
		if ( !Core.MayManage( participant ) )
		{
			refuse( 403, 'only the Administrator and the Managers change the look on a Server' );
		}
		let given = object_of( Fields );
		if ( Array.isArray( given ) || Fields === null || typeof Fields !== 'object' )
		{
			refuse( 400, 'View must be an object of the look\'s fields' );
		}
		let isolated = one_project();
		let merged = VIEW.Merge( await look_now(), given );
		if ( merged.Problems.length )
		{
			refuse( 400, merged.Problems.join( '; ' ) );
		}
		let by = Core.By( participant );
		if ( isolated )
		{
			let done = await Core.Projects.Change( participant, isolated, undefined, async function ( project )
			{
				let same = ( JSON.stringify( project.View || {} ) === JSON.stringify( merged.View ) );
				return {
					Changes: same ? [] : [ 'View' ],
					Apply: function ()
					{
						if ( Object.keys( merged.View ).length )
						{
							project.View = merged.View;
						}
						else
						{
							delete project.View;
						}
					},
				};
			} );
			return make_look( Session, merged.View, done.Changes.length ? [ 'changed' ] : [] );
		}
		host_only();
		let differs = JSON.stringify( settings.View || {} ) !== JSON.stringify( merged.View );
		if ( differs )
		{
			await Core.Ask( 'Settings_BeforeChange', null, [ 'View', by ], participant );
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
			Core.Tell( [ [ 'Settings_Changed', null, [ 'View', by ] ] ], participant );
		}
		return make_look( Session, merged.View, differs ? [ 'changed' ] : [] );
	}


	//-----------------------------------------------------------------
	// The instructions (plan MCP Server, Step 3): what an agent session reads first. While they are made (plan The
	// Model's Events, Step 5) Instructions_Requested is raised, handed the project (one with no Id where the
	// instructions are of no project) and who asked (the owner where nobody is known).

	// The text to add: what each listener returned, under a heading that names the plugin.
	async function InstructionsAdded( Project, Participant )
	{
		let asker = Participant || { Name: PARTICIPANTS.Owner( settings ).Name };
		let gathered = await Core.Events.Gather( 'Instructions_Requested', Core.HandedOf( Project || null, [ Core.HandedProject( Project ), Core.By( asker ) ], asker ) );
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


	async function Instructions( Session )
	{
		await Session.May( 'open', null );
		let base = ( typeof Core.Url === 'function' ) ? String( Core.Url() || '' ).replace( /\/+$/, '' ) : '';
		// The one project of a store that holds one alone, named first.
		let isolated = one_project();
		let project = isolated ? await store.ReadProject( isolated ) : null;
		let added = await InstructionsAdded( project, Session.Participant );
		return INSTRUCTIONS.Make( settings, base || 'http://<server>:<port>', await INSTRUCTIONS.Guide( Core.Guide || null ), null, project, !!Core.People, added );
	}


	return {
		Me: Me,
		Read: Read,
		Write: Write,
		Look: Look,
		WriteLook: WriteLook,
		Instructions: Instructions,
		InstructionsAdded: InstructionsAdded,
	};
}


module.exports = {
	Settings: Settings,
};
