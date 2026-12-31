'use strict';

// The events of what belongs to no project (plan The Model's Events, Step 4): projects made, deleted, imported,
// mounted and ordered, accounts, tokens, LLM connections, the settings and the answers given to plugins. They are
// heard by the machine's plugins alone. Through the API of a server started on port 0 over a temporary data
// folder, which is also the machine's folder: its plugins.json names the machine's plugins. As in
// PlanThreadEvents.test.js: a procedure told after an act says what it was handed by a fault it raises on purpose,
// one asked before an act says it in the sentence it refuses with, and what is kept is then compared with what it was.

const TEST = require( 'node:test' );
const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const SERVER = require( '../src/Server.js' );

// Told after: each procedure raises what it was handed.
const TELLER = [
	'Option Explicit',
	'',
	'Sub Project_Created(Project, By)',
	'    Err.Raise 1000, , "project created " & Project.Name',
	'End Sub',
	'Sub Project_Deleted(Project, By)',
	'    Err.Raise 1000, , "project deleted " & Project.Name',
	'End Sub',
	'Sub Project_Imported(Project, By)',
	'    Err.Raise 1000, , "project imported " & Project.Name',
	'End Sub',
	'Sub Project_Mounted(Project, Mounted, By)',
	'    Err.Raise 1000, , "project mounted " & Project.Name & " " & Mounted',
	'End Sub',
	'Sub Project_Moved(Project, By)',
	'    Err.Raise 1000, , "project moved " & Project.Name',
	'End Sub',
	'Sub User_Created(User, By)',
	'    Err.Raise 1000, , "user created " & User.Login & " a " & User.Type & " by " & By',
	'End Sub',
	'Sub User_Changed(User, By)',
	'    Err.Raise 1000, , "user changed " & User.Login & " shown as " & User.Display',
	'End Sub',
	'Sub User_Deleted(User, By)',
	'    Err.Raise 1000, , "user deleted " & User.Login',
	'End Sub',
	'Sub Token_Minted(User, Name, By)',
	'    Err.Raise 1000, , "token minted " & Name & " for " & User.Login',
	'End Sub',
	'Sub Token_Revoked(User, Name, By)',
	'    Err.Raise 1000, , "token revoked " & Name & " of " & User.Login',
	'End Sub',
	'Sub Llm_Created(Llm, By)',
	'    Err.Raise 1000, , "llm created " & Llm.Name & " a " & Llm.Kind & " asking " & Llm.Model',
	'End Sub',
	'Sub Llm_Changed(Llm, By)',
	'    Err.Raise 1000, , "llm changed " & Llm.Name & " asking " & Llm.Model',
	'End Sub',
	'Sub Llm_Deleted(Llm, By)',
	'    Err.Raise 1000, , "llm deleted " & Llm.Name',
	'End Sub',
	'Sub Settings_Changed(Changes, By)',
	'    Err.Raise 1000, , "settings changed: " & Changes',
	'End Sub',
	'Sub Plugin_Answered(Plugin, Question, Allowed, By)',
	'    Err.Raise 1000, , "answered " & Plugin & " to " & Question & ": " & Allowed',
	'End Sub',
	'Sub Plugin_AnswerForgotten(Plugin, Answer, By)',
	'    Err.Raise 1000, , "forgotten " & Plugin & " to " & Answer',
	'End Sub',
	// The events of a project are the project's plugins' and the machine's: this one is of a plan.
	'Sub Plan_Created(Plan, By)',
	'    Err.Raise 1000, , "plan created " & Plan.Title & " in " & Plan.Project.Name',
	'End Sub',
].join( '\n' );

