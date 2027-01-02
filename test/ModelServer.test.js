'use strict';

// The Server's own, as objects of the model (plan The Model's Objects, Step 7; src/model/User.js, Llm.js and
// Settings.js), by themselves: over a store in a temporary folder and the registry of accounts as the Server makes
// it, a stand-in for what asks a connection's service, no server and no operation. Every member is called through
// a session, as someone: what it does, the object it answers, and what it leaves kept. Every refusal is asked from
// both sides, with its sentence.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const WORLD = require( './support/Model.js' );
const MODEL = require( '../src/model/Model.js' );
const USERS = require( '../src/Users.js' );
const PARTICIPANTS = require( '../src/model/Participants.js' );
const LLMS = require( '../src/model/Llms.js' );
const VIEW = require( '../src/model/View.js' );

const refuses = WORLD.Refuses;

const ADMIN = 'the Administrator\'s and the Managers\'';
const EVENTS = [
	'User_BeforeCreate', 'User_Created', 'User_BeforeChange', 'User_Changed', 'User_BeforeDelete', 'User_Deleted',
	'Token_BeforeMint', 'Token_Minted', 'Token_Revoked',
	'Llm_BeforeCreate', 'Llm_Created', 'Llm_BeforeChange', 'Llm_Changed', 'Llm_BeforeDelete', 'Llm_Deleted',
	'Settings_BeforeChange', 'Settings_Changed', 'Instructions_Requested',
];


// What a test starts from: the world of the other model tests, with the registry of accounts in its folder and a
// model of its own over them. Ann is a user with no role, Mel the project's Member, Max a Manager, Sam a Service
// account. Options: Store (members put over the store's own), People. Heard is every event, asked or told, each
// with what it was handed; Checked is every connection whose service was asked.
async function started( t, options )
{
	let given = options || {};
	let world = await WORLD.Made();
	WORLD.Cleaned( t, world );
	let users = USERS.Users( { Folder: world.Folder } );
	users.Prepare( world.Settings );
	let records = {
		Ann: users.Create( { Type: 'user', Login: 'ann', Display: 'Ann', Email: 'ann@example.com' } ),
		Mel: users.Create( { Type: 'user', Login: 'mel', Email: 'mel@example.com' } ),
		Max: users.Create( { Type: 'user', Login: 'max', Email: 'max@example.com' } ),
		Sam: users.Create( { Type: 'service', Login: 'sam' } ),
	};
	users.Update( records.Max.Id, { Manager: true } );
	let project = await world.Store.ReadProject( world.Project.Id );
	project.Roles = { Owners: [], Members: [ records.Mel.Id ], Service: [ records.Sam.Id ], Watchers: [] };
	await world.Store.WriteProject( project );
	let running = {};
	let checked = [];
	let store = Object.assign( {}, world.Store, given.Store || {} );
	let model = MODEL.Model( {
		Store: store,
		Settings: world.Settings,
		Users: users,
		Runs: { Running: function ( id ) { return running[ id ] || null; } },
		People: given.People === true,
		Url: function () { return 'http://consensus.test:1234/'; },
		Versions: function () { return { Consensus: require( '../package.json' ).version, Engine: require( '@mchiver/basic-script/package.json' ).version }; },
		LlmCheck: async function ( llm )
		{
			checked.push( llm );
			return { Ok: true, Models: [ llm.Kind + '-one' ] };
		},
	} );
	for ( let name of WORLD.EVENTS.concat( EVENTS ) )
	{
		model.Names.push( name );
	}
	let heard = [];
	model.Events.On( '*', function ( handed, name ) { heard.push( name + ' ' + JSON.stringify( handed.Values ) ); } );
	model.Events.Before( '*', function ( handed, name ) { heard.push( name + ' ' + JSON.stringify( handed.Values ) ); } );
	function session_of( record )
	{
		return model.As( PARTICIPANTS.UserAccount( world.Settings, users, users.Get( record.Id ), null, null ) );
	}
	return {
		World: world,
		Model: model,
		Users: users,
		Records: records,
		Store: store,
		Settings: world.Settings,
		Id: world.Project.Id,
		Running: running,
		Checked: checked,
		Heard: heard,
		Owner: model.As( PARTICIPANTS.Identify( world.Settings, {}, users ) ),
		Ann: session_of( records.Ann ),
		Mel: session_of( records.Mel ),
		Max: session_of( records.Max ),
		Sam: session_of( records.Sam ),
		SessionOf: session_of,
	};
}


// What was heard since the last time, once the listeners have run.
async function heard_of( start )
{
	await start.Model.Events.Settled();
	let heard = start.Heard.slice();
	start.Heard.length = 0;
	return heard;
}


function handed_user( record )
{
	return { Id: record.Id, Login: record.Login, Display: record.Display, Type: record.Type, Manager: record.Manager === true };
}


//---------------------------------------------------------------------

