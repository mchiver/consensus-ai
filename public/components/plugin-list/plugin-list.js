'use strict';

// plugin-list - the plugins of a project and of this machine, in the order they run (plan Plugins, Step 1): each
// with its name and version, whose it is, what it says of itself, the moments it has a procedure for, why it cannot
// run when it cannot, and its last fault. It shows and changes nothing: a plugin is turned on by being named in
// Plugins of the project's project.json, or of the machine's plugins.json. Read from GET /api/plugins each time the
// project is given.
//
// Interface:
//   <plugin-list project="..."></plugin-list>
//   project   the project whose plugins these are, as the tree lists it: { Id, Root? }
//   reports nothing

angular.module( 'Consensus' ).component( 'pluginList', {
	templateUrl: '/components/plugin-list/plugin-list.html',
	bindings: {
		project: '<',
	},
	controller: [ '$scope', 'State', 'Client', 'Roots', function ( $scope, State, Client, Roots )
	{
		// What each procedure is for, in the words of the plan.
		const WORDS = {
			Plan_BeforeStateChange: 'may refuse a state change',
			Plan_StateChanged: 'is told of a state change',
			Thread_BeforeResolve: 'may refuse a resolve',
			Thread_Resolved: 'is told of a resolve',
			Thread_WaitingOnPerson: 'is told when a thread waits on a person',
		};

		let controller = this;
		controller.Loaded = false;
		controller.Plugins = [];


		function root()
		{
			return Roots.Of( controller.project.Root ) || State.Root;
		}


		// A plugin as the list shows it.
		function shown( plugin )
		{
			let does = plugin.Procedures.map( function ( name ) { return WORDS[ name ] || name; } );
			let fault = plugin.Faults.length ? plugin.Faults[ 0 ] : null;
			let where = '';
			if ( fault && fault.Script )
			{
				where = fault.Script + ( fault.Line ? ', line ' + fault.Line : '' );
			}
			return {
				Key: plugin.Place + ':' + plugin.Name,
				Name: plugin.Name,
				Title: plugin.Title,
				Version: plugin.Version,
				Whose: ( plugin.Place === 'project' ) ? 'the project\'s' : 'this machine\'s',
				Description: plugin.Description,
				Does: does.join( '; ' ),
				Problem: plugin.Problem,
				Fault: fault ? fault.Message : '',
				FaultWhere: where,
				FaultAt: fault ? fault.At : '',
				FaultCount: plugin.Faults.length,
			};
		}


		async function load()
		{
			controller.Loaded = false;
			controller.Plugins = [];
			if ( !controller.project || !controller.project.Id )
			{
				return;
			}
			try
			{
				let answer = await Client.Get( root(), '/api/plugins?Project=' + encodeURIComponent( controller.project.Id ) );
				controller.Plugins = answer.Plugins.map( shown );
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
	} ],
} );