// Asked before: each function refuses with what it was handed.
const REFUSER = [
	'Option Explicit',
	'',
	'Function Project_BeforeCreate(Name, Path, By)',
	'    Project_BeforeCreate = "no project " & Name',
	'End Function',
	'Function Project_BeforeDelete(Project, By)',
	'    Project_BeforeDelete = "no delete of the project " & Project.Name',
	'End Function',
	'Function Project_BeforeImport(Name, How, By)',
	'    Project_BeforeImport = "no import of " & Name & " as " & How',
	'End Function',
	'Function User_BeforeCreate(Login, AccountType, By)',
	'    User_BeforeCreate = "no account " & Login & " of the type " & AccountType',
	'End Function',
	'Function User_BeforeChange(User, Changes, By)',
	'    User_BeforeChange = "no change of " & Changes & " for " & User.Login',
	'End Function',
	'Function User_BeforeDelete(User, By)',
	'    User_BeforeDelete = "no delete of " & User.Login',
	'End Function',
	'Function Token_BeforeMint(User, Name, By)',
	'    Token_BeforeMint = "no token " & Name & " for " & User.Login',
	'End Function',
	'Function Llm_BeforeCreate(Name, Kind, By)',
	'    Llm_BeforeCreate = "no connection " & Name & " of the kind " & Kind',
	'End Function',
	'Function Llm_BeforeChange(Llm, Changes, By)',
	'    Llm_BeforeChange = "no change of " & Changes & " for " & Llm.Name',
	'End Function',
	'Function Llm_BeforeDelete(Llm, By)',
	'    Llm_BeforeDelete = "no delete of " & Llm.Name',
	'End Function',
	'Function Settings_BeforeChange(Changes, By)',
	'    Settings_BeforeChange = "no change of the settings: " & Changes',
	'End Function',
].join( '\n' );

// A project's plugin with the same procedures: it must hear none of the events of what belongs to no project.
const BYSTANDER = [
	'Sub User_Created(User, By)',
	'    Err.Raise 1000, , "the project heard of " & User.Login',
	'End Sub',
	'Function User_BeforeCreate(Login, AccountType, By)',
	'    User_BeforeCreate = "the project refuses " & Login',
	'End Function',
	'Sub Plan_StateChanged(Plan, FromState, ToState, By)',
	'    Files.Write "states.txt", Plan.Title & " is " & ToState',
	'End Sub',
].join( '\n' );

const SETTINGS = { Name: 'test', Port: 0, Scope: 'Local', States: [ 'Draft', 'Working', 'Finished' ], Owner: { Name: 'user', Display: 'User' } };


async function call( server, method, path, body )
{
	let headers = { Connection: 'close' };
	if ( body !== undefined )
	{
		headers[ 'Content-Type' ] = 'application/json';
	}
	let response = await fetch( server.Url + path, { method: method, headers: headers, body: ( body === undefined ) ? undefined : JSON.stringify( body ) } );
	return { Status: response.status, Body: await response.json() };
}


function write_plugin( home, name, script )
{
	FS.mkdirSync( home, { recursive: true } );
	FS.writeFileSync( PATH.join( home, 'plugin.json' ), JSON.stringify( { Name: name, Description: 'for the test', Version: '0.0.1' } ) );
	FS.writeFileSync( PATH.join( home, 'Script.bas' ), script );
}


