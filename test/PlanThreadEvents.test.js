'use strict';

// The events of a plan and of a thread (plan The Model's Events, Step 2) through the API of a one-project server
// started on port 0 over a temporary folder, heard by BASIC plugins: every row of the plan's tables. A procedure
// told after an act says what it was handed by a fault it raises on purpose (a script has no other way out; the
// faults are served by GET /api/plugins); a procedure asked before an act says it in the sentence it refuses with,
// and the act is then looked for in the store, which must be as it was. Last, the definition is walked: an
// operation that changes something names its events, or stands in the list of the ones still to come.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );
const OPERATIONS = require( '../src/Operations.js' );

// Told after: each procedure raises what it was handed.
const TELLER = [
	'Option Explicit',
	'',
	'Sub Plan_Created(Plan, By)',
	'    Err.Raise 1000, , "created " & Plan.Title & " a " & Plan.Kind & " in " & Plan.Project.Name & " state " & Plan.State',
	'End Sub',
	'Sub Plan_Renamed(Plan, OldTitle, By)',
	'    Err.Raise 1000, , "renamed " & Plan.Title & " from " & OldTitle',
	'End Sub',
	'Sub Plan_TextChanged(Plan, By)',
	'    Err.Raise 1000, , "text of " & Plan.Title & " at revision " & Plan.Revision',
	'End Sub',
	'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
	'    Err.Raise 1000, , "state " & FromState & ">" & ToState & " now " & Plan.State',
	'End Sub',
	'Sub Plan_PersonalityChanged(Plan, By)',
	'    Err.Raise 1000, , "personality " & Plan.Discretion & " " & Plan.Pushback',
	'End Sub',
	'Sub Plan_Archived(Plan, By)',
	'    Err.Raise 1000, , "archived " & Plan.Title',
	'End Sub',
	'Sub Plan_Restored(Plan, By)',
	'    Err.Raise 1000, , "restored " & Plan.Title',
	'End Sub',
	'Sub Plan_Trashed(Plan, By)',
	'    Err.Raise 1000, , "trashed " & Plan.Title',
	'End Sub',
	'Sub Plan_Moved(Plan, FromPlace, By)',
	'    Err.Raise 1000, , "moved " & Plan.Title & " from the " & FromPlace.Kind & " " & FromPlace.Name',
	'End Sub',
	'Sub Plan_Copied(Plan, Copy, By)',
	'    Dim Same',
	'    Same = "another id"',
	'    If Copy.Id = Plan.Id Then Same = "the same id"',
	'    Err.Raise 1000, , "copied " & Plan.Title & " as " & Copy.Title & " with " & Same',
	'End Sub',
	'Sub Thread_Opened(Plan, Thread, By)',
	'    Dim Known',
	'    Known = "an id"',
	'    If Thread.Id = "" Then Known = "no id"',
	'    Err.Raise 1000, , "opened on [" & Thread.Anchor & "] with " & Known & ": " & Thread.Text & " (" & Plan.Threads & " in the plan)"',
	'End Sub',
	'Sub Thread_Replied(Plan, Thread, Reply, By)',
	'    Dim Kind',
	'    Kind = "a reply"',
	'    If Reply.Objection Then Kind = "an objection"',
	'    Err.Raise 1000, , "replied " & Kind & ": " & Reply.Text & " (" & Thread.Replies & " replies)"',
	'End Sub',
	'Sub Thread_Resolved(Plan, Thread, By)',
	'    Err.Raise 1000, , "resolved, now " & Thread.Status',
	'End Sub',
	'Sub Thread_Applied(Plan, Thread, By)',
	'    Err.Raise 1000, , "applied, plan applied " & Plan.Applied & " at revision " & Plan.Revision',
	'End Sub',
	'Sub Thread_Moved(Plan, Thread, By)',
	'    Err.Raise 1000, , "thread moved to [" & Thread.Anchor & "]"',
	'End Sub',
	'Sub Thread_Deleted(Plan, Thread, By)',
	'    Err.Raise 1000, , "thread deleted: " & Thread.Text & " (" & Plan.Threads & " left)"',
	'End Sub',
].join( '\n' );

