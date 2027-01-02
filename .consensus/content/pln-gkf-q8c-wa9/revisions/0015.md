# Consensus Object Model

## Purpose

To specify the object model of Consensus: its objects, each with properties to read and set, methods to call and events to answer, in the way of the Office applications. The model is the core of Consensus. It is the authority on what Consensus is and does, and every interaction resolves to it. This plan settles the objects, their members, their events, and what sits above and beneath the model. The plan Basic-Script Integration waits on it and is written against it.

## The model is the core

```
  applications     the window, the API, the MCP server, a script's host,
       |           a server with no window, a program someone else writes
       |
  the object model     the objects, their members, their events, their rules
       |
     ports         stores (files in .consensus today; a database is another),
                   the runner of LLM runs, the working copy, the clock
```

- **Every interaction resolves to a member of the model.** A route of the API, an MCP tool, a click in the window that changes something and a line of a script are each a face of one member. A face holds no rule of its own.
- **The model knows nothing of what is above it.** No HTTP, no page, no BASIC. An application is written against the model, and a different application, ours or someone else's, drives the same model and behaves the same way.
- **The model knows nothing of how things are kept.** It asks a store through one port: give me this plan, keep this revision. The files of `.consensus` are one store. A SQLite database is another, chosen for a project, with nothing in the model changed.
- **The model runs with no interface at all.** Loaded by a program as a library, it is Consensus: a dedicated server is the model with the API as its only face.
- **What belongs to one window stays outside.** What is open, what is selected, the theme: these are the application's. `Consensus.Window`, which a script reads, is given by the application the script runs in and is no part of the model.
- **The API is a whole face.** An application that cannot load the model, such as a phone app, drives it through the API and misses nothing: whatever the window can do, the API can do. No member asks for something only one kind of machine has. Today a new project is named by a path on a disk, which a phone cannot give; such members are found and listed as the model is written.
- **A test holds the faces to the model:** every member has its face in the API, and no face does anything a member does not.

## Where Consensus stands against this

Nearer than it looks. `src/Operations.js` defines every operation once, and the API, the MCP server and the run's tools are faces of that one definition. The window goes through the API. The operations touch no file themselves: they are handed a store.

What was missing when this plan was written, and where each stands:

- **The form.** Built, in The Model's Objects. The authority was 78 procedures in one file; it is the objects of `src/model/` now, and every operation is a face of a few lines over a member.
- **The events.** Built, in The Model's Events. Every operation that changes something raises its before and its after.
- **The port.** Set aside; see Getting there. The store that is handed in is shaped like folders, and accounts, runs and the answers given to plugins keep files of their own beside it.
- **The boundary.** Open, in The Model as a Package. The model still reaches outside its folder for rules that were never moved in.

## Getting there

In place, without a day on which Consensus does not work. Nothing is thrown away, and Consensus is used while it is built out. The measure of each step is that it leaves more ways open than it found: another application, another store, another kind of machine.

The steps:

1. This plan: the model on paper, every operation described as a member of an object.
2. One gate: every operation passes one place that raises the model's events.
3. The operations' insides move into the objects, one object at a time, Thread first. Each operation shrinks to a face that finds the object and calls the member. The tests, which reach Consensus through its API, do not change and prove that nothing else did.
4. The model is a folder of its own that needs nothing above it, and can be given out as a package.

Steps 1 to 3 are done. Step 4 is the Subplan The Model as a Package.

**Set aside: the ports.** Drawing the ports (the store's, then the runner's, the working copy's and the clock's) was a step of its own before the last. The owner set it aside on 2027-01-01: what was wanted of it was a store beside the files, such as a database, and nothing needs one yet; the rest served other aims. The model is handed the store, the runner and the rest as they are today. The design is kept in the draft The Model's Ports, which is no longer a Subplan of this plan, to revisit some day. Where this plan speaks of ports, in The model is the core, The store's port and Where the model ends, it says what they would be and not what is built.

## How the model is tested

The model is the core of the product, so it is tested as one: by itself, with no server, no page and no script in the way.