TEST( 'the accounts are listed by everyone, and a page is the account\'s own or theirs who manage', async function ( t )
{
	let start = await started( t );
	let users = await start.Ann.Users();
	ASSERT.deepEqual( [ users.Count, users.Admin, users.Manage ], [ 5, false, false ] );
	ASSERT.ok( users.Exists( start.Records.Sam.Id ) && users.Exists( 'max' ) && !users.Exists( 'nobody' ) );
	let ann = users.Item( 'ann' );
	ASSERT.ok( start.Model.Users.IsUser( ann ) && Object.isFrozen( ann ) );
	ASSERT.deepEqual( [ ann.Id, ann.Type, ann.Login, ann.Display, ann.Email, ann.Clerk, ann.Plan, ann.Manager, ann.Admin, ann.Tokens.Count, ann.Did ],
		[ start.Records.Ann.Id, 'user', 'ann', 'Ann', 'ann@example.com', false, null, false, false, 0, [] ] );
	ASSERT.deepEqual( [ users.Item( 'max' ).Manager, users.Item( 'user' ).Admin, users.Item( 'user' ).Type ], [ true, true, 'owner' ] );
	let list = start.Model.Users.ListView( users );
	ASSERT.deepEqual( [ list.Users.length, list.Admin, list.Manage, list.Users[ 1 ].Tokens ], [ 5, false, false, undefined ] );
	ASSERT.deepEqual( list.Users[ 1 ], start.Users.Public( start.Records.Ann, false ) );
	ASSERT.deepEqual( [ ( await start.Owner.Users() ).Admin, ( await start.Owner.Users() ).Manage, ( await start.Max.Users() ).Admin, ( await start.Max.Users() ).Manage ], [ true, true, false, true ] );

	// A page: its own, or any for one who manages.
	let own = await start.Ann.User( start.Records.Ann.Id );
	ASSERT.deepEqual( start.Model.Users.PageView( own ), { User: start.Users.Public( start.Records.Ann, true ), Admin: false, Manager: false } );
	ASSERT.deepEqual( start.Model.Users.View( own ), start.Users.Public( start.Records.Ann, true ) );
	await refuses( start.Ann.User( start.Records.Mel.Id ), 403, 'another account\'s page' );
	await refuses( start.Ann.User( 'usr-nobody' ), 404, 'no account with the id usr-nobody' );
	ASSERT.equal( ( await start.Max.User( start.Records.Ann.Id ) ).Login, 'ann' );
	ASSERT.deepEqual( start.Model.Users.PageView( await start.Owner.User( start.Records.Max.Id ) ).Manager, true );
	ASSERT.deepEqual( await heard_of( start ), [] );
} );


