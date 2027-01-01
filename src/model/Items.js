'use strict';

// Items - what a folder, a plan and a document do in their project's tree (plan The Model's Objects, Step 3): found
// by an id, moved, copied, exported, and a plan archived, restored and sent to the trash. The Folder (Folder.js)
// and the Plan (Plan.js) have these as their members; the operations move_item, copy_item, archive_item,
// restore_item, delete_plan and export_item are faces over them.
//
//   Items( Core ) -> { Find, Object, ParentOf, Under, Place, Move, Copy, Export, Archive, Restore, Trash, Node,
//                      WentWith }
//     Find( Session, Id )              async: the Folder or the Plan with that id, in whichever project holds it
//     Object( Session, Project, Id, Did? )   async: the same, in a project as the store read it
//     ParentOf( Session, Project, Id ) async: what the item sits in: a Folder, a Plan, or the Project at its root
//     Under( Session, Project, Id, Kinds? )   async: what the item holds itself, as objects, a list
//     Place( Project, Parent )         a place by its ids, not looked at until an act uses it: the root of the
//                                      project, or the folder or plan Parent in it
//     Move( Session, Id, Place, Before? )   async: the item into a place, at the end or just before a child of it;
//                                      answers the item where it now is
//     Copy( Session, Id, Place )       async: a copy, whole and with every id new; answers the copy
//     Export( Session, Id )            async: the item and everything under it as one object of the export format
//     Archive( Session, Id ), Restore( Session, Id )   async: a plan, with its Subplans, out of the tree and back
//     Trash( Session, Id )             async: a plan or document, with its Subplans, to the trash
//     Node( Object )                   the item's node in its project's tree, as the API answers it
//     WentWith( Object )               the ids of the Subplans that went to the trash with a plan
//
// A place is a Project, a Folder or a Plan of the model, or what Place answers. Who may, by role, is asked of the
// session at the start of each act, in the project the item is in. An event is of the item named: what it holds
// goes with it and raises none of its own. What else changed with it (its Subplans, the project it left) is
// handed beside the event's values, for a listener that shows what changed.

const TREE = require( '../Tree.js' );
const IDS = require( '../Ids.js' );
const PORT = require( '../ProjectPort.js' );
const REFUSAL = require( './Refusal.js' );

const PLACES = new WeakMap();	// a place made by Place -> { Project, Parent }
const WENT = new WeakMap();		// a Plan object answered by Trash -> the ids of the Subplans that went with it

const refuse = REFUSAL.Refuse;


