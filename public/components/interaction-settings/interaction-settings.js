'use strict';

// interaction-settings - a project's switches of interaction as a form (plan Parameters of Interaction, Step 3):
// Departure threads, Structure report and Change log, each a checkbox with one line saying what it does. A switch is
// saved as it is changed, through PUT /api/interaction, into the project's own project.json; nothing waits for the
// popup's Save. The switches, their labels and their lines come from GET /api/interaction's Shape
// (src/model/Interaction.js), so a new switch shows here with no change to this component.
//
// Interface:
//   <interaction-settings project="..."></interaction-settings>
//   project   the project whose switches these are, as the tree lists it: { Id, Root? }
//   reports nothing: a switch that could not be saved goes back, and Problem says why

angular.module( 'Consensus' ).component( 'interactionSettings', {
	templateUrl: '/components/interaction-settings/interaction-settings.html',
	bindings: {
		project: '<',
	},
	controller: [ '$scope', 'State', 'Client', 'Roots', function ( $scope, State, Client, Roots )
	{
		let controller = this;
		controller.Shape = null;
		controller.Form = {};
		controller.Busy = false;
		controller.Problem = '';


		function root()
		{
			return Roots.Of( controller.project.Root ) || State.Root;
		}


		function path()
		{
			return '/api/interaction?Project=' + encodeURIComponent( controller.project.Id );
		}


		function show( answer )
		{
			controller.Shape = answer.Shape;
			controller.Form = Object.assign( {}, answer.Interaction );
		}


		async function load()
		{
			controller.Shape = null;
			controller.Problem = '';
			if ( !controller.project || !controller.project.Id )
			{
				return;
			}
			try
			{
				show( await Client.Get( root(), path() ) );
			}
			catch ( error )
			{
				controller.Shape = null;
			}
			$scope.$applyAsync();
		}


		controller.$onChanges = function ()
		{
			load();
		};


		// One switch, saved as it is changed; refused, it goes back to what the project has.
		controller.Set = async function ( name )
		{
			let change = {};
			change[ name ] = ( controller.Form[ name ] === true );
			controller.Busy = true;
			controller.Problem = '';
			try
			{
				show( await Client.Put( root(), '/api/interaction', { Project: controller.project.Id, Interaction: change } ) );
			}
			catch ( error )
			{
				controller.Problem = ( error && error.Body && error.Body.Error ) ? error.Body.Error : 'not saved';
				controller.Form[ name ] = !change[ name ];
			}
			controller.Busy = false;
			$scope.$applyAsync();
		};
	} ],
} );
