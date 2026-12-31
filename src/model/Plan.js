'use strict';

// Plan - a plan or a document as an object of the model (plan The Model's Objects). Step 1 builds the Thread, and
// of the Plan only what a thread needs: what the plan is, and its threads. Its other members come in the Plan's
// own step.
//
//   Plans( Core ) -> { Make, Held, View }
//     Make( Session, Plan, Threads, Text, Project ) -> the Plan object, from what the store read
//     Held( Plan )   what the object was made from: { Plan, Threads, Text, Project, Session }, for the model's own files
//     View( Plan )   async: what the API answers for the plan (its record with its Tally and StateLine)
//
//   A Plan:
//     Id, Title, Kind ('plan' or 'document'), State, Revision, Created, Updated      read
//     Threads()      async: its threads, a collection (Thread.js)
//
// A property holds what was so when the object was made. An object is frozen: nothing of it is set.

const HELD = new WeakMap();		// a Plan object -> what it was made from


function Plans( Core )
{
	function Make( Session, Plan, Threads, Text, Project )
	{
		let object = {
			Id: Plan.Id,
			Title: Plan.Title || '',
			Kind: Core.IsDocument( Plan ) ? 'document' : 'plan',
			State: Plan.State || '',
			Revision: Plan.Revision || 0,
			Created: Plan.Created || '',
			Updated: Plan.Updated || '',
			Threads: async function ()
			{
				return await Core.Threads.Of( Session, object );
			},
		};
		HELD.set( object, { Plan: Plan, Threads: Threads || [], Text: Text || '', Project: Project || null, Session: Session } );
		return Object.freeze( object );
	}


	function Held( Plan )
	{
		let held = HELD.get( Plan );
		if ( !held )
		{
			throw new Error( 'not a Plan of the model' );
		}
		return held;
	}


	async function View( Plan )
	{
		let held = Held( Plan );
		return await Core.Summarize( held.Plan, held.Threads, held.Session.Participant );
	}


	return {
		Make: Make,
		Held: Held,
		View: View,
	};
}


module.exports = {
	Plans: Plans,
};