// Asked before: each procedure refuses, saying what it was handed.
const REFUSER = [
	'Option Explicit',
	'',
	'Function Plan_BeforeCreate(Project, Title, Kind, Place, By)',
	'    Plan_BeforeCreate = "no " & Kind & " " & Title & " in " & Project.Name & " at the " & Place.Kind & " " & Place.Name',
	'End Function',
	'Function Plan_BeforeRename(Plan, NewTitle, By)',
	'    Plan_BeforeRename = "no rename of " & Plan.Title & " to " & NewTitle',
	'End Function',
	'Function Plan_BeforeTextChange(Plan, NewText, By)',
	'    Plan_BeforeTextChange = "no text for " & Plan.Title & " at revision " & Plan.Revision & ": " & NewText',
	'End Function',
	'Function Plan_BeforeStateChange(Plan, FromState, ToState, By)',
	'    Plan_BeforeStateChange = "no state " & FromState & ">" & ToState',
	'End Function',
	'Function Plan_BeforePersonalityChange(Plan, NewPersonality, By)',
	'    Plan_BeforePersonalityChange = "no personality " & NewPersonality.Discretion & " " & NewPersonality.Pushback & " over " & Plan.Pushback',
	'End Function',
	'Function Plan_BeforeArchive(Plan, By)',
	'    Plan_BeforeArchive = "no archive of " & Plan.Title',
	'End Function',
	'Function Plan_BeforeRestore(Plan, By)',
	'    Plan_BeforeRestore = "no restore of " & Plan.Title',
	'End Function',
	'Function Plan_BeforeTrash(Plan, By)',
	'    Plan_BeforeTrash = "no trash for " & Plan.Title',
	'End Function',
	'Function Plan_BeforeMove(Plan, Place, By)',
	'    Plan_BeforeMove = "no move of " & Plan.Title & " to the " & Place.Kind & " " & Place.Name',
	'End Function',
	'Function Plan_BeforeCopy(Plan, Place, By)',
	'    Plan_BeforeCopy = "no copy of " & Plan.Title & " to the " & Place.Kind & " " & Place.Name',
	'End Function',
	'Function Thread_BeforeOpen(Plan, Thread, By)',
	'    Dim Known',
	'    Known = "an id"',
	'    If Thread.Id = "" Then Known = "no id"',
	'    Thread_BeforeOpen = "no thread on [" & Thread.Anchor & "] with " & Known & ": " & Thread.Text',
	'End Function',
	'Function Thread_BeforeReply(Plan, Thread, Text, By)',
	'    Thread_BeforeReply = "no reply after " & Thread.Replies & ": " & Text',
	'End Function',
	'Function Thread_BeforeResolve(Plan, Thread, By)',
	'    Thread_BeforeResolve = "no resolve of a " & Thread.Status & " thread"',
	'End Function',
	'Function Thread_BeforeApply(Plan, Thread, Outcome, NewText, By)',
	'    Thread_BeforeApply = "no apply: " & Outcome & " / " & NewText',
	'End Function',
	'Function Thread_BeforeMove(Plan, Thread, Passage, By)',
	'    Thread_BeforeMove = "no move from [" & Thread.Anchor & "] to [" & Passage & "]"',
	'End Function',
	'Function Thread_BeforeDelete(Plan, Thread, By)',
	'    Thread_BeforeDelete = "no delete of: " & Thread.Text',
	'End Function',
].join( '\n' );

// An apply that changes the text is two things: this one lets the thread's event go and refuses the text's.
const TEXT_KEEPER = [
	'Function Plan_BeforeTextChange(Plan, NewText, By)',
	'    Plan_BeforeTextChange = "the text stays"',
	'End Function',
].join( '\n' );

