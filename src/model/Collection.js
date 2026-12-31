'use strict';

// Collection - what every collection of the model answers to (plan Consensus Object Model, Collections; plan The
// Model's Objects, Step 1): how many, one by its key, whether there is one, and each in turn. A collection holds
// the objects that were so when it was asked for; it is not kept up to date.
//
//   Collection( Items, { Keys?, Missing?, Members? } ) -> the collection, frozen
//     Items     the objects, in their order
//     Keys      the properties an item is found by, in order: [ 'Id' ] when none; an id is exact, a name gives the first
//     Missing   the sentence Item refuses with when there is none: 'no such item' when none
//     Members   more members of this collection (Add, Where ...), put on it as they are
//   Count           how many
//   Item( Key )     the one with that key; refuses 404 when there is none
//   Exists( Key )   whether there is one, without a refusal
//   for ... of      each in turn

const REFUSAL = require( './Refusal.js' );


function Collection( Items, Options )
{
	let options = Options || {};
	let items = Items.slice();
	let keys = Array.isArray( options.Keys ) && options.Keys.length ? options.Keys : [ 'Id' ];
	let missing = options.Missing || 'no such item';


	function find( Key )
	{
		let wanted = ( Key === undefined || Key === null ) ? '' : String( Key );
		for ( let key of keys )
		{
			let found = items.find( function ( item ) { return String( item[ key ] ) === wanted; } );
			if ( found )
			{
				return found;
			}
		}
		return null;
	}


	function Item( Key )
	{
		let found = find( Key );
		if ( !found )
		{
			REFUSAL.Refuse( 404, missing );
		}
		return found;
	}


	function Exists( Key )
	{
		return !!find( Key );
	}


	function each()
	{
		return items[ Symbol.iterator ]();
	}


	let collection = Object.assign( {}, options.Members || {}, {
		Count: items.length,
		Item: Item,
		Exists: Exists,
	} );
	collection[ Symbol.iterator ] = each;
	return Object.freeze( collection );
}


module.exports = {
	Collection: Collection,
};
