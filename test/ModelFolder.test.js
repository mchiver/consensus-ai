'use strict';

// The Folder and the tree of the model (plan The Model's Objects, Step 3; src/model/Folder.js, Items.js, Trash.js),
// by themselves: over a store in a temporary folder, with no server and no operation. Every member is called
// through a session, as someone: what it does, the object it answers, and what it leaves kept. Every refusal is
// asked from both sides, with its sentence. Changes that arrive together on one project are made one after another.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const PATH = require( 'path' );
const WORLD = require( './support/Model.js' );

const made = WORLD.Made;
const cleaned = WORLD.Cleaned;
const refuses = WORLD.Refuses;

const KEPT = 'the Context folder and its Readme stay as they are: never renamed, moved, copied or deleted';
const PARENT = 'Parent is not a folder of the project, or a plan (which holds plans only); a document goes in the Context folder, which holds documents only';


// What a test of the tree starts from: the session of the owner, the project as an object, and its id.
async function started( t )
{
	let world = await made();
	cleaned( t, world );
	let session = world.Model.As( world.Owner );
	return { World: world, Session: session, Project: await session.Project( world.Project.Id ), Id: world.Project.Id };
}


async function folder_added( start, name, options, participant )
{
	let session = participant ? start.World.Model.As( participant ) : start.Session;
	let folders = await ( await session.Project( start.Id ) ).Folders();
	return await folders.Add( name, options );
}


async function plan_added( start, title, options )
{
	let plans = await start.Session.Plans();
	return await plans.Add( title, Object.assign( { Project: start.Id }, options || {} ) );
}


// A second project, beside the world's.
async function other_project( start )
{
	let project = await start.World.Store.CreateProject( { Name: 'Other', Path: PATH.join( start.World.Folder, 'other' ) } );
	await start.World.Store.SetMounted( project.Id, true );
	return await start.World.Store.ReadProject( project.Id );
}


// The tree of a project as it is kept, as words: each node its name or title, what it holds in brackets.
async function tree_of( start, project_id, archive )
{
	let project = await start.World.Store.ReadProject( project_id || start.Id );
	async function words( nodes )
	{
		let list = [];
		for ( let node of nodes )
		{
			let name = node.Name;
			if ( node.Kind !== 'folder' )
			{
				let read = await start.World.Store.ReadPlan( node.Id );
				name = read ? read.Plan.Title : '?' + node.Id;
			}
			let inside = ( Array.isArray( node.Items ) && node.Items.length ) ? '[' + await words( node.Items ) + ']' : '';
			list.push( name + inside );
		}
		return list.join( ' ' );
	}
	return await words( archive ? project.Archive : project.Items );
}


//---------------------------------------------------------------------