- **Every member.** What it does, what it answers, and what it leaves in the store. One test at least for each member of each table.
- **Every refusal.** Each rule is tested from both sides: the person who may, and each kind of person who may not, with the sentence the refusal gives.
- **Every event.** That it is raised, with what it is handed; that a before refuses and leaves nothing changed; that an after sees the change; that a fault in a listener is told and does not break the act.
- **Every store.** One battery of tests is written against the store's port and run against each store there is. A store that passes it can be put under the model. A store kept in memory is the first beside the files: it makes the model's own tests fast, and it proves the port needs no disk. This waits with the port.
- **Every face.** Each member has its face in the API and in MCP, and no face does anything a member does not. The tests Consensus has today, which reach it through the API, stay as they are and hold the outside still while the inside moves.
- **Two at once.** Writes that arrive together on one plan come out in order and whole.
- **With each step.** No step of Getting there is done until its tests are. A member moved into an object arrives with its tests.

## The store's port

Set aside; see Getting there. This section is the design, kept for the day a second store is wanted.

What the model asks of whatever keeps things. The model touches no file and no database: it calls the port.

**What is asked.** By group:

- **Projects:** list them, read one, make one, write one, delete one, set their order, say whether one is shown.
- **Plans and documents:** list them, read one, make one, change its record, save its text as a new revision, save its threads, list and read its revisions, copy it, move it, archive and restore it.
- **Trash:** put a plan in, list it, empty it.
- **Settings:** read them, write them.
- **Order:** writes to one plan are done one after another, never interleaved.

Consensus is close to this today. `src/Store.js` answers some thirty-five calls in these groups and the operations use nothing else for plans and projects.

**What a store promises.**

- A write happens whole or not at all.
- A revision, once written, never changes.
- Ids are made by the model, not by the store, so a plan keeps its id when it moves between stores.
- Several writes that belong to one act, such as the threads and the text of an apply, are handed over together and kept together.

**What has to change to make it a port.**

- **A project is known by its id.** Today a project is made at a path on a disk, and the store has calls about folders: its roots, the folders it could not find, the path of the settings file. Where a store keeps things is the store's own business, told to it when it is opened: a list of folders for the files, a file name for a database.
- **Everything kept goes through it.** Accounts and their tokens, the records of runs, the answers given to plugins and the look are each kept in files by their own code today. They become groups of the same port, so a store can hold all of Consensus.
- **Writes of one act go together.** Today an apply saves the text and the threads in two calls.

**A store for each project.** A Server may have several stores, and each project is kept in one of them. A project that lives in a repository stays in the files of `.consensus`, where it travels with the code and goes into every commit. A project with no repository, such as one started on a phone, lives in a database on the Server. The accounts, the runs and the settings are the Server's and are kept in the Server's store.

**Moving between stores** is an export from one and an import into the other, which Consensus has.

## Where the model ends

What is the model, what it asks of others, and what is above it.

**In the model.** Projects and their trees, plans and documents, threads and replies, revisions, the finding of a passage in a text, states, roles and who may do what, whose turn it is, the accounts and the tokens Consensus mints, the tasks and what a run is given, the records of runs, the switches of interaction, which plugins a project has switched on and the answers people gave them, kept as records and never run by the model, and the events of all of these.

**Asked of others, through a port.** Beside the store:

| Port | What the model asks | Today |
|---|---|---|
| The runner | carry out this run and tell me how it ends | `Runner.js`, `Runs.js`, the adapters for Anthropic, OpenAI and Ollama, the run's file tools |
| The working copy | the folder a run works in, and its pull, commit and push | `Files.js`, `Git.js` |
| The clock and the ids | what time it is, a new id | called where needed |

- **The runner.** The model knows that a run was asked for, by whom, on which plan, with which task and package, where it stands in the queue, and how it ended. Talking to an LLM service and looping over its tool calls is outside: it is a small harness, distinct from Consensus proper, and could serve something else. The tools a run calls are a face of the model like any other.
- **The working copy.** Only a project that lives in a folder has one. A project kept in a database has no files for a run to write, so there a task that writes files is refused.
- **The clock and the ids** are handed to the model, so a test can fix them.

**Above the model.**