TEST( 'an account is made, changed and deleted by those who manage, and each is asked and told', async function ( t )
{
	let start = await started( t );

	// Made.
	await refuses( ( await start.Ann.Users() ).Add( { Type: 'service', Login: 'x' } ), 403, ADMIN );
	await refuses( start.Model.Users.Add( start.Mel, { Type: 'service', Login: 'x' } ), 403, ADMIN );
	await refuses( ( await start.Owner.Users() ).Add( { Type: 'user', Login: 'eve' } ), 400, 'a user needs an email address' );
	await refuses( ( await start.Owner.Users() ).Add( { Type: 'service', Login: 'ann' } ), 400, 'the login "ann" is taken' );
	await heard_of( start );
	let bot = await ( await start.Max.Users() ).Add( { Type: 'service', Login: ' bot ', Display: 'The Bot' } );
	ASSERT.deepEqual( [ bot.Login, bot.Display, bot.Type, bot.Email, bot.Did ], [ 'bot', 'The Bot', 'service', null, [ 'created' ] ] );
	ASSERT.equal( start.Users.Get( bot.Id ).Login, 'bot' );
	ASSERT.deepEqual( await heard_of( start ), [
		'User_BeforeCreate ' + JSON.stringify( [ 'bot', 'service', 'max' ] ),
		'User_Created ' + JSON.stringify( [ handed_user( start.Users.Get( bot.Id ) ), 'max' ] ),
	] );

	// Changed: an account its own display alone; one who manages the rest; Manager the Administrator's alone.
	let ann = await ( await start.Ann.User( start.Records.Ann.Id ) ).Update( { Display: 'Annie', Login: 'anna', Email: 'other@example.com' } );
	ASSERT.deepEqual( [ ann.Display, ann.Login, ann.Email, ann.Did ], [ 'Annie', 'ann', 'ann@example.com', [ 'changed' ] ] );
	ASSERT.deepEqual( await heard_of( start ), [
		'User_BeforeChange ' + JSON.stringify( [ Object.assign( handed_user( start.Records.Ann ), { Display: 'Ann' } ), 'Display', 'ann' ] ),
		'User_Changed ' + JSON.stringify( [ handed_user( start.Users.Get( ann.Id ) ), 'ann' ] ),
	] );
	let same = await ann.Update( { Display: 'Annie' } );
	ASSERT.deepEqual( same.Did, [] );
	ASSERT.deepEqual( await heard_of( start ), [] );
	await refuses( start.Model.Users.Update( start.Ann, start.Records.Mel.Id, { Display: 'Mine' } ), 403, 'another account\'s page' );
	await refuses( start.Model.Users.Update( start.Ann, 'usr-nobody', { Display: 'Mine' } ), 404, 'no account with the id usr-nobody' );
	await refuses( ann.Update( { Manager: true } ), 403, 'only the Administrator assigns Managers' );
	await refuses( start.Model.Users.Update( start.Max, start.Records.Ann.Id, { Manager: true } ), 403, 'only the Administrator assigns Managers' );
	let by_manager = await start.Model.Users.Update( start.Max, start.Records.Ann.Id, { Login: 'anna' } );
	ASSERT.deepEqual( [ by_manager.Login, by_manager.Did ], [ 'anna', [ 'changed' ] ] );
	await refuses( start.Model.Users.Update( start.Owner, start.Records.Ann.Id, { Login: 'mel' } ), 400, 'the login "mel" is taken' );
	// A Manager changes of another who manages the display alone.
	let owner_record = start.Users.List()[ 0 ];
	let guarded = await start.Model.Users.Update( start.Max, owner_record.Id, { Email: 'max@example.com', Display: 'User' } );
	ASSERT.deepEqual( [ guarded.Email, guarded.Did ], [ null, [] ] );
	let made_manager = await ( await start.Owner.User( start.Records.Ann.Id ) ).Update( { Manager: true } );
	ASSERT.deepEqual( [ made_manager.Manager, made_manager.Did, start.Users.Get( ann.Id ).Manager ], [ true, [ 'changed' ], true ] );
	await heard_of( start );

	// Deleted: out of every project's role folders; never the owner; those who manage are the Administrator's.
	await refuses( start.Model.Users.Delete( start.Mel, start.Records.Sam.Id ), 403, ADMIN );
	await refuses( start.Model.Users.Delete( start.Mel, 'usr-nobody' ), 403, ADMIN );
	await refuses( start.Model.Users.Delete( start.Max, 'usr-nobody' ), 404, 'no account with the id usr-nobody' );
	await refuses( start.Model.Users.Delete( start.Owner, owner_record.Id ), 409, 'the owner is not deleted' );
	await refuses( start.Model.Users.Delete( start.Max, start.Records.Ann.Id ), 403, 'the Administrator\'s and the Managers\' accounts are the Administrator\'s to delete' );
	ASSERT.deepEqual( await heard_of( start ), [] );
	let mel = handed_user( start.Users.Get( start.Records.Mel.Id ) );
	let deleted = await ( await start.Max.User( start.Records.Mel.Id ) ).Delete();
	ASSERT.deepEqual( [ deleted.Id, deleted.Login, deleted.Did ], [ start.Records.Mel.Id, 'mel', [ 'deleted' ] ] );
	ASSERT.equal( start.Users.Get( start.Records.Mel.Id ), null );
	ASSERT.deepEqual( ( await start.Store.ReadProject( start.Id ) ).Roles.Members, [] );
	ASSERT.deepEqual( await heard_of( start ), [ 'User_BeforeDelete ' + JSON.stringify( [ mel, 'max' ] ), 'User_Deleted ' + JSON.stringify( [ mel, 'max' ] ) ] );
	ASSERT.deepEqual( ( await start.Model.Users.Delete( start.Owner, start.Records.Ann.Id ) ).Did, [ 'deleted' ] );

	// A listener refuses each, and nothing is written.
	start.Model.Events.Before( 'User_BeforeCreate', function () { return { Sentence: 'No new accounts.', Plugin: 'house-rules' }; } );
	start.Model.Events.Before( 'User_BeforeChange', function () { return { Sentence: 'No changes.', Plugin: 'house-rules' }; } );
	start.Model.Events.Before( 'User_BeforeDelete', function () { return { Sentence: 'No deleting.', Plugin: 'house-rules' }; } );
	let refused = await refuses( start.Model.Users.Add( start.Owner, { Type: 'service', Login: 'late' } ), 409, 'No new accounts.' );
	ASSERT.deepEqual( refused.Extra, { Plugin: 'house-rules' } );
	await refuses( start.Model.Users.Update( start.Owner, start.Records.Sam.Id, { Display: 'Other' } ), 409, 'No changes.' );
	await refuses( start.Model.Users.Delete( start.Owner, start.Records.Sam.Id ), 409, 'No deleting.' );
	ASSERT.deepEqual( [ start.Users.ByLogin( 'late' ), start.Users.Get( start.Records.Sam.Id ).Display ], [ null, 'sam' ] );
} );


