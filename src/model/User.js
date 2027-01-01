'use strict';

// User - the accounts of the Server and their tokens, as objects of the model (plan Consensus Object Model, The
// Server's own; plan The Model's Objects, Step 7). The accounts are kept by the registry the model is handed
// (Users.js) and used as it is: a model that is handed none keeps no users, and says so. Every account sees the
// list; an account's page is its own, or the Administrator's and the Managers' to see; the tokens are minted and
// revoked there, a token's value answered once.
//
//   Users( Core ) -> { Make, IsUser, List, Find, Add, Update, Delete, Mint, Revoke, SessionToken, Activity, RolesOf,
//                      NeededPlan, ClearRoles, IsAdministrator, View, PageView, ListView }
//     List( Session )           async: the accounts, a collection with Admin (whether the one asking is the
//                               Administrator), Manage (whether they manage) and Add( Fields )
//     Find( Session, Id )       async: the User with that id; refuses when there is none, or it is another account's
//                               page and the one asking does not manage
//     Add( Session, Fields )    async: a new account, { Type, Login, Display?, Email? }; the Administrator's and the
//                               Managers'
//     Update( Session, Id, Fields )   async: the account changed: { Login?, Display?, Email?, Manager? }
//     Delete( Session, Id )     async: the account deleted, out of every project's role folders; never the owner
//     Mint( Session, Id, Name ) async: a token of that name for the account; answers a Token with its Value
//     Revoke( Session, Id, Name )     async: the token of that name revoked; answers the Token
//     SessionToken( Session, Project )   async: a token for the one asking, for an LLM session in the project with
//                               that id, named after the project; the one of that name is replaced
//     Activity( Session, Id )   async: what the account did, newest first: { User, Activity }
//     RolesOf( Account )        async: an account's roles by project id; none for the owner, who needs none
//     NeededPlan( Account )     async: the license a person needs to be let in, or null
//     ClearRoles( Id )          async: an account out of every project's role folders
//     View( User ), PageView( User ), ListView( Collection )   what the API answers
//
//   A User, frozen:
//     Id, Type, Login, Display, Email, Clerk, Plan, Manager, Created   read
//     Admin                     whether it is the Administrator's account
//     Tokens                    its tokens, a collection by Name, with Add( Name ); each a Token
//     Did                       what the act that answered it did: created, changed, deleted
//     Update( Fields ), Delete(), Activity()   async: as above
//
//   A Token, frozen:
//     Name, Created, LastUsed   read
//     User                      the id of its account
//     Value                     its value, on the one that minting answers; nothing on any other
//     Did                       minted, revoked
//     Revoke()                  async: as above