// The operations that change something and raise no event yet, with the step of the plan that gives them theirs.
// The list only shrinks: an operation in it that names events fails the test, as does one outside it that names none.
const STILL_TO_COME = {
	// Step 3: a folder, a run, a project and the trash
	create_folder: 3, rename_folder: 3, delete_folder: 3, start_run: 3, stop_run: 3, delete_run: 3, package_run: 3,
	update_project: 3, set_roles: 3, write_interaction: 3, empty_trash: 3,
	// Step 4: what belongs to no project
	create_project: 4, delete_project: 4, import_project: 4, mount_project: 4, move_project: 4,
	create_user: 4, update_user: 4, delete_user: 4, mint_token: 4, instructions_token: 4, revoke_token: 4,
	create_llm: 4, update_llm: 4, delete_llm: 4, write_settings: 4, write_view: 4,
	answer_plugin_question: 4, forget_plugin_answer: 4,
};

// The operations that are no GET and change nothing a listener is told of: they ask a service, or are the application's.
const CHANGES_NOTHING = [ 'check_llm', 'check_saved_llm', 'debug_plugin', 'stop_plugin_debug' ];


async function call( server, method, path, body, as_llm )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	if ( as_llm )
	{
		headers[ 'X-Consensus-Service' ] = 'llm';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


// A one-project server over a temporary folder, with the plugins given written into the project; Name( names ) says
// which of them run. Told( count ) is what the procedures run after an act said, the oldest first, waited for until
// there are count of them.
async function scene( t, plugins )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-events-' ) );
	let folder = PATH.join( root, 'project' );
	FS.mkdirSync( folder );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true } );
	} );
	let project = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
	for ( let name of Object.keys( plugins ) )
	{
		let home = PATH.join( folder, '.consensus', 'plugins', name );
		FS.mkdirSync( home, { recursive: true } );
		FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
		FS.writeFileSync( PATH.join( home, 'Script.bas' ), plugins[ name ] );
	}
	async function name( names )
	{
		let named = await call( server, 'PUT', '/api/projects/' + project.Id, { Plugins: names } );
		ASSERT.equal( named.Status, 200, JSON.stringify( named.Body ) );
	}
	async function told( count )
	{
		let messages = [];
		for ( let attempt = 0; attempt < 150; attempt++ )
		{
			let listed = ( await call( server, 'GET', '/api/plugins' ) ).Body;
			messages = [];
			for ( let plugin of listed.Plugins )
			{
				for ( let fault of plugin.Faults )
				{
					messages.unshift( fault.Message.replace( /^error 1000: /, '' ) );
				}
			}
			if ( messages.length >= count )
			{
				break;
			}
			await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
		}
		return messages;
	}
	return { Server: server, Project: project, Folder: folder, Name: name, Told: told };
}


