'use strict';

// Project - a project as an object of the model (plan The Model's Objects). Until the Project's own step it holds
// only what a plan needs of it: which project the plan is in.
//
//   Projects( Core ) -> { Make, Held }
//     Make( Session, Project ) -> the Project object, from what the store read; nothing where there is no project
//     Held( Project )           what the object was made from: { Project, Session }, for the model's own files
//
//   A Project:
//     Id, Name      read
//
// A property holds what was so when the object was made. An object is frozen: nothing of it is set.

const HELD = new WeakMap();		// a Project object -> what it was made from


function Projects( Core )
{
	function Make( Session, Project )
	{
		if ( !Project )
		{
			return null;
		}
		let object = {
			Id: Project.Id,
			Name: Project.Name || '',
		};
		HELD.set( object, { Project: Project, Session: Session } );
		return Object.freeze( object );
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


	return {
		Make: Make,
		Held: Held,
	};
}


module.exports = {
	Projects: Projects,
};
