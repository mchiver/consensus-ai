'use strict';

// The Project of the model (plan The Model's Objects, Step 4; src/model/Project.js), by itself: over a store in a
// temporary folder, with no server and no operation. Every member is called through a session, as someone: what it
// does, the object it answers, and what it leaves kept. Every refusal is asked from both sides, with its sentence.
// Changes that arrive together on one project are made one after another.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const PATH = require( 'path' );
const WORLD = require( './support/Model.js' );

const made = WORLD.Made;
const cleaned = WORLD.Cleaned;
const refuses = WORLD.Refuses;

const ADMIN = 'the Administrator\'s and the Managers\'';

// The accounts a registry of users would hold, for the role folders.
const ACCOUNTS = {
	'usr-owner': { Id: 'usr-owner', Login: 'olga', Type: 'user' },
	'usr-member': { Id: 'usr-member', Login: 'mel', Type: 'user' },
	'usr-service': { Id: 'usr-service', Login: 'sam', Type: 'service' },
	'usr-watcher': { Id: 'usr-watcher', Login: 'wim', Type: 'user' },
	'usr-stranger': { Id: 'usr-stranger', Login: 'stan', Type: 'user' },
	'usr-first': { Id: 'usr-first', Login: 'user', Type: 'owner' },
};

const USERS = {
	Get: function ( Id ) { return ACCOUNTS[ Id ] || null; },
};


// What a test of the project starts from: the session of the owner, the project as an object, and its id.
async function started( t, options )
{
	let world = await made( options );
	cleaned( t, world );
	let session = world.Model.As( world.Owner );
	return { World: world, Session: session, Project: await session.Project( world.Project.Id ), Id: world.Project.Id };
}


// A plan in the project's tree (the world's own plan and document are in no tree).
async function plan_added( start, title, options )
{
	let plans = await start.Session.Plans();
	return await plans.Add( title, Object.assign( { Project: start.Id }, options || {} ) );
}


// The project as it is kept.
async function kept( start, id )
{
	return await start.World.Store.ReadProject( id || start.Id );
}


// One who manages the Server and holds no role in the project.
function manager_of( world )
{
	return Object.assign( {}, world.Stranger, { Manager: true } );
}


async function names_of( start )
{
	return ( await start.World.Store.ListProjects() ).map( function ( project ) { return project.Name; } );
}


//---------------------------------------------------------------------

