'use strict';

// plugin-debugging - the mark in the title bar that says a plugin is being debugged (plan Debugging Plugins, Step 2),
// so that nobody wonders why a state change or a resolve waits: while a script of that plugin is held in the Studio,
// its moment waits with it. The mark only says so; debugging is started and stopped in Project settings.
//
// Interface:
//   <plugin-debugging></plugin-debugging>
//   reads Roots.List: the debugging of every root whose Me is its Administrator (GET /api/plugins/debug)
//   hears 'changed' with an event of Kind 'plugin-debug', and reads again; reports nothing

angular.module( 'Consensus' ).component( 'pluginDebugging', {
	templateUrl: '/components/plugin-debugging/plugin-debugging.html',
	controller: [ '$scope', 'Client', 'Roots', function ( $scope, Client, Roots )
	{
		let controller = this;
		controller.Debugging = null;		// the plugin being debugged: { Name, Place, Title, Connected }


		async function load()
		{
			let found = null;
			for ( let root of Roots.List )
			{
				if ( found || !root || !root.Me || !root.Me.Admin )
				{
					continue;
				}
				try
				{
					let answer = await Client.Get( root, '/api/plugins/debug' );
					found = ( answer.Debug && answer.Debug.Debugging ) || null;
				}
				catch ( error )
				{
					// a root that does not answer, or was started before this was built, debugs nothing
				}
			}
			controller.Debugging = found;
			$scope.$applyAsync();
		}


		controller.$onInit = function ()
		{
			load();
		};


		$scope.$on( 'changed', function ( broadcast, event )
		{
			if ( event && ( event.Kind === 'plugin-debug' || event.Settings || event.Kind === 'users' ) )
			{
				load();
			}
		} );


		// What the mark says when pointed at.
		controller.Title = function ()
		{
			let debugging = controller.Debugging;
			if ( !debugging )
			{
				return '';
			}
			let where = debugging.Connected ? 'is open in the Studio' : 'is being opened in the Studio';
			return 'The plugin ' + debugging.Title + ' ' + where + '. While a script of it is held there, the state change or the resolve it was run for waits. Stop debugging in Project settings.';
		};
	} ],
} );
