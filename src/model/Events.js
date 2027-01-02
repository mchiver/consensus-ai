'use strict';

// Events - the model's events (plan The Model's Events, Step 1): the one component through which a change of
// Consensus is announced, before it is made and after it. It is the first file of the model (plan Consensus Object
// Model) and knows nothing of who listens: the plugins (Plugins.js) are one listener among any.
//
// An event has a name (Plan_BeforeStateChange, Plan_StateChanged, Thread_Resolved ...). There are three kinds of
// listener, and one way to raise an event for each kind:
//   Before( Name, Listener )      a listener that may refuse what is about to be done
//   On( Name, Listener )          a listener that is told once it is done
//   Requested( Name, Listener )   a listener whose answer is added to something that is being made
//   Ask( Name, Handed )           runs the before listeners in their order; answers the first refusal, or null
//   Tell( Name, Handed )          tells the after listeners; nothing waits for them. Each listener is told its
//                                 events one after another, in the order they were raised, in a line of its own:
//                                 a listener that is slow holds its own later events and no other listener
//   Gather( Name, Handed )        runs the requested listeners in their order; answers what each returned
//
//   NAMES     the names of every event the model raises
//   Events( { OnFault? } ) -> { Before, On, Requested, Ask (async), Tell, Gather (async), Settled (async) }
//     Name      an event's name, or EVERY ('*') for a listener of every event
//     Listener  function ( Handed, Name ), which may be async. A before listener refuses by answering a sentence,
//               or an object that holds one ({ Sentence, ... }, answered as it is); anything else lets it go on
//     Handed    what the event is about, passed to each listener as it is; the component does not look inside
//     Ask       -> null | { Sentence, ... }: a before listener that fails refuses, with Fault: true
//     Gather    -> [ answer ]: what the listeners returned, without the ones that returned nothing
//     Settled   resolves when every listener that was told has run (the tests wait on it)
//     OnFault( { Name, Kind: 'before' | 'after' | 'requested', Error } ): a listener failed. A failing listener
//               never breaks what raised the event: the others still run, save after a before that refused

const EVERY = '*';

// NAMES: every event the model raises (plan The Model as a Package, Step 3: the model knows its own events, so a
// program that loads it alone hears them). The order is the one the plugins are shown them in. An operation names
// the events it raises out of these, and a model raises no other.
const NAMES = Object.freeze( [
	'Project_BeforeChange', 'Project_Changed', 'Settings_BeforeChange', 'Settings_Changed',
	'Instructions_Requested', 'Token_BeforeMint', 'Token_Minted', 'Plan_BeforeCreate',
	'Plan_Created', 'Plugin_Answered', 'Plugin_AnswerForgotten', 'Plan_BeforePersonalityChange',
	'Plan_PersonalityChanged', 'Plan_BeforeRename', 'Plan_Renamed', 'Plan_BeforeTextChange',
	'Plan_TextChanged', 'Plan_BeforeTrash', 'Plan_Trashed', 'Trash_BeforeEmpty',
	'Trash_Emptied', 'Plan_BeforeStateChange', 'Plan_StateChanged', 'Project_Mounted',
	'Project_BeforeCreate', 'Project_Created', 'Project_BeforeDelete', 'Project_Deleted',
	'Project_Moved', 'Project_BeforeImport', 'Project_Imported', 'Folder_BeforeCreate',
	'Folder_Created', 'Folder_BeforeRename', 'Folder_Renamed', 'Folder_BeforeDelete',
	'Folder_Deleted', 'Plan_BeforeMove', 'Plan_Moved', 'Folder_BeforeMove',
	'Folder_Moved', 'Plan_BeforeCopy', 'Plan_Copied', 'Folder_BeforeCopy',
	'Folder_Copied', 'Plan_BeforeArchive', 'Plan_Archived', 'Plan_BeforeRestore',
	'Plan_Restored', 'Thread_BeforeOpen', 'Thread_Opened', 'Thread_BeforeResolve',
	'Thread_Resolved', 'Thread_WaitingOnPerson', 'Thread_BeforeReply', 'Thread_Replied',
	'Thread_Committed', 'Thread_BeforeMove', 'Thread_Moved', 'Thread_BeforeDelete',
	'Thread_Deleted', 'Thread_BeforeApply', 'Thread_Applied', 'Llm_BeforeCreate',
	'Llm_Created', 'Llm_BeforeChange', 'Llm_Changed', 'Llm_BeforeDelete',
	'Llm_Deleted', 'Run_BeforeStart', 'Run_Started', 'Run_Ended',
	'Run_BeforeDelete', 'Run_Deleted', 'User_BeforeCreate', 'User_Created',
	'User_BeforeChange', 'User_Changed', 'User_BeforeDelete', 'User_Deleted',
	'Token_Revoked',
] );


