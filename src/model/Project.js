'use strict';

// Project - a project as an object of the model (plan The Model's Objects). Until the Project's own step it holds
// what a plan and the tree need of it: which project an item is in, its folders, and its export. The operation
// export_project is a face over it.
//
//   Projects( Core ) -> { Make, Held, IsProject, Find, View }
//     Make( Session, Project ) -> the Project object, from what the store read; nothing where there is no project
//     Held( Project )           what the object was made from: { Project, Session }, for the model's own files
//     IsProject( Value )        whether a value is a Project of the model
//     Find( Session, Id )       async: the project with that id; refuses when there is none, or the session's
//                               participant may not read it
//     View( Project )           what the API answers for a project a change was written to: its record
//
//   A Project:
//     Id, Name      read
//     Folders()     async: every folder of the project, in the tree's order, a collection with Add (Folder.js)
//     Export()      async: the whole project as one object of the export format (ProjectPort.js); the owner's
//
// A property holds what was so when the object was made. An object is frozen: nothing of it is set.

const PORT = require( '../ProjectPort.js' );
const REFUSAL = require( './Refusal.js' );

const HELD = new WeakMap();		// a Project object -> what it was made from

const refuse = REFUSAL.Refuse;


function Projects( Core )
{
	let store = Core.Store;


	function Make( Session, Project )
	{
		if ( !Project )
		{
			return null;
		}
		let project_id = Project.Id;
		let object = {
			Id: Project.Id,
			Name: Project.Name || '',
			Folders: async function ()
			{
				return Core.Folders.Of( Session, Project );
			},
			Export: async function ()
			{
				return await export_project( Session, project_id );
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


	function View( Project )
	{
		return Held( Project ).Project;
	}


	async function Find( Session, Id )
	{
		let id = ( Id === undefined || Id === null ) ? '' : String( Id );
		let project = await store.ReadProject( id );
		await Session.May( 'read', project );
		if ( !project )
		{
			refuse( 404, 'no such project' );
		}
		return Make( Session, project );
	}


	// A whole project as one object: its tree, every plan and document with its threads and every revision.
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


	return {
		Make: Make,
		Held: Held,
		IsProject: IsProject,
		Find: Find,
		View: View,
	};
}


module.exports = {
	Projects: Projects,
};