- **Who is asking.** Every member is called as someone: a Person, and the service or plugin they act through. The model checks what that person may do. Proving who a request comes from is the application's: a session of the sign-in service, the owner of a machine with no sign-in. A token Consensus minted is the model's own and it checks that itself.
- **Whether the product may run.** The licence and the Administrator's sign-in that open a Server are the application's.
- **Scripts.** The BASIC engine is an application of the model: it listens to the events and calls the members. The model does not know there are scripts.
- **What the page is told.** The stream that tells an open window to reload is one listener of the model's events.

## In the page and in the server

A script runs in one of two places, and the model is the same in both.

| | In the server | In the page |
|---|---|---|
| What runs there | the procedures of events | a routine a person pressed, and its forms |
| How it reaches the model | directly | through the API, as the person whose window it is |
| `Consensus.Window` | not there | there |
| `Files`, `Programs`, `Web` | there, each asked of the person first | there, carried out by the server, asked the same way |
| `Consensus.Say` | shown to the person whose act set it off, if they have a window open | shown in the window |

Every other member is there in both, with the same name and the same answer.

## Two shapes of the same model

The core's members do whole things. A script's way of writing, where setting a property acts, is a thin layer over those members, made for reading well. The tables further down are the script's view; in each, Operation names the face the member has in the API today.

**The core, as a program uses it.** The names are not settled:

```js
const MODEL = require( 'consensus-model' );

let consensus = await MODEL.Open( { Stores: [ files ], Runner: runner } );    // no server, no window
let session = consensus.As( person, 'my-application' );                       // every call is made as someone

let plan = await session.Plan( 'pln-48b-96k-vfb' );
await plan.SetState( 'Finished' );

consensus.Before( 'Plan_StateChange', function ( Plan, FromState, ToState, By ) { return null; } );   // a sentence refuses
consensus.On( 'Plan_StateChanged', function ( Plan, FromState, ToState, By ) { } );
```

A server with no window, a phone's back end, the API and the host of the BASIC scripts are each a program of this kind.

**The whole acts.** Where the core does more in one act than a script's line says:

| Core member | What it does as one act | In a script |
|---|---|---|
| `Plan.SaveText( Text, FromRevision, Why )` | a new revision, and every thread found again on the new text | `plan.Text = ...` |
| `Thread.Apply( Outcome, NewText, FromRevision )` | the thread applied, the text saved, the other threads found again | `thread.Apply Outcome, NewText` |
| `Thread.Reply( Text, Resolve )` | a reply, and the thread resolved with it when asked | `thread.Reply`, `thread.Resolve` |
| `Project.Update( Changes )` | several settings in one write | each `project.Name = ...` is a write of its own |
| `Plans.Create( Title, Text, Kind, Place )` | a plan with its text and its place in the tree | `Plans.Add Title, Text` |
| `Plan.Trash`, `Plan.Archive`, `Plan.MoveTo`, `Plan.CopyTo` | the plan with all its Subplans | the same |
| `Projects.Import( Export, Mode )` | a whole project with its plans, threads and revisions | `Projects.Import` |

- **FromRevision** is what keeps two writers from overwriting each other. The core always asks for it. A script never writes it: the layer hands over the revision the script read, and a text that changed meanwhile is error 1409.
- **Everything else is one to one:** a core member, a line of a script, a route of the API.

## What needs one kind of machine

Members that today ask for something a phone, or a Server whose disk nobody reaches, cannot give. Found so far:

| Member | What it asks for | What the model does |
|---|---|---|
| `Projects.Add` | a path on a disk | a project is made with a name, in a store; a folder is one kind of store's concern |
| `Project` settings Include, Exclude, Commands, GitSync, AutoCommit | a working copy | they are members of the project's working copy, there only when it has one |
| `Consensus.Settings` | answers the path of the settings file | the path is the file store's to tell, not the model's |
| `Plugin.Debug` | starts the Studio on the same machine | the application's; a Sidecar's alone today |
| A plugin's scripts | files in the project's folder | kept through the store, so a project in a database can have plugins |
| `Plan.Export`, `Projects.Import` | nothing: an export is one JSON object | as today |

## The objects