TEST( 'a project is read: its properties, its settings, what it holds, and the collection of projects', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let project = start.Project;
	let record = await kept( start );
	ASSERT.deepEqual( [ project.Id, project.Name, project.Mounted, project.Version, project.Did ], [ record.Id, record.Name, true, record.Version, [] ] );
	ASSERT.deepEqual( project.States, [ 'Draft', 'Plan', 'Working', 'Finished' ] );
	ASSERT.deepEqual( project.Roles, { Owners: [ 'usr-owner' ], Members: [ 'usr-member' ], Service: [ 'usr-service' ], Watchers: [ 'usr-watcher' ] } );
	ASSERT.ok( Object.isFrozen( project ) && Object.isFrozen( project.States ) && Object.isFrozen( project.Roles ) && Object.isFrozen( project.Roles.Owners ) );
	ASSERT.deepEqual( project.Settings( 'Exclude' ), record.Exclude );
	ASSERT.deepEqual( [ project.Settings( 'Llm' ), project.Settings( 'Roles' ), project.Settings( 'Nothing' ) ], [ null, null, null ] );

	// What it holds: every plan and every document of its tree, in the tree's order.
	let first = await plan_added( start, 'First' );
	await plan_added( start, 'Under it', { Parent: first.Id } );
	project = await start.Session.Project( start.Id );
	ASSERT.deepEqual( [ ...await project.Folders() ].map( function ( one ) { return one.Name; } ), [ 'Context' ] );
	ASSERT.deepEqual( [ ...await project.Plans() ].map( function ( one ) { return one.Title; } ), [ 'First', 'Under it' ] );
	ASSERT.deepEqual( [ ...await project.Documents() ].map( function ( one ) { return one.Title; } ), [ 'Readme' ] );
	let readme = await project.Readme();
	ASSERT.deepEqual( [ readme.Id, readme.Title, readme.Kind ], [ record.Context, 'Readme', 'document' ] );
	let interaction = await project.Interaction();
	ASSERT.deepEqual( interaction.Switches, { Departures: true, Structure: true, Changes: true } );
	ASSERT.equal( typeof interaction.Text, 'string' );

	// A plan and a document made through its collections go into it.
	let plan = await ( await project.Plans() ).Add( 'Another' );
	let document = await ( await project.Documents() ).Add( 'Notes' );
	ASSERT.deepEqual( [ plan.Kind, plan.Project.Id, document.Kind, document.Project.Id ], [ 'plan', start.Id, 'document', start.Id ] );
	ASSERT.equal( ( await ( await start.Session.Project( start.Id ) ).Plans() ).Item( 'Another' ).Id, plan.Id );
	ASSERT.equal( ( await ( await start.Session.Project( start.Id ) ).Documents() ).Item( 'Notes' ).Id, document.Id );

	// The collection: by id and by name.
	let projects = await start.Session.Projects();
	ASSERT.deepEqual( [ projects.Count, projects.Exists( start.Id ), projects.Exists( record.Name ), projects.Exists( 'Nowhere' ) ], [ 1, true, true, false ] );
	ASSERT.equal( projects.Item( record.Name ).Id, start.Id );
	ASSERT.throws( function () { projects.Item( 'Nowhere' ); }, function ( error ) { return error.Status === 404 && error.Error === 'no such project'; } );

	// The one that is not there, and what the API answers.
	await refuses( start.Session.Project( 'prj-none' ), 404, 'no such project' );
	await refuses( start.Session.Project( '', { Missing: 'a Project is needed' } ), 400, 'a Project is needed' );
	ASSERT.deepEqual( world.Model.Projects.View( start.Project ), record );
	let views = await world.Model.Projects.Views( start.Session, await start.Session.Projects() );
	ASSERT.equal( views.length, 1 );
	ASSERT.deepEqual( views[ 0 ].Context, { Id: record.Context, Empty: true } );
	ASSERT.deepEqual( views[ 0 ].Items.map( function ( item ) { return item.Kind + ' ' + ( item.Name || item.Title ); } ), [ 'folder Context', 'plan First', 'plan Another' ] );
	ASSERT.deepEqual( [ views[ 0 ].Items[ 1 ].State, views[ 0 ].Items[ 1 ].StateLine.length > 0, views[ 0 ].Items[ 1 ].Items[ 0 ].Title, views[ 0 ].Interaction.Changes ], [ 'Draft', true, 'Under it', true ] );
	ASSERT.deepEqual( Object.keys( world.Model.Projects.InteractionView( project ) ), [ 'Project', 'Interaction', 'Text', 'Shape' ] );
} );