TEST( 'a folder is made, read, renamed and deleted, and what it holds is reached through it', async function ( t )
{
	let start = await started( t );
	let specs = await folder_added( start, '  Specs  ' );
	ASSERT.match( specs.Id, /^fld-/ );
	ASSERT.deepEqual( [ specs.Kind, specs.Name, specs.Count, specs.Did, specs.Project.Id ], [ 'folder', 'Specs', 0, [ 'created' ], start.Id ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] Specs' );
	ASSERT.deepEqual( start.World.Model.Folders.View( specs ), { Kind: 'folder', Id: specs.Id, Name: 'Specs', Items: [] } );

	// A folder in it, by the collection of the project and by its own.
	let drafts = await folder_added( start, 'Drafts', { Parent: specs.Id } );
	let old = await ( await specs.Folders() ).Add( 'Old' );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] Specs[Drafts Old]' );
	ASSERT.equal( ( await drafts.Parent() ).Id, specs.Id );
	ASSERT.equal( ( await specs.Parent() ).Id, start.Id, 'at the root, its parent is the project' );

	// A plan and a document in it, made through it.
	let folder = ( await ( await start.Session.Project( start.Id ) ).Folders() ).Item( 'Specs' );
	ASSERT.equal( folder.Count, 2 );
	let plan = await ( await folder.Plans() ).Add( 'Inside' );
	let context = ( await ( await start.Session.Project( start.Id ) ).Folders() ).Item( 'Context' );
	let document = await ( await context.Plans() ).Add( 'Notes', { Kind: 'document' } );
	ASSERT.equal( document.Kind, 'document' );
	await refuses( ( await folder.Plans() ).Add( 'Words', { Kind: 'document' } ), 400, PARENT );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] Specs[Drafts Old Inside]' );
	ASSERT.equal( ( await plan.Parent() ).Id, specs.Id );

	// The collections: every folder of the project, a folder's own, what it holds.
	let every = await ( await start.Session.Project( start.Id ) ).Folders();
	ASSERT.deepEqual( [ ...every ].map( function ( one ) { return one.Name; } ), [ 'Context', 'Specs', 'Drafts', 'Old' ] );
	ASSERT.deepEqual( [ every.Count, every.Exists( drafts.Id ), every.Exists( 'Old' ), every.Exists( 'New' ) ], [ 4, true, true, false ] );
	ASSERT.throws( function () { every.Item( 'New' ); }, function ( error ) { return error.Status === 404 && error.Error === 'no such folder'; } );
	folder = every.Item( specs.Id );
	ASSERT.deepEqual( [ ...await folder.Folders() ].map( function ( one ) { return one.Name; } ), [ 'Drafts', 'Old' ] );
	ASSERT.deepEqual( [ ...await folder.Plans() ].map( function ( one ) { return one.Title; } ), [ 'Inside' ] );
	let items = await folder.Items();
	ASSERT.deepEqual( [ ...items ].map( function ( one ) { return one.Kind + ' ' + ( one.Name || one.Title ); } ), [ 'folder Drafts', 'folder Old', 'plan Inside' ] );
	ASSERT.equal( items.Item( 'Inside' ).Id, plan.Id );
	ASSERT.equal( ( await every.Item( 'Context' ).Items() ).Item( 'Notes' ).Id, document.Id );

	// Renamed; the name it has changes nothing.
	let renamed = await drafts.SetName( 'Sketches' );
	ASSERT.deepEqual( [ renamed.Name, renamed.Did, drafts.Name ], [ 'Sketches', [ 'renamed' ], 'Drafts' ] );
	ASSERT.deepEqual( ( await renamed.SetName( 'Sketches' ) ).Did, [] );

	// Deleted when empty.
	let deleted = await old.Delete();
	ASSERT.deepEqual( [ deleted.Name, deleted.Did ], [ 'Old', [ 'deleted' ] ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] Specs[Sketches Inside]' );

	await start.World.Model.Events.Settled();
	ASSERT.deepEqual( start.World.Told.filter( function ( name ) { return name.startsWith( 'Folder_' ); } ), [ 'Folder_Created', 'Folder_Created', 'Folder_Created', 'Folder_Renamed', 'Folder_Deleted' ] );
} );


TEST( 'a folder: what was handed wrong is refused, with its sentence, and nothing is kept', async function ( t )
{
	let start = await started( t );
	let specs = await folder_added( start, 'Specs' );
	let version = ( await start.World.Store.ReadProject( start.Id ) ).Version;
	let context = ( await start.Project.Folders() ).Item( 'Context' );
	await refuses( folder_added( start, '  ' ), 400, 'Name is required' );
	await refuses( folder_added( start, 'In nothing', { Parent: 'fld-no-such' } ), 400, 'Parent is not a folder of the project (the Context folder holds documents only)' );
	await refuses( folder_added( start, 'In the Context', { Parent: context.Id } ), 400, 'Parent is not a folder of the project (the Context folder holds documents only)' );
	let stale = await refuses( folder_added( start, 'Late', { Version: version - 1 } ), 409, 'the project changed since version ' + ( version - 1 ) + '; reload and try again' );
	ASSERT.deepEqual( stale.Extra, { Version: version } );
	await refuses( start.Session.Project( 'prj-no-such' ), 404, 'no such project' );

	await refuses( specs.SetName( '' ), 400, 'Name is required' );
	await refuses( specs.SetName( 'Late', { Version: version - 1 } ), 409, 'the project changed since version ' + ( version - 1 ) + '; reload and try again' );
	await refuses( context.SetName( 'Mine' ), 409, KEPT );
	await refuses( context.Delete(), 409, KEPT );
	await ( await specs.Plans() ).Add( 'Held' );
	await refuses( specs.Delete(), 409, 'only an empty folder is deleted: move or delete what it holds first' );
	let gone = await folder_added( start, 'Gone' );
	await gone.Delete();
	await refuses( gone.SetName( 'Back' ), 404, 'no such folder' );
	await refuses( gone.Delete(), 404, 'no such folder' );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] Specs[Held]' );
} );