TEST( 'a token is minted and revoked on the account\'s page, its value answered once; an LLM session\'s is the project\'s', async function ( t )
{
	let start = await started( t );
	let ann = await start.Ann.User( start.Records.Ann.Id );
	let token = await ann.Tokens.Add( ' laptop ' );
	ASSERT.ok( Object.isFrozen( token ) );
	ASSERT.deepEqual( [ token.Name, token.User, token.Did, typeof token.Value, token.LastUsed ], [ 'laptop', ann.Id, [ 'minted' ], 'string', null ] );
	ASSERT.equal( start.Users.ByToken( token.Value ).Record.Id, ann.Id );
	let handed = handed_user( start.Records.Ann );
	ASSERT.deepEqual( await heard_of( start ), [ 'Token_BeforeMint ' + JSON.stringify( [ handed, 'laptop', 'ann' ] ), 'Token_Minted ' + JSON.stringify( [ handed, 'laptop', 'ann' ] ) ] );
	await refuses( ann.Tokens.Add( 'laptop' ), 400, 'the token name "laptop" is taken; revoke it first' );
	await refuses( ann.Tokens.Add( '' ), 400, 'a token name is letters, digits, space, dot, dash, underscore and colon, up to 40' );
	await refuses( start.Model.Users.Mint( start.Mel, ann.Id, 'theirs' ), 403, 'another account\'s tokens' );
	await refuses( start.Model.Users.Mint( start.Mel, 'usr-nobody', 'theirs' ), 404, 'no account with the id usr-nobody' );
	// A Service account's token is minted by one who manages, never by itself.
	await refuses( start.Model.Users.Mint( start.Sam, start.Records.Sam.Id, 'own' ), 403, 'another account\'s tokens' );
	ASSERT.deepEqual( ( await start.Model.Users.Mint( start.Max, start.Records.Sam.Id, 'agent' ) ).Did, [ 'minted' ] );
	await heard_of( start );

	// Read: by its name, never its value.
	let page = await start.Ann.User( ann.Id );
	ASSERT.deepEqual( [ page.Tokens.Count, page.Tokens.Item( 'laptop' ).Name, page.Tokens.Item( 'laptop' ).Value, page.Tokens.Item( 'laptop' ).Did ], [ 1, 'laptop', null, [] ] );
	ASSERT.deepEqual( start.Model.Users.View( page ).Tokens.map( function ( one ) { return Object.keys( one ); } ), [ [ 'Name', 'Created', 'LastUsed' ] ] );

	// Revoked.
	await refuses( start.Model.Users.Revoke( start.Mel, ann.Id, 'laptop' ), 403, 'another account\'s tokens' );
	await refuses( start.Model.Users.Revoke( start.Ann, ann.Id, 'desktop' ), 404, 'no token named desktop' );
	ASSERT.deepEqual( await heard_of( start ), [] );
	let revoked = await page.Tokens.Item( 'laptop' ).Revoke();
	ASSERT.deepEqual( [ revoked.Name, revoked.Did, revoked.Value ], [ 'laptop', [ 'revoked' ], null ] );
	ASSERT.equal( start.Users.ByToken( token.Value ), null );
	ASSERT.deepEqual( await heard_of( start ), [ 'Token_Revoked ' + JSON.stringify( [ handed, 'laptop', 'ann' ] ) ] );
	ASSERT.deepEqual( ( await start.Model.Users.Revoke( start.Owner, start.Records.Sam.Id, 'agent' ) ).Did, [ 'revoked' ] );
	await heard_of( start );

	// An LLM session's token: anyone with a role in the project, named after it, replaced when asked again.
	let project = await start.Mel.Project( start.Id );
	let first = await project.SessionToken();
	let name = ( 'LLM session: ' + project.Name ).slice( 0, 40 ).trim();
	ASSERT.deepEqual( [ first.Name, first.User, first.Did ], [ name, start.Records.Mel.Id, [ 'minted' ] ] );
	let second = await start.Model.Users.SessionToken( start.Mel, start.Id );
	ASSERT.notEqual( second.Value, first.Value );
	ASSERT.equal( start.Users.ByToken( first.Value ), null );
	ASSERT.equal( start.Users.ByToken( second.Value ).Token.Name, name );
	ASSERT.deepEqual( start.Users.Get( start.Records.Mel.Id ).Tokens.length, 1 );
	let mel = handed_user( start.Records.Mel );
	ASSERT.deepEqual( ( await heard_of( start ) ).slice( 0, 2 ), [ 'Token_BeforeMint ' + JSON.stringify( [ mel, name, 'mel' ] ), 'Token_Minted ' + JSON.stringify( [ mel, name, 'mel' ] ) ] );
	await refuses( start.Model.Users.SessionToken( start.Ann, start.Id ), 403, 'no role in this project' );
	await refuses( start.Model.Users.SessionToken( start.Mel, '' ), 404, 'a Project is needed' );
	await refuses( start.Model.Users.SessionToken( start.Mel, 'prj-not-one-her' ), 404, 'a Project is needed' );
	await refuses( start.Model.Users.SessionToken( start.Owner, 'prj-not-one-her' ), 404, 'no project with the id prj-not-one-her' );
	ASSERT.equal( typeof ( await start.Model.Users.SessionToken( start.Owner, start.Id ) ).Value, 'string' );
	// A model that keeps no accounts has nobody to mint for.
	await refuses( start.World.Model.Users.SessionToken( start.World.Model.As( start.World.Owner ), start.Id ), 400, 'this request has no account to mint a token for' );
} );


