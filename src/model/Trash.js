'use strict';

// Trash - the trashed plans and documents of every project, as objects of the model (plan The Model's Objects,
// Step 3). The operations list_trash and empty_trash are faces over it. A plan goes to the trash by its own
// Trash (Items.js).
//
//   Trash( Core ) -> { Of, View, Views }
//     Of( Session )           async: the trashed items of every project, newest change first, a collection
//     View( Item ), Views( Collection )   what the API answers for a trashed item: its record with its project's id
//
//   The collection (Collection.js: Count, Item( Id or Title ), Exists, each in turn), and:
//     Emptied                 how many items the Empty that answered this collection removed; 0 when it was only read
//     Empty()                 async: every trashed item of every project removed for good; the owner's. Answers the
//                             trash as it then is
//
//   A trashed item:
//     Id, Kind, Title, State, Updated      read
//     Project()               async: the Project whose trash it is in (Project.js)
//
// The Administrator's and the Managers' to read. Emptying asks and tells once for each project that has something
// in its trash; one refusal and no project's trash is emptied.

const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const RECORDS = new WeakMap();	// a trashed item -> its record

const refuse = REFUSAL.Refuse;


function Trash( Core )
{
	let store = Core.Store;


	function item_of( session, record )
	{
		let object = Object.freeze( {
			Id: record.Id,
			Kind: record.Kind || 'plan',
			Title: record.Title || '',
			State: record.State || '',
			Updated: record.Updated || '',
			Project: async function ()
			{
				return Core.Projects.Make( session, await store.ReadProject( record.Project ) );
			},
		} );
		RECORDS.set( object, record );
		return object;
	}


	async function Of( Session, Emptied )
	{
		await Session.May( 'admin', null );
		let records = await store.ListTrash();
		return COLLECTION.Collection( records.map( function ( record ) { return item_of( Session, record ); } ), {
			Keys: [ 'Id', 'Title' ],
			Missing: 'no such item in the trash',
			Members: {
				Emptied: Emptied || 0,
				Empty: async function ()
				{
					return await empty( Session );
				},
			},
		} );
	}


	function View( Item )
	{
		let record = RECORDS.get( Item );
		if ( !record )
		{
			throw new Error( 'not a trashed item of the model' );
		}
		return record;
	}


	function Views( Collection )
	{
		let views = [];
		for ( let item of Collection )
		{
			views.push( View( item ) );
		}
		return views;
	}


	async function empty( session )
	{
		let participant = session.Participant;
		await session.May( 'admin', null );
		if ( participant.Role !== 'owner' )
		{
			refuse( 403, 'only the owner empties the trash' );
		}
		let by = Core.By( participant );
		let holders = [];
		for ( let trashed of await store.ListTrash() )
		{
			if ( !holders.some( function ( project ) { return project.Id === trashed.Project; } ) )
			{
				let project = await store.ReadProject( trashed.Project );
				if ( project )
				{
					holders.push( project );
				}
			}
		}
		for ( let project of holders )
		{
			await Core.Ask( 'Trash_BeforeEmpty', project, [ Core.HandedProject( project ), by ], participant );
		}
		let emptied = await store.EmptyTrash();
		Core.Tell( holders.map( function ( project ) { return [ 'Trash_Emptied', project, [ Core.HandedProject( project ), by ] ]; } ), participant );
		return await Of( session, emptied );
	}


	return {
		Of: Of,
		View: View,
		Views: Views,
	};
}


module.exports = {
	Trash: Trash,
};