TEST( 'an item is moved: into a folder, before another, into a plan as a Subplan, and into another project', async function ( t )
{
	let start = await started( t );
	let a = await folder_added( start, 'A' );
	let b = await folder_added( start, 'B' );
	let one = await plan_added( start, 'One' );
	let two = await plan_added( start, 'Two' );
	let notes = await plan_added( start, 'Notes', { Kind: 'document' } );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A B One Two' );

	// Into a folder, by the folder itself; the answer is the item where it now is.
	let moved = await one.MoveTo( a );
	ASSERT.deepEqual( [ moved.Id, moved.Did, ( await moved.Parent() ).Id ], [ one.Id, [ 'moved' ], a.Id ] );
	// Before another, by ids.
	await two.MoveTo( start.Session.Place( start.Id, a.Id ), one.Id );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A[Two One] B' );
	// A folder into a folder; a plan into a plan, as a Subplan; to the root, by the project.
	let b_moved = await b.MoveTo( a );
	ASSERT.deepEqual( [ b_moved.Kind, b_moved.Did, ( await b_moved.Parent() ).Id ], [ 'folder', [ 'moved' ], a.Id ] );
	await two.MoveTo( await start.Session.Plan( one.Id ) );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A[One[Two] B]' );
	ASSERT.deepEqual( [ ...await ( await start.Session.Plan( one.Id ) ).Subplans() ].map( function ( plan ) { return plan.Title; } ), [ 'Two' ] );
	await ( await start.Session.Item( b.Id ) ).MoveTo( start.Project );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A[One[Two]] B' );
	// Just before the Context folder means just after it: it stays first.
	await ( await start.Session.Item( b.Id ) ).MoveTo( start.Project, ( await start.World.Store.ReadProject( start.Id ) ).ContextFolder );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] B A[One[Two]]' );

	// Into another project: the plan and its Subplan follow, with their folders.
	let other = await other_project( start );
	let away = await ( await start.Session.Plan( one.Id ) ).MoveTo( start.Session.Place( other.Id ) );
	ASSERT.equal( away.Project.Id, other.Id );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] B A' );
	ASSERT.equal( await tree_of( start, other.Id ), 'Context[Readme] One[Two]' );
	ASSERT.equal( ( await start.World.Store.ProjectOf( two.Id ) ).Id, other.Id );
	ASSERT.equal( ( await start.Session.Plan( two.Id ) ).Project.Id, other.Id );

	// Refused, and the tree stays.
	let folder_a = await start.Session.Item( a.Id );
	await refuses( folder_a.MoveTo( start.Project, a.Id ), 400, 'an item cannot go just before itself' );
	await refuses( folder_a.MoveTo(), 400, 'Project is required' );
	await refuses( folder_a.MoveTo( start.Session.Place( 'prj-no-such' ) ), 404, 'no such project' );
	await refuses( folder_a.MoveTo( start.Session.Place( start.Id, 'fld-no-such' ) ), 400, PARENT );
	await refuses( notes.MoveTo( start.Session.Place( start.Id, b.Id ) ), 400, PARENT );
	let inner = await ( await folder_a.Folders() ).Add( 'Inner' );
	await refuses( folder_a.MoveTo( inner ), 400, 'an item cannot go inside itself' );
	let context = ( await start.Project.Folders() ).Item( 'Context' );
	await refuses( context.MoveTo( folder_a ), 409, KEPT );
	await refuses( ( await start.Session.Plan( ( await start.World.Store.ReadProject( start.Id ) ).Context ) ).MoveTo( folder_a ), 409, KEPT );
	await refuses( start.Session.Item( 'pln-no-such' ), 404, 'no such item in any project' );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] B A[Inner]' );
} );


