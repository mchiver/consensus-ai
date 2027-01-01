'use strict';

// Folder - a folder of a project's tree as an object of the model (plan The Model's Objects, Step 3). The
// operations create_folder, rename_folder and delete_folder are faces over it; what a folder shares with a plan
// in the tree (moved, copied, exported) is in Items.js.
//
//   Folders( Core ) -> { Make, Held, IsFolder, Of, Inside, View }
//     Make( Session, Project, Node, Did? ) -> the Folder object, from a project as the store read it and its node
//     Held( Folder )          what the object was made from: { Project, Node, Session }
//     IsFolder( Value )       whether a value is a Folder of the model
//     Of( Session, Project )  every folder of a project, in the tree's order, a collection
//     Inside( Session, Project, Id )   the folders a folder holds itself, a collection
//     View( Folder )          what the API answers for a folder: its node, with what it holds
//
//   A collection of folders (Collection.js: Count, Item( Id or Name ), Exists, each in turn), and:
//     Add( Name, Options? )   async: a new folder. Options: Parent (a folder's id; the root, or the folder the
//                             collection is of, without it), Version (the project's version the change was made
//                             from; refused when the project has moved on)
//
//   A Folder:
//     Id, Kind ('folder'), Name      read
//     Count                   how many items it holds itself
//     Project                 the Project it is in (Project.js)
//     Did                     what the act that answered this object did, in words (created, renamed, deleted, moved,
//                             copied); empty for a folder that was only read, or where the act changed nothing
//     Parent()                async: the Folder it sits in, or the Project at its root
//     Items()                 async: what it holds itself, folders, plans and documents, a collection
//     Folders()               async: the folders it holds itself, a collection with Add
//     Plans()                 async: the plans and documents it holds itself, a collection with Add (Plan.js)
//     SetName( Name, Options? )   async: renames it; never the Context folder. Options: Version
//     Delete()                async: deletes it when it is empty; never the Context folder
//     MoveTo( Place, Before? ), CopyTo( Place ), Export()   async: as Items.js says
//
// A property holds what was so when the object was made; an object is frozen. An act is waited for and answers the
// folder as it is after the act. A member that will not do what was asked throws a Refusal. Who may, by role, is
// asked of the session at the start of each act.

