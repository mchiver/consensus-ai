'use strict';

// Llm - the LLM connections of the Server, as objects of the model (plan Consensus Object Model, The Server's own;
// plan The Model's Objects, Step 7). A connection is a record of the settings' Llms (Llms.js): a tool a run goes
// through. Everyone sees the list, each connection by its public part; the Administrator and the Managers see the
// whole records (never a Key) and change them. A connection is checked by asking its service, saved or not: the
// model is handed what asks (Check of the other Llm.js, the client), and uses it as it is.
//
//   Llms( Core ) -> { Make, IsLlm, List, Find, Add, Update, Delete, Check, CheckSaved, Running, View, ListView }
//     List( Session )           async: the connections, a collection with Kinds, DefaultPrompts, Runs (whether this
//                               Server runs LLMs at all), Add( Fields ) and Check( Fields )
//     Find( Session, Id )       async: the Llm with that id; refuses when there is none
//     Add( Session, Fields )    async: a new connection from the fields given, filled with the defaults and checked
//     Update( Session, Id, Fields )   async: a saved connection changed: the fields given over its record
//     Delete( Session, Id )     async: a saved connection deleted; not while it is running
//     Check( Session, Fields )  async: what the service of a connection as given answers: { Ok, ... }
//     CheckSaved( Session, Id, Fields? )   async: the same of a saved one, the fields given over its record
//     Running( Llm )            the run a connection's record has going, or nothing
//     View( Llm ), ListView( Collection )   what the API answers
//
//   An Llm, frozen:
//     Id, Name, Kind, Model, Speaker and the rest   read: its public part, or the whole record without its Key for
//                               the Administrator and the Managers
//     Running                   the run it has going, or nothing
//     Did                       what the act that answered it did: created, changed, deleted
//     Update( Fields ), Delete(), Check( Fields? )   async: as above

const LLMS = require( '../Llms.js' );
const REFUSAL = require( './Refusal.js' );
const COLLECTION = require( './Collection.js' );

const HELD = new WeakMap();			// an Llm object -> what the API answers of it
const LISTS = new WeakMap();		// a collection of connections -> its objects

const CONNECTIONS_HOST_LINE = 'Connections are managed by the Server';		// plan Rearchitecturation, Step 4

const refuse = REFUSAL.Refuse;