TEST( 'an item is copied whole, with every id new: a plan with its Subplans, a folder with what it holds', async function ( t )
{
	let start = await started( t );
	let a = await folder_added( start, 'A' );
	let one = await plan_added( start, 'One', { Parent: a.Id, Text: 'Kept.\n' } );
	let two = await plan_added( start, 'Two', { Parent: one.Id } );
	await ( await one.Threads() ).Add( null, 'A thread goes with it.' );

	let copy = await ( await start.Session.Plan( one.Id ) ).CopyTo( start.Project );
	ASSERT.notEqual( copy.Id, one.Id );
	ASSERT.deepEqual( [ copy.Title, copy.Text, copy.Did, copy.Contested ], [ 'One (copy)', 'Kept.\n', [ 'copied' ], 1 ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] A[One[Two]] One (copy)[Two (copy)]' );
	let node = start.World.Model.Items.Node( copy );
	ASSERT.deepEqual( [ node.Kind, node.Id, node.Items.length ], [ 'plan', copy.Id, 1 ] );
	ASSERT.notEqual( node.Items[ 0 ].Id, two.Id );

	let other = await other_project( start );
	let folder_copy = await a.CopyTo( start.Session.Place( other.Id ) );
	ASSERT.deepEqual( [ folder_copy.Kind, folder_copy.Name, folder_copy.Did, folder_copy.Project.Id ], [ 'folder', 'A', [ 'copied' ], other.Id ] );
	ASSERT.notEqual( folder_copy.Id, a.Id );
	ASSERT.equal( await tree_of( start, other.Id ), 'Context[Readme] A[One (copy)[Two (copy)]]' );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] A[One[Two]] One (copy)[Two (copy)]', 'what was copied stays' );

	await refuses( a.CopyTo(), 400, 'Project is required' );
	await refuses( a.CopyTo( start.Session.Place( 'prj-no-such' ) ), 404, 'no such project' );
	await refuses( a.CopyTo( start.Session.Place( start.Id, 'fld-no-such' ) ), 400, PARENT );
	await refuses( ( await start.Project.Folders() ).Item( 'Context' ).CopyTo( start.Project ), 409, KEPT );
	await start.World.Model.Events.Settled();
	ASSERT.deepEqual( start.World.Told.filter( function ( name ) { return name.endsWith( '_Copied' ); } ), [ 'Plan_Copied', 'Folder_Copied' ] );
} );