TEST( 'a project\'s settings are changed in one write; what changes nothing is written and told to nobody', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let version = start.Project.Version;
	let updated = await start.Project.Update( { Name: '  Renamed  ', States: 'Draft\nPlan\n\nDone', Include: [ 'src', ' test ' ], GitSync: true, Tasks: [ 'a', 'a', 'b' ] } );
	ASSERT.deepEqual( [ updated.Name, updated.Did, updated.Version, start.Project.Name ], [ 'Renamed', [ 'changed' ], version + 1, world.Project.Name ] );
	ASSERT.deepEqual( updated.States, [ 'Draft', 'Plan', 'Done' ] );
	ASSERT.deepEqual( [ updated.Settings( 'Include' ), updated.Settings( 'GitSync' ), updated.Settings( 'Tasks' ) ], [ [ 'src', 'test' ], true, [ 'a', 'b' ] ] );
	let record = await kept( start );
	ASSERT.deepEqual( [ record.Name, record.Include, record.GitSync, record.Tasks ], [ 'Renamed', [ 'src', 'test' ], true, [ 'a', 'b' ] ] );

	// What it has already: written, its version up, and nothing told.
	await world.Model.Events.Settled();
	world.Told.length = 0;
	let same = await updated.Update( { Name: 'Renamed', GitSync: true } );
	ASSERT.deepEqual( [ same.Did, same.Version ], [ [], version + 2 ] );
	// False and null drop the setting from what is kept.
	let dropped = await same.Update( { GitSync: false, Tasks: null } );
	ASSERT.deepEqual( [ dropped.Settings( 'GitSync' ), dropped.Settings( 'Tasks' ), dropped.Did ], [ null, null, [ 'changed' ] ] );
	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told, [ 'Project_Changed' ] );

	// What was handed wrong.
	await refuses( dropped.Update( {} ), 400, 'Name is required' );
	await refuses( dropped.Update( { States: [] } ), 400, 'States must be a list of one or more names' );
	await refuses( dropped.Update( { States: [ 'One', 'One' ] } ), 400, 'States names a state twice' );
	await refuses( dropped.Update( { Llm: 'llm-none' } ), 400, 'Llm names no connection of this server' );
	await refuses( dropped.Update( { Plugins: [ '../up' ] } ), 400, 'Plugins must be a list of plugin names, each a folder of .consensus/plugins and none twice' );
	await plan_added( start, 'In use' );
	await refuses( dropped.Update( { States: [ 'Plan', 'Done' ] } ), 400, 'the state "Draft" is used by the plan "In use"' );
	let stale = await refuses( dropped.Update( { Name: 'Late', Version: version } ), 409, 'the project changed since version ' + version + '; reload and try again' );
	let now = ( await kept( start ) ).Version;
	ASSERT.deepEqual( stale.Extra, { Version: now } );
	ASSERT.deepEqual( [ ( await kept( start ) ).Name, now ], [ 'Renamed', dropped.Version + 1 ], 'only the new plan was written to it' );
	let fresh = await dropped.Update( { Name: 'In time', Version: now } );
	ASSERT.equal( fresh.Name, 'In time' );
} );


TEST( 'a project\'s role folders are set whole, and each account is checked against the registry', async function ( t )
{
	let start = await started( t, { Users: USERS } );
	let world = start.World;
	let roles = { Owners: [ 'usr-owner', 'usr-stranger' ], Members: [], Service: [ 'usr-service' ], Watchers: [ 'usr-watcher', 'usr-member' ] };
	let set = await start.Project.SetRoles( roles );
	ASSERT.deepEqual( [ set.Roles, set.Did ], [ roles, [ 'changed' ] ] );
	ASSERT.deepEqual( ( await kept( start ) ).Roles, roles );
	ASSERT.deepEqual( ( await set.SetRoles( roles ) ).Did, [], 'the roles it has' );

	await refuses( set.SetRoles( { Owners: [ 'usr-nobody' ] } ), 400, 'no account with the id usr-nobody' );
	await refuses( set.SetRoles( { Owners: [ 'usr-first' ] } ), 400, 'the owner needs no role folder' );
	await refuses( set.SetRoles( { Members: [ 'usr-service' ] } ), 400, 'a Service account goes in the Service folder only' );
	await refuses( set.SetRoles( { Service: [ 'usr-member' ] } ), 400, 'the Service folder takes Service accounts only' );
	await refuses( set.SetRoles( { Owners: [ 'usr-owner' ] }, { Version: 1 } ), 409, 'the project changed since version 1; reload and try again' );
	ASSERT.deepEqual( ( await kept( start ) ).Roles, roles );

	// A server that keeps no users sets no roles.
	let bare = await started( t );
	await refuses( bare.Project.SetRoles( roles ), 503, 'this server keeps no users' );
	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told.filter( function ( name ) { return name.startsWith( 'Project_' ); } ), [ 'Project_Changed' ] );
} );


TEST( 'a project\'s switches of interaction are set over those kept, and null puts one back', async function ( t )
{
	let start = await started( t );
	let off = await start.Project.SetInteraction( { Departures: false } );
	ASSERT.deepEqual( [ ( await off.Interaction() ).Switches, off.Did ], [ { Departures: false, Structure: true, Changes: true }, [ 'changed' ] ] );
	ASSERT.deepEqual( ( await kept( start ) ).Interaction, { Departures: false } );
	ASSERT.deepEqual( start.World.Model.Projects.InteractionView( off ).Interaction, { Departures: false, Structure: true, Changes: true } );
	ASSERT.deepEqual( ( await off.SetInteraction( { Departures: false } ) ).Did, [] );
	let back = await off.SetInteraction( { Departures: null } );
	ASSERT.deepEqual( ( await back.Interaction() ).Switches, { Departures: true, Structure: true, Changes: true } );
	ASSERT.equal( ( await kept( start ) ).Interaction, undefined );

	await refuses( back.SetInteraction( [ true ] ), 400, 'Interaction must be an object of switches' );
	await refuses( back.SetInteraction( null ), 400, 'Interaction must be an object of switches' );
	await refuses( back.SetInteraction( { Nope: true } ), 400, 'Interaction has no switch Nope' );
} );