TEST( 'what an account did, its roles, and who it is to the Server', async function ( t )
{
	let start = await started( t, { People: true } );
	let plans = await start.Mel.Plans();
	let plan = await plans.Add( 'Mel\'s plan', { Project: start.Id, Text: '# Mel\'s plan\n\nA line.\n' } );
	let thread = await ( await plan.Threads() ).Add( 'A line.', 'What of this?' );
	await thread.Reply( 'And this.' );
	let activity = await ( await start.Mel.User( start.Records.Mel.Id ) ).Activity();
	ASSERT.deepEqual( Object.keys( activity ), [ 'User', 'Activity' ] );
	ASSERT.deepEqual( activity.User, start.Users.Public( start.Users.Get( start.Records.Mel.Id ), false ) );
	ASSERT.deepEqual( activity.Activity.map( function ( entry ) { return entry.Kind; } ).sort(), [ 'reply', 'revision', 'thread' ] );
	ASSERT.deepEqual( activity.Activity[ 0 ].Plan, { Id: plan.Id, Title: 'Mel\'s plan' } );
	ASSERT.deepEqual( activity.Activity[ 0 ].Project.Id, start.Id );
	ASSERT.deepEqual( ( await start.Model.Users.Activity( start.Max, start.Records.Ann.Id ) ).Activity, [] );
	await refuses( start.Model.Users.Activity( start.Ann, start.Records.Mel.Id ), 403, 'another account\'s page' );
	await refuses( start.Model.Users.Activity( start.Ann, 'usr-nobody' ), 404, 'no account with the id usr-nobody' );

	// Roles, the license needed, and an account out of every role folder.
	let users = start.Model.Users;
	ASSERT.deepEqual( await users.RolesOf( start.Mel.Participant ), { [ start.Id ]: 'Members' } );
	ASSERT.deepEqual( [ await users.RolesOf( start.Owner.Participant ), await users.RolesOf( start.Ann.Participant ) ], [ {}, {} ] );
	ASSERT.deepEqual( [ await users.NeededPlan( start.Owner.Participant ), await users.NeededPlan( start.Mel.Participant ), await users.NeededPlan( { Type: 'user', Admin: true } ) ], [ null, null, 'personal' ] );
	ASSERT.deepEqual( [ users.IsAdministrator( start.Owner.Participant ), users.IsAdministrator( start.Max.Participant ), users.IsAdministrator( null ) ], [ true, false, false ] );
	await users.ClearRoles( start.Records.Sam.Id );
	ASSERT.deepEqual( ( await start.Store.ReadProject( start.Id ) ).Roles, { Owners: [], Members: [ start.Records.Mel.Id ], Service: [], Watchers: [] } );

	// Who the one asking is.
	let me = await start.Mel.Me();
	ASSERT.deepEqual( Object.keys( me ), [ 'Me', 'Account', 'Admin', 'Manager', 'Manage', 'Roles', 'Participants', 'States', 'Version', 'EngineVersion', 'Server', 'Sidecar', 'People', 'View', 'ViewWritable' ] );
	ASSERT.deepEqual( [ me.Me, me.Account, me.Admin, me.Manager, me.Manage, me.Roles, me.States, me.Server, me.Sidecar, me.People, me.View, me.ViewWritable ],
		[ PARTICIPANTS.Public( start.Mel.Participant ), start.Users.Public( start.Users.Get( start.Records.Mel.Id ), false ), false, false, false, { [ start.Id ]: 'Members' }, start.Settings.States, 'test', false, true, {}, false ] );
	ASSERT.deepEqual( [ me.Version, me.EngineVersion ], [ require( '../package.json' ).version, require( '@mchiver/basic-script/package.json' ).version ] );
	ASSERT.ok( Array.isArray( me.Participants ) && me.Participants.length > 0 );
	let max = await start.Max.Me();
	ASSERT.deepEqual( [ max.Admin, max.Manager, max.Manage, max.ViewWritable ], [ false, true, true, true ] );
	let owner = await start.Owner.Me();
	ASSERT.deepEqual( [ owner.Admin, owner.Manager, owner.Manage, owner.Roles ], [ true, false, true, {} ] );
	// With no registry there is no account to show.
	let bare = await start.World.Model.As( start.World.Owner ).Me();
	ASSERT.deepEqual( [ bare.Account, bare.People, bare.Admin ], [ null, false, true ] );
} );


