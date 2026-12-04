'use strict';

// thread-actions - the reply form of the selected thread (plan UI Components, Step 1): the comment-editor over
// the thread's draft (State.Drafts, kept per thread) and the buttons: Reply (Reply and Contest on a resolved
// thread) and the owner's Resolve, which posts the draft as the outcome when there is one (plan UI Tweaks IX: one
// button; Reply and resolve went) and accepts the last reply's otherwise. Re-anchor and Start a new Subplan are in
// thread-header since the same plan. Ctrl+Enter in the box is Reply.
//
// Interface:
//   <thread-actions thread="..."></thread-actions>
//   thread  the thread as the server lists it
//   acts through the Threads service

angular.module( 'Consensus' ).component( 'threadActions', {
	templateUrl: '/components/thread-actions/thread-actions.html',
	bindings: { thread: '<' },
	controller: [ 'State', 'Threads', function ( State, Threads )
	{
		let controller = this;
		controller.State = State;
		controller.Threads = Threads;


		controller.Placeholder = function ()
		{
			return 'Reply' + ( controller.thread.Status === 'resolved' ? ' (reopens the thread)' : '' );
		};


		controller.HasDraft = function ()
		{
			return !!State.Drafts[ controller.thread.Id ];
		};


		controller.Reply = function ()
		{
			Threads.Reply( controller.thread );
		};


		// A draft in the box goes up as the outcome; none, the last reply's outcome or recommendation is accepted.
		controller.Resolve = function ()
		{
			if ( controller.HasDraft() )
			{
				Threads.ReplyAndResolve( controller.thread );
				return;
			}
			Threads.Resolve( controller.thread );
		};


		controller.CanResolve = function ()
		{
			return Threads.CanResolve( controller.thread );
		};


		// The agent's say (plan Parameters of Interaction, Step 4). After an objection, the last reply being one, Resolve
		// waits for an answer in the box. No preference stands beside Resolve where the last word is an agent's (a reply
		// made through a service) and the box is empty: it takes the recommendation, and it is the one way past an
		// objection with no reply.
		function last_reply()
		{
			let replies = controller.thread.Replies || [];
			return replies.length ? replies[ replies.length - 1 ] : null;
		}


		controller.AfterObjection = function ()
		{
			let last = last_reply();
			return controller.thread.Status === 'contested' && !!last && last.Objection === true;
		};


		controller.ResolveWaits = function ()
		{
			return controller.AfterObjection() && !controller.HasDraft();
		};


		controller.ResolveTitle = function ()
		{
			if ( controller.ResolveWaits() )
			{
				return 'the last reply is an objection: answer it in the box, then resolve; or press No preference';
			}
			return controller.HasDraft() ? 'post your reply as the outcome and resolve the thread' : 'accept the outcome or recommendation in the last reply';
		};


		controller.CanNoPreference = function ()
		{
			let last = last_reply();
			return controller.CanResolve() && controller.thread.Status === 'contested' && !!last && !!last.Service && !controller.HasDraft();
		};


		controller.NoPreference = function ()
		{
			Threads.Resolve( controller.thread, true );
		};


		// The primary button, for Ctrl+Enter in the box.
		controller.Primary = function ()
		{
			if ( controller.HasDraft() && !Threads.Busy )
			{
				controller.Reply();
			}
		};
	} ],
} );