TEST( 'a project is made, opened, shown and hidden, moved in the order, and deleted when it is empty', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let projects = await start.Session.Projects();
	let second = await projects.Add( '  Second  ', { Path: PATH.join( world.Folder, 'second' ) } );
	ASSERT.match( second.Id, /^prj-/ );
	ASSERT.deepEqual( [ second.Name, second.Did, second.Mounted ], [ 'Second', [ 'created' ], false ] );
	let third = await projects.Add( 'Third', { Path: PATH.join( world.Folder, 'third' ) } );
	ASSERT.deepEqual( await names_of( start ), [ world.Project.Name, 'Second', 'Third' ] );

	// A folder that holds a project already is opened, under its own name.
	let opened = await projects.Add( 'Another name', { Path: PATH.join( world.Folder, 'second' ) } );
	ASSERT.deepEqual( [ opened.Id, opened.Name, opened.Did ], [ second.Id, 'Second', [ 'opened' ] ] );
	await refuses( projects.Add( '   ' ), 400, 'Name is required' );

	// Shown and hidden; as it was changes nothing.
	let shown = await second.SetMounted( true );
	ASSERT.deepEqual( [ shown.Mounted, shown.Did, ( await kept( start, second.Id ) ).Mounted ], [ true, [ 'mounted' ], true ] );
	ASSERT.deepEqual( ( await shown.SetMounted( true ) ).Did, [] );
	ASSERT.deepEqual( ( await shown.SetMounted( false ) ).Did, [ 'unmounted' ] );
	await refuses( shown.SetMounted( 'yes' ), 400, 'Mounted must be true or false' );

	// Its place in the order: before another, given as an object or an id, or last.
	ASSERT.deepEqual( ( await third.MoveBefore( start.Project ) ).Did, [ 'moved' ] );
	ASSERT.deepEqual( await names_of( start ), [ 'Third', world.Project.Name, 'Second' ] );
	await third.MoveBefore( second.Id );
	ASSERT.deepEqual( await names_of( start ), [ world.Project.Name, 'Third', 'Second' ] );
	await start.Project.MoveBefore();
	ASSERT.deepEqual( await names_of( start ), [ 'Third', 'Second', world.Project.Name ] );
	await refuses( third.MoveBefore( 'prj-none' ), 400, 'Before is not a project' );

	// Deleted when empty; never one that holds something, and never the last.
	let held = await plan_added( start, 'Held' );
	await refuses( start.Project.Delete(), 409, 'only an empty project is deleted: move or delete what it holds first' );
	let deleted = await third.Delete();
	ASSERT.deepEqual( [ deleted.Id, deleted.Name, deleted.Did ], [ third.Id, 'Third', [ 'deleted' ] ] );
	await refuses( third.Delete(), 404, 'no such project' );
	await refuses( third.SetMounted( true ), 404, 'no such project' );
	await refuses( third.MoveBefore(), 404, 'no such project' );
	await refuses( third.Update( { Name: 'Gone' } ), 404, 'no such project' );
	await second.Delete();
	ASSERT.deepEqual( await names_of( start ), [ world.Project.Name ] );
	await held.Trash();
	await refuses( ( await start.Session.Project( start.Id ) ).Delete(), 409, 'the last project is never deleted' );

	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told.filter( function ( name ) { return name.startsWith( 'Project_' ); } ), [
		'Project_Created', 'Project_Created', 'Project_Created', 'Project_Mounted', 'Project_Mounted',
		'Project_Moved', 'Project_Moved', 'Project_Moved', 'Project_Deleted', 'Project_Deleted',
	] );
} );