// An act that is expected to go through: its body.
async function done( made, method, path, body, as_llm )
{
	let answer = await call( made.Server, method, path, body, as_llm );
	ASSERT.ok( answer.Status === 200 || answer.Status === 201, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	return answer.Body;
}


// An act that a plugin is expected to refuse: 409 with the plugin's sentence and its name.
async function refused( made, sentence, method, path, body, as_llm )
{
	let answer = await call( made.Server, method, path, body, as_llm );
	ASSERT.equal( answer.Status, 409, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	ASSERT.equal( answer.Body.Error, sentence );
}


// The plan, the threads and the project's tree as they are kept, for comparing before and after a refusal.
async function kept( made, plan_ids )
{
	let state = { Projects: ( await done( made, 'GET', '/api/projects' ) ).Projects.map( function ( project ) { return { Items: project.Items, Archive: project.Archive }; } ), Plans: [] };
	for ( let id of plan_ids )
	{
		let read = await call( made.Server, 'GET', '/api/plans/' + id );
		state.Plans.push( ( read.Status === 200 ) ? { Plan: read.Body.Plan, Text: read.Body.Text, Threads: read.Body.Threads } : read.Status );
	}
	return JSON.parse( JSON.stringify( state ) );
}


//---------------------------------------------------------------------

TEST( 'every change of a plan and of a thread is told after it, with what the tables say it is handed, in the order it happened', async function ( t )
{
	let made = await scene( t, { teller: TELLER } );
	await made.Name( [ 'teller' ] );
	let expected = [];
	async function heard( lines )
	{
		expected = expected.concat( lines );
		ASSERT.deepEqual( await made.Told( expected.length ), expected );
	}
	let project_name = made.Project.Name;

	// A plan: made, renamed, its text, its Personality, its state.
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph to talk about.\n\nAnother one after it.\n', Project: made.Project.Id } ) ).Plan;
	await heard( [ 'created Alpha a plan in ' + project_name + ' state Draft' ] );
	await done( made, 'PUT', '/api/plans/' + plan.Id, { Title: 'Beta' } );
	await heard( [ 'renamed Beta from Alpha' ] );
	await done( made, 'PUT', '/api/plans/' + plan.Id, { Title: 'Beta' } );
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/text', { Text: 'One paragraph to talk about.\n\nAnother one after it.\n\nA third.\n', Revision: 1 } );
	await heard( [ 'text of Beta at revision 2' ] );
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Pushback: 'debate' } } );
	await heard( [ 'personality partner debate' ] );
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	await heard( [ 'state Draft>Plan now Plan' ] );

	// A thread: opened by an agent, replied to, moved, resolved, applied with a change of the text, deleted.
	let thread = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Is this the one?', Anchor: { Text: 'One paragraph' } }, true ) ).Thread;
	await heard( [ 'opened on [One paragraph] with an id: Is this the one? (1 in the plan)' ] );
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'It is.' } );
	await heard( [ 'replied a reply: It is. (2 replies)' ] );
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/anchor', { Anchor: { Text: 'A third' } } );
	await heard( [ 'thread moved to [A third]' ] );
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve', {} );
	await heard( [ 'resolved, now resolved' ] );
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/apply', { Outcome: 'It is the one.', Text: 'One paragraph to talk about.\n\nA third, settled.\n', Revision: 2 }, true );
	await heard( [ 'applied, plan applied 1 at revision 3', 'text of Beta at revision 3' ] );
	await done( made, 'DELETE', '/api/plans/' + plan.Id + '/threads/' + thread.Id );
	await heard( [ 'thread deleted: Is this the one? (0 left)' ] );

	// A thread posted resolved, and a reply that resolves: two events each, in their order.
	let quick = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Noted.', Resolve: true } ) ).Thread;
	await heard( [ 'opened on [] with an id: Noted. (1 in the plan)', 'resolved, now resolved' ] );
	let asked = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'And this?' }, true ) ).Thread;
	await heard( [ 'opened on [] with an id: And this? (2 in the plan)' ] );
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + asked.Id + '/replies', { Text: 'Yes.', Resolve: true } );
	await heard( [ 'replied a reply: Yes. (2 replies)', 'resolved, now resolved' ] );
	// An apply that leaves the text as it is raises the thread's event alone.
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + quick.Id + '/apply', { Outcome: 'Noted.' }, true );
	await heard( [ 'applied, plan applied 1 at revision 3' ] );

	// In the tree: moved into a folder and out again, copied, archived, restored, trashed.
	let folder = ( await done( made, 'POST', '/api/projects/' + made.Project.Id + '/folders', { Name: 'Shelf' } ) ).Folder;
	await done( made, 'POST', '/api/items/' + plan.Id + '/move', { Project: made.Project.Id, Parent: folder.Id } );
	await heard( [ 'moved Beta from the project ' + project_name ] );
	await done( made, 'POST', '/api/items/' + plan.Id + '/move', { Project: made.Project.Id } );
	await heard( [ 'moved Beta from the folder Shelf' ] );
	let copy = ( await done( made, 'POST', '/api/items/' + plan.Id + '/copy', { Project: made.Project.Id, Parent: folder.Id } ) ).Node;
	await heard( [ 'copied Beta as Beta (copy) with another id' ] );
	await done( made, 'POST', '/api/items/' + plan.Id + '/archive', {} );
	await heard( [ 'archived Beta' ] );
	await done( made, 'POST', '/api/items/' + plan.Id + '/restore', {} );
	await heard( [ 'restored Beta' ] );
	await done( made, 'DELETE', '/api/plans/' + copy.Id );
	await heard( [ 'trashed Beta (copy)' ] );

	// A document is a plan of another Kind: its events are the plan's. A folder that moves raises none yet.
	let document = ( await done( made, 'POST', '/api/plans', { Title: 'Notes', Text: 'Words.\n', Kind: 'document', Project: made.Project.Id } ) ).Plan;
	await heard( [ 'created Notes a document in ' + project_name + ' state ' ] );
	await done( made, 'PUT', '/api/plans/' + document.Id + '/text', { Text: 'Other words.\n', Revision: 1 } );
	await heard( [ 'text of Notes at revision 2' ] );
	let other = ( await done( made, 'POST', '/api/projects/' + made.Project.Id + '/folders', { Name: 'Other' } ) ).Folder;
	await done( made, 'POST', '/api/items/' + other.Id + '/move', { Project: made.Project.Id, Parent: folder.Id } );
	await done( made, 'POST', '/api/plans', { Title: 'Last', Project: made.Project.Id, Parent: plan.Id } );
	await heard( [ 'created Last a plan in ' + project_name + ' state Draft' ] );
} );


