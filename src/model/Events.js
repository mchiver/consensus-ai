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
//   Tell( Name, Handed )          runs the after listeners in their order; nothing waits for them, and the events
//                                 are told one after another, in the order they were raised
//   Gather( Name, Handed )        runs the requested listeners in their order; answers what each returned
//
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


//---------------------------------------------------------------------

function Events( Options )
{
	let options = Options || {};
	let on_fault = ( typeof options.OnFault === 'function' ) ? options.OnFault : null;
	let before_listeners = [];		// each { Name, Listener }, in the order they were added
	let after_listeners = [];
	let requested_listeners = [];
	let pending = new Set();		// the tellings that still run or wait their turn
	let last_told = Promise.resolve();	// the telling the next one waits for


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
		listeners.push( { Name: Name, Listener: Listener } );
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


	// Each after listener in order; one that fails is told of and the next still runs.
	async function tell( Name, Handed )
	{
		for ( let entry of listeners_of( after_listeners, Name ) )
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
	}


	// Once something is done: the after listeners are told, and nothing waits for them. The events are told one
	// after another, in the order they were raised: the listeners of one have all run before the next is told.
	function Tell( Name, Handed )
	{
		let running = last_told.then( function () { return tell( Name, Handed ); } );
		last_told = running;
		pending.add( running );
		running.then( function () { pending.delete( running ); } );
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
	Events: Events,
};