TEST( 'an export is imported: looked at first, as a copy of the project that is here, and into a project', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	await plan_added( start, 'Carried' );
	let exported = await ( await start.Session.Project( start.Id ) ).Export();
	let projects = await start.Session.Projects();

	let looked = await projects.Import( exported, { Preview: true } );
	ASSERT.deepEqual( [ looked.Preview.Project.Id, looked.Preview.Project.Exists, looked.Report, looked.Project ], [ start.Id, true, null, null ] );
	ASSERT.deepEqual( await names_of( start ), [ world.Project.Name ], 'a look writes nothing' );

	// A project that is here needs a Mode; a file that is none is refused, with what is wrong with it.
	let here = await refuses( projects.Import( exported ), 400, 'the file cannot be imported: the project "' + world.Project.Name + '" is already here: choose Mode copy or merge' );
	ASSERT.equal( here.Extra.Problems.length, 1 );
	let broken = await refuses( projects.Import( { Nothing: true } ), 400, 'the file cannot be imported: Format is not "consensus-project": this is not a Consensus project export' );
	ASSERT.ok( broken.Extra.Problems.length >= 1 );

	let copied = await projects.Import( exported, { Mode: 'copy' } );
	ASSERT.deepEqual( [ copied.Preview, copied.Project.Did, copied.Project.Id === start.Id, copied.Report.Project.Id ], [ null, [ 'imported' ], false, copied.Project.Id ] );
	ASSERT.deepEqual( [ ...await copied.Project.Plans() ].map( function ( one ) { return one.Title; } ), [ 'Carried' ] );
	ASSERT.equal( ( await start.Session.Projects() ).Count, 2 );

	// Into a project: the file's project comes in as one folder.
	let into = await projects.Import( exported, { Into: { Project: copied.Project.Id } } );
	ASSERT.equal( into.Project.Id, copied.Project.Id );
	ASSERT.deepEqual( [ ...await into.Project.Plans() ].map( function ( one ) { return one.Title; } ), [ 'Carried', 'Carried' ] );
	ASSERT.deepEqual( [ ...await into.Project.Folders() ].map( function ( one ) { return one.Name; } ), [ 'Context', world.Project.Name ] );

	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told.filter( function ( name ) { return name.startsWith( 'Project_' ); } ), [ 'Project_Imported', 'Project_Imported' ] );
} );