```
Consensus                      the application
  .Me                          Person: who the script acts as
  .Project                     Project: the one the plugin is switched on in
  .Projects                    every project that person may see
  .Window                      what the person has in front of them (in the page only)
  .Plans  .Waiting             across the projects that person may see
  .Tasks  .Llms  .Users  .Settings  .View  .Instructions      the Server's own things
  .Errors                      the numbers of its errors

Project
  .Folders  .Plans  .Documents  .Readme  .Trash  .Runs  .Plugins  .Roles

Plan                           a plan or a document
  .Subplans  .Threads  .Revisions

Thread
  .Replies
```

## Consensus

| Member | What it is | Operation |
|---|---|---|
| `Version`, `EngineVersion`, `Me` | read | me |
| `Project`, `Projects` | read | list_projects |
| `Projects.Add Name` | a new project | create_project |
| `Projects.Import File` | a project from an export | import_project |
| `Plans` | every plan and document that person may see | list_plans |
| `Waiting` | every thread that waits on that person | waiting |
| `Errors` | the numbers of its errors, by name; see Errors, below | none |
| `Window` | see The window, below | none |
| `Say Text` | a sentence shown to the person at the window | none |
| `Call( Operation, ... )` | any operation, flat | the one named |

## Project

| Member | What it is | Operation |
|---|---|---|
| `Id`, `Name`, `States`, `Folders`, `Plans`, `Documents`, `Readme` | read | list_projects |
| `Name =`, `States =`, `Settings( Name ) =` | its settings | update_project |
| `Plans.Add Title, [Text], [Folder]` | a new plan | create_plan |
| `Documents.Add Title, [Text]` | a new document | create_plan |
| `Folders.Add Name` | a new folder | create_folder |
| `Trash` | the trashed items; `Trash.Empty` | list_trash, empty_trash |
| `Runs` | its runs | list_runs |
| `Plugins` | its plugins | list_plugins |
| `Roles` | read and set | list_projects, set_roles |
| `Interaction` | its switches of interaction, read and set | read_interaction, write_interaction |
| `Mounted =` | whether the Server shows it | mount_project |
| `MoveBefore Project` | its place in the order | move_project |
| `Export`, `Delete` | | export_project, delete_project |

## Plan

A document is the same object, with `Kind` "document".

| Member | What it is | Operation |
|---|---|---|
| `Id`, `Kind`, `Revision`, `Created`, `Updated`, `Parent`, `Project`, `Contested`, `Resolved`, `Applied` | read | read_plan |
| `Title` | read; set renames it | read_plan, rename_plan |
| `State` | read; set changes the state | read_plan, set_state |
| `Text` | read; set saves a new revision | read_plan, write_text |
| `AppendLine Line` | the text with one line more | write_text |
| `Personality` | read and set | read_plan, write_personality |
| `Subplans`, `Subplans.Add Title` | | read_plan, create_plan |
| `Threads`, `Threads.Add Passage, Text` | its threads; a new one on a passage | list_threads, thread |
| `Revisions` | each with its Number, By, At, Why, Text | list_revisions, read_revision |
| `Archive`, `Restore` | | archive_item, restore_item |
| `Trash` | to the trash | delete_plan |
| `MoveTo Place`, `CopyTo Place` | Place is a folder, a plan or a project | move_item, copy_item |
| `Report( [Format] )` | its report, as a page or as markdown | report, report_markdown |
| `Export` | its export | export_item |
| `StartRun Task, [Llm]` | a Run | start_run |

## Thread

| Member | What it is | Operation |
|---|---|---|
| `Id`, `Plan`, `Status`, `By`, `Text`, `Created`, `Detached`, `WaitingOn`, `LastBy`, `LastText` | read | list_threads |
| `Replies` | each with its By, At, Text | list_threads |
| `Passage` | the words it is on; set moves it | list_threads, reanchor |
| `Reply Text` | | reply |
| `Resolve` | | resolve |
| `Apply Outcome, [NewText]` | | apply |
| `Delete` | | delete_thread |

## Folder

| Member | What it is | Operation |
|---|---|---|
| `Id`, `Name`, `Parent`, `Items` | read | list_projects |
| `Name =` | renames it | rename_folder |
| `Folders.Add Name`, `Plans.Add Title` | a new folder or plan in it | create_folder, create_plan |
| `MoveTo Place`, `CopyTo Place` | | move_item, copy_item |
| `Export`, `Delete` | | export_item, delete_folder |