function Items( Core )
{
	let store = Core.Store;


	//-----------------------------------------------------------------
	// Finding

	async function Find( Session, Id )
	{
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let project = await store.ProjectOf( id );
		await Session.May( 'read', project );
		if ( !project )
		{
			refuse( 404, 'no such item in any project' );
		}
		return await Object_( Session, project, id );
	}


	// The Folder or the Plan with the id, in a project as the store read it: in its tree, or in its archive.
	async function Object_( Session, Project, Id, Did )
	{
		let found = Project ? ( TREE.Find( Project.Items, Id ) || TREE.Find( Project.Archive || [], Id ) ) : null;
		if ( found && found.Node.Kind === 'folder' )
		{
			return Core.Folders.Make( Session, Project, found.Node, Did );
		}
		let read = await store.ReadPlan( Id );
		if ( !read )
		{
			refuse( 404, 'no such item in the project' );
		}
		return Core.Plans.Make( Session, read.Plan, read.Threads, read.Text, Project, Did );
	}


	// The id of the folder or plan an item sits in, in a tree; null at the root, undefined when it is not there.
	function parent_id( items, id, holder )
	{
		for ( let node of items )
		{
			if ( node.Id === id )
			{
				return holder || null;
			}
			if ( Array.isArray( node.Items ) )
			{
				let found = parent_id( node.Items, id, node.Id );
				if ( found !== undefined )
				{
					return found;
				}
			}
		}
		return undefined;
	}


	async function ParentOf( Session, Project, Id )
	{
		if ( !Project )
		{
			return null;
		}
		let parent = parent_id( Project.Items, Id );
		if ( !parent )
		{
			return Core.Projects.Make( Session, Project );
		}
		await Session.May( 'read', Project );
		return await Object_( Session, Project, parent );
	}


	// What an item holds itself, as objects; Kinds keeps the nodes of those kinds. Read by who may read the project:
	// a Project is handed to one who manages the Server too (Project.js), and what it holds is not theirs by that.
	async function Under( Session, Project, Id, Kinds )
	{
		if ( Project )
		{
			await Session.May( 'read', Project );
		}
		let found = Project ? ( TREE.Find( Project.Items, Id ) || TREE.Find( Project.Archive || [], Id ) ) : null;
		let nodes = ( found && Array.isArray( found.Node.Items ) ) ? found.Node.Items : [];
		let objects = [];
		for ( let node of nodes )
		{
			if ( !Kinds || Kinds.includes( node.Kind ) )
			{
				objects.push( await Object_( Session, Project, node.Id ) );
			}
		}
		return objects;
	}


	// The ids of the plans a node holds: itself when it is one, and everything under it.
	function plan_ids_of( node )
	{
		let ids = ( node.Kind === 'folder' ) ? [] : [ node.Id ];
		return ids.concat( TREE.ItemIds( node.Items || [] ) );
	}


	function Node( Item )
	{
		let project = Core.Folders.IsFolder( Item ) ? Core.Folders.Held( Item ).Project : Core.Plans.Held( Item ).Project;
		let found = project ? ( TREE.Find( project.Items, Item.Id ) || TREE.Find( project.Archive || [], Item.Id ) ) : null;
		return found ? found.Node : null;
	}


	function WentWith( Plan )
	{
		return ( WENT.get( Plan ) || [] ).slice();
	}


	//-----------------------------------------------------------------
	// Places

	function Place( Project, Parent )
	{
		let place = Object.freeze( { Project: Project, Parent: ( Parent === undefined ) ? null : Parent } );
		PLACES.set( place, { Project: Project, Parent: ( Parent === undefined ) ? null : Parent } );
		return place;
	}


	// Where an item goes: { Project, Parent (a folder's or a plan's id, or null for the root), Before (the id of the
	// child it goes just before, or null for the end) }.
	function where_of( Place, Before )
	{
		let before = ( typeof Before === 'string' && Before ) ? Before : null;
		if ( Place && PLACES.has( Place ) )
		{
			let place = PLACES.get( Place );
			return { Project: place.Project, Parent: place.Parent, Before: before };
		}
		if ( Place && Core.Projects.IsProject( Place ) )
		{
			return { Project: Place.Id, Parent: null, Before: before };
		}
		if ( Place && Core.Folders.IsFolder( Place ) )
		{
			return { Project: Core.Folders.Held( Place ).Project.Id, Parent: Place.Id, Before: before };
		}
		if ( Place && Core.Plans.IsPlan( Place ) )
		{
			let project = Core.Plans.Held( Place ).Project;
			return { Project: project ? project.Id : undefined, Parent: Place.Id, Before: before };
		}
		return { Project: undefined, Parent: null, Before: before };
	}


	// The target is a project, and Parent (when given) one of its folders, or one of its plans for a plan.
	async function check_target( where, kind )
	{
		if ( typeof where.Project !== 'string' || !where.Project )
		{
			refuse( 400, 'Project is required' );
		}
		let project = await store.ReadProject( where.Project );
		if ( !project )
		{
			refuse( 404, 'no such project' );
		}
		if ( !TREE.CanHold( project.Items, where.Parent, kind, project.ContextFolder ) )
		{
			refuse( 400, Core.PARENT_REFUSED );
		}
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


	//-----------------------------------------------------------------
	// Move: into a folder or a project's root (a plan into a plan, as a Subplan), at the end or just before a child
	// of it; within a project or into another. The Context folder and the Readme stay where they are.

	async function Move( Session, Id, Place, Before )
	{
		let participant = Session.Participant;
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let source = await store.ProjectOf( id );
		await Session.May( 'manage', source );
		let where = where_of( Place, Before );
		if ( where.Before === id )
		{
			refuse( 400, 'an item cannot go just before itself' );
		}
		if ( !source )
		{
			refuse( 404, 'no such item in any project' );
		}
		if ( Core.IsContextItem( source, id ) )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		let at = TREE.Find( source.Items, id );
		let kind = at ? at.Node.Kind : null;
		await check_target( where, kind );
		// The events of what moves: a plan's or a document's are the plan's, a folder's the folder's.
		let by = Core.By( participant );
		let moving = null;
		let read = ( kind === 'plan' || kind === 'document' ) ? await store.ReadPlan( id ) : null;
		if ( read || kind === 'folder' )
		{
			let target = ( source.Id === where.Project ) ? source : await store.ReadProject( where.Project );
			let parent = parent_id( source.Items, id );
			let item = read ? Core.HandedPlan( read.Plan, read.Threads, source ) : Core.HandedFolder( at.Node, source );
			moving = { Object: read ? 'Plan' : 'Folder', Item: item, Place: await Core.PlaceAt( target, where.Parent ), From: await Core.PlaceAt( source, parent || null ), Target: target };
		}
		let written = null;
		if ( source.Id === where.Project )
		{
			written = await Core.ChangedProject( source.Id, null, async function ( project )
			{
				let found = TREE.Find( project.Items, id );
				if ( !found )
				{
					refuse( 404, 'no such item in the project' );
				}
				if ( where.Parent !== null && TREE.Contains( found.Node, where.Parent ) )
				{
					refuse( 400, 'an item cannot go inside itself' );
				}
				if ( !TREE.CanHold( project.Items, where.Parent, found.Node.Kind, project.ContextFolder ) )
				{
					refuse( 400, Core.PARENT_REFUSED );
				}
				if ( moving )
				{
					await Core.Ask( moving.Object + '_BeforeMove', source, [ moving.Item, moving.Place, by ], participant );
				}
				TREE.Remove( project.Items, id );
				TREE.Insert( project.Items, where.Parent, found.Node, root_before( project, where.Parent, where.Before ), project.ContextFolder );
			} );
		}
		else
		{
			// Out of one project, into the other; if the second step is refused, the item goes back to its first
			// project's root.
			let node = null;
			await Core.ChangedProject( source.Id, null, async function ( project )
			{
				if ( !TREE.Find( project.Items, id ) )
				{
					refuse( 404, 'no such item in the project' );
				}
				if ( moving )
				{
					await Core.Ask( moving.Object + '_BeforeMove', source, [ moving.Item, moving.Place, by ], participant );
				}
				node = TREE.Remove( project.Items, id );
			} );
			try
			{
				written = await Core.ChangedProject( where.Project, null, function ( project )
				{
					if ( !TREE.Insert( project.Items, where.Parent, node, root_before( project, where.Parent, where.Before ), project.ContextFolder ) )
					{
						refuse( 400, Core.PARENT_REFUSED );
					}
				} );
			}
			catch ( error )
			{
				await Core.ChangedProject( source.Id, null, function ( project )
				{
					TREE.Insert( project.Items, ( node.Kind === 'document' ) ? project.ContextFolder : null, node, undefined, project.ContextFolder );
				} );
				throw error;
			}
			// The items' folders follow into the other project's .consensus (plan Run Shapes, Step 2).
			for ( let moved of plan_ids_of( node ) )
			{
				await store.Queue( moved, function () { return store.MovePlan( moved, where.Project ); } );
			}
		}
		if ( moving )
		{
			// The item as it is after: in the project it went into.
			let item = Object.assign( {}, moving.Item, { Project: Core.HandedProject( moving.Target ) } );
			let left = ( source.Id !== where.Project ) ? [ source.Id ] : [];
			Core.Tell( [ [ moving.Object + '_Moved', moving.Target, [ item, moving.From, by ], { Projects: left } ] ], participant );
		}
		return await Object_( Session, written, id, [ 'moved' ] );
	}


	//-----------------------------------------------------------------
	// Copy: a copy of a plan or document is whole (text, threads, revisions) under a new id; a folder's copy holds a
	// copy of everything in it, and a plan's copy a copy of its Subplans, with new ids throughout. The Context
	// folder and the Readme are not copied.

	async function Copy( Session, Id, Place )
	{
		let participant = Session.Participant;
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let source = await store.ProjectOf( id );
		await Session.May( 'manage', source );
		let where = where_of( Place, null );
		let found = source ? TREE.Find( source.Items, id ) : null;
		if ( !found )
		{
			refuse( 404, 'no such item in any project' );
		}
		if ( Core.IsContextItem( source, id ) )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		await check_target( where, found.Node.Kind );
		let by = Core.By( participant );
		let read = ( found.Node.Kind === 'plan' || found.Node.Kind === 'document' ) ? await store.ReadPlan( id ) : null;
		let is_folder = ( found.Node.Kind === 'folder' );
		let target = await store.ReadProject( where.Project );
		let original = read ? Core.HandedPlan( read.Plan, read.Threads, source ) : null;
		if ( read )
		{
			await Core.Ask( 'Plan_BeforeCopy', source, [ original, await Core.PlaceAt( target, where.Parent ), by ], participant );
		}
		if ( is_folder )
		{
			original = Core.HandedFolder( found.Node, source );
			await Core.Ask( 'Folder_BeforeCopy', source, [ original, await Core.PlaceAt( target, where.Parent ), by ], participant );
		}
		let made = [];
		let copy = await copy_node( found.Node, where.Project, made );
		let written = await Core.ChangedProject( where.Project, null, function ( project )
		{
			if ( !TREE.Insert( project.Items, where.Parent, copy, undefined, project.ContextFolder ) )
			{
				refuse( 400, Core.PARENT_REFUSED );
			}
		} );
		let copied = read ? await store.ReadPlan( copy.Id ) : null;
		if ( copied )
		{
			Core.Tell( [ [ 'Plan_Copied', target, [ original, Core.HandedPlan( copied.Plan, copied.Threads, target ), by ], { Plans: made } ] ], participant );
		}
		if ( is_folder )
		{
			Core.Tell( [ [ 'Folder_Copied', target, [ original, Core.HandedFolder( copy, target ), by ], { Plans: made } ] ], participant );
		}
		return await Object_( Session, written, copy.Id, [ 'copied' ] );
	}


	// The copy of one node and everything under it, into the project; Made gathers the ids of the plans made.
	async function copy_node( node, project_id, made )
	{
		if ( node.Kind === 'folder' )
		{
			let folder = { Kind: 'folder', Id: IDS.New( IDS.FOLDER ), Name: node.Name, Items: [] };
			for ( let child of node.Items )
			{
				folder.Items.push( await copy_node( child, project_id, made ) );
			}
			return folder;
		}
		if ( node.Kind === 'plan' || node.Kind === 'document' )
		{
			let plan = await store.Queue( node.Id, function () { return store.CopyPlan( node.Id, project_id ); } );
			if ( !plan )
			{
				refuse( 404, 'no such plan: ' + node.Id );
			}
			made.push( plan.Id );
			let copied = { Kind: node.Kind, Id: plan.Id };
			if ( Array.isArray( node.Items ) && node.Items.length )
			{
				copied.Items = [];
				for ( let child of node.Items )
				{
					copied.Items.push( await copy_node( child, project_id, made ) );
				}
			}
			return copied;
		}
		refuse( 409, 'a ' + node.Kind + ' item cannot be copied' );
	}


	//-----------------------------------------------------------------
	// Export: a folder, a plan or a document as one object of the export format (ProjectPort.js), with everything
	// under it; the Readme and the Context folder are not exported on their own. The owner's.

	async function Export( Session, Id )
	{
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		await Session.May( 'read', await store.ProjectOf( id ) );
		if ( Session.Participant.Role !== 'owner' )
		{
			refuse( 403, 'only the owner or the llm exports an item' );
		}
		let exported = await PORT.ExportItem( store, id );
		if ( !exported )
		{
			refuse( 404, 'no such item in any project' );
		}
		if ( exported.Context )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		return exported;
	}


	//-----------------------------------------------------------------
	// Archive (plan Run Shapes, Step 2): a plan, with its Subplans, leaves the tree for the project's Archive, where
	// it is read and never written, until Restore puts it back at the root.

	async function Archive( Session, Id )
	{
		let participant = Session.Participant;
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let holder = await store.ProjectOf( id );
		await Session.May( 'manage', holder );
		if ( !holder )
		{
			refuse( 404, 'no such item in any project' );
		}
		if ( Core.IsContextItem( holder, id ) )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		let node = null;
		let by = Core.By( participant );
		let read = null;
		let written = await Core.ChangedProject( holder.Id, null, async function ( project )
		{
			let found = TREE.Find( project.Items, id );
			if ( !found )
			{
				if ( TREE.Find( project.Archive, id ) )
				{
					refuse( 409, 'the item is archived already' );
				}
				refuse( 404, 'no such item in the project' );
			}
			if ( found.Node.Kind !== 'plan' )
			{
				refuse( 409, 'only a plan is archived' );
			}
			read = await store.ReadPlan( id );
			if ( read )
			{
				await Core.Ask( 'Plan_BeforeArchive', holder, [ Core.HandedPlan( read.Plan, read.Threads, holder ), by ], participant );
			}
			node = TREE.Remove( project.Items, id );
			project.Archive.push( node );
		} );
		let went = plan_ids_of( node );
		for ( let archived of went )
		{
			await store.Queue( archived, function () { return store.ArchivePlan( archived ); } );
		}
		if ( read )
		{
			Core.Tell( [ [ 'Plan_Archived', holder, [ Core.HandedPlan( read.Plan, read.Threads, holder ), by ], { Plans: went } ] ], participant );
		}
		return await Object_( Session, written, id, [ 'archived' ] );
	}


	async function Restore( Session, Id )
	{
		let participant = Session.Participant;
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let holder = await store.ProjectOf( id );
		await Session.May( 'manage', holder );
		if ( !holder )
		{
			refuse( 404, 'no such item in any project' );
		}
		let node = null;
		let by = Core.By( participant );
		let read = null;
		let written = await Core.ChangedProject( holder.Id, null, async function ( project )
		{
			let index = project.Archive.findIndex( function ( candidate ) { return candidate.Id === id; } );
			if ( index < 0 )
			{
				if ( TREE.Find( project.Archive, id ) )
				{
					refuse( 409, 'a Subplan is restored with its plan' );
				}
				refuse( 404, 'the item is not archived' );
			}
			read = await store.ReadPlan( id );
			if ( read )
			{
				await Core.Ask( 'Plan_BeforeRestore', holder, [ Core.HandedPlan( read.Plan, read.Threads, holder ), by ], participant );
			}
			node = project.Archive.splice( index, 1 )[ 0 ];
			TREE.Insert( project.Items, null, node, undefined, project.ContextFolder );
		} );
		let came = plan_ids_of( node );
		for ( let restored of came )
		{
			await store.Queue( restored, function () { return store.RestorePlan( restored ); } );
		}
		if ( read )
		{
			Core.Tell( [ [ 'Plan_Restored', holder, [ Core.HandedPlan( read.Plan, read.Threads, holder ), by ], { Plans: came } ] ], participant );
		}
		return await Object_( Session, written, id, [ 'restored' ] );
	}


	//-----------------------------------------------------------------
	// Trash: a plan or document to the trash, its Subplans with it; never the Readme.

	async function Trash( Session, Id )
	{
		let participant = Session.Participant;
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let holder = await store.ProjectOf( id );
		await Session.May( 'manage', holder );
		if ( Core.IsContextItem( holder, id ) )
		{
			refuse( 409, Core.CONTEXT_KEPT );
		}
		let found = holder ? TREE.Find( holder.Items, id ) : null;
		let subplans = ( found && Array.isArray( found.Node.Items ) ) ? TREE.ItemIds( found.Node.Items ) : [];
		let by = Core.By( participant );
		let was = await store.Queue( id, async function ()
		{
			let read = await store.ReadPlan( id );
			if ( !read )
			{
				refuse( 404, 'no such plan' );
			}
			await Core.Ask( 'Plan_BeforeTrash', holder, [ Core.HandedPlan( read.Plan, read.Threads, holder ), by ], participant );
			if ( !await store.TrashPlan( id ) )
			{
				refuse( 404, 'no such plan' );
			}
			return read;
		} );
		let went = [];
		for ( let subplan of subplans )
		{
			if ( await store.Queue( subplan, function () { return store.TrashPlan( subplan ); } ) )
			{
				went.push( subplan );
			}
		}
		let written = null;
		if ( holder )
		{
			written = await Core.ChangedProject( holder.Id, null, function ( project )
			{
				TREE.Remove( project.Items, id );
			} );
		}
		Core.Tell( [ [ 'Plan_Trashed', holder, [ Core.HandedPlan( was.Plan, was.Threads, holder ), by ], { Plans: [ id ].concat( went ) } ] ], participant );
		let trashed = Core.Plans.Make( Session, was.Plan, was.Threads, was.Text, written, [ 'trashed' ] );
		WENT.set( trashed, went );
		return trashed;
	}


	return {
		Find: Find,
		Object: Object_,
		ParentOf: ParentOf,
		Under: Under,
		Place: Place,
		Move: Move,
		Copy: Copy,
		Export: Export,
		Archive: Archive,
		Restore: Restore,
		Trash: Trash,
		Node: Node,
		WentWith: WentWith,
	};
}


module.exports = {
	Items: Items,
};