TEST( 'who may, by role, is checked by the member: each act of a project from the one who may and from each who may not', async function ( t )
{
	let start = await started( t, { Users: USERS } );
	let world = start.World;
	await plan_added( start, 'Held' );
	let exported = await ( await start.Session.Project( start.Id ) ).Export();
	let roles = { Owners: [ 'usr-owner' ], Members: [ 'usr-member' ], Service: [ 'usr-service' ], Watchers: [ 'usr-watcher' ] };

	for ( let account of [
		[ world.Member, 'a Member never changes the project settings', 'a Member never assigns roles' ],
		[ world.Service, 'a Service account never changes the project settings', 'a Service account never assigns roles' ],
		[ world.Watcher, 'a Watcher reads only', 'a Watcher reads only' ],
	] )
	{
		let session = world.Model.As( account[ 0 ] );
		let project = await session.Project( start.Id );
		let projects = await session.Projects();
		ASSERT.deepEqual( [ project.Name, projects.Count, ( await project.Plans() ).Count, ( await project.Readme() ).Title ], [ world.Project.Name, 1, 1, 'Readme' ], account[ 0 ].Name + ' reads the project' );
		ASSERT.deepEqual( ( await project.Interaction() ).Switches.Changes, true );
		await refuses( project.Update( { Name: 'Mine' } ), 403, account[ 1 ] );
		await refuses( project.SetInteraction( { Changes: false } ), 403, account[ 1 ] );
		await refuses( project.SetRoles( roles ), 403, account[ 2 ] );
		await refuses( project.SetMounted( false ), 403, ADMIN );
		await refuses( project.MoveBefore(), 403, ADMIN );
		await refuses( project.Delete(), 403, ADMIN );
		await refuses( projects.Add( 'Mine' ), 403, ADMIN );
		await refuses( projects.Import( exported, { Mode: 'copy' } ), 403, ADMIN );
		await refuses( project.Export(), 403, 'only the owner or the llm exports a project' );
		// Found for an act, it is refused before anything of the project is handed over.
		await refuses( session.Project( start.Id, { For: 'settings' } ), 403, account[ 1 ] );
		await refuses( session.Project( start.Id, { For: 'roles' } ), 403, account[ 2 ] );
		await refuses( session.Project( start.Id, { For: 'admin' } ), 403, ADMIN );
	}

	// One with no role in it sees no project, and is handed none.
	let stranger = world.Model.As( world.Stranger );
	ASSERT.equal( ( await stranger.Projects() ).Count, 0 );
	await refuses( stranger.Project( start.Id ), 403, 'no role in this project' );
	await refuses( stranger.Project( start.Id, { For: 'settings' } ), 403, 'no role in this project' );
	await refuses( stranger.Project( 'prj-none' ), 404, 'no such project' );
	await refuses( stranger.Project( '', { Missing: 'a Project is needed' } ), 404, 'a Project is needed' );

	// An Owner of the project changes its settings, its switches and its roles, and nothing of the Server's.
	let owner = world.Model.As( world.ProjectOwner );
	let owned = await owner.Project( start.Id, { For: 'settings' } );
	owned = await owned.Update( { Name: 'Owned' } );
	owned = await owned.SetInteraction( { Changes: false } );
	owned = await owned.SetRoles( roles );
	ASSERT.deepEqual( [ owned.Name, ( await owned.Interaction() ).Switches.Changes ], [ 'Owned', false ] );
	await refuses( owned.SetMounted( false ), 403, ADMIN );
	await refuses( owned.Delete(), 403, ADMIN );

	// One who manages the Server and holds no role: the Server's part, the settings and the roles; nothing is read
	// of what the project holds, and the owner alone brings a file in.
	let manager = world.Model.As( manager_of( world ) );
	ASSERT.equal( ( await manager.Projects() ).Count, 1 );
	await refuses( manager.Project( start.Id ), 403, 'no role in this project' );
	let managed = await manager.Project( start.Id, { For: 'settings' } );
	managed = await managed.Update( { Name: 'Managed' } );
	managed = await managed.SetRoles( roles );
	ASSERT.equal( ( await managed.Folders() ).Count, 1 );
	await refuses( managed.Plans(), 403, 'no role in this project' );
	await refuses( managed.Documents(), 403, 'no role in this project' );
	await refuses( managed.Readme(), 403, 'no role in this project' );
	await refuses( managed.Interaction(), 403, 'no role in this project' );
	await refuses( ( await managed.Folders() ).Item( 'Context' ).Items(), 403, 'no role in this project' );
	await refuses( ( await managed.Folders() ).Item( 'Context' ).Plans(), 403, 'no role in this project' );
	await refuses( managed.Export(), 403, 'no role in this project' );
	let added = await ( await manager.Projects() ).Add( 'Added', { Path: PATH.join( world.Folder, 'added' ) } );
	await added.SetMounted( true );
	await added.MoveBefore( managed );
	await refuses( ( await manager.Projects() ).Import( exported, { Mode: 'copy' } ), 403, 'only the owner or the llm imports a project' );
	await added.Delete();
	ASSERT.deepEqual( await names_of( start ), [ 'Managed' ] );

	// A project that is not shown is there for those who manage alone.
	await ( await manager.Project( start.Id, { For: 'admin' } ) ).SetMounted( false );
	await refuses( world.Model.As( world.ProjectOwner ).Project( start.Id ), 404, 'no such project' );
	ASSERT.equal( ( await world.Model.As( world.ProjectOwner ).Projects() ).Count, 0 );
	ASSERT.equal( ( await manager.Project( start.Id, { For: 'roles' } ) ).Name, 'Managed' );
} );