// What the procedures run after an act said, the oldest first, waited for until there are count of them.
async function told( server, project_id, count )
{
	let messages = [];
	for ( let attempt = 0; attempt < 250; attempt++ )
	{
		let listed = ( await call( server, 'GET', '/api/plugins?Project=' + project_id ) ).Body;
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


// A server over a temporary data folder, which is the machine's folder too, with the machine's plugins given
// written into it and none of them named. Name( names ) says which of them run.
async function scene( t, machine_plugins )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-events4-' ) );
	let data = PATH.join( root, 'data' );
	FS.mkdirSync( data );
	FS.writeFileSync( PATH.join( data, 'consensus.json' ), JSON.stringify( SETTINGS ) );
	for ( let name of Object.keys( machine_plugins ) )
	{
		write_plugin( PATH.join( data, 'plugins', name ), name, machine_plugins[ name ] );
	}
	let server = await SERVER.Start( { Data: data, Port: 0 } );
	t.after( async function ()
	{
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	let project = ( await call( server, 'GET', '/api/projects' ) ).Body.Projects[ 0 ];
	function name( names )
	{
		FS.writeFileSync( PATH.join( data, 'plugins.json' ), JSON.stringify( { Plugins: names } ) );
	}
	return { Server: server, Root: root, Data: data, Project: project, Name: name, Told: function ( count ) { return told( server, project.Id, count ); } };
}


// An act that is expected to go through: its body.
async function done( made, method, path, body )
{
	let answer = await call( made.Server, method, path, body );
	ASSERT.ok( answer.Status === 200 || answer.Status === 201, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	return answer.Body;
}


// An act that a plugin is expected to refuse: 409 with the plugin's sentence.
async function refused( made, sentence, method, path, body )
{
	let answer = await call( made.Server, method, path, body );
	ASSERT.equal( answer.Status, 409, method + ' ' + path + ' answered ' + answer.Status + ' ' + JSON.stringify( answer.Body ) );
	ASSERT.equal( answer.Body.Error, sentence );
}


// What is kept, for comparing before and after a refusal: the projects, the accounts with their tokens, the
// connections and the settings.
async function kept( made )
{
	let users = ( await done( made, 'GET', '/api/users' ) ).Users;
	let pages = [];
	for ( let user of users )
	{
		pages.push( ( await done( made, 'GET', '/api/users/' + user.Id ) ).User );
	}
	let state = {
		Projects: ( await done( made, 'GET', '/api/projects' ) ).Projects.map( function ( project ) { return [ project.Id, project.Name ]; } ),
		Users: pages,
		Llms: ( await done( made, 'GET', '/api/llms' ) ).Llms,
		Settings: ( await done( made, 'GET', '/api/settings' ) ).Settings,
	};
	return JSON.parse( JSON.stringify( state ) );
}


//---------------------------------------------------------------------

TEST( 'every change of what belongs to no project is told to the machine\'s plugins after it, with what it is handed', async function ( t )
{
	let made = await scene( t, { teller: TELLER } );
	made.Name( [ 'teller' ] );
	let expected = [];
	async function heard( lines )
	{
		expected = expected.concat( lines );
		ASSERT.deepEqual( await made.Told( expected.length ), expected );
	}

	// Projects: made, mounted, ordered, exported and imported again as a copy, deleted. Mounted as it was raises nothing.
	let yard = ( await done( made, 'POST', '/api/projects', { Name: 'Yard' } ) ).Project;
	await heard( [ 'project created Yard' ] );
	await done( made, 'PUT', '/api/projects/' + yard.Id + '/mount', { Mounted: true } );
	await heard( [ 'project mounted Yard True' ] );
	await done( made, 'PUT', '/api/projects/' + yard.Id + '/mount', { Mounted: true } );
	await done( made, 'POST', '/api/projects/' + yard.Id + '/move', { Before: made.Project.Id } );
	await heard( [ 'project moved Yard' ] );
	let exported = ( await done( made, 'GET', '/api/projects/' + yard.Id + '/export' ) );
	let file = exported.Export || exported;
	let looked = await done( made, 'POST', '/api/projects/import', { Export: file, Preview: true } );
	ASSERT.equal( looked.Preview.Project.Exists, true );
	let imported = ( await done( made, 'POST', '/api/projects/import', { Export: file, Mode: 'copy' } ) ).Report;
	await heard( [ 'project imported ' + imported.Project.Name ] );
	await done( made, 'DELETE', '/api/projects/' + imported.Project.Id );
	await heard( [ 'project deleted ' + imported.Project.Name ] );

	// A plan of a project is the project's event, and the machine's plugins hear it too.
	await done( made, 'POST', '/api/plans', { Title: 'Alpha', Text: 'One paragraph.\n', Project: yard.Id } );
	await heard( [ 'plan created Alpha in Yard' ] );

	// Accounts and their tokens. What an account has raises nothing.
	let ann = ( await done( made, 'POST', '/api/users', { Type: 'user', Login: 'ann', Display: 'Ann', Email: 'ann@example.com' } ) ).User;
	await heard( [ 'user created ann a user by user' ] );
	await done( made, 'PUT', '/api/users/' + ann.Id, { Display: 'Ann A.' } );
	await heard( [ 'user changed ann shown as Ann A.' ] );
	await done( made, 'PUT', '/api/users/' + ann.Id, { Display: 'Ann A.' } );
	let bot = ( await done( made, 'POST', '/api/users', { Type: 'service', Login: 'nightly' } ) ).User;
	await heard( [ 'user created nightly a service by user' ] );
	let minted = await done( made, 'POST', '/api/users/' + bot.Id + '/tokens', { Name: 'laptop' } );
	await heard( [ 'token minted laptop for nightly' ] );
	ASSERT.equal( JSON.stringify( await made.Told( expected.length ) ).includes( minted.Token ), false, 'a token\'s value is handed to no plugin' );
	await done( made, 'DELETE', '/api/users/' + bot.Id + '/tokens/laptop' );
	await heard( [ 'token revoked laptop of nightly' ] );
	await done( made, 'DELETE', '/api/users/' + bot.Id );
	await heard( [ 'user deleted nightly' ] );

	// LLM connections. One saved as it is raises nothing.
	let llm = ( await done( made, 'POST', '/api/llms', { Name: 'claude', Kind: 'claude', Model: 'claude-test', Key: 'sk-a-key-for-the-test-0123456789' } ) ).Llm;
	await heard( [ 'llm created claude a claude asking claude-test' ] );
	await done( made, 'PUT', '/api/llms/' + llm.Id, { Model: 'claude-other' } );
	await heard( [ 'llm changed claude asking claude-other' ] );
	await done( made, 'PUT', '/api/llms/' + llm.Id, { Model: 'claude-other' } );
	await done( made, 'DELETE', '/api/llms/' + llm.Id );
	await heard( [ 'llm deleted claude' ] );

	// The settings and the look. The settings as they are raise nothing.
	let settings = ( await done( made, 'GET', '/api/settings' ) ).Settings;
	await done( made, 'PUT', '/api/settings', { Settings: Object.assign( {}, settings, { Name: 'renamed' } ) } );
	await heard( [ 'settings changed: Name' ] );
	settings = ( await done( made, 'GET', '/api/settings' ) ).Settings;
	await done( made, 'PUT', '/api/settings', { Settings: settings } );
	let shape = ( await done( made, 'GET', '/api/view' ) );
	ASSERT.equal( shape.Kept, 'server' );
	await done( made, 'PUT', '/api/view', { View: { Margins: 'wide' } } );
	await heard( [ 'settings changed: View' ] );
	await done( made, 'PUT', '/api/view', { View: { Margins: 'wide' } } );
	await new Promise( function ( resolve ) { setTimeout( resolve, 200 ); } );
	ASSERT.deepEqual( await made.Told( expected.length ), expected, 'what changed nothing was told of to nobody' );
} );


TEST( 'every change of what belongs to no project is asked about before it: a refusal leaves what is kept as it was', async function ( t )
{
	let made = await scene( t, { refuser: REFUSER } );
	// What there is to act on, made while no plugin runs.
	let yard = ( await done( made, 'POST', '/api/projects', { Name: 'Yard' } ) ).Project;
	let exported = ( await done( made, 'GET', '/api/projects/' + yard.Id + '/export' ) );
	let file = exported.Export || exported;
	let ann = ( await done( made, 'POST', '/api/users', { Type: 'user', Login: 'ann', Display: 'Ann', Email: 'ann@example.com' } ) ).User;
	let bot = ( await done( made, 'POST', '/api/users', { Type: 'service', Login: 'nightly' } ) ).User;
	let llm = ( await done( made, 'POST', '/api/llms', { Name: 'claude', Kind: 'claude', Model: 'claude-test', Key: 'sk-a-key-for-the-test-0123456789' } ) ).Llm;
	let settings = ( await done( made, 'GET', '/api/settings' ) ).Settings;
	made.Name( [ 'refuser' ] );
	let before = await kept( made );

	await refused( made, 'no project Garden', 'POST', '/api/projects', { Name: 'Garden' } );
	await refused( made, 'no delete of the project Yard', 'DELETE', '/api/projects/' + yard.Id );
	await refused( made, 'no import of Yard as copy', 'POST', '/api/projects/import', { Export: file, Mode: 'copy' } );
	await refused( made, 'no import of Yard as merge', 'POST', '/api/projects/import', { Export: file, Mode: 'merge' } );
	await refused( made, 'no import of ' + made.Project.Name + ' as into', 'POST', '/api/projects/import', { Export: file, Into: { Project: made.Project.Id } } );
	await refused( made, 'no account bob of the type user', 'POST', '/api/users', { Type: 'user', Login: 'bob', Email: 'bob@example.com' } );
	await refused( made, 'no change of Display for ann', 'PUT', '/api/users/' + ann.Id, { Display: 'Ann A.' } );
	await refused( made, 'no change of Login, Email for ann', 'PUT', '/api/users/' + ann.Id, { Login: 'anna', Display: 'Ann', Email: 'anna@example.com' } );
	await refused( made, 'no delete of nightly', 'DELETE', '/api/users/' + bot.Id );
	await refused( made, 'no token laptop for nightly', 'POST', '/api/users/' + bot.Id + '/tokens', { Name: 'laptop' } );
	await refused( made, 'no connection gpt of the kind chatgpt', 'POST', '/api/llms', { Name: 'gpt', Kind: 'chatgpt', Model: 'gpt-test', Key: 'sk-another-key-for-the-test-0123' } );
	await refused( made, 'no change of Model, Key for claude', 'PUT', '/api/llms/' + llm.Id, { Model: 'claude-other', Key: 'sk-a-second-key-for-the-test-012' } );
	await refused( made, 'no delete of claude', 'DELETE', '/api/llms/' + llm.Id );
	await refused( made, 'no change of the settings: Name', 'PUT', '/api/settings', { Settings: Object.assign( {}, settings, { Name: 'renamed' } ) } );
	await refused( made, 'no change of the settings: View', 'PUT', '/api/view', { View: { Margins: 'wide' } } );
	ASSERT.deepEqual( await kept( made ), before );

	// A file that cannot be imported, and a project that is here with no Mode, are refused for that, and no plugin is asked.
	let broken = await call( made.Server, 'POST', '/api/projects/import', { Export: { Nothing: true } } );
	ASSERT.deepEqual( [ broken.Status, /cannot be imported/.test( broken.Body.Error ) ], [ 400, true ] );
	let here = await call( made.Server, 'POST', '/api/projects/import', { Export: file } );
	ASSERT.deepEqual( [ here.Status, /already here/.test( here.Body.Error ) ], [ 400, true ] );
	// A preview writes nothing and asks nobody.
	await done( made, 'POST', '/api/projects/import', { Export: file, Preview: true } );
} );


TEST( 'a project\'s plugin hears none of it, and an answer to a plugin\'s question is told to the machine\'s plugins', async function ( t )
{
	let root = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-events4-' ) );
	let folder = PATH.join( root, 'project' );
	let machine = PATH.join( root, 'machine' );
	FS.mkdirSync( folder );
	FS.mkdirSync( machine );
	write_plugin( PATH.join( machine, 'plugins', 'teller' ), 'teller', TELLER );
	FS.writeFileSync( PATH.join( machine, 'plugins.json' ), JSON.stringify( { Plugins: [ 'teller' ] } ) );
	let server = await SERVER.Start( { Config: PATH.join( root, 'config' ), Port: 0, Project: folder, MachineFolder: machine, PluginsWait: true } );
	t.after( async function ()
	{
		for ( let question of server.PluginGate.Questions() )
		{
			server.PluginGate.Answer( question.Id, { Allow: false, Scope: 'once' } );
		}
		await server.Close();
		FS.rmSync( root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
	let made = { Server: server };
	let project = ( await done( made, 'GET', '/api/projects' ) ).Projects[ 0 ];
	write_plugin( PATH.join( folder, '.consensus', 'plugins', 'bystander' ), 'bystander', BYSTANDER );
	await done( made, 'PUT', '/api/projects/' + project.Id, { Plugins: [ 'bystander' ] } );

	// The look is the project's in a Sidecar: the project's event, not the settings'.
	ASSERT.equal( ( await done( made, 'GET', '/api/view' ) ).Kept, 'project' );
	await done( made, 'PUT', '/api/view', { View: { Margins: 'wide' } } );

	// A plan whose state change makes the project's plugin ask to write a file; the person answers, then takes it back.
	let plan = ( await done( made, 'POST', '/api/plans', { Title: 'Written', Text: 'One paragraph.\n', Project: project.Id } ) ).Plan;
	await done( made, 'PUT', '/api/plans/' + plan.Id + '/state', { State: 'Plan' } );
	let open = [];
	for ( let attempt = 0; attempt < 150 && !open.length; attempt++ )
	{
		open = ( await done( made, 'GET', '/api/plugins/questions' ) ).Questions;
		await new Promise( function ( resolve ) { setTimeout( resolve, 20 ); } );
	}
	ASSERT.equal( open.length, 1 );
	await done( made, 'POST', '/api/plugins/questions/' + open[ 0 ].Id + '/answer', { Allow: true, Scope: 'project' } );
	let answers = ( await done( made, 'GET', '/api/plugins/answers' ) ).Answers;
	await done( made, 'DELETE', '/api/plugins/answers/' + answers[ 0 ].Id );
	let expected = [
		'plan created Written in ' + project.Name,
		'answered bystander to write files in the project\'s folder: True',
		'forgotten bystander to write files in the project\'s folder',
	];
	ASSERT.deepEqual( await told( server, project.Id, expected.length ), expected );
} );