TEST( 'every change of a plan and of a thread is asked about before it: a refusal answers the plugin\'s sentence and leaves the store as it was', async function ( t )
{
	let made = await scene( t, { refuser: REFUSER } );
	let project_name = made.Project.Name;

	// What there is to act on, made while no plugin runs.
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph to talk about.\n\nAnother one after it.\n', Project: made.Project.Id } ) ).Plan;
	let folder = ( await done( made, 'POST', '/api/projects/' + made.Project.Id + '/folders', { Name: 'Shelf' } ) ).Folder;
	let open = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Is this the one?', Anchor: { Text: 'One paragraph' } }, true ) ).Thread;
	let settled = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Noted.', Resolve: true } ) ).Thread;
	let shelved = ( await done( made, 'POST', '/api/plans', { Title: 'Old', Text: 'Kept.\n', Project: made.Project.Id } ) ).Plan;
	await done( made, 'POST', '/api/items/' + shelved.Id + '/archive', {} );
	let before = await kept( made, [ plan.Id, shelved.Id ] );

	await made.Name( [ 'refuser' ] );
	let threads = '/api/plans/' + plan.Id + '/threads';
	await refused( made, 'no plan Gamma in ' + project_name + ' at the folder Shelf', 'POST', '/api/plans', { Title: 'Gamma', Project: made.Project.Id, Parent: folder.Id } );
	await refused( made, 'no plan Delta in ' + project_name + ' at the plan Alpha', 'POST', '/api/plans', { Title: 'Delta', Project: made.Project.Id, Parent: plan.Id } );
	await refused( made, 'no document Notes in ' + project_name + ' at the folder Context', 'POST', '/api/plans', { Title: 'Notes', Kind: 'document', Project: made.Project.Id } );
	await refused( made, 'no rename of Alpha to Beta', 'PUT', '/api/plans/' + plan.Id, { Title: 'Beta' } );
	await refused( made, 'no text for Alpha at revision 1: New words.', 'PUT', '/api/plans/' + plan.Id + '/text', { Text: 'New words.', Revision: 1 } );
	await refused( made, 'no state Draft>Plan', 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	await refused( made, 'no personality autonomous haste over haste', 'PUT', '/api/plans/' + plan.Id + '/personality', { Personality: { Discretion: 'autonomous' } } );
	await refused( made, 'no archive of Alpha', 'POST', '/api/items/' + plan.Id + '/archive', {} );
	await refused( made, 'no restore of Old', 'POST', '/api/items/' + shelved.Id + '/restore', {} );
	await refused( made, 'no trash for Alpha', 'DELETE', '/api/plans/' + plan.Id );
	await refused( made, 'no move of Alpha to the folder Shelf', 'POST', '/api/items/' + plan.Id + '/move', { Project: made.Project.Id, Parent: folder.Id } );
	await refused( made, 'no copy of Alpha to the project ' + project_name, 'POST', '/api/items/' + plan.Id + '/copy', { Project: made.Project.Id } );
	await refused( made, 'no thread on [Another one] with no id: And here?', 'POST', threads, { Text: 'And here?', Anchor: { Text: 'Another one' } }, true );
	await refused( made, 'no reply after 1: It is.', 'POST', threads + '/' + open.Id + '/replies', { Text: 'It is.' } );
	await refused( made, 'no resolve of a contested thread', 'POST', threads + '/' + open.Id + '/resolve', {} );
	await refused( made, 'no apply: Done. / One paragraph, settled.', 'POST', threads + '/' + settled.Id + '/apply', { Outcome: 'Done.', Text: 'One paragraph, settled.', Revision: 1 }, true );
	await refused( made, 'no apply: Done. /', 'POST', threads + '/' + settled.Id + '/apply', { Outcome: 'Done.' }, true );
	await refused( made, 'no move from [One paragraph] to [Another one]', 'POST', threads + '/' + open.Id + '/anchor', { Anchor: { Text: 'Another one' } } );
	await refused( made, 'no delete of: Is this the one?', 'DELETE', threads + '/' + open.Id );

	// What is refused for a reason of its own never reaches a plugin: the refusal is the operation's.
	let stale = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/text', { Text: 'New words.', Revision: 7 } );
	ASSERT.equal( stale.Status, 409 );
	ASSERT.match( stale.Body.Error, /^the text changed since revision 7/ );
	let lost = await call( made.Server, 'POST', threads, { Text: 'Where?', Anchor: { Text: 'words that are not there' } }, true );
	ASSERT.equal( lost.Status, 400 );
	// A change that changes nothing asks nobody.
	await done( made, 'PUT', '/api/plans/' + plan.Id, { Title: 'Alpha' } );
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Draft' } );

	await made.Name( [] );
	let after = await kept( made, [ plan.Id, shelved.Id ] );
	// The two changes that changed nothing still moved the plan's Updated.
	before.Plans[ 0 ].Plan.Updated = after.Plans[ 0 ].Plan.Updated;
	before.Projects = after.Projects = null;
	ASSERT.deepEqual( after, before, 'nothing was written by a refused act' );
	let tree = ( await done( made, 'GET', '/api/projects' ) ).Projects[ 0 ];
	ASSERT.equal( JSON.stringify( tree.Items ).includes( 'Gamma' ), false );
	ASSERT.equal( tree.Archive.length, 1, 'the archived plan is still archived' );
	ASSERT.equal( ( await done( made, 'GET', '/api/trash' ) ).Plans.length, 0 );
} );


TEST( 'an apply that changes the text is two things: a refusal of the text\'s event refuses the apply', async function ( t )
{
	let made = await scene( t, { keeper: TEXT_KEEPER } );
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: made.Project.Id } ) ).Plan;
	let thread = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Noted.', Resolve: true } ) ).Thread;
	await made.Name( [ 'keeper' ] );
	await refused( made, 'the text stays', 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/apply', { Outcome: 'Done.', Text: 'Other words.\n', Revision: 1 }, true );
	let read = await done( made, 'GET', '/api/plans/' + plan.Id );
	ASSERT.equal( read.Text, 'One paragraph.\n' );
	ASSERT.equal( read.Threads[ 0 ].Applied, null );
	// The outcome alone changes no text, so the text's event is not raised.
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/apply', { Outcome: 'Done.' }, true );
} );