TEST( 'each act of a project asks its before event, which may refuse it, and tells its after event', async function ( t )
{
	let start = await started( t, { Users: USERS } );
	let world = start.World;
	let heard = [];
	let refusing = '';
	world.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name + ' ' + JSON.stringify( handed.Values.slice( 0, -1 ) ) );
		if ( name === refusing )
		{
			return { Sentence: 'Not today.', Plugin: 'house-rules' };
		}
	} );
	world.Model.Events.On( '*', function ( handed, name )
	{
		heard.push( name + ' ' + ( handed.Project ? handed.Project.Id : null ) + ' ' + JSON.stringify( handed.With ) );
	} );
	async function listened( act )
	{
		heard.length = 0;
		let answer = await act();
		await world.Model.Events.Settled();
		return answer;
	}
	let handed = { Id: start.Id, Name: world.Project.Name };
	let project = await listened( function () { return start.Project.Update( { Include: [ 'src' ], GitSync: true } ); } );
	ASSERT.deepEqual( heard, [ 'Project_BeforeChange ' + JSON.stringify( [ handed, 'Include, GitSync' ] ), 'Project_Changed ' + start.Id + ' null' ] );
	await listened( function () { return project.Update( { Include: [ 'src' ] } ); } );
	ASSERT.deepEqual( heard, [], 'what it has already' );
	// The list of plugins is changed without asking: no script keeps itself switched on.
	await listened( function () { return project.Update( { Plugins: [ 'house-rules' ], Name: 'Other' } ); } );
	ASSERT.deepEqual( heard, [ 'Project_Changed ' + start.Id + ' null' ] );
	handed.Name = 'Other';
	await listened( function () { return project.SetInteraction( { Structure: false } ); } );
	ASSERT.deepEqual( heard, [ 'Project_BeforeChange ' + JSON.stringify( [ handed, 'Interaction' ] ), 'Project_Changed ' + start.Id + ' null' ] );
	await listened( function () { return project.SetRoles( { Owners: [ 'usr-stranger' ] } ); } );
	ASSERT.deepEqual( heard, [ 'Project_BeforeChange ' + JSON.stringify( [ handed, 'Roles' ] ), 'Project_Changed ' + start.Id + ' null' ] );

	// What belongs to no project is told with none.
	let path = PATH.join( world.Folder, 'second' );
	let projects = await start.Session.Projects();
	let second = await listened( function () { return projects.Add( 'Second', { Path: path } ); } );
	ASSERT.deepEqual( heard, [ 'Project_BeforeCreate ' + JSON.stringify( [ 'Second', path ] ), 'Project_Created null null' ] );
	await listened( function () { return second.SetMounted( true ); } );
	ASSERT.deepEqual( heard, [ 'Project_Mounted null null' ] );
	await listened( function () { return second.MoveBefore( project ); } );
	ASSERT.deepEqual( heard, [ 'Project_Moved null null' ] );
	await plan_added( start, 'Carried' );
	let exported = await ( await start.Session.Project( start.Id ) ).Export();
	let copied = await listened( function () { return projects.Import( exported, { Mode: 'copy' } ); } );
	ASSERT.equal( heard[ 0 ], 'Project_BeforeImport ' + JSON.stringify( [ 'Other', 'copy' ] ) );
	ASSERT.deepEqual( JSON.parse( heard[ 1 ].slice( 'Project_Imported null '.length ) ).Plans.length, copied.Report.Written.length );
	ASSERT.ok( copied.Report.Written.length >= 1, 'what it wrote went with it' );
	await listened( function () { return projects.Import( exported, { Preview: true } ); } );
	ASSERT.deepEqual( heard, [], 'a look asks nobody' );
	await listened( function () { return refuses( projects.Import( exported ), 400, 'the file cannot be imported: the project "Other" is already here: choose Mode copy or merge' ); } );
	ASSERT.deepEqual( heard, [], 'a file that is refused asks nobody' );

	// A listener that refuses: 409 with its sentence and who refused, and everything stays.
	let before = [ JSON.stringify( await kept( start ) ), await names_of( start ) ];
	project = await start.Session.Project( start.Id );
	for ( let refusal of [
		[ 'Project_BeforeChange', function () { return project.Update( { Name: 'Refused' } ); } ],
		[ 'Project_BeforeChange', function () { return project.SetInteraction( { Changes: false } ); } ],
		[ 'Project_BeforeChange', function () { return project.SetRoles( { Members: [ 'usr-member' ] } ); } ],
		[ 'Project_BeforeCreate', function () { return projects.Add( 'Refused', { Path: PATH.join( world.Folder, 'refused' ) } ); } ],
		[ 'Project_BeforeImport', function () { return projects.Import( exported, { Mode: 'copy' } ); } ],
		[ 'Project_BeforeImport', function () { return projects.Import( exported, { Into: { Project: second.Id } } ); } ],
		[ 'Project_BeforeDelete', function () { return second.Delete(); } ],
	] )
	{
		refusing = refusal[ 0 ];
		let error = await refuses( refusal[ 1 ](), 409, 'Not today.' );
		ASSERT.deepEqual( error.Extra, { Plugin: 'house-rules' }, refusal[ 0 ] );
	}
	refusing = '';
	ASSERT.deepEqual( [ JSON.stringify( await kept( start ) ), await names_of( start ) ], before );
	await listened( function () { return second.Delete(); } );
	ASSERT.deepEqual( heard, [ 'Project_BeforeDelete ' + JSON.stringify( [ { Id: second.Id, Name: 'Second' } ] ), 'Project_Deleted null null' ] );
} );