function Llms( Core )
{
	let store = Core.Store;
	let settings = Core.Settings;
	let records = Core.RunRecords || null;


	//-----------------------------------------------------------------
	// Small things

	function text_of( value )
	{
		return ( value === undefined || value === null ) ? '' : String( value );
	}


	function object_of( value )
	{
		return ( value && typeof value === 'object' ) ? value : {};
	}


	function Running( Llm )
	{
		return records ? records.Running( Llm.Id ) : null;
	}


	function record_of( id )
	{
		let llm = LLMS.ById( settings, id );
		if ( !llm )
		{
			refuse( 404, 'no LLM connection with the id ' + id );
		}
		return llm;
	}


	// The Sidecar reads the Server's file and never writes it (plan Rearchitecturation, Step 4): a write is refused.
	function host_only()
	{
		if ( store && store.ReadOnly )
		{
			refuse( 403, CONNECTIONS_HOST_LINE );
		}
	}


	// A connection as an event is handed it: never its Key.
	function handed_llm( llm )
	{
		return { Id: llm.Id || '', Name: llm.Name || '', Kind: llm.Kind || '', Model: llm.Model || '', Url: llm.Url || '' };
	}


	//-----------------------------------------------------------------
	// The object

	function Make( Session, Record, Did )
	{
		let shown = LLMS.Public( Record, settings, Core.MayManage( Session.Participant ) );
		shown.Running = Running( Record );
		let llm = Object.freeze( Object.assign( {}, shown, {
			Did: Object.freeze( ( Did || [] ).slice() ),
			Update: async function ( Fields )
			{
				return await Update( Session, Record.Id, Fields );
			},
			Delete: async function ()
			{
				return await Delete( Session, Record.Id );
			},
			Check: async function ( Fields )
			{
				return await CheckSaved( Session, Record.Id, Fields );
			},
		} ) );
		HELD.set( llm, shown );
		return llm;
	}


	function IsLlm( Value )
	{
		return HELD.has( Value );
	}


	function View( Llm )
	{
		let shown = HELD.get( Llm );
		if ( !shown )
		{
			throw new Error( 'not an Llm of the model' );
		}
		return shown;
	}


	//-----------------------------------------------------------------
	// Read

	async function List( Session )
	{
		await Session.May( 'open', null );
		let items = ( settings.Llms || [] ).map( function ( record ) { return Make( Session, record, [] ); } );
		let collection = COLLECTION.Collection( items, {
			Keys: [ 'Id', 'Name' ],
			Missing: 'no such LLM connection',
			Members: {
				Kinds: LLMS.KINDS,
				DefaultPrompts: LLMS.DEFAULT_PROMPTS,
				Runs: !!Core.Runner,
				Add: async function ( Fields )
				{
					return await Add( Session, Fields );
				},
				Check: async function ( Fields )
				{
					return await Check( Session, Fields );
				},
			},
		} );
		LISTS.set( collection, items );
		return collection;
	}


	async function Find( Session, Id )
	{
		await Session.May( 'open', null );
		return Make( Session, record_of( text_of( Id ) ), [] );
	}


	function ListView( Collection )
	{
		let items = LISTS.get( Collection );
		if ( !items )
		{
			throw new Error( 'not the LLM connections of the model' );
		}
		return { Llms: items.map( View ), Kinds: Collection.Kinds, DefaultPrompts: Collection.DefaultPrompts, Runs: Collection.Runs };
	}


	//-----------------------------------------------------------------
	// The acts: the Administrator's and the Managers'

	// A connection saved: the given fields over the record (a new one: over the defaults, with a new id), filled and
	// checked with the rest; a new one goes to the end of the list. An empty Key keeps the one it has. A new
	// connection is asked about by its name and kind, a saved one by what changes in it (the names of the fields,
	// never a Key); one saved as it is raises nothing.
	async function save( session, fields, existing )
	{
		host_only();
		let participant = session.Participant;
		let given = LLMS.Given( fields );
		let filled = existing ? LLMS.Fill( Object.assign( {}, existing, given, { Id: existing.Id } ) ) : LLMS.Fill( Object.assign( {}, given, { Id: undefined } ) );
		let kept = ( settings.Llms || [] ).filter( function ( one ) { return one.Id !== filled.Id; } );
		let index = ( settings.Llms || [] ).findIndex( function ( one ) { return one.Id === filled.Id; } );
		kept.splice( ( index < 0 ) ? kept.length : index, 0, filled );
		let problems = LLMS.Problems( Object.assign( {}, settings, { Llms: kept } ) );
		if ( problems.length )
		{
			refuse( 400, problems.join( '; ' ), { Problems: problems } );
		}
		let by = Core.By( participant );
		let changes = existing ? Core.ChangedFields( existing, filled, Object.keys( filled ) ).join( ', ' ) : '';
		if ( !existing )
		{
			await Core.Ask( 'Llm_BeforeCreate', null, [ filled.Name || '', filled.Kind || '', by ], participant );
		}
		else if ( changes )
		{
			await Core.Ask( 'Llm_BeforeChange', null, [ handed_llm( existing ), changes, by ], participant );
		}
		settings.Llms = kept;
		await store.WriteSettings( settings );
		if ( !existing )
		{
			Core.Tell( [ [ 'Llm_Created', null, [ handed_llm( filled ), by ] ] ], participant );
			return Make( session, filled, [ 'created' ] );
		}
		if ( changes )
		{
			Core.Tell( [ [ 'Llm_Changed', null, [ handed_llm( filled ), by ] ] ], participant );
		}
		return Make( session, filled, changes ? [ 'changed' ] : [] );
	}


	async function Add( Session, Fields )
	{
		await Session.May( 'admin', null );
		return await save( Session, object_of( Fields ), null );
	}


	async function Update( Session, Id, Fields )
	{
		await Session.May( 'admin', null );
		let record = record_of( text_of( Id ) );
		return await save( Session, object_of( Fields ), record );
	}


	async function Delete( Session, Id )
	{
		await Session.May( 'admin', null );
		host_only();
		let participant = Session.Participant;
		let record = record_of( text_of( Id ) );
		if ( Running( record ) )
		{
			refuse( 409, 'the connection "' + record.Name + '" is running; stop it first' );
		}
		let by = Core.By( participant );
		await Core.Ask( 'Llm_BeforeDelete', null, [ handed_llm( record ), by ], participant );
		let deleted = Make( Session, record, [ 'deleted' ] );
		settings.Llms = settings.Llms.filter( function ( one ) { return one.Id !== record.Id; } );
		await store.WriteSettings( settings );
		Core.Tell( [ [ 'Llm_Deleted', null, [ handed_llm( record ), by ] ] ], participant );
		return deleted;
	}


	// A connection as given asked of its service, saved or not: the models its Key may use (an Ollama's models).
	async function Check( Session, Fields )
	{
		await Session.May( 'admin', null );
		return await Core.LlmCheck( LLMS.Fill( LLMS.Given( object_of( Fields ) ) ) );
	}


	async function CheckSaved( Session, Id, Fields )
	{
		await Session.May( 'admin', null );
		let record = record_of( text_of( Id ) );
		return await Core.LlmCheck( LLMS.Fill( Object.assign( {}, record, LLMS.Given( object_of( Fields ) ), { Id: record.Id } ) ) );
	}


	return {
		Make: Make,
		IsLlm: IsLlm,
		List: List,
		Find: Find,
		Add: Add,
		Update: Update,
		Delete: Delete,
		Check: Check,
		CheckSaved: CheckSaved,
		Running: Running,
		View: View,
		ListView: ListView,
	};
}


module.exports = {
	Llms: Llms,
};
