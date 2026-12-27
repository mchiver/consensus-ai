'use strict';

// PluginWorld - what a plugin's script is handed, described once (plan Debugging Plugins, Step 3). Two readers:
// Plugins.js gives the engine the types (Types), so that a script may declare what it is handed
// ("Plan As PlanInfo"); PluginDebug.js gives the Studio the definitions (World), so that it offers the members
// while typing and marks none of them as unknown. The values themselves are made where the moments are
// (plugin_plan and plugin_thread of Operations.js); the members listed here are theirs, and a test holds the two
// together.
//
//   Types() -> { PlanInfo, ThreadInfo, ProjectInfo }: for each type a test of a value, as the engine's Runtime
//              takes them (its option types)
//   World( { Reach } ) -> { globals, types }: the definitions as the engine's Studio takes them. Reach: whether the
//              scripts are handed Files, Programs and Web; without it the three are left out.

function text( Name, Description )
{
	return { name: Name, kind: 'property', type: 'String', readOnly: true, description: Description };
}


function count( Name, Description )
{
	return { name: Name, kind: 'property', type: 'Long', readOnly: true, description: Description };
}


function flag( Name, Description )
{
	return { name: Name, kind: 'property', type: 'Boolean', readOnly: true, description: Description };
}


const PROJECT_MEMBERS = [
	text( 'Id', 'The project\'s id.' ),
	text( 'Name', 'The project\'s name.' ),
];

const PLAN_MEMBERS = [
	text( 'Id', 'The plan\'s id.' ),
	text( 'Title', 'The plan\'s title.' ),
	text( 'State', 'The plan\'s state. After a state change, the new one.' ),
	count( 'Revision', 'The number of the plan\'s text as it stands.' ),
	text( 'Created', 'When the plan was made.' ),
	text( 'Updated', 'When the plan last changed.' ),
	count( 'Threads', 'How many threads the plan has.' ),
	count( 'Contested', 'How many of its threads are contested.' ),
	count( 'Reopened', 'How many of its threads were opened again.' ),
	count( 'Resolved', 'How many of its threads are resolved and still to be applied.' ),
	count( 'Applied', 'How many of its threads are applied.' ),
	count( 'Detached', 'How many of its threads have lost their passage.' ),
	{ name: 'Project', kind: 'property', type: 'ProjectInfo', readOnly: true, description: 'The plan\'s project.' },
];

const THREAD_MEMBERS = [
	text( 'Id', 'The thread\'s id.' ),
	text( 'Status', 'contested or resolved.' ),
	flag( 'Reopened', 'Whether the thread was opened again.' ),
	flag( 'Detached', 'Whether the thread has lost its passage.' ),
	text( 'Anchor', 'The passage the thread is on; empty for a thread on the whole plan.' ),
	text( 'Created', 'When the thread was opened.' ),
	text( 'By', 'Who opened the thread.' ),
	text( 'Text', 'The words the thread was opened with.' ),
	count( 'Replies', 'How many replies the thread has, the opening one counted.' ),
	text( 'LastBy', 'Who spoke last.' ),
	text( 'LastText', 'The words of the last reply.' ),
];

const REACH_TYPES = [
	{
		name: 'FilesAccess',
		description: 'Files outside the script. A name that is no whole path is taken from the project\'s folder.',
		members: [
			{ name: 'Read', kind: 'method', params: [ 'name As String' ], returns: 'String', description: 'The text of a file.' },
			{ name: 'Write', kind: 'method', params: [ 'name As String', 'text As String' ], description: 'Writes a file, in place of what was there.' },
		],
	},
	{
		name: 'ProgramsAccess',
		description: 'Programs on this machine. A command runs in the project\'s folder.',
		members: [
			{ name: 'Run', kind: 'method', params: [ 'command As String' ], returns: 'String', description: 'Runs a command and gives what it printed.' },
		],
	},
	{
		name: 'WebAccess',
		description: 'Addresses on the internet.',
		members: [
			{ name: 'Get', kind: 'method', params: [ 'address As String' ], returns: 'String', description: 'The text an address answers with.' },
			{ name: 'Post', kind: 'method', params: [ 'address As String', 'text As String', 'Optional contentType As String' ], returns: 'String', description: 'Sends text to an address and gives the text of the answer.' },
		],
	},
];

const REACH_GLOBALS = [
	{ name: 'Files', type: 'FilesAccess', description: 'Reads and writes files. Consensus asks the person first.' },
	{ name: 'Programs', type: 'ProgramsAccess', description: 'Runs programs. Consensus asks the person first.' },
	{ name: 'Web', type: 'WebAccess', description: 'Reaches addresses on the internet. Consensus asks the person first.' },
];


//---------------------------------------------------------------------

// Whether a value is an object that has every member of a list.
function has_members( Value, Members )
{
	if ( !Value || typeof Value !== 'object' )
	{
		return false;
	}
	for ( let member of Members )
	{
		if ( !( member.name in Value ) )
		{
			return false;
		}
	}
	return true;
}


function Types()
{
	return {
		PlanInfo: function ( Value ) { return has_members( Value, PLAN_MEMBERS ); },
		ThreadInfo: function ( Value ) { return has_members( Value, THREAD_MEMBERS ); },
		ProjectInfo: function ( Value ) { return has_members( Value, PROJECT_MEMBERS ) && !( 'State' in Value ) && !( 'Status' in Value ); },
	};
}


function World( Options )
{
	let reach = !!( Options && Options.Reach );
	let types = [
		{ name: 'PlanInfo', description: 'A plan, as a plugin\'s procedure is handed it. Nothing of it can be changed.', members: PLAN_MEMBERS },
		{ name: 'ThreadInfo', description: 'A thread, as a plugin\'s procedure is handed it. Nothing of it can be changed.', members: THREAD_MEMBERS },
		{ name: 'ProjectInfo', description: 'The project of a plan.', members: PROJECT_MEMBERS },
	];
	let world = { globals: [], types: types };
	if ( reach )
	{
		world.globals = REACH_GLOBALS;
		world.types = types.concat( REACH_TYPES );
	}
	// a copy: the one who takes it may keep and change it
	return JSON.parse( JSON.stringify( world ) );
}


module.exports = {
	Types: Types,
	World: World,
};
