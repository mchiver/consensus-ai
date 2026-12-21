'use strict';

// plugin-answers - the answers to plugins' questions that are kept on this machine (plan Plugins, Step 2): each
// says which plugin may or may not do what, and how far the answer holds, with a button that takes it back so the
// plugin asks again. Shown to the Administrator (the owner of a Sidecar); anyone else sees nothing. Read from
// GET /api/plugins/answers each time the project is given, and when a question is answered.
//
// Interface:
//   <plugin-answers project="..."></plugin-answers>
//   project   the project whose settings these are shown in, as the tree lists it: { Id, Root? }; the answers are
//             the machine's, for every project
//   hears 'changed' with an event of Kind 'plugin-question'; reports nothing

angular.module( 'Consensus' ).component( 'pluginAnswers', {
	templateUrl: '/components/plugin-answers/plugin-answers.html',
	bindings: {
		project: '<',
	},
	controller: [ '$scope', 'State', 'Client', 'Roots', function ( $scope, State, Client, Roots )
	{
		let controller = this;
		controller.Loaded = false;
		controller.Answers = [];
		controller.Busy = false;
		controller.Problem = '';


		function root()
		{
			return Roots.Of( controller.project.Root ) || State.Root;
		}


		// How far an answer holds, in words.
		function holds( answer )
		{
			if ( answer.Scope === 'plan' )
			{
				return 'for the plan ' + ( answer.Plan ? answer.Plan.Title : '' ) + ', in ' + ( answer.Project ? answer.Project.Name : '' );
			}
			if ( answer.Scope === 'project' )
			{
				return 'for the project ' + ( answer.Project ? answer.Project.Name : '' );
			}
			return 'always, in every project';
		}


		function shown( answer )
		{
			return { Id: answer.Id, Title: answer.Title, May: answer.Allow ? 'may' : 'may not', Allow: answer.Allow, Words: answer.Words, Holds: holds( answer ), At: answer.At };
		}


		async function load()
		{
			if ( !controller.project || !controller.project.Id )
			{
				controller.Loaded = false;
				return;
			}
			try
			{
				let answer = await Client.Get( root(), '/api/plugins/answers' );
				controller.Answers = answer.Answers.map( shown );
				controller.Loaded = true;
			}
			catch ( error )
			{
				controller.Loaded = false;
			}
			$scope.$applyAsync();
		}


		controller.$onChanges = function ()
		{
			load();
		};


		$scope.$on( 'changed', function ( broadcast, event )
		{
			if ( event && event.Kind === 'plugin-question' )
			{
				load();
			}
		} );


		controller.TakeBack = async function ( answer )
		{
			controller.Busy = true;
			controller.Problem = '';
			try
			{
				let left = await Client.Delete( root(), '/api/plugins/answers/' + encodeURIComponent( answer.Id ) );
				controller.Answers = left.Answers.map( shown );
			}
			catch ( error )
			{
				controller.Problem = ( error && error.Body && error.Body.Error ) ? error.Body.Error : 'not taken back';
			}
			controller.Busy = false;
			$scope.$applyAsync();
		};
	} ],
} );