TEST( 'a plugin that cannot be loaded refuses a state change and a resolve, and nothing else', async function ( t )
{
	let made = await scene( t, { 'half-done': 'Function Plan_BeforeRename(Plan\nEnd Function' } );
	await made.Name( [ 'half-done' ] );
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: made.Project.Id } ) ).Plan;
	await done( made, 'PUT', '/api/plans/' + plan.Id, { Title: 'Beta' } );
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/text', { Text: 'Two paragraphs.\n', Revision: 1 } );
	let thread = ( await done( made, 'POST', '/api/plans/' + plan.Id + '/threads', { Text: 'Is this it?' }, true ) ).Thread;
	await done( made, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/replies', { Text: 'It is.' } );
	let state = await call( made.Server, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	ASSERT.equal( state.Status, 409 );
	ASSERT.match( state.Body.Error, /^The plugin "half-done" could not be loaded \(/ );
	let resolve = await call( made.Server, 'POST', '/api/plans/' + plan.Id + '/threads/' + thread.Id + '/resolve', {} );
	ASSERT.equal( resolve.Status, 409 );
	ASSERT.match( resolve.Body.Error, /^The plugin "half-done" could not be loaded \(/ );
} );


TEST( 'GET /api/plugins names every event, and shows the procedures a plugin has of them', async function ( t )
{
	let made = await scene( t, { teller: TELLER, refuser: REFUSER } );
	await made.Name( [ 'teller', 'refuser' ] );
	let listed = await done( made, 'GET', '/api/plugins' );
	let names = [];
	for ( let operation of OPERATIONS.Definition() )
	{
		for ( let name of operation.Events )
		{
			if ( !names.includes( name ) )
			{
				names.push( name );
			}
		}
	}
	ASSERT.deepEqual( listed.Events, names );
	ASSERT.equal( listed.Plugins[ 0 ].Problem, null );
	ASSERT.equal( listed.Plugins[ 1 ].Problem, null );
	let had = listed.Plugins[ 0 ].Procedures.concat( listed.Plugins[ 1 ].Procedures ).sort();
	ASSERT.deepEqual( had, names.filter( function ( name ) { return name !== 'Thread_WaitingOnPerson'; } ).sort(), 'the two plugins have a procedure for every event but one' );
} );


//---------------------------------------------------------------------

TEST( 'nothing forgotten: an operation that changes something names its events, or is one of those still to come', function ()
{
	let seen = [];
	for ( let operation of OPERATIONS.Definition() )
	{
		ASSERT.ok( Array.isArray( operation.Events ), operation.Name + ' has Events' );
		for ( let name of operation.Events )
		{
			ASSERT.match( name, /^[A-Z][A-Za-z]+_[A-Z][A-Za-z]+$/, operation.Name + ' names ' + name );
			seen.push( name );
		}
		if ( operation.Method === 'GET' )
		{
			ASSERT.deepEqual( operation.Events, [], operation.Name + ' only reads and raises nothing' );
			continue;
		}
		if ( CHANGES_NOTHING.includes( operation.Name ) )
		{
			ASSERT.deepEqual( operation.Events, [], operation.Name + ' changes nothing a listener is told of' );
			continue;
		}
		if ( STILL_TO_COME[ operation.Name ] )
		{
			ASSERT.deepEqual( operation.Events, [], operation.Name + ' names events now: take it out of the list of those still to come' );
			continue;
		}
		ASSERT.ok( operation.Events.length > 0, operation.Name + ' changes something and names no event' );
	}
	for ( let name of Object.keys( STILL_TO_COME ) )
	{
		ASSERT.ok( OPERATIONS.Definition().some( function ( operation ) { return operation.Name === name; } ), name + ' is an operation' );
	}
	// Every before has its after, save the one event that has no before.
	for ( let name of seen )
	{
		if ( name.includes( '_Before' ) )
		{
			let object = name.split( '_' )[ 0 ];
			ASSERT.ok( seen.some( function ( other ) { return other.startsWith( object + '_' ) && !other.includes( '_Before' ); } ), name + ' has an after' );
		}
	}
} );