//---------------------------------------------------------------------

function Events( Options )
{
	let options = Options || {};
	let on_fault = ( typeof options.OnFault === 'function' ) ? options.OnFault : null;
	let before_listeners = [];		// each { Name, Listener }, in the order they were added
	let after_listeners = [];
	let requested_listeners = [];
	let pending = new Set();		// the tellings that still run or wait their turn


	function add( listeners, Name, Listener )
	{
		if ( typeof Name !== 'string' || !Name )
		{
			throw new Error( 'an event is listened to by its name' );
		}
		if ( typeof Listener !== 'function' )
		{
			throw new Error( 'a listener of ' + Name + ' must be a function' );
		}
		listeners.push( { Name: Name, Listener: Listener, Line: Promise.resolve() } );	// Line: the telling its next one waits for
	}


	// The listeners of one event, in their order: the ones of its name and the ones of every event.
	function listeners_of( listeners, Name )
	{
		return listeners.filter( function ( entry ) { return entry.Name === Name || entry.Name === EVERY; } );
	}


	function message_of( error )
	{
		return String( ( error && error.message ) || error );
	}


	// A listener failed: whoever watches is told, and a fault of the watcher itself is swallowed.
	function fault( Name, kind, error )
	{
		if ( !on_fault )
		{
			return;
		}
		try
		{
			on_fault( { Name: Name, Kind: kind, Error: error } );
		}
		catch ( ignored )
		{
			// nothing: a watcher that fails breaks nothing either
		}
	}


	function Before( Name, Listener )
	{
		add( before_listeners, Name, Listener );
	}


	function On( Name, Listener )
	{
		add( after_listeners, Name, Listener );
	}


	function Requested( Name, Listener )
	{
		add( requested_listeners, Name, Listener );
	}


	// Before something is done: each before listener in order, until one refuses.
	async function Ask( Name, Handed )
	{
		for ( let entry of listeners_of( before_listeners, Name ) )
		{
			let answer;
			try
			{
				answer = await entry.Listener( Handed, Name );
			}
			catch ( error )
			{
				fault( Name, 'before', error );
				return { Sentence: 'A listener of ' + Name + ' failed (' + message_of( error ) + '), so it refuses this.', Fault: true };
			}
			if ( typeof answer === 'string' && answer.trim() )
			{
				return { Sentence: answer.trim() };
			}
			if ( answer && typeof answer === 'object' && typeof answer.Sentence === 'string' && answer.Sentence.trim() )
			{
				return answer;
			}
		}
		return null;
	}


	// One after listener is told of one event; one that fails is told of and breaks nothing.
	async function tell( entry, Name, Handed )
	{
		try
		{
			await entry.Listener( Handed, Name );
		}
		catch ( error )
		{
			fault( Name, 'after', error );
		}
	}


	// Once something is done: the after listeners are told, and nothing waits for them. Each listener has a line of
	// its own: it is told its events one after another, in the order they were raised, and a listener that is slow
	// (a plugin that waits on a person) holds its own later events and no other listener.
	function Tell( Name, Handed )
	{
		for ( let entry of listeners_of( after_listeners, Name ) )
		{
			let running = entry.Line.then( function () { return tell( entry, Name, Handed ); } );
			entry.Line = running;
			pending.add( running );
			running.then( function () { pending.delete( running ); } );
		}
	}


	// While something is made: what each requested listener returned, in order, without the empty answers.
	async function Gather( Name, Handed )
	{
		let answers = [];
		for ( let entry of listeners_of( requested_listeners, Name ) )
		{
			try
			{
				let answer = await entry.Listener( Handed, Name );
				if ( answer !== undefined && answer !== null && answer !== '' )
				{
					answers.push( answer );
				}
			}
			catch ( error )
			{
				fault( Name, 'requested', error );
			}
		}
		return answers;
	}


	async function Settled()
	{
		while ( pending.size )
		{
			await Promise.all( Array.from( pending ) );
		}
	}


	return {
		Before: Before,
		On: On,
		Requested: Requested,
		Ask: Ask,
		Tell: Tell,
		Gather: Gather,
		Settled: Settled,
	};
}


module.exports = {
	EVERY: EVERY,
	NAMES: NAMES,
	Events: Events,
};
