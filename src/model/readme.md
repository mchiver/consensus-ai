# The object model of Consensus

This folder is Consensus: its objects, what each may do, who may do it, and the events it raises. Everything else in
the repository is a program over it. The API, the MCP server and a run's tools are faces of its members; the window
goes through the API.

## The boundary

No file here requires a file of Consensus outside this folder, and none reads a file by its place. It requires
node's own modules and `marked`. `test/ModelBoundary.test.js` reads the folder and fails when that stops being so.

## The way in

A program requires one file, `index.js`:

| It answers | What it is |
|---|---|
| `Model( Given )` | makes a model; it is made once |
| `Refusal` | what a member throws when it will not do what was asked: a number (400, 403, 404, 409) and a sentence |
| `Events` | the events: `NAMES`, every event the model raises, and `EVERY` for a listener of all of them |
| `Participants`, `Roles`, `Tree`, `Rules` and the rest | the model's own rules, each a file of this folder, for a program that needs one by itself |

## What a model is handed

Everything outside the model is handed to it when it is made. Only the first two are needed.

| Given | What it is |
|---|---|
| `Store` | what keeps the projects, the plans and the settings (`src/Store.js`, the files of `.consensus`) |
| `Settings` | the Server's settings, as the store reads them |
| `Users` | the registry of accounts |
| `Runs`, `Runner` | the records of runs, and what carries a run out |
| `Git` | the pull, the commit and the push of a project's folder |
| `Plugins`, `PluginGate`, `PluginDebug` | what runs the plugins, what asks a person on their behalf, what debugs one |
| `LlmCheck` | what asks a connection's service which models it has |
| `People`, `Url`, `Guide`, `ReportStyle`, `Versions` | whether the Server tells people apart; the address of the API; the guide's text; the report's stylesheet; the versions of Consensus and of the engine |

## Using it

Every member is called as someone. `model.As( Participant )` answers a session, and the objects reached through it
act as that participant: `session.Plan( Id )`, `session.Projects()`, `session.Plans()`, and from a plan its
`Threads()`. A property holds what was so when the object was read. An act is a method that is waited for and
answers the object as it is after the act. A collection answers `Count`, `Item( Key )` and `Exists( Key )`.

`model.Events.Before( Name, Listener )` may refuse an act by answering a sentence; `model.Events.On( Name, Listener )`
is told once it is done. A listener is handed `{ Project, Values }`, the values in the order Consensus Object Model
gives them.

## A program that is Consensus

No server and no window: the model over the files of a folder. Run it from the root of the repository with an empty
folder to keep things in. `test/ModelAlone.test.js` runs this very program.

```js
const MODEL = require( './src/model/index.js' );
const STORE = require( './src/Store.js' );

async function main( Folder )
{
	let settings = { Name: 'alone', Scope: 'Local', Owner: { Name: 'ada', Display: 'Ada' } };
	let store = STORE.Open( Folder );
	await store.WriteSettings( settings );
	await store.Prepare( settings );		// makes the first project, Default
	let model = MODEL.Model( { Store: store, Settings: settings } );
	model.Events.On( 'Plan_StateChanged', function ( handed )
	{
		console.log( 'heard: ' + handed.Values[ 0 ].Title + ' went from ' + handed.Values[ 1 ] + ' to ' + handed.Values[ 2 ] );
	} );
	let session = model.As( MODEL.Participants.Identify( settings, {}, null ) );		// the owner of this machine
	let project = ( await session.Projects() ).Item( 'Default' );
	let plans = await session.Plans();
	let plan = await plans.Add( 'A first plan', { Project: project.Id, Text: '# A first plan\n' } );
	plan = await plan.SetState( 'Plan' );
	console.log( plan.Title + ' is in the state ' + plan.State );
}

main( process.argv[ 2 ] );
```

It prints:

```
heard: A first plan went from Draft to Plan
A first plan is in the state Plan
```