## Run

| Member | What it is | Operation |
|---|---|---|
| `Project.Runs`, `Llm.Runs` | the runs, newest first | list_runs |
| `Id`, `Status`, `Task`, `Llm`, `Plan`, `By`, `Given`, `Answer` | read | read_run |
| `Stop`, `Delete` | | stop_run, delete_run |
| `Plan.Packable( Llm )` | what a run on the plan could be given | run_lists |
| `Plan.Package( Task, Llm )` | the prompt a run would get, without running it | package_run |
| `Consensus.Tasks` | the tasks a run can be asked for | list_tasks |

## Plugin

| Member | What it is | Operation |
|---|---|---|
| `Name`, `Place`, `Title`, `Version`, `Procedures`, `Problem`, `Faults` | read | list_plugins |
| `Debug`, `StopDebug` | starts and ends its debugging | debug_plugin, stop_plugin_debug |
| `Plugins.Debugging` | the one being debugged | plugin_debug |
| `Plugins.Questions` | the open questions of plugins | list_plugin_questions |
| `Question.Answer Allow, [HowFar]` | a person's alone | answer_plugin_question |
| `Plugins.Answers` | the answers kept | list_plugin_answers |
| `Answer.Forget` | a person's alone | forget_plugin_answer |

## The Server's own

| Member | What it is | Operation |
|---|---|---|
| `Consensus.Users`, `Users.Add` | the accounts; a new one | list_users, create_user |
| `User.Login`, `Display`, `Email`, `Type`, `Tokens` | read; set changes the account | read_user, update_user |
| `User.Delete` | | delete_user |
| `User.Tokens.Add Name`, `Token.Revoke` | | mint_token, revoke_token |
| `User.Activity` | what the account did, newest first | activity |
| `Consensus.Llms`, `Llms.Add` | the LLM connections; a new one | list_llms, create_llm |
| `Llms.Check Fields` | checks a connection that is not saved | check_llm |
| `Llm.Name`, `Kind`, `Model` and the rest | read; set changes it | list_llms, update_llm |
| `Llm.Check`, `Llm.Delete` | | check_saved_llm, delete_llm |
| `Consensus.Settings` | the Server's settings, read and set | read_settings, write_settings |
| `Consensus.View` | the look that is kept, read and set | read_view, write_view |
| `Consensus.Instructions` | what an LLM is told of this Server, with what the plugins added | instructions |
| `Project.SessionToken` | a token for an LLM session in the project | instructions_token |

Every one of the 78 operations has its member in these tables.

## The events

A plugin answers an event by having a procedure of its name. Three kinds:

- **Before:** a Function, run before the operation. The sentence it returns refuses the operation. Office hands such a procedure a Cancel to set; Consensus keeps the returned sentence, which is how its plugins refuse today.
- **After:** a Sub, run once the operation is done.
- **Requested:** a Function, run when something is being made to be read. What it returns is added to what is made. There is one today, `Instructions_Requested(Project, By)`: it is run when the LLM Instructions are made, and the text it returns is added to them under a heading that names the plugin. A procedure of this kind reads and does not act.

Each is handed objects of the model, and last the Person who did it.

