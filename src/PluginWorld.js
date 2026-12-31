'use strict';

// PluginWorld - what a plugin's script is handed, described once (plan Debugging Plugins, Step 3). Two readers:
// Plugins.js gives the engine the types (Types), so that a script may declare what it is handed
// ("Plan As PlanInfo"); PluginDebug.js gives the Studio the definitions (World), so that it offers the members
// while typing and marks none of them as unknown. The values themselves are made where the moments are
// (plugin_plan and plugin_thread of Operations.js); the members listed here are theirs, and a test holds the two
// together.
//
//   Types() -> { PlanInfo, ThreadInfo, ProjectInfo, PlaceInfo, ReplyInfo, PersonalityInfo, FolderInfo, RunInfo, UserInfo, LlmInfo }: for each type a test of a value, as the engine's Runtime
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
	text( 'Kind', 'plan or document.' ),
	text( 'Discretion', 'The plan\'s Discretion: assistant, partner or autonomous.' ),
	text( 'Pushback', 'The plan\'s Pushback: none, disagreement, haste or debate.' ),
	{ name: 'Project', kind: 'property', type: 'ProjectInfo', readOnly: true, description: 'The plan\'s project.' },
];

const PLACE_MEMBERS = [
	text( 'Kind', 'folder, plan or project: what the place is. A project is its root.' ),
	text( 'Id', 'The id of the folder, the plan or the project.' ),
	text( 'Name', 'The folder\'s name, the plan\'s title or the project\'s name.' ),
];

const REPLY_MEMBERS = [
	text( 'Id', 'The reply\'s id.' ),
	text( 'By', 'Who wrote the reply.' ),
	text( 'At', 'When it was written.' ),
	text( 'Text', 'The words of the reply.' ),
	flag( 'Objection', 'Whether the reply is an objection to a resolved thread.' ),
];

const PERSONALITY_MEMBERS = [
	text( 'Discretion', 'assistant, partner or autonomous.' ),
	text( 'Pushback', 'none, disagreement, haste or debate.' ),
];

const FOLDER_MEMBERS = [
	text( 'Id', 'The folder\'s id.' ),
	text( 'Name', 'The folder\'s name.' ),
	count( 'Items', 'How many folders, plans and documents the folder holds itself.' ),
	{ name: 'Project', kind: 'property', type: 'ProjectInfo', readOnly: true, description: 'The folder\'s project.' },
];

const RUN_MEMBERS = [
	text( 'Id', 'The run\'s id.' ),
	text( 'Status', 'queued, running, done, failed or stopped.' ),
	text( 'Task', 'The name of the task that was pressed.' ),
	text( 'Llm', 'The name of the LLM connection the run goes through.' ),
	text( 'PlanId', 'The id of the plan the run is on; empty for a run on the project.' ),
	text( 'PlanTitle', 'The title of that plan; empty for a run on the project.' ),
	text( 'By', 'Who pressed it.' ),
	text( 'Started', 'When it began to run; empty for a run that never did.' ),
	text( 'Ended', 'When it ended; empty while it runs.' ),
	text( 'Error', 'Why it failed or was stopped; empty otherwise.' ),
	{ name: 'Project', kind: 'property', type: 'ProjectInfo', readOnly: true, description: 'The run\'s project.' },
];

const USER_MEMBERS = [
	text( 'Id', 'The account\'s id.' ),
	text( 'Login', 'The account\'s login.' ),
	text( 'Display', 'The name the account is shown under.' ),
	text( 'Type', 'owner, user or service.' ),
	flag( 'Manager', 'Whether the account is a Manager.' ),
];

const LLM_MEMBERS = [
	text( 'Id', 'The connection\'s id.' ),
	text( 'Name', 'The connection\'s name.' ),
	text( 'Kind', 'The kind of service it reaches.' ),
	text( 'Model', 'The model it asks for.' ),
	text( 'Url', 'The address of the service.' ),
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
		ProjectInfo: function ( Value ) { return has_members( Value, PROJECT_MEMBERS ) && !( 'State' in Value ) && !( 'Status' in Value ) && !( 'Kind' in Value ) && !( 'Items' in Value ); },
		PlaceInfo: function ( Value ) { return has_members( Value, PLACE_MEMBERS ) && !( 'Title' in Value ) && !( 'Model' in Value ); },
		ReplyInfo: function ( Value ) { return has_members( Value, REPLY_MEMBERS ) && !( 'Status' in Value ); },
		PersonalityInfo: function ( Value ) { return has_members( Value, PERSONALITY_MEMBERS ) && !( 'Id' in Value ); },
		FolderInfo: function ( Value ) { return has_members( Value, FOLDER_MEMBERS ) && !( 'Title' in Value ); },
		RunInfo: function ( Value ) { return has_members( Value, RUN_MEMBERS ); },
		UserInfo: function ( Value ) { return has_members( Value, USER_MEMBERS ); },
		LlmInfo: function ( Value ) { return has_members( Value, LLM_MEMBERS ); },
	};
}


function World( Options )
{
	let reach = !!( Options && Options.Reach );
	let types = [
		{ name: 'PlanInfo', description: 'A plan, as a plugin\'s procedure is handed it. Nothing of it can be changed.', members: PLAN_MEMBERS },
		{ name: 'ThreadInfo', description: 'A thread, as a plugin\'s procedure is handed it. Nothing of it can be changed.', members: THREAD_MEMBERS },
		{ name: 'ProjectInfo', description: 'The project of a plan.', members: PROJECT_MEMBERS },
		{ name: 'PlaceInfo', description: 'A place in a project\'s tree: a folder, a plan that holds Subplans, or the project for its root.', members: PLACE_MEMBERS },
		{ name: 'ReplyInfo', description: 'A reply on a thread, as a plugin\'s procedure is handed it.', members: REPLY_MEMBERS },
		{ name: 'PersonalityInfo', description: 'A plan\'s Personality as it is about to be.', members: PERSONALITY_MEMBERS },
		{ name: 'FolderInfo', description: 'A folder of a project\'s tree, as a plugin\'s procedure is handed it.', members: FOLDER_MEMBERS },
		{ name: 'RunInfo', description: 'A run of an LLM connection, as a plugin\'s procedure is handed it.', members: RUN_MEMBERS },
		{ name: 'UserInfo', description: 'An account of this server, as a plugin\'s procedure is handed it.', members: USER_MEMBERS },
		{ name: 'LlmInfo', description: 'An LLM connection, as a plugin\'s procedure is handed it; never its Key.', members: LLM_MEMBERS },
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
