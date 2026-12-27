'use strict';

// plugin-list - the plugins of a project and of this machine (plan Plugins, Step 1): those that run, in the order
// they run, then the project's plugin folders that are off. Each with its name and version, whose it is, what it
// says of itself, the moments it has a procedure for, why it cannot run when it cannot, and its last fault.
//
// A project's plugin has a switch. It is on when Plugins of the project's project.json names it, so the switch
// changes that list (PUT /api/projects/<id> with Plugins) for everyone who works on the project: off takes the
// name out, on puts it at the end, where it runs last. A plugin that is off is described by its plugin.json alone;
// nothing of it is run. A machine's plugin has no switch: it is named in the machine's plugins.json.
// Read from GET /api/plugins each time the project is given, and after each change.
//
// Where a plugin can be debugged (plan Debugging Plugins, Step 2: in a Sidecar), each plugin that is on and can run
// has a Debug button: POST /api/plugins/debug starts the Studio on it. The plugin being debugged says so on its
// row and has Stop debugging there (DELETE /api/plugins/debug). Where no Studio is named, the press starts nothing
// and the list shows how to name one. Hears 'changed' with an event of Kind 'plugin-debug', and reads again.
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
		controller.Named = [];
		controller.Busy = false;
		controller.Problem = '';
		controller.Offered = false;		// whether a plugin can be debugged here


		function root()
		{
			return Roots.Of( controller.project.Root ) || State.Root;
		}


		// A plugin as the list shows it; on says whether a list names it, debug is what the server says of debugging.
		function shown( plugin, on, debug )
		{
			let debugged = ( debug && debug.Debugging && debug.Debugging.Name === plugin.Name && debug.Debugging.Place === plugin.Place ) ? debug.Debugging : null;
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
				Switch: ( plugin.Place === 'project' ),
				On: on,			// the switch, which shows a press at once
				Running: on,	// what the server said: the rest of the row follows this
				Description: plugin.Description,
				Does: does.join( '; ' ),
				Problem: plugin.Problem,
				Fault: fault ? fault.Message : '',
				FaultWhere: where,
				FaultAt: fault ? fault.At : '',
				FaultCount: plugin.Faults.length,
				Place: plugin.Place,
				CanDebug: !!( debug && debug.Offered && on && !plugin.Problem && !debug.Debugging ),
				Debugged: !!debugged,
				Connected: !!( debugged && debugged.Connected ),
			};
		}


		// Reads the plugins. The list stays on the page while it is read again after a change.
		async function load( again )
		{
			if ( !again )
			{
				controller.Loaded = false;
				controller.Plugins = [];
				controller.Named = [];
				controller.Problem = '';
			}
			if ( !controller.project || !controller.project.Id )
			{
				return;
			}
			try
			{
				let answer = await Client.Get( root(), '/api/plugins?Project=' + encodeURIComponent( controller.project.Id ) );
				let debug = answer.Debug || null;
				let running = answer.Plugins.map( function ( plugin ) { return shown( plugin, true, debug ); } );
				let off = ( answer.Off || [] ).map( function ( plugin ) { return shown( plugin, false, debug ); } );
				controller.Offered = !!( debug && debug.Offered );
				controller.Plugins = running.concat( off );
				controller.Named = answer.Named.slice();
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
			load( false );
		};


		$scope.$on( 'changed', function ( broadcast, event )
		{
			if ( event && event.Kind === 'plugin-debug' && controller.Loaded )
			{
				load( true );
			}
		} );


		// Debugging started on a plugin, or stopped (plugin null). Refused, the list says why: with no Studio named,
		// how to name one.
		controller.Debug = async function ( plugin )
		{
			controller.Busy = true;
			controller.Problem = '';
			try
			{
				if ( plugin )
				{
					await Client.Post( root(), '/api/plugins/debug', { Project: controller.project.Id, Name: plugin.Name, Place: plugin.Place } );
				}
				else
				{
					await Client.Delete( root(), '/api/plugins/debug' );
				}
			}
			catch ( error )
			{
				controller.Problem = ( error && error.Body && error.Body.Error ) ? error.Body.Error : 'not done';
			}
			await load( true );
			controller.Busy = false;
			$scope.$applyAsync();
		};


		// A project's plugin turned on or off, saved as it is changed: its name is put at the end of the project's
		// list, or taken out of it. Refused, the list shows again what the project has.
		controller.Set = async function ( plugin )
		{
			let names = controller.Named.filter( function ( name ) { return name !== plugin.Name; } );
			if ( plugin.On )
			{
				names.push( plugin.Name );
			}
			controller.Busy = true;
			controller.Problem = '';
			try
			{
				await Client.Put( root(), '/api/projects/' + encodeURIComponent( controller.project.Id ), { Plugins: names } );
			}
			catch ( error )
			{
				controller.Problem = ( error && error.Body && error.Body.Error ) ? error.Body.Error : 'not saved';
			}
			await load( true );
			controller.Busy = false;
			$scope.$applyAsync();
		};
	} ],
} );