TEST( 'changes that arrive together on one project are made one after another, and each comes out whole', async function ( t )
{
	let start = await started( t, { Users: USERS } );
	let world = start.World;
	let version = start.Project.Version;

	// Ten changes of different settings at once: every one is written whole, and the version went up ten times.
	// Which of two that arrive together is written first is not promised: each asks who may before it waits its turn.
	let acts = [];
	for ( let index = 0; index < 10; index += 1 )
	{
		if ( index % 3 === 0 )
		{
			acts.push( start.Project.Update( { Include: [ 'folder-' + index ] } ) );
		}
		else if ( index % 3 === 1 )
		{
			acts.push( start.Project.SetInteraction( { Structure: index % 2 === 0 } ) );
		}
		else
		{
			acts.push( start.Project.SetRoles( { Watchers: [ 'usr-watcher' ], Members: ( index % 2 === 0 ) ? [ 'usr-member' ] : [] } ) );
		}
	}
	let answers = await Promise.all( acts );
	ASSERT.deepEqual( answers.map( function ( answer ) { return answer.Version; } ).sort( function ( a, b ) { return a - b; } ), [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 ].map( function ( step ) { return version + step; } ) );
	let record = await kept( start );
	ASSERT.deepEqual( [ record.Version, record.Include.length, record.Roles.Watchers ], [ version + 10, 1, [ 'usr-watcher' ] ] );
	ASSERT.ok( [ 'folder-0', 'folder-3', 'folder-6', 'folder-9' ].includes( record.Include[ 0 ] ) );
	ASSERT.ok( JSON.stringify( record.Interaction ) === '{"Structure":false}' || record.Interaction === undefined );
	ASSERT.ok( [ '[]', '["usr-member"]' ].includes( JSON.stringify( record.Roles.Members ) ) );

	// Two changes made from one version: one is written, the other is refused and changes nothing.
	let pair = await Promise.allSettled( [ start.Project.Update( { Name: 'First', Version: record.Version } ), start.Project.Update( { Name: 'Second', Version: record.Version } ) ] );
	let written = pair.find( function ( one ) { return one.status === 'fulfilled'; } );
	let refused = pair.find( function ( one ) { return one.status === 'rejected'; } );
	ASSERT.ok( written && refused, 'one of each' );
	ASSERT.deepEqual( [ refused.reason.Status, refused.reason.Extra ], [ 409, { Version: record.Version + 1 } ] );
	ASSERT.deepEqual( [ ( await kept( start ) ).Name, ( await kept( start ) ).Version ], [ written.value.Name, record.Version + 1 ] );

	// A project deleted twice at once is deleted once.
	let projects = await start.Session.Projects();
	let spare = await projects.Add( 'Spare', { Path: PATH.join( world.Folder, 'spare' ) } );
	let twice = await Promise.allSettled( [ spare.Delete(), spare.Delete() ] );
	let gone = twice.find( function ( one ) { return one.status === 'rejected'; } );
	ASSERT.deepEqual( twice.map( function ( one ) { return one.status; } ).sort(), [ 'fulfilled', 'rejected' ] );
	ASSERT.deepEqual( [ gone.reason.Status, gone.reason.Error ], [ 404, 'no such project' ] );
	await world.Model.Events.Settled();
	ASSERT.deepEqual( world.Told.filter( function ( name ) { return name === 'Project_Deleted'; } ).length, 1 );
} );