TEST( 'the LLM connections are read by everyone by their public part, and made, changed, checked and deleted by those who manage', async function ( t )
{
	let start = await started( t );
	let none = await start.Ann.Llms();
	ASSERT.deepEqual( [ none.Count, none.Kinds, none.DefaultPrompts, none.Runs ], [ 0, LLMS.KINDS, LLMS.DEFAULT_PROMPTS, false ] );
	ASSERT.deepEqual( start.Model.Llms.ListView( none ), { Llms: [], Kinds: LLMS.KINDS, DefaultPrompts: LLMS.DEFAULT_PROMPTS, Runs: false } );

	// Made.
	await refuses( none.Add( { Name: 'Sonny', Kind: 'claude' } ), 403, ADMIN );
	await refuses( none.Check( { Kind: 'claude' } ), 403, ADMIN );
	await refuses( ( await start.Owner.Llms() ).Add( { Name: 'not a name', Kind: 'claude' } ), 400, 'LLM connection "not a name": the Name is letters, digits, dot, dash and colon' );
	ASSERT.deepEqual( await heard_of( start ), [] );
	let sonny = await ( await start.Max.Llms() ).Add( { Name: 'Sonny', Kind: 'claude', Model: 'claude-one', Key: 'secret' } );
	ASSERT.ok( start.Model.Llms.IsLlm( sonny ) && Object.isFrozen( sonny ) );
	ASSERT.deepEqual( [ sonny.Name, sonny.Kind, sonny.Model, sonny.Url, sonny.KeySet, sonny.Key, sonny.Speaker, sonny.Running, sonny.Did ],
		[ 'Sonny', 'claude', 'claude-one', 'https://api.anthropic.com/v1', true, undefined, 'Sonny by User', null, [ 'created' ] ] );
	ASSERT.equal( start.Settings.Llms[ 0 ].Key, 'secret' );
	ASSERT.equal( ( await start.Store.ReadSettings() ).Llms[ 0 ].Id, sonny.Id );
	let handed = { Id: sonny.Id, Name: 'Sonny', Kind: 'claude', Model: 'claude-one', Url: 'https://api.anthropic.com/v1' };
	ASSERT.deepEqual( await heard_of( start ), [ 'Llm_BeforeCreate ' + JSON.stringify( [ 'Sonny', 'claude', 'max' ] ), 'Llm_Created ' + JSON.stringify( [ handed, 'max' ] ) ] );
	await refuses( start.Model.Llms.Add( start.Owner, { Name: 'Sonny', Kind: 'ollama' } ), 400, 'LLM connection "Sonny" is named twice' );

	// Read: the public part for anyone, the whole record without its Key for one who manages.
	let list = await start.Ann.Llms();
	ASSERT.deepEqual( start.Model.Llms.View( list.Item( 'Sonny' ) ), { Id: sonny.Id, Name: 'Sonny', Kind: 'claude', Model: 'claude-one', Speaker: 'Sonny by User', Running: null } );
	ASSERT.deepEqual( start.Model.Llms.View( await start.Ann.Llm( sonny.Id ) ), start.Model.Llms.ListView( list ).Llms[ 0 ] );
	ASSERT.deepEqual( start.Model.Llms.View( await start.Owner.Llm( sonny.Id ) ), start.Model.Llms.View( sonny ) );
	await refuses( start.Ann.Llm( 'llm-nobody' ), 404, 'no LLM connection with the id llm-nobody' );

	// Changed: the fields given over the record; an empty Key keeps the one it has; as it is raises nothing.
	await refuses( list.Item( 'Sonny' ).Update( { Model: 'claude-two' } ), 403, ADMIN );
	await refuses( start.Model.Llms.Update( start.Ann, 'llm-nobody', {} ), 403, ADMIN );
	await refuses( start.Model.Llms.Update( start.Max, 'llm-nobody', {} ), 404, 'no LLM connection with the id llm-nobody' );
	let changed = await sonny.Update( { Model: 'claude-two', Key: '' } );
	ASSERT.deepEqual( [ changed.Id, changed.Model, changed.KeySet, changed.Did, start.Settings.Llms[ 0 ].Key, start.Settings.Llms.length ], [ sonny.Id, 'claude-two', true, [ 'changed' ], 'secret', 1 ] );
	ASSERT.deepEqual( await heard_of( start ), [
		'Llm_BeforeChange ' + JSON.stringify( [ handed, 'Model', 'max' ] ),
		'Llm_Changed ' + JSON.stringify( [ Object.assign( {}, handed, { Model: 'claude-two' } ), 'max' ] ),
	] );
	ASSERT.deepEqual( ( await changed.Update( { Model: 'claude-two' } ) ).Did, [] );
	ASSERT.deepEqual( await heard_of( start ), [] );

	// Checked: as given, saved or not.
	ASSERT.deepEqual( await ( await start.Owner.Llms() ).Check( { Kind: 'ollama' } ), { Ok: true, Models: [ 'ollama-one' ] } );
	ASSERT.deepEqual( await changed.Check( { Model: 'claude-three' } ), { Ok: true, Models: [ 'claude-one' ] } );
	ASSERT.deepEqual( start.Checked.map( function ( llm ) { return [ llm.Kind, llm.Model, llm.Key, llm.Id === sonny.Id ]; } ), [ [ 'ollama', '', '', false ], [ 'claude', 'claude-three', 'secret', true ] ] );
	await refuses( start.Model.Llms.CheckSaved( start.Ann, sonny.Id, {} ), 403, ADMIN );
	await refuses( start.Model.Llms.CheckSaved( start.Owner, 'llm-nobody', {} ), 404, 'no LLM connection with the id llm-nobody' );

	// Deleted: not while it is running.
	await refuses( start.Model.Llms.Delete( start.Ann, sonny.Id ), 403, ADMIN );
	await refuses( start.Model.Llms.Delete( start.Owner, 'llm-nobody' ), 404, 'no LLM connection with the id llm-nobody' );
	start.Running[ sonny.Id ] = { Id: 'run-1' };
	ASSERT.deepEqual( ( await start.Owner.Llm( sonny.Id ) ).Running, { Id: 'run-1' } );
	await refuses( changed.Delete(), 409, 'the connection "Sonny" is running; stop it first' );
	delete start.Running[ sonny.Id ];
	start.Model.Events.Before( 'Llm_BeforeDelete', function ( given ) { return ( given.Cause.By === 'max' ) ? { Sentence: 'Not Max.', Plugin: 'house-rules' } : null; } );
	await refuses( changed.Delete(), 409, 'Not Max.' );
	ASSERT.equal( start.Settings.Llms.length, 1 );
	await heard_of( start );
	let deleted = await ( await start.Owner.Llm( sonny.Id ) ).Delete();
	ASSERT.deepEqual( [ deleted.Id, deleted.Did, start.Settings.Llms.length, ( await start.Store.ReadSettings() ).Llms.length ], [ sonny.Id, [ 'deleted' ], 0, 0 ] );
	let last = Object.assign( {}, handed, { Model: 'claude-two' } );
	ASSERT.deepEqual( await heard_of( start ), [ 'Llm_BeforeDelete ' + JSON.stringify( [ last, 'user' ] ), 'Llm_Deleted ' + JSON.stringify( [ last, 'user' ] ) ] );

	// Over a store that is read only nothing is written.
	let sidecar = await started( t, { Store: { ReadOnly: true } } );
	await refuses( sidecar.Model.Llms.Add( sidecar.Owner, { Name: 'Sonny', Kind: 'claude' } ), 403, 'Connections are managed by the Server' );
	await refuses( sidecar.Model.Llms.Delete( sidecar.Owner, 'llm-nobody' ), 403, 'Connections are managed by the Server' );
} );


