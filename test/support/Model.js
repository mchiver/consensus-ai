'use strict';

// What the tests of the model's objects share (plan The Model's Objects): a model over a store in a temporary
// folder, with one project, one plan and one document in it, an account for each role of the project, and the
// check of a refusal by its number and its sentence.
//
//   Made( { Users? } ) -> { Folder, Store, Settings, Model, Project, PlanId, DocumentId, Told, Owner, Agent, ProjectOwner,
//               Member, Service, Watcher, Stranger }: Told the names of the after events told, in order
//   Cleaned( t, World )                      the folder is removed after the test
//   Refuses( Promise, Status, Sentence )     async: the promise is refused so; answers the Refusal
//   TEXT                                     the plan's text
//   EVENTS                                   the names of the events the objects raise

const ASSERT = require( 'node:assert/strict' );
const FS = require( 'fs' );
const OS = require( 'os' );
const PATH = require( 'path' );
const STORE = require( '../../src/Store.js' );
const PARTICIPANTS = require( '../../src/model/Participants.js' );
const MODEL = require( '../../src/model/Model.js' );
const REFUSAL = require( '../../src/model/Refusal.js' );

const TEXT = '# A plan\n\nThe first passage is here.\n\nThe second passage is here.\n';

const EVENTS = [
	'Thread_BeforeOpen', 'Thread_Opened', 'Thread_BeforeReply', 'Thread_Replied', 'Thread_BeforeResolve', 'Thread_Resolved',
	'Thread_BeforeApply', 'Thread_Applied', 'Thread_BeforeMove', 'Thread_Moved', 'Thread_BeforeDelete', 'Thread_Deleted',
	'Thread_WaitingOnPerson', 'Thread_Committed', 'Plan_BeforeTextChange', 'Plan_TextChanged',
	'Plan_BeforeCreate', 'Plan_Created', 'Plan_BeforeRename', 'Plan_Renamed', 'Plan_BeforeStateChange', 'Plan_StateChanged',
	'Plan_BeforePersonalityChange', 'Plan_PersonalityChanged',
	'Plan_BeforeMove', 'Plan_Moved', 'Plan_BeforeCopy', 'Plan_Copied', 'Plan_BeforeArchive', 'Plan_Archived',
	'Plan_BeforeRestore', 'Plan_Restored', 'Plan_BeforeTrash', 'Plan_Trashed',
	'Folder_BeforeCreate', 'Folder_Created', 'Folder_BeforeRename', 'Folder_Renamed', 'Folder_BeforeDelete', 'Folder_Deleted',
	'Folder_BeforeMove', 'Folder_Moved', 'Folder_BeforeCopy', 'Folder_Copied', 'Trash_BeforeEmpty', 'Trash_Emptied',
	'Project_BeforeChange', 'Project_Changed', 'Project_BeforeCreate', 'Project_Created', 'Project_BeforeDelete', 'Project_Deleted',
	'Project_BeforeImport', 'Project_Imported', 'Project_Mounted', 'Project_Moved',
	'Run_BeforeStart', 'Run_Started', 'Run_Ended', 'Run_BeforeDelete', 'Run_Deleted',
	'Plugin_Answered', 'Plugin_AnswerForgotten',
];


// A model over a store with one project and one plan in it (Options.Users: a registry of accounts, where a test
// needs one). Answers what a test needs: the model, the store, the
// plan's id, the owner, the after events that were told (Told), and an account for each role of the project.
async function Made( Options )
{
	let options = Options || {};
	let folder = FS.mkdtempSync( PATH.join( OS.tmpdir(), 'consensus-model-' ) );
	let store = STORE.Open( folder );
	let settings = { Name: 'test', Port: 0, Scope: 'Local', States: [ 'Draft', 'Plan', 'Working', 'Finished' ], Owner: { Name: 'user', Display: 'User' } };
	await store.WriteSettings( settings );
	await store.Prepare( settings );
	let project = ( await store.ListProjects() )[ 0 ];
	await store.SetMounted( project.Id, true );
	project = await store.ReadProject( project.Id );
	project.Roles = { Owners: [ 'usr-owner' ], Members: [ 'usr-member' ], Service: [ 'usr-service' ], Watchers: [ 'usr-watcher' ] };
	await store.WriteProject( project );
	let plan = await store.CreatePlan( { Project: project.Id, Title: 'A plan', Text: TEXT, By: 'user', State: 'Draft' } );
	let document = await store.CreatePlan( { Project: project.Id, Title: 'A document', Text: 'Words.\n', By: 'user', Kind: 'document' } );
	let told = [];
	let model = MODEL.Model( { Store: store, Settings: settings, Users: options.Users || null } );
	model.Events.On( '*', function ( handed, name ) { told.push( name ); } );
	for ( let name of EVENTS )
	{
		model.Names.push( name );
	}
	function account( id, login )
	{
		return { Id: id, Name: login, Display: login, Role: 'user', Type: 'user', Admin: false, Manager: false, Service: null, Token: null, Writes: null, Speaker: login };
	}
	return {
		Folder: folder,
		Store: store,
		Settings: settings,
		Model: model,
		Project: project,
		PlanId: plan.Id,
		DocumentId: document.Id,
		Told: told,
		Owner: PARTICIPANTS.Identify( settings, {}, null ),
		Agent: PARTICIPANTS.Identify( settings, { Service: 'Agent' }, null ),
		ProjectOwner: account( 'usr-owner', 'olga' ),
		Member: account( 'usr-member', 'mel' ),
		Service: account( 'usr-service', 'sam' ),
		Watcher: account( 'usr-watcher', 'wim' ),
		Stranger: account( 'usr-stranger', 'stan' ),
	};
}


function Cleaned( t, world )
{
	t.after( function ()
	{
		FS.rmSync( world.Folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 } );
	} );
}


// A refusal of the model, by its number and its sentence.
async function Refuses( promise, status, sentence )
{
	let error = null;
	try
	{
		await promise;
	}
	catch ( caught )
	{
		error = caught;
	}
	ASSERT.ok( error, 'it was not refused: ' + sentence );
	ASSERT.ok( REFUSAL.IsRefusal( error ), 'it failed with no refusal: ' + ( error && error.stack ) );
	ASSERT.equal( error.Status + ' ' + error.Error, status + ' ' + sentence );
	return error;
}


module.exports = {
	TEXT: TEXT,
	EVENTS: EVENTS,
	Made: Made,
	Cleaned: Cleaned,
	Refuses: Refuses,
};