| Object | Before | After | Operation |
|---|---|---|---|
| Plan | `Plan_BeforeCreate` | `Plan_Created` | create_plan |
| | `Plan_BeforeRename` | `Plan_Renamed` | rename_plan |
| | `Plan_BeforeTextChange` | `Plan_TextChanged` | write_text, apply |
| | `Plan_BeforeStateChange` | `Plan_StateChanged` | set_state |
| | `Plan_BeforePersonalityChange` | `Plan_PersonalityChanged` | write_personality |
| | `Plan_BeforeArchive` | `Plan_Archived` | archive_item |
| | `Plan_BeforeRestore` | `Plan_Restored` | restore_item |
| | `Plan_BeforeTrash` | `Plan_Trashed` | delete_plan |
| | `Plan_BeforeMove` | `Plan_Moved` | move_item |
| | `Plan_BeforeCopy` | `Plan_Copied` | copy_item |
| Thread | `Thread_BeforeOpen` | `Thread_Opened` | thread |
| | `Thread_BeforeReply` | `Thread_Replied` | reply |
| | `Thread_BeforeResolve` | `Thread_Resolved` | resolve |
| | `Thread_BeforeApply` | `Thread_Applied` | apply |
| | `Thread_BeforeMove` | `Thread_Moved` | reanchor |
| | `Thread_BeforeDelete` | `Thread_Deleted` | delete_thread |
| | | `Thread_WaitingOnPerson` | any that leaves a thread waiting |
| Folder | `Folder_BeforeCreate`, `_BeforeRename`, `_BeforeDelete`, `_BeforeMove`, `_BeforeCopy` | `Folder_Created`, `_Renamed`, `_Deleted`, `_Moved`, `_Copied` | create_folder, rename_folder, delete_folder, move_item, copy_item |
| Run | `Run_BeforeStart`, `Run_BeforeDelete` | `Run_Started`, `Run_Ended`, `Run_Deleted` | start_run, stop_run, delete_run |
| Plugin | | `Plugin_Answered`, `Plugin_AnswerForgotten` | answer_plugin_question, forget_plugin_answer |
| Project | `Project_BeforeChange` | `Project_Changed` | update_project, set_roles, write_interaction |
| Trash | `Trash_BeforeEmpty` | `Trash_Emptied` | empty_trash |

The five procedures plugins have today are in this table under the names and with the arguments they have. An apply that changes the text raises two events, `Thread_Applied` and `Plan_TextChanged`: the one case where an operation is two things. A document is a plan of another Kind, so its events are the plan's. An answer to a plugin's question is a person's alone and has no before: no plugin refuses it. Starting and ending a plugin's debugging is the application's and raises nothing.

Events of what belongs to no project are heard by the machine's plugins only:

| Object | Before | After | Operation |
|---|---|---|---|
| Project | `Project_BeforeCreate`, `_BeforeDelete`, `_BeforeImport` | `Project_Created`, `_Deleted`, `_Imported`, `_Mounted`, `_Moved` | create_project, delete_project, import_project, mount_project, move_project |
| User | `User_BeforeCreate`, `_BeforeChange`, `_BeforeDelete` | `User_Created`, `_Changed`, `_Deleted` | create_user, update_user, delete_user |
| Token | `Token_BeforeMint` | `Token_Minted`, `Token_Revoked` | mint_token, instructions_token, revoke_token |
| Llm | `Llm_BeforeCreate`, `_BeforeChange`, `_BeforeDelete` | `Llm_Created`, `_Changed`, `_Deleted` | create_llm, update_llm, delete_llm |
| Settings | `Settings_BeforeChange` | `Settings_Changed` | write_settings, write_view |

## What each event is handed

The rule: first the object, as it is before the act in a before and as it is after it in an after; then what is to be new, or what was; last `By`, the Person who did it. A thing that does not exist yet, such as a thread about to be opened, is handed as it would be, with no Id.