const TREE = require( '../Tree.js' );
const ROLES = require( '../Roles.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();			// a User object -> its record
const LISTS = new WeakMap();		// a collection of users -> what the list answers beside them

const SESSION_TOKEN_PREFIX = 'LLM session: ';		// plan The Server, Step 5
const ACTIVITY_LIMIT = 200;		// the entries an account's activity lists

const refuse = REFUSAL.Refuse;


function Users( Core )
{
	let store = Core.Store;
	let settings = Core.Settings;
	let users = Core.Users || null;


	//-----------------------------------------------------------------
	// Small things

	function text_of( value )
	{
		return ( value === undefined || value === null ) ? '' : String( value );
	}


	function object_of( value )
	{
		return ( value && typeof value === 'object' ) ? value : {};
	}


	function needs_users()
	{
		if ( !users )
		{
			refuse( 503, 'this server keeps no users' );
		}
	}


	function record_of( id )
	{
		let record = users.Get( id );
		if ( !record )
		{
			refuse( 404, 'no account with the id ' + id );
		}
		return record;
	}


	// The Administrator alone (the owner of a Local server is it): assigning Managers, the Clerk section.
	function IsAdministrator( Account )
	{
		return !!Account && ( Account.Role === 'owner' || Account.Admin === true );
	}


	// An account a Manager may not change or delete: the Administrator's and the Managers' (theirs to the Administrator).
	function guarded( record )
	{
		return users.IsAdmin( settings, record ) || users.IsManager( settings, record );
	}


	function may_see( account, id )
	{
		return Core.MayManage( account ) || ( !!account && account.Id === id );
	}


	// An account as an event is handed it.
	function handed_user( record )
	{
		return { Id: record.Id || '', Login: record.Login || '', Display: record.Display || '', Type: record.Type || '', Manager: record.Manager === true };
	}


	// "LLM session: " and the project's name in the letters a token name takes, up to 40 in all.
	function session_token_name( project )
	{
		let kept = String( project.Name || '' ).replace( /[^A-Za-z0-9 ._:-]+/g, ' ' ).replace( /\s+/g, ' ' ).trim();
		return ( SESSION_TOKEN_PREFIX + ( kept || project.Id ) ).slice( 0, 40 ).trim();
	}


	//-----------------------------------------------------------------
	// The objects

	function make_token( session, record, token, did, value )
	{
		return Object.freeze( {
			Name: token.Name,
			Created: token.Created || null,
			LastUsed: token.LastUsed || null,
			User: record.Id,
			Value: value || null,
			Did: Object.freeze( ( did || [] ).slice() ),
			Revoke: async function ()
			{
				return await Revoke( session, record.Id, token.Name );
			},
		} );
	}


	function Make( Session, Record, Did )
	{
		let shown = users.Public( Record, true );
		let tokens = shown.Tokens.map( function ( token ) { return make_token( Session, Record, token, [] ); } );
		let user = Object.freeze( {
			Id: shown.Id,
			Type: shown.Type,
			Login: shown.Login,
			Display: shown.Display,
			Email: shown.Email,
			Clerk: shown.Clerk,
			Plan: shown.Plan,
			Manager: shown.Manager,
			Created: shown.Created,
			Admin: users.IsAdmin( settings, Record ),
			Tokens: COLLECTION.Collection( tokens, {
				Keys: [ 'Name' ],
				Missing: 'no such token',
				Members: {
					Add: async function ( Name )
					{
						return await Mint( Session, Record.Id, Name );
					},
				},
			} ),
			Did: Object.freeze( ( Did || [] ).slice() ),
			Update: async function ( Fields )
			{
				return await Update( Session, Record.Id, Fields );
			},
			Delete: async function ()
			{
				return await Delete( Session, Record.Id );
			},
			Activity: async function ()
			{
				return await Activity( Session, Record.Id );
			},
		} );
		HELD.set( user, { Record: Record, Shown: shown, Manager: users.IsManager( settings, Record ) } );
		return user;
	}


	function IsUser( Value )
	{
		return HELD.has( Value );
	}


	function held_of( user )
	{
		let held = HELD.get( user );
		if ( !held )
		{
			throw new Error( 'not a User of the model' );
		}
		return held;
	}


	//-----------------------------------------------------------------
	// Read

	async function List( Session )
	{
		await Session.May( 'open', null );
		needs_users();
		let items = users.List().map( function ( record ) { return Make( Session, record, [] ); } );
		let collection = COLLECTION.Collection( items, {
			Keys: [ 'Id', 'Login' ],
			Missing: 'no such account',
			Members: {
				Admin: IsAdministrator( Session.Participant ),
				Manage: Core.MayManage( Session.Participant ),
				Add: async function ( Fields )
				{
					return await Add( Session, Fields );
				},
			},
		} );
		LISTS.set( collection, items );
		return collection;
	}


	async function Find( Session, Id )
	{
		await Session.May( 'self', null );
		needs_users();
		let record = record_of( text_of( Id ) );
		if ( !may_see( Session.Participant, record.Id ) )
		{
			refuse( 403, 'another account\'s page' );
		}
		return Make( Session, record, [] );
	}


	//-----------------------------------------------------------------
	// The acts. The account's own checks (a login that is taken, an email that is missing, a token's name that is
	// taken) are made as it is written, in the registry: the before is asked ahead of them.

	async function Add( Session, Fields )
	{
		await Session.May( 'admin', null );
		needs_users();
		let participant = Session.Participant;
		let body = object_of( Fields );
		let by = Core.By( participant );
		await Core.Ask( 'User_BeforeCreate', null, [ Core.TextOf( body.Login ).trim(), Core.TextOf( body.Type ), by ], participant );
		let record = null;
		try
		{
			record = users.Create( { Type: body.Type, Login: body.Login, Display: body.Display, Email: body.Email } );
		}
		catch ( error )
		{
			refuse( 400, error.message );
		}
		Core.Tell( [ [ 'User_Created', null, [ handed_user( record ), by ] ] ], participant );
		return Make( Session, record, [ 'created' ] );
	}


	// The Administrator and the Managers change a login, a display and an email (a Manager not the Administrator's
	// or another Manager's); an account its own display; Manager is the Administrator's alone.
	async function Update( Session, Id, Fields )
	{
		await Session.May( 'self', null );
		needs_users();
		let participant = Session.Participant;
		let record = record_of( text_of( Id ) );
		if ( !may_see( participant, record.Id ) )
		{
			refuse( 403, 'another account\'s page' );
		}
		let body = object_of( Fields );
		let administrator = IsAdministrator( participant );
		let details = administrator || ( Core.MayManage( participant ) && !guarded( record ) );
		let fields = details ? { Login: body.Login, Display: body.Display, Email: body.Email } : { Display: body.Display };
		if ( body.Manager !== undefined )
		{
			if ( !administrator )
			{
				refuse( 403, 'only the Administrator assigns Managers' );
			}
			fields.Manager = body.Manager;
		}
		// What changes, by the names of the fields given that are not what the account has; none, and nothing is raised.
		let by = Core.By( participant );
		let given = Object.keys( fields ).filter( function ( field ) { return fields[ field ] !== undefined; } );
		let changes = Core.ChangedFields( record, fields, given ).join( ', ' );
		if ( changes )
		{
			await Core.Ask( 'User_BeforeChange', null, [ handed_user( record ), changes, by ], participant );
		}
		let changed = null;
		try
		{
			changed = users.Update( record.Id, fields );
		}
		catch ( error )
		{
			refuse( 400, error.message );
		}
		if ( changes )
		{
			Core.Tell( [ [ 'User_Changed', null, [ handed_user( changed ), by ] ] ], participant );
		}
		return Make( Session, changed, changes ? [ 'changed' ] : [] );
	}


	async function Delete( Session, Id )
	{
		await Session.May( 'admin', null );
		needs_users();
		let participant = Session.Participant;
		let record = record_of( text_of( Id ) );
		if ( record.Type === 'owner' )
		{
			refuse( 409, 'the owner is not deleted' );
		}
		if ( !IsAdministrator( participant ) && guarded( record ) )
		{
			refuse( 403, 'the Administrator\'s and the Managers\' accounts are the Administrator\'s to delete' );
		}
		let by = Core.By( participant );
		let user = handed_user( record );
		await Core.Ask( 'User_BeforeDelete', null, [ user, by ], participant );
		let deleted = Make( Session, record, [ 'deleted' ] );
		await ClearRoles( record.Id );
		users.Delete( record.Id );
		Core.Tell( [ [ 'User_Deleted', null, [ user, by ] ] ], participant );
		return deleted;
	}


	// A token's value is handed to no listener: its account and its name are. An account mints its own; the
	// Administrator and the Managers a Service account's.
	async function Mint( Session, Id, Name )
	{
		await Session.May( 'self', null );
		needs_users();
		let participant = Session.Participant;
		let record = record_of( text_of( Id ) );
		if ( !may_see( participant, record.Id ) || ( record.Type === 'service' && !Core.MayManage( participant ) ) )
		{
			refuse( 403, 'another account\'s tokens' );
		}
		let name = Core.TextOf( Name ).trim();
		let by = Core.By( participant );
		let user = handed_user( record );
		await Core.Ask( 'Token_BeforeMint', null, [ user, name, by ], participant );
		let value = null;
		try
		{
			value = users.MintToken( record.Id, name );
		}
		catch ( error )
		{
			refuse( 400, error.message );
		}
		Core.Tell( [ [ 'Token_Minted', null, [ user, name, by ] ] ], participant );
		return make_token( Session, record, { Name: name, Created: Core.Now(), LastUsed: null }, [ 'minted' ], value );
	}


	async function Revoke( Session, Id, Name )
	{
		await Session.May( 'self', null );
		needs_users();
		let participant = Session.Participant;
		let record = record_of( text_of( Id ) );
		if ( !may_see( participant, record.Id ) )
		{
			refuse( 403, 'another account\'s tokens' );
		}
		let name = text_of( Name );
		let kept = ( record.Tokens || [] ).find( function ( token ) { return token.Name === name; } ) || { Name: name };
		let revoked = make_token( Session, record, kept, [ 'revoked' ] );
		if ( !users.RevokeToken( record.Id, name ) )
		{
			refuse( 404, 'no token named ' + name );
		}
		Core.Tell( [ [ 'Token_Revoked', null, [ handed_user( record ), name, Core.By( participant ) ] ] ], participant );
		return revoked;
	}


	// The LLM session's token (plan The Server, Step 5): for the one asking and the project, named "LLM session:
	// <project name>"; asked again, the token of that name is replaced. Anyone with a role in the project.
	async function SessionToken( Session, Project )
	{
		let participant = Session.Participant;
		let id = text_of( Project );
		let project = id ? await store.ReadProject( id ) : null;
		await Session.May( 'read', project, 'a Project is needed' );
		if ( !users || !participant.Id || !users.Get( participant.Id ) )
		{
			refuse( 400, 'this request has no account to mint a token for' );
		}
		if ( !project )
		{
			refuse( 404, 'no project with the id ' + id );
		}
		let record = users.Get( participant.Id );
		let name = session_token_name( project );
		let by = Core.By( participant );
		let user = handed_user( record );
		await Core.Ask( 'Token_BeforeMint', null, [ user, name, by ], participant );
		users.RevokeToken( participant.Id, name );
		let value = users.MintToken( participant.Id, name );
		Core.Tell( [ [ 'Token_Minted', null, [ user, name, by ] ] ], participant );
		return make_token( Session, record, { Name: name, Created: Core.Now(), LastUsed: null }, [ 'minted' ], value );
	}


	//-----------------------------------------------------------------
	// The activity of an account on the server: the threads it opened, its replies, resolves, applies and revisions,
	// newest first, as the plans record them (a state change leaves no record today).

	async function Activity( Session, Id )
	{
		let user = await Find( Session, Id );
		let record = held_of( user ).Record;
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
	}


	//-----------------------------------------------------------------
	// What the application needs of the accounts beside the objects

	async function RolesOf( Account )
	{
		let roles = {};
		if ( Account.Role === 'owner' )
		{
			return roles;
		}
		for ( let project of await store.ListProjects() )
		{
			let role = ROLES.RoleOf( project, Account.Id );
			if ( role )
			{
				roles[ project.Id ] = role;
			}
		}
		return roles;
	}


	// The license a person needs (plan Clerk, Step 5): Personal for the Administrator, none for anyone else whatever
	// their roles (plan The Server, Step 4: the Server runs under the Administrator's license); the owner of a Local
	// server needs none.
	async function NeededPlan( Account )
	{
		if ( Account.Type === 'owner' )
		{
			return null;
		}
		if ( Account.Admin )
		{
			return 'personal';
		}
		return null;
	}


	// An account out of every project's role folders (an account deleted, or removed by Clerk).
	async function ClearRoles( Id )
	{
		for ( let project of await store.ListProjects() )
		{
			if ( ROLES.RoleOf( project, Id ) )
			{
				await Core.ChangeProject( project.Id, undefined, async function ( held )
				{
					let roles = ROLES.Clean( held.Roles );
					for ( let role of ROLES.ROLES )
					{
						roles[ role ] = roles[ role ].filter( function ( id ) { return id !== Id; } );
					}
					held.Roles = roles;
				} );
			}
		}
	}


	//-----------------------------------------------------------------
	// What the API answers

	// An account with its token names.
	function View( User )
	{
		return held_of( User ).Shown;
	}


	// An account's page.
	function PageView( User )
	{
		let held = held_of( User );
		return { User: held.Shown, Admin: User.Admin, Manager: held.Manager };
	}


	function ListView( Collection )
	{
		let items = LISTS.get( Collection );
		if ( !items )
		{
			throw new Error( 'not the accounts of the model' );
		}
		return { Users: items.map( function ( user ) { return users.Public( held_of( user ).Record, false ); } ), Admin: Collection.Admin, Manage: Collection.Manage };
	}


	return {
		Make: Make,
		IsUser: IsUser,
		List: List,
		Find: Find,
		Add: Add,
		Update: Update,
		Delete: Delete,
		Mint: Mint,
		Revoke: Revoke,
		SessionToken: SessionToken,
		Activity: Activity,
		RolesOf: RolesOf,
		NeededPlan: NeededPlan,
		ClearRoles: ClearRoles,
		IsAdministrator: IsAdministrator,
		View: View,
		PageView: PageView,
		ListView: ListView,
	};
}


module.exports = {
	Users: Users,
};