TEST( 'the settings are read and written by those who manage; the look is the Server\'s, or the project\'s where the store holds one alone', async function ( t )
{
	let start = await started( t );
	await refuses( start.Ann.Settings(), 403, ADMIN );
	await refuses( start.Model.Settings.Write( start.Mel, { Name: 'Mine' } ), 403, ADMIN );
	let kept = await start.Max.Settings();
	ASSERT.ok( Object.isFrozen( kept ) );
	ASSERT.deepEqual( [ kept.Settings.Name, kept.Path, kept.Restart, kept.Did ], [ 'test', start.Store.SettingsPath(), false, [] ] );

	// Written: the fields given replace the file's; Scope and Port ask for a restart.
	let written = await kept.Update( { Settings: Object.assign( {}, kept.Settings, { Name: 'Renamed' } ) } );
	ASSERT.deepEqual( [ written.Settings.Name, written.Restart, written.Did, start.Settings.Name, ( await start.Store.ReadSettings() ).Name ], [ 'Renamed', false, [ 'changed' ], 'Renamed', 'Renamed' ] );
	ASSERT.deepEqual( await heard_of( start ), [ 'Settings_BeforeChange ' + JSON.stringify( [ 'Name', 'max' ] ), 'Settings_Changed ' + JSON.stringify( [ 'Name', 'max' ] ) ] );
	let again = await written.Update( written.Settings );
	ASSERT.deepEqual( [ again.Did, again.Restart ], [ [], false ] );
	ASSERT.deepEqual( await heard_of( start ), [] );
	let moved = await start.Model.Settings.Write( start.Owner, Object.assign( {}, again.Settings, { Port: 4321 } ) );
	ASSERT.deepEqual( [ moved.Restart, moved.Did, start.Settings.Port ], [ true, [ 'changed' ], 4321 ] );
	let problem = await refuses( start.Model.Settings.Write( start.Owner, Object.assign( {}, moved.Settings, { Scope: 'Nowhere' } ) ), 400, 'the settings have problems: ' + PARTICIPANTS.Validate( PARTICIPANTS.Clean( Object.assign( {}, moved.Settings, { Scope: 'Nowhere' } ) ) )[ 0 ] );
	ASSERT.ok( Array.isArray( problem.Extra.Problems ) );
	await refuses( start.Model.Settings.Write( start.Owner, Object.assign( {}, moved.Settings, { Scope: 'Public' } ) ), 403, 'a Professional license is required to run a Public server: sign in with one first' );
	start.Model.Events.Before( 'Settings_BeforeChange', function () { return { Sentence: 'Settled.', Plugin: 'house-rules' }; } );
	await refuses( start.Model.Settings.Write( start.Owner, Object.assign( {}, moved.Settings, { Name: 'Again' } ) ), 409, 'Settled.' );
	ASSERT.equal( start.Settings.Name, 'Renamed' );

	// The look of a Server: one for everyone, changed by those who manage.
	start = await started( t );
	let look = await start.Ann.View();
	ASSERT.ok( Object.isFrozen( look ) );
	ASSERT.deepEqual( [ look.View, look.Writable, look.Kept, look.Project, look.Shape, look.Did ], [ {}, false, 'server', null, VIEW.Shape(), [] ] );
	await refuses( look.Update( { Margins: 'wide' } ), 403, 'only the Administrator and the Managers change the look on a Server' );
	let theirs = await start.Max.View();
	await refuses( theirs.Update( null ), 400, 'View must be an object of the look\'s fields' );
	await refuses( theirs.Update( [ 'wide' ] ), 400, 'View must be an object of the look\'s fields' );
	let field = Object.keys( VIEW.Shape().Defaults || {} )[ 0 ];
	let merged = VIEW.Merge( {}, { TreeHidden: true } );
	ASSERT.deepEqual( merged.Problems, [] );
	let changed = await theirs.Update( { TreeHidden: true } );
	ASSERT.deepEqual( [ changed.View, changed.Writable, changed.Kept, changed.Did, start.Settings.View ], [ merged.View, true, 'server', [ 'changed' ], merged.View ] );
	ASSERT.deepEqual( await heard_of( start ), [ 'Settings_BeforeChange ' + JSON.stringify( [ 'View', 'max' ] ), 'Settings_Changed ' + JSON.stringify( [ 'View', 'max' ] ) ] );
	ASSERT.deepEqual( ( await changed.Update( { TreeHidden: true } ) ).Did, [] );
	ASSERT.deepEqual( await heard_of( start ), [] );
	ASSERT.deepEqual( ( await start.Ann.View() ).View, merged.View );
	let cleared = await changed.Update( { TreeHidden: null } );
	ASSERT.deepEqual( [ cleared.View, start.Settings.View, cleared.Did ], [ {}, undefined, [ 'changed' ] ] );
	ASSERT.equal( typeof field, 'string' );

	// The look of a store that holds one project alone is the project's, and its events are the project's.
	let id = start.Id;
	let alone = await started( t, { Store: { Isolated: function () { return alone_id; } } } );
	let alone_id = alone.Id;
	ASSERT.notEqual( id, null );
	let project_look = await alone.Owner.View();
	ASSERT.deepEqual( [ project_look.Kept, project_look.Project, project_look.View ], [ 'project', alone_id, {} ] );
	await heard_of( alone );
	let kept_look = await project_look.Update( { TreeHidden: true } );
	ASSERT.deepEqual( [ kept_look.View, kept_look.Kept, kept_look.Did, alone.Settings.View ], [ merged.View, 'project', [ 'changed' ], undefined ] );
	ASSERT.deepEqual( ( await alone.Store.ReadProject( alone_id ) ).View, merged.View );
	ASSERT.deepEqual( ( await heard_of( alone ) ).map( function ( line ) { return line.split( ' ' )[ 0 ]; } ), [ 'Project_BeforeChange', 'Project_Changed' ] );
	ASSERT.deepEqual( ( await kept_look.Update( { TreeHidden: true } ) ).Did, [] );
	ASSERT.deepEqual( await heard_of( alone ), [] );
	ASSERT.deepEqual( ( await alone.Mel.Me() ).View, merged.View );

	// Over a store that is read only neither is written.
	let sidecar = await started( t, { Store: { ReadOnly: true } } );
	await refuses( sidecar.Model.Settings.Write( sidecar.Owner, { Name: 'Mine' } ), 403, 'The settings are managed by the Server' );
	await refuses( ( await sidecar.Owner.View() ).Update( { TreeHidden: true } ), 403, 'The settings are managed by the Server' );
	ASSERT.equal( ( await sidecar.Owner.Me() ).Sidecar, true );
} );