| Before | After |
|---|---|
| `Plan_BeforeCreate(Project, Title, Kind, Place, By)` | `Plan_Created(Plan, By)` |
| `Plan_BeforeRename(Plan, NewTitle, By)` | `Plan_Renamed(Plan, OldTitle, By)` |
| `Plan_BeforeTextChange(Plan, NewText, By)` | `Plan_TextChanged(Plan, By)` |
| `Plan_BeforeStateChange(Plan, FromState, ToState, By)` | `Plan_StateChanged(Plan, FromState, ToState, By)` |
| `Plan_BeforePersonalityChange(Plan, NewPersonality, By)` | `Plan_PersonalityChanged(Plan, By)` |
| `Plan_BeforeArchive(Plan, By)` | `Plan_Archived(Plan, By)` |
| `Plan_BeforeRestore(Plan, By)` | `Plan_Restored(Plan, By)` |
| `Plan_BeforeTrash(Plan, By)` | `Plan_Trashed(Plan, By)` |
| `Plan_BeforeMove(Plan, Place, By)` | `Plan_Moved(Plan, FromPlace, By)` |
| `Plan_BeforeCopy(Plan, Place, By)` | `Plan_Copied(Plan, Copy, By)` |
| `Thread_BeforeOpen(Plan, Thread, By)` | `Thread_Opened(Plan, Thread, By)` |
| `Thread_BeforeReply(Plan, Thread, Text, By)` | `Thread_Replied(Plan, Thread, Reply, By)` |
| `Thread_BeforeResolve(Plan, Thread, By)` | `Thread_Resolved(Plan, Thread, By)` |
| `Thread_BeforeApply(Plan, Thread, Outcome, NewText, By)` | `Thread_Applied(Plan, Thread, By)` |
| `Thread_BeforeMove(Plan, Thread, Passage, By)` | `Thread_Moved(Plan, Thread, By)` |
| `Thread_BeforeDelete(Plan, Thread, By)` | `Thread_Deleted(Plan, Thread, By)` |
| | `Thread_WaitingOnPerson(Plan, Thread, Person)` |
| `Folder_BeforeCreate(Project, Name, Place, By)` | `Folder_Created(Folder, By)` |
| `Folder_BeforeRename(Folder, NewName, By)` | `Folder_Renamed(Folder, OldName, By)` |
| `Folder_BeforeDelete(Folder, By)` | `Folder_Deleted(Folder, By)` |
| `Folder_BeforeMove(Folder, Place, By)` | `Folder_Moved(Folder, FromPlace, By)` |
| `Folder_BeforeCopy(Folder, Place, By)` | `Folder_Copied(Folder, Copy, By)` |
| `Run_BeforeStart(Plan, Task, Llm, By)` | `Run_Started(Run, By)`, `Run_Ended(Run)` |
| `Run_BeforeDelete(Run, By)` | `Run_Deleted(Run, By)` |
| | `Plugin_Answered(Plugin, Question, Allowed, By)`, `Plugin_AnswerForgotten(Plugin, Answer, By)` |
| `Project_BeforeChange(Project, Changes, By)` | `Project_Changed(Project, By)` |
| `Trash_BeforeEmpty(Project, By)` | `Trash_Emptied(Project, By)` |

The events of a thread are handed the plan first, as the two that exist today are. The events of what belongs to no project follow the same rule.

## Collections

Every collection of the model answers to the same few things, as Office's do:

| Member | What it is |
|---|---|
| `Count` | how many |
| `Item( Key )`, or the collection called directly | one item, by its id or by its name; `Plans( "Release 2.1" )` |
| `Exists( Key )` | whether there is one, without an error |
| `For Each` | each in turn |
| `Add ...` | a new one, where the tables above give it |

- **By id or by name.** An id is exact. A name gives the first that has it, since two plans may share a title.
- **Order.** As the window shows them: plans and folders in the order of the tree, threads and replies oldest first, runs and revisions newest first.
- **Narrowed by name, not by a language of its own.** A collection has a few named parts where they are wanted: `Threads.Contested`, `Threads.Resolved`, `Threads.WaitingOn( Person )`, `Plans.InState( "Working" )`. Each is a collection again. Anything finer is a `For Each` with an `If`.
- **Taking one away** is a member of the item: `plan.Trash`, `thread.Delete`. A collection has no Remove.
- **What a script sees is steady.** A collection is read when a procedure first uses it and stays as read while the procedure runs. After the script's own act, what that act touched is read again.

## Errors

A member that cannot do what it was asked raises an error in the script, in BASIC's own way: `Err.Number`, `Err.Description`, `Err.Source`. The description is the sentence a person would be shown. The source is "Consensus". A script that does not handle it stops, and the fault is listed under the plugin.

| Number | Name | When |
|---|---|---|
| 70 | | the person has not yet allowed this plugin this kind of act; as for files today |
| 1400 | `Consensus.Errors.Wrong` | what was handed is wrong: a state the project does not have, an empty title |
| 1403 | `Consensus.Errors.Refused` | the person the script acts as may not do this, or a rule or a plugin refused it |
| 1404 | `Consensus.Errors.NotFound` | there is no such thing, or that person may not see it |
| 1409 | `Consensus.Errors.Changed` | the thing changed since the script read it; read again and decide |

