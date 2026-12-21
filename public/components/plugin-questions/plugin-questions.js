'use strict';

// plugin-questions - the questions of plugins, in the title bar (plan Plugins, Step 2): a mark that says how many
// plugins ask to reach outside, and the popup one question is answered in. The mark opens the popup when pressed.
// The popup opens by itself only for a question that the person's own press set going; an agent's work never opens
// it. A question says what the plugin asks to do, in which project and plan, and the act that raised it. The answer
// is Allow or Deny, and how far it holds: this time only, for this plan, for this project, or always.
//
// Interface:
//   <plugin-questions></plugin-questions>
//   reads Roots.List: the questions of every root whose Me is its Administrator (GET /api/plugins/questions)
//   hears 'changed' with an event of Kind 'plugin-question' (its Question the id of a new one), and loads again
//   answers through POST /api/plugins/questions/<id>/answer; reports nothing

angular.module( 'Consensus' ).component( 'pluginQuestions', {
	templateUrl: '/components/plugin-questions/plugin-questions.html',
	controller: [ '$scope', 'Client', 'Roots', function ( $scope, Client, Roots )
	{
		const SCOPES = [
			{ Value: 'once', Label: 'This time only' },
			{ Value: 'plan', Label: 'For this plan' },
			{ Value: 'project', Label: 'For this project' },
			{ Value: 'always', Label: 'Always' },
		];

		let controller = this;
		controller.Questions = [];		// each a question of the API, with Root: the root it came from
		controller.Open = null;			// the question the popup shows
		controller.Scope = 'once';
		controller.Busy = false;
		controller.Problem = '';


		function may_answer( root )
		{
			return !!( root && root.Me && root.Me.Admin );
		}


		// The questions of every root, asked again; the popup's question stays while it is still open.
		async function load( opens )
		{
			let found = [];
			for ( let root of Roots.List )
			{
				if ( !may_answer( root ) )
				{
					continue;
				}
				try
				{
					let answer = await Client.Get( root, '/api/plugins/questions' );
					for ( let question of answer.Questions )
					{
						question.Root = root;
						found.push( question );
					}
				}
				catch ( error )
				{
					// a root that does not answer has no questions to show
				}
			}
			controller.Questions = found;
			let shown = controller.Open ? found.find( function ( question ) { return question.Id === controller.Open.Id; } ) : null;
			controller.Open = shown || null;
			let mine = opens ? found.find( function ( question ) { return question.Id === opens && !question.Agent && question.Root.Me && question.By === question.Root.Me.Name; } ) : null;
			if ( mine && !controller.Open )
			{
				controller.Show( mine );
			}
			$scope.$applyAsync();
		}


		controller.$onInit = function ()
		{
			load( null );
		};


		$scope.$on( 'changed', function ( broadcast, event )
		{
			if ( event && event.Kind === 'plugin-question' )
			{
				load( event.Question || null );
			}
			else if ( event && ( event.Settings || event.Kind === 'users' ) )
			{
				load( null );
			}
		} );


		// The mark's words.
		controller.Mark = function ()
		{
			let count = controller.Questions.length;
			return ( count === 1 ) ? '1 plugin asks' : count + ' plugins ask';
		};


		controller.Scopes = function ()
		{
			let question = controller.Open;
			return SCOPES.filter( function ( scope ) { return scope.Value !== 'plan' || !!( question && question.Plan ); } );
		};


		controller.Show = function ( question )
		{
			controller.Open = question || controller.Questions[ 0 ] || null;
			controller.Scope = 'once';
			controller.Problem = '';
		};


		controller.Close = function ()
		{
			controller.Open = null;
			controller.Problem = '';
		};


		// What happens to the act while the question is open, in a line.
		controller.Meanwhile = function ()
		{
			let question = controller.Open;
			if ( !question )
			{
				return '';
			}
			if ( question.Waiting )
			{
				return 'The plugin\'s script waits for your answer.';
			}
			return 'The act was refused for now. Your answer counts from the next time it is tried.';
		};


		controller.Answer = async function ( allow )
		{
			let question = controller.Open;
			if ( !question || controller.Busy )
			{
				return;
			}
			controller.Busy = true;
			controller.Problem = '';
			try
			{
				await Client.Post( question.Root, '/api/plugins/questions/' + encodeURIComponent( question.Id ) + '/answer', { Allow: allow === true, Scope: controller.Scope } );
				controller.Open = null;
			}
			catch ( error )
			{
				controller.Problem = ( error && error.Body && error.Body.Error ) ? error.Body.Error : 'not answered';
			}
			controller.Busy = false;
			await load( null );
			// the next question, when there is one, is shown in turn
			if ( !controller.Problem && !controller.Open && controller.Questions.length )
			{
				controller.Show( controller.Questions[ 0 ] );
			}
			$scope.$applyAsync();
		};


		controller.Key = function ( event )
		{
			if ( event.key === 'Escape' )
			{
				event.preventDefault();
				controller.Close();
			}
		};
	} ],
} );