TEST( 'the instructions are made for anyone, with what the listeners add; a model that keeps no accounts says so', async function ( t )
{
	let start = await started( t );
	let text = await start.Ann.Instructions();
	ASSERT.equal( typeof text, 'string' );
	ASSERT.ok( text.includes( 'http://consensus.test:1234' ) && !text.includes( 'http://consensus.test:1234/ ' ) );
	ASSERT.ok( !text.includes( '# From the plugin' ) );
	ASSERT.deepEqual( await heard_of( start ), [] );
	let asked = [];
	start.Model.Events.Requested( 'Instructions_Requested', function ( handed )
	{
		asked.push( JSON.stringify( handed.Values ) + ' ' + ( handed.Project ? handed.Project.Id : null ) );
		return [ { Plugin: 'house-rules', Text: 'Keep the house rules.' } ];
	} );
	let added = await start.Ann.Instructions();
	ASSERT.ok( added.includes( '# From the plugin house-rules\n\nKeep the house rules.\n' ) );
	ASSERT.deepEqual( asked, [ JSON.stringify( [ { Id: '', Name: '' }, 'ann' ] ) + ' null' ] );
	let project = await start.Store.ReadProject( start.Id );
	ASSERT.equal( await start.Model.Settings.InstructionsAdded( project, null ), '# From the plugin house-rules\n\nKeep the house rules.\n\n' );
	ASSERT.deepEqual( asked[ 1 ], JSON.stringify( [ { Id: project.Id, Name: project.Name }, 'user' ] ) + ' ' + project.Id );

	// No registry: the accounts are not there to ask for, and the rest is as it is.
	let bare = start.World.Model;
	let session = bare.As( start.World.Owner );
	let stranger = bare.As( start.World.Stranger );
	await refuses( session.Users(), 503, 'this server keeps no users' );
	await refuses( session.User( 'usr-owner' ), 503, 'this server keeps no users' );
	await refuses( bare.Users.Add( session, { Type: 'service', Login: 'x' } ), 503, 'this server keeps no users' );
	await refuses( bare.Users.Add( stranger, { Type: 'service', Login: 'x' } ), 403, ADMIN );
	await refuses( bare.Users.Delete( session, 'usr-owner' ), 503, 'this server keeps no users' );
	await refuses( bare.Users.Mint( stranger, 'usr-stranger', 'own' ), 503, 'this server keeps no users' );
	await refuses( bare.Users.Revoke( stranger, 'usr-stranger', 'own' ), 503, 'this server keeps no users' );
	ASSERT.equal( ( await stranger.Llms() ).Count, 0 );
	ASSERT.equal( typeof ( await stranger.Instructions() ), 'string' );
	ASSERT.deepEqual( ( await stranger.View() ).Kept, 'server' );
	ASSERT.throws( function () { bare.Users.View( {} ); }, /not a User of the model/ );
	ASSERT.throws( function () { bare.Llms.View( {} ); }, /not an Llm of the model/ );
} );