```vb
On Error Resume Next
plan.State = "Finished"
If Err.Number = Consensus.Errors.Refused Then
    Consensus.Say "Not finished: " & Err.Description
End If
On Error GoTo 0
```

The numbers are a thousand above what the API answers for the same thing, so the two can be read against each other, and they stay clear of the numbers BASIC and its forms use.

## The window

`Consensus.Window` is there when a script runs in the page, for a routine that a person pressed. It is given by the application and is no part of the model. It is what Office calls the active document and the selection:

| Member | What it is |
|---|---|
| `Window.Project` | the project in front of the person |
| `Window.Plan` | the plan or document that is open |
| `Window.Thread` | the thread the press was on, or the one that is selected |
| `Window.Item` | the row of the tree the press was on |
| `Window.Elements` | the menu entries and buttons that were added (the plan Basic-Script Integration) |
| `Window.Open Plan` | brings a plan in front of the person |

## What a script looks like against it

```vb
' An event: no thread without a recommendation.
Function Thread_BeforeOpen(Plan, Thread, By)
    If InStr(Thread.Text, "Recommendation") = 0 Then
        Thread_BeforeOpen = "A thread here needs a recommendation."
    End If
End Function

' An event: a finished plan goes into the release notes.
Sub Plan_StateChanged(Plan, FromState, ToState, By)
    If ToState = "Finished" Then
        Consensus.Project.Documents( "Release notes" ).AppendLine "- " & Plan.Title & ", " & Date
    End If
End Sub

' A routine behind a button: finish the plan that is open, and archive it.
Sub FinishAndArchive()
    Dim plan
    Set plan = Consensus.Window.Plan
    If plan.Contested > 0 Then
        Consensus.Say plan.Title & " still has contested threads."
        Exit Sub
    End If
    plan.State = "Finished"
    plan.Archive
End Sub
```

## What it rests on

Decided by the owner in the plan Basic-Script Integration, and taken as given here:

- A script reaches Consensus as an LLM does through the API and MCP: every operation, except the two that are a person's alone, answering a plugin's question and taking an answer back.
- A script acts as the person whose act set it off, with the plugin named beside: "house-rules by andre". It can do what that person may do, and no more.
- A plugin is asked about once for each kind of act in Consensus, the answer kept as the answers about files are.
- Every operation that changes something can be heard. There is no moment that nobody sets off.
- A routine that a person pressed runs in the page; the procedures of events run in the server.

## What is still to be written

- The store's port call by call, with what each is handed and answers. It is drafted in The Model's Ports, which is set aside.
- The names of the core as a program uses it.
- Any more members that need one kind of machine, as they are found.

## What this plan leaves out

- Interface elements, forms, tools for LLM runs and the rest of what a plugin can be. They are the plan Basic-Script Integration.
- Building it. Once the model is settled, each step of Getting there is a Subplan of this plan.
- The ports, and a second store. Both are set aside with The Model's Ports.

## Decided by the agent

- Setting a property acts, as in Office: plan.State = "Finished" sets the state. There is no second way to say it beside the flat call.
- A procedure before an event refuses by the sentence it returns, as plugins do today, and not by a Cancel argument as in Office.
- A script reaches other projects through Consensus.Projects as far as the person it acts as may.
- Events of what belongs to no project (accounts, tokens, LLM connections, the Server's settings) are heard by the machine's plugins only.
- A plan and a document are one object, told apart by Kind.
- A plugin's scripts are kept through the store, so a project in a database can have plugins.
- Proving who a request comes from is the application's; the model is told who is asking and checks what they may do. A token Consensus minted is checked by the model.
- The licence and the sign-in that open a Server are the application's and no part of the model.
- A project kept in a database has no working copy, and a task that writes files is refused there.
- A collection is narrowed by named parts such as Threads.Contested, and has no language of its own for asking.
- What a script reads stays as read while its procedure runs, and is read again after the script's own act.
- A script's error numbers are a thousand above the API's for the same thing: 1400, 1403, 1404, 1409. The engine's own numbers are checked against these when the model is built.
- What belongs to one window (what is open, what is selected, the theme) is the application's and stays outside the model.