TEST( 'a plan is archived and restored with its Subplans, and goes to the trash with them; the trash is read and emptied', async function ( t )
{
	let start = await started( t );
	let a = await folder_added( start, 'A' );
	let one = await plan_added( start, 'One', { Parent: a.Id } );
	let two = await plan_added( start, 'Two', { Parent: one.Id } );
	let notes = await plan_added( start, 'Notes', { Kind: 'document' } );

	let archived = await one.Archive();
	ASSERT.deepEqual( [ archived.Id, archived.Did ], [ one.Id, [ 'archived' ] ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A' );
	ASSERT.equal( await tree_of( start, start.Id, true ), 'One[Two]' );
	ASSERT.equal( start.World.Model.Items.Node( archived ).Items[ 0 ].Id, two.Id );
	ASSERT.equal( ( await start.Session.Plans() ).Exists( one.Id ), false, 'an archived plan is not among the plans' );
	await refuses( archived.Archive(), 409, 'the item is archived already' );
	await refuses( ( await start.Session.Plan( two.Id ) ).Restore(), 409, 'a Subplan is restored with its plan' );
	await refuses( notes.Archive(), 409, 'only a plan is archived' );
	await refuses( start.World.Model.Items.Archive( start.Session, a.Id ), 409, 'only a plan is archived' );
	await refuses( notes.Restore(), 404, 'the item is not archived' );
	await refuses( start.World.Model.Items.Archive( start.Session, 'pln-no-such' ), 404, 'no such item in any project' );
	await refuses( start.World.Model.Items.Restore( start.Session, 'pln-no-such' ), 404, 'no such item in any project' );
	let readme = await start.Session.Plan( ( await start.World.Store.ReadProject( start.Id ) ).Context );
	await refuses( readme.Archive(), 409, KEPT );

	let restored = await archived.Restore();
	ASSERT.deepEqual( [ restored.Did, ( await restored.Parent() ).Id ], [ [ 'restored' ], start.Id ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A One[Two]' );

	// To the trash, its Subplan with it.
	let trashed = await restored.Trash();
	ASSERT.deepEqual( [ trashed.Id, trashed.Title, trashed.Did, start.World.Model.Items.WentWith( trashed ) ], [ one.Id, 'One', [ 'trashed' ], [ two.Id ] ] );
	ASSERT.equal( await tree_of( start ), 'Context[Readme Notes] A' );
	await refuses( start.Session.Plan( one.Id ), 404, 'no such plan' );
	await refuses( readme.Trash(), 409, KEPT );
	await notes.Trash();

	let trash = await start.Session.Trash();
	ASSERT.deepEqual( [ ...trash ].map( function ( item ) { return item.Title; } ).sort(), [ 'Notes', 'One', 'Two' ] );
	ASSERT.deepEqual( [ trash.Count, trash.Emptied, trash.Exists( one.Id ), trash.Exists( 'Notes' ), trash.Exists( 'Three' ) ], [ 3, 0, true, true, false ] );
	let item = trash.Item( one.Id );
	ASSERT.deepEqual( [ item.Kind, item.Title, item.State, ( await item.Project() ).Id ], [ 'plan', 'One', 'Draft', start.Id ] );
	ASSERT.deepEqual( start.World.Model.Trash.Views( trash ), await start.World.Store.ListTrash() );
	let emptied = await trash.Empty();
	ASSERT.deepEqual( [ emptied.Count, emptied.Emptied ], [ 0, 3 ] );
	ASSERT.deepEqual( await start.World.Store.ListTrash(), [] );
	ASSERT.equal( ( await emptied.Empty() ).Emptied, 0 );

	await start.World.Model.Events.Settled();
	ASSERT.deepEqual( start.World.Told.filter( function ( name ) { return /Archived|Restored|Trashed|Emptied/.test( name ); } ), [ 'Plan_Archived', 'Plan_Restored', 'Plan_Trashed', 'Plan_Trashed', 'Trash_Emptied' ] );
} );


TEST( 'an item and a project are exported as one object, by the owner', async function ( t )
{
	let start = await started( t );
	let a = await folder_added( start, 'A' );
	let one = await plan_added( start, 'One', { Parent: a.Id, Text: 'Kept.\n' } );
	let exported = await a.Export();
	ASSERT.deepEqual( [ exported.Project.Name, exported.Project.Items.length, exported.Project.Items[ 0 ].Id, exported.Plans.length, exported.Plans[ 0 ].Plan.Id ], [ 'A', 1, a.Id, 1, one.Id ] );
	let plan_exported = await one.Export();
	ASSERT.deepEqual( [ plan_exported.Project.Name, plan_exported.Plans[ 0 ].Text ], [ 'One', 'Kept.\n' ] );
	let whole = await start.Project.Export();
	ASSERT.deepEqual( [ whole.Project.Id, whole.Project.Name ], [ start.Id, start.World.Project.Name ] );
	ASSERT.ok( whole.Plans.some( function ( plan ) { return plan.Plan.Id === one.Id; } ) );

	await refuses( ( await start.Project.Folders() ).Item( 'Context' ).Export(), 409, KEPT );
	await ( await start.Session.Plan( one.Id ) ).Archive();
	await refuses( one.Export(), 404, 'no such item in any project' );

	// The owner's alone, whatever the role in the project.
	let as_owner = start.World.Model.As( start.World.ProjectOwner );
	await refuses( ( await as_owner.Item( a.Id ) ).Export(), 403, 'only the owner or the llm exports an item' );
	await refuses( ( await as_owner.Project( start.Id ) ).Export(), 403, 'only the owner or the llm exports a project' );
	await refuses( start.World.Model.As( start.World.Stranger ).Project( start.Id ), 403, 'no role in this project' );
	await refuses( start.World.Model.As( start.World.Stranger ).Item( a.Id ), 403, 'no role in this project' );
} );


TEST( 'who may, by role, is checked by the member: each act of the tree from the one who may and from each who may not', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let a = await folder_added( start, 'A', null, world.ProjectOwner );
	let b = await folder_added( start, 'B' );
	let one = await plan_added( start, 'One' );

	for ( let account of [ [ world.Member, 'a Member never manages the project' ], [ world.Service, 'a Service account never manages the project' ], [ world.Watcher, 'a Watcher reads only' ] ] )
	{
		let session = world.Model.As( account[ 0 ] );
		let folder = await session.Item( a.Id );
		let plan = await session.Plan( one.Id );
		ASSERT.equal( folder.Name, 'A', account[ 0 ].Name + ' reads the folder' );
		ASSERT.equal( ( await ( await session.Project( start.Id ) ).Folders() ).Count, 3 );
		await refuses( folder_added( start, 'Mine', null, account[ 0 ] ), 403, account[ 1 ] );
		await refuses( ( await folder.Folders() ).Add( 'Mine' ), 403, account[ 1 ] );
		await refuses( folder.SetName( 'Mine' ), 403, account[ 1 ] );
		await refuses( folder.Delete(), 403, account[ 1 ] );
		await refuses( folder.MoveTo( session.Place( start.Id, b.Id ) ), 403, account[ 1 ] );
		await refuses( folder.CopyTo( session.Place( start.Id ) ), 403, account[ 1 ] );
		await refuses( plan.MoveTo( folder ), 403, account[ 1 ] );
		await refuses( plan.CopyTo( folder ), 403, account[ 1 ] );
		await refuses( plan.Archive(), 403, account[ 1 ] );
		await refuses( plan.Restore(), 403, account[ 1 ] );
		await refuses( plan.Trash(), 403, account[ 1 ] );
		await refuses( session.Trash(), 403, 'the Administrator\'s and the Managers\'' );
	}
	let stranger = world.Model.As( world.Stranger );
	await refuses( stranger.Item( a.Id ), 403, 'no role in this project' );
	await refuses( stranger.Project( start.Id ), 403, 'no role in this project' );
	await refuses( world.Model.Items.Move( stranger, a.Id, stranger.Place( start.Id ) ), 403, 'no role in this project' );
	await refuses( world.Model.Items.Trash( stranger, one.Id ), 403, 'no role in this project' );
	ASSERT.equal( await tree_of( start ), 'Context[Readme] A B One' );

	// An Owner of the project does every one of them.
	let session = world.Model.As( world.ProjectOwner );
	let plan = await session.Plan( one.Id );
	await plan.MoveTo( await session.Item( a.Id ) );
	await ( await session.Item( b.Id ) ).SetName( 'C' );
	await plan.CopyTo( session.Place( start.Id ) );
	await ( await plan.Archive() ).Restore();
	await ( await session.Plan( one.Id ) ).Trash();
	await ( await session.Item( b.Id ) ).Delete();
	ASSERT.equal( await tree_of( start ), 'Context[Readme] A One (copy)' );

	// The trash: read by a Manager, emptied by the owner alone.
	let manager = Object.assign( {}, world.Member, { Manager: true } );
	let trash = await world.Model.As( manager ).Trash();
	ASSERT.equal( trash.Count, 1 );
	await refuses( trash.Empty(), 403, 'only the owner empties the trash' );
	ASSERT.equal( ( await ( await start.Session.Trash() ).Empty() ).Emptied, 1 );
} );


TEST( 'each act of the tree asks its before event, which may refuse it, and tells its after event with what else changed', async function ( t )
{
	let start = await started( t );
	let world = start.World;
	let heard = [];
	let refusing = '';
	world.Model.Events.Before( '*', function ( handed, name )
	{
		heard.push( name );
		if ( name === refusing )
		{
			return { Sentence: 'Not today.', Plugin: 'house-rules' };
		}
	} );
	world.Model.Events.On( '*', function ( handed, name )
	{
		heard.push( name + ' ' + JSON.stringify( handed.With ) );
	} );
	async function listened( act )
	{
		heard.length = 0;
		let answer = await act();
		await world.Model.Events.Settled();
		return answer;
	}
	let other = await other_project( start );
	let a = await listened( function () { return folder_added( start, 'A' ); } );
	ASSERT.deepEqual( heard, [ 'Folder_BeforeCreate', 'Folder_Created null' ] );
	a = await listened( function () { return a.SetName( 'B' ); } );
	ASSERT.deepEqual( heard, [ 'Folder_BeforeRename', 'Folder_Renamed null' ] );
	await listened( function () { return a.SetName( 'B' ); } );
	ASSERT.deepEqual( heard, [], 'the name it has' );
	let one = await plan_added( start, 'One' );
	let two = await plan_added( start, 'Two', { Parent: one.Id } );
	await listened( function () { return one.MoveTo( a ); } );
	ASSERT.deepEqual( heard, [ 'Plan_BeforeMove', 'Plan_Moved {"Projects":[]}' ] );
	await listened( function () { return a.MoveTo( start.Session.Place( other.Id ) ); } );
	ASSERT.deepEqual( heard, [ 'Folder_BeforeMove', 'Folder_Moved {"Projects":["' + start.Id + '"]}' ] );
	let copy = await listened( function () { return one.CopyTo( start.Session.Place( start.Id ) ); } );
	ASSERT.equal( heard[ 0 ], 'Plan_BeforeCopy' );
	ASSERT.deepEqual( JSON.parse( heard[ 1 ].slice( 'Plan_Copied '.length ) ).Plans.length, 2 );
	await listened( function () { return copy.Archive(); } );
	ASSERT.equal( heard[ 0 ], 'Plan_BeforeArchive' );
	ASSERT.equal( JSON.parse( heard[ 1 ].slice( 'Plan_Archived '.length ) ).Plans[ 0 ], copy.Id );
	await listened( function () { return copy.Restore(); } );
	ASSERT.equal( heard[ 0 ], 'Plan_BeforeRestore' );
	await listened( function () { return copy.Trash(); } );
	ASSERT.equal( heard[ 0 ], 'Plan_BeforeTrash' );
	ASSERT.equal( JSON.parse( heard[ 1 ].slice( 'Plan_Trashed '.length ) ).Plans.length, 2 );

	// A listener that refuses: 409 with its sentence and who refused, and the trees stay.
	let before = [ await tree_of( start ), await tree_of( start, other.Id ) ];
	let folder = await start.Session.Item( a.Id );
	let plan = await start.Session.Plan( one.Id );
	for ( let refusal of [
		[ 'Folder_BeforeCreate', function () { return folder_added( start, 'Refused' ); } ],
		[ 'Folder_BeforeRename', function () { return folder.SetName( 'Refused' ); } ],
		[ 'Folder_BeforeMove', function () { return folder.MoveTo( start.Project ); } ],
		[ 'Folder_BeforeCopy', function () { return folder.CopyTo( start.Project ); } ],
		[ 'Plan_BeforeMove', function () { return plan.MoveTo( start.Project ); } ],
		[ 'Plan_BeforeCopy', function () { return plan.CopyTo( start.Project ); } ],
		[ 'Plan_BeforeArchive', function () { return plan.Archive(); } ],
		[ 'Plan_BeforeTrash', function () { return plan.Trash(); } ],
		[ 'Trash_BeforeEmpty', async function () { return ( await start.Session.Trash() ).Empty(); } ],
	] )
	{
		refusing = refusal[ 0 ];
		let error = await refuses( refusal[ 1 ](), 409, 'Not today.' );
		ASSERT.deepEqual( error.Extra, { Plugin: 'house-rules' }, refusal[ 0 ] );
	}
	let empty = await ( await start.Session.Project( start.Id ) ).Folders();
	let spare = await empty.Add( 'Spare' );
	refusing = 'Folder_BeforeDelete';
	await refuses( spare.Delete(), 409, 'Not today.' );
	refusing = '';
	await spare.Delete();
	ASSERT.deepEqual( [ await tree_of( start ), await tree_of( start, other.Id ) ], before );
	ASSERT.equal( ( await start.Session.Trash() ).Count, 2, 'the trash was not emptied' );
	ASSERT.equal( two.Title, 'Two' );
} );


TEST( 'changes that arrive together on one project are made one after another, and each comes out whole', async function ( t )
{
	let start = await started( t );
	// Ten folders at once: every one is kept, once.
	let acts = [];
	for ( let index = 0; index < 10; index++ )
	{
		acts.push( folder_added( start, 'Folder ' + index ) );
	}
	let folders = await Promise.all( acts );
	let kept = await start.World.Store.ReadProject( start.Id );
	ASSERT.deepEqual( kept.Items.slice( 1 ).map( function ( node ) { return node.Name; } ).sort(), folders.map( function ( folder ) { return folder.Name; } ).sort() );
	ASSERT.equal( new Set( kept.Items.map( function ( node ) { return node.Id; } ) ).size, 11 );

	// Two renames made from the same version: one is written, the other is told the project changed.
	let results = await Promise.allSettled( [ folders[ 0 ].SetName( 'First', { Version: kept.Version } ), folders[ 1 ].SetName( 'Second', { Version: kept.Version } ) ] );
	ASSERT.deepEqual( results.map( function ( result ) { return result.status; } ).sort(), [ 'fulfilled', 'rejected' ] );
	let refused = results.find( function ( result ) { return result.status === 'rejected'; } ).reason;
	ASSERT.deepEqual( [ refused.Status, refused.Extra ], [ 409, { Version: kept.Version + 1 } ] );

	// Plans moved into one folder, and a folder deleted, all at once: the tree holds each item once.
	let plans = [];
	for ( let index = 0; index < 5; index++ )
	{
		plans.push( await plan_added( start, 'Plan ' + index ) );
	}
	let target = folders[ 2 ];
	await Promise.all( plans.map( function ( plan ) { return plan.MoveTo( target ); } ).concat( [ folders[ 9 ].Delete() ] ) );
	kept = await start.World.Store.ReadProject( start.Id );
	let held = kept.Items.find( function ( node ) { return node.Id === target.Id; } );
	ASSERT.deepEqual( held.Items.map( function ( node ) { return node.Id; } ).sort(), plans.map( function ( plan ) { return plan.Id; } ).sort() );
	ASSERT.equal( kept.Items.some( function ( node ) { return node.Id === folders[ 9 ].Id; } ), false );
	ASSERT.equal( kept.Items.length, 10 );

	// The same plan sent to the trash twice at once: once it goes, once it is not there.
	let twice = await Promise.allSettled( [ plans[ 0 ].Trash(), plans[ 0 ].Trash() ] );
	ASSERT.deepEqual( twice.map( function ( result ) { return result.status; } ).sort(), [ 'fulfilled', 'rejected' ] );
	ASSERT.equal( ( await start.Session.Trash() ).Count, 1 );
} );