const TREE = require( '../Tree.js' );
const IDS = require( '../Ids.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();		// a Folder object -> what it was made from
const FOLDER_PARENT_REFUSED = 'Parent is not a folder of the project (the Context folder holds documents only)';

const refuse = REFUSAL.Refuse;


function Folders( Core )
{
	let store = Core.Store;


	//-----------------------------------------------------------------
	// The objects

	function Make( Session, Project, Node, Did )
	{
		let project_id = Project.Id;
		let folder_id = Node.Id;
		let object = {
			Id: Node.Id,
			Kind: 'folder',
			Name: Node.Name || '',
			Count: Array.isArray( Node.Items ) ? Node.Items.length : 0,
			Project: Core.Projects.Make( Session, Project ),
			Did: Object.freeze( ( Did || [] ).slice() ),
			Parent: async function ()
			{
				return await Core.Items.ParentOf( Session, Project, folder_id );
			},
			Items: async function ()
			{
				return COLLECTION.Collection( await Core.Items.Under( Session, Project, folder_id ), { Keys: [ 'Id', 'Name', 'Title' ], Missing: 'no such item' } );
			},
			Folders: async function ()
			{
				return Inside( Session, Project, folder_id );
			},
			Plans: async function ()
			{
				return await Core.Plans.Inside( Session, Project, folder_id );
			},
			SetName: async function ( Name, Options )
			{
				return await set_name( Session, project_id, folder_id, Name, Options );
			},
			Delete: async function ()
			{
				return await delete_folder( Session, project_id, folder_id );
			},
			MoveTo: async function ( Place, Before )
			{
				return await Core.Items.Move( Session, folder_id, Place, Before );
			},
			CopyTo: async function ( Place )
			{
				return await Core.Items.Copy( Session, folder_id, Place );
			},
			Export: async function ()
			{
				return await Core.Items.Export( Session, folder_id );
			},
		};
		HELD.set( object, { Project: Project, Node: Node, Session: Session } );
		return Object.freeze( object );
	}


	function IsFolder( Value )
	{
		return !!Value && HELD.has( Value );
	}


	function Held( Folder )
	{
		let held = HELD.get( Folder );
		if ( !held )
		{
			throw new Error( 'not a Folder of the model' );
		}
		return held;
	}


	function View( Folder )
	{
		return Held( Folder ).Node;
	}


	// Every folder under some nodes, in the tree's order.
	function folders_in( nodes, list )
	{
		for ( let node of nodes )
		{
			if ( node.Kind === 'folder' )
			{
				list.push( node );
				folders_in( node.Items || [], list );
			}
		}
		return list;
	}


	function collection_of( session, project, nodes, parent )
	{
		return COLLECTION.Collection( nodes.map( function ( node ) { return Make( session, project, node ); } ), {
			Keys: [ 'Id', 'Name' ],
			Missing: 'no such folder',
			Members: {
				Add: async function ( Name, Options )
				{
					let options = Options || {};
					let into = ( options.Parent === undefined ) ? parent : options.Parent;
					return await add( session, project.Id, Name, into, options.Version );
				},
			},
		} );
	}


	function Of( Session, Project )
	{
		return collection_of( Session, Project, folders_in( Project.Items || [], [] ), null );
	}


	function Inside( Session, Project, Id )
	{
		let found = TREE.Find( Project.Items, Id );
		let nodes = ( found && Array.isArray( found.Node.Items ) ) ? found.Node.Items.filter( function ( node ) { return node.Kind === 'folder'; } ) : [];
		return collection_of( Session, Project, nodes, Id );
	}


	//-----------------------------------------------------------------
	// The acts. Each asks the session who may, checks what it was handed, and then, in the project's queue: reads
	// the project as it is now, asks the before event, writes, and tells the after event once it is written.

	// A new folder in a project, at Parent (a folder) or at the root; never in the Context folder.
	async function add( session, project_id, Name, Parent, Version )
	{
		let participant = session.Participant;
		await session.May( 'manage', await store.ReadProject( project_id ) );
		let name = Core.TextOf( Name ).trim();
		if ( !name )
		{
			refuse( 400, 'Name is required' );
		}
		let by = Core.By( participant );
		let parent = ( Parent === undefined ) ? null : Parent;
		let folder = { Kind: 'folder', Id: IDS.New( IDS.FOLDER ), Name: name, Items: [] };
		let written = await Core.ChangedProject( project_id, Version, async function ( project )
		{
			if ( !TREE.CanHold( project.Items, parent, 'folder', project.ContextFolder ) )
			{
				refuse( 400, FOLDER_PARENT_REFUSED );
			}
			await Core.Ask( 'Folder_BeforeCreate', project, [ Core.HandedProject( project ), name, Core.HandedPlace( project, parent, '' ), by ], participant );
			if ( !TREE.Insert( project.Items, parent, folder, undefined, project.ContextFolder ) )
			{
				refuse( 400, FOLDER_PARENT_REFUSED );
			}
		} );
		Core.Tell( [ [ 'Folder_Created', written, [ Core.HandedFolder( folder, written ), by ] ] ], participant );
		return Make( session, written, folder, [ 'created' ] );
	}


	// A folder's new name; never the Context folder's. The name it has raises nothing.
	async function set_name( session, project_id, folder_id, Name, Options )
	{
		let participant = session.Participant;
		await session.May( 'manage', await store.ReadProject( project_id ) );
		let name = Core.TextOf( Name ).trim();
		if ( !name )
		{
			refuse( 400, 'Name is required' );
		}
		let by = Core.By( participant );
		let renamed = null;		// { Node, Old } once the folder has its new name
		let node = null;
		let written = await Core.ChangedProject( project_id, ( Options || {} ).Version, async function ( project )
		{
			if ( folder_id === project.ContextFolder )
			{
				refuse( 409, Core.CONTEXT_KEPT );
			}
			let found = TREE.Find( project.Items, folder_id );
			if ( !found || found.Node.Kind !== 'folder' )
			{
				refuse( 404, 'no such folder' );
			}
			if ( found.Node.Name !== name )
			{
				await Core.Ask( 'Folder_BeforeRename', project, [ Core.HandedFolder( found.Node, project ), name, by ], participant );
				renamed = { Node: found.Node, Old: found.Node.Name };
			}
			found.Node.Name = name;
			node = found.Node;
		} );
		if ( renamed )
		{
			Core.Tell( [ [ 'Folder_Renamed', written, [ Core.HandedFolder( renamed.Node, written ), renamed.Old, by ] ] ], participant );
		}
		return Make( session, written, node, renamed ? [ 'renamed' ] : [] );
	}


	// Only an empty folder is deleted, and never the Context folder.
	async function delete_folder( session, project_id, folder_id )
	{
		let participant = session.Participant;
		await session.May( 'manage', await store.ReadProject( project_id ) );
		let by = Core.By( participant );
		let deleted = null;
		let written = await Core.ChangedProject( project_id, null, async function ( project )
		{
			if ( folder_id === project.ContextFolder )
			{
				refuse( 409, Core.CONTEXT_KEPT );
			}
			let found = TREE.Find( project.Items, folder_id );
			if ( !found || found.Node.Kind !== 'folder' )
			{
				refuse( 404, 'no such folder' );
			}
			if ( found.Node.Items.length )
			{
				refuse( 409, 'only an empty folder is deleted: move or delete what it holds first' );
			}
			await Core.Ask( 'Folder_BeforeDelete', project, [ Core.HandedFolder( found.Node, project ), by ], participant );
			deleted = found.Node;
			TREE.Remove( project.Items, found.Node.Id );
		} );
		Core.Tell( [ [ 'Folder_Deleted', written, [ Core.HandedFolder( deleted, written ), by ] ] ], participant );
		return Make( session, written, deleted, [ 'deleted' ] );
	}


	return {
		Make: Make,
		Held: Held,
		IsFolder: IsFolder,
		Of: Of,
		Inside: Inside,
		View: View,
	};
}


module.exports = {
	Folders: Folders,
};
