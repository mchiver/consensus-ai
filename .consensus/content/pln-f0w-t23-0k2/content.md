# The Model's Objects

## Purpose

Step 3 of Consensus Object Model: the insides of the operations move into objects, one object at a time. When it is done, an operation is a face of a few lines that finds the object and calls the member, and what Consensus does is read in `src/model/`.

## Where this stands today

The Model's Events is built. `src/model/Events.js` is the first file of the model, and 44 operations raise 80 events through it.

- **`src/Operations.js` is 4,848 lines:** 78 operations, each with its checks, its rule, its write, its events and its answer in one function. The eight operations of a thread are about 750 of those lines.
- **Who may, by role, is checked by the face and not by the operation.** The API checks a request against a table of routes (`check` in `src/Api.js`, over `src/Roles.js`) before it performs the operation. The MCP server and a run's tools each call the same check. A program that called an operation directly would be checked by nobody.
- **Who may, by the thread's own rules,** (who resolves, who applies, whose turn it is) is in `src/Rules.js`, and the operations call it.
- **What the operations share** is inside `Operations.js` too: asking and telling an event, what an event is handed, how a thread is shown to the person who asks.

## What is built

**The model.** `src/model/Model.js` is made once, from the store, the settings and the rest of what the operations are made from today. It owns the model's events. `Operations.js` makes one and reaches the objects through it.

**A session.** Every member is called as someone. `Model.As( Participant )` answers a session, and the objects reached through it act as that participant: the rule of who may is checked in the member, not in the face. A face that finds a project for an act names the act (`For`), and the session refuses there who may not do it, before anything of the project is handed over; the member asks again. The participant is the one the faces make today, a person or a person's agent.

**Who may is asked in one place.** A member asks the session whether its participant may do this act in this project, and the session answers from the table of roles the API reads today. No member holds a rule of roles of its own. As each object is built, the three faces (the API, the MCP server, a run's tools) stop checking its operations: when the last object is in, the model is the only place that checks.

**Objects all the way.** Every object has one structure, and a member answers objects, never loose values.

- **Its members are the ones Consensus Object Model gives it,** under those names: a Thread has `Id`, `Status`, `By`, `Text`, `Passage`, `Replies`, and `Reply`, `Resolve`, `Apply`, `Delete`. A Thread has three more: `Did`, the words for what the act that answered it did; `Reopened`; and on its collection `Where( Status )`, the threads of a status. A Plan has `Did` as a Thread has; a revision's text is read with `Read()`; and until the Project's and the Folder's steps a new plan or document is made by `Add( Title, Options )` on the session's plans. A Folder has `Kind`, `Count` and `Did`, and its `Parent()` and `Items()` are asked for and waited for, as a Plan's `Parent()` is. The session finds a project, an item and the trash of every project, and names a place by its ids for `MoveTo` and `CopyTo`. A Project has `Mounted`, `Version` and `Did`, and reads a setting with `Settings( Name )`; its `Plans()`, `Documents()`, `Readme()` and `Interaction()` are asked for and waited for; its settings are written by `Update`, `SetRoles`, `SetInteraction` and `SetMounted`. The session answers the projects its participant may see, and `Import` answers what it looked at or what it wrote, with the Project. A Run has `Project`, `Started`, `Ended`, `Error` and `Did`, and its `Task`, `Llm`, `Plan` and `Project` are read as an id and a name. The session finds a run, and answers the runs (by connection, project, task or who pressed, with the one a connection has on now) and the tasks. A Project has `Runs()`, `Tasks()`, `Packable`, `Package` and `StartRun`, as a Plan has the last three. A Plugin has `Description`, `Scripts`, `On` and `Did`, and a project's plugins are a collection with `Named`, `Off`, `Debug` and `Debugging`. What of the plugins belongs to no project is asked of the session (`Session.Plugins()`): how debugging stands, `Questions()`, `Answers()` and `StopDebug()`. The Server's own is asked of the session too: `Me()`, `Users()` and `User( Id )`, `Llms()` and `Llm( Id )`, `Settings()`, `View()` and `Instructions()`; the settings and the look are each an object with `Update`, and each object reads what its operation answers.
- **A property is read.** It holds what was so when the object was read.
- **An act is a method, and it is waited for.** It answers the object as it is after the act: `Thread.Reply( Text )` answers the Thread. Setting a property cannot be waited for in JavaScript, so what a script writes as `plan.State = "Finished"` is the method `SetState` here, and the BASIC host joins the two.
- **A collection is asked for and waited for,** and then answers to `Count`, `Item( Key )`, `Exists( Key )` and each in turn, as Consensus Object Model says of collections.
- **Reached from the session:** `Session.Plan( Id )`, then its `Threads`, then a thread.
- **A face turns an object into what the API answers today,** in one place for each kind of object.
- **A refusal** is as an operation's today, with the same number and the same sentence.

**The objects,** as the tables of Consensus Object Model name them, each a file of `src/model/`:

| Object | Its members come from |
|---|---|
| Thread, and its replies | thread, reply, resolve, apply, reanchor, delete_thread, list_threads, waiting |
| Plan, and its revisions | create_plan, read_plan, rename_plan, write_text, set_state, write_personality, the revisions, the reports |
| Folder and the tree | the folders, move_item, copy_item, archive_item, restore_item, delete_plan, the trash, the exports |
| Project | the projects, their settings, roles and interaction, import |
| Run and Task | the runs, their lists and packages, the tasks |
| Plugin | the plugins, their questions and answers |
| The Server's own | accounts and tokens, LLM connections, settings, the look, the instructions |

**A member does a whole act:** it checks who asks, checks what was handed, raises the before, writes, raises the after, and answers the object. The whole acts are those of Consensus Object Model, Two shapes of the same model.

**An operation becomes a face.** It keeps its Name, its route, its Description and its Parameters, and its body finds the object and calls the member. Two faces, archive_item and restore_item, are asked of any item and call the tree itself (`Items.js`, what a Folder and a Plan share), which refuses what is not a plan. Five more, run_lists, package_run, start_run, stop_run and delete_run, call the runs themselves (`Run.js`), which find the project a request names and ask who may; the members of a Project, a Plan and a Run call the same. Four more, debug_plugin, stop_plugin_debug, answer_plugin_question and forget_plugin_answer, call the plugins themselves (`Plugin.js`) in the same way. Eight more, create_user, delete_user, mint_token, revoke_token, instructions_token, update_llm, check_saved_llm and delete_llm, call the accounts (`User.js`) and the connections (`Llm.js`) themselves in the same way. What it answers does not change by a letter, save which of two refusals is answered when a request is wrong in two ways at once: what is not there is said first.

## The steps

One object a step, in the order of the table, Thread first: it is the most used, and its rules are the ones most worth having in one place. Each step:

1. The object and its members, with their own tests, written beside the operations.
2. The operations of that object turned into faces over it.
3. The tests Consensus has, run whole, unchanged. One assertion was changed, in Step 7: a test that performed read_settings past the route's check expected a sentence no request was ever answered with, and now expects the one every request is.

The page's stream is a listener of the model's events. Each listener is told in a line of its own, so none waits behind another. A write of a project that changes nothing raises no event and still raises the project's version; the face of that write tells the page itself, so that the page holds the version that is kept. The page is told once for each event: a reply that also resolves tells it of the reply and of the resolve, and a reply that reopens a thread is told as a reply. An after event may carry, beside its values, what else changed with it (the Subplans that went with a plan, the project an item left), for a listener that shows what changed; a plugin is handed the values alone. The commit of a resolved build log is one more event, `Thread_Committed(Plan, Thread)`, an after with no before.

**Step 1, the Thread,** as it will be built:

- `src/model/Model.js` and `src/model/Thread.js`, with three small files they need: `Collection.js` (what every collection answers to), `Refusal.js` (what a member throws), and `Plan.js`, which holds of the Plan only what a thread needs until the Plan's own step.
- Its members: Open, Reply, Resolve, Apply, MoveTo (a passage), Delete, and the two that read, the threads of a plan and the threads that wait on someone.
- What the thread's operations share moves with them. What other operations still need is moved once into the model and used from both sides until their own step. For the Plan's step that is `Project.js`, which holds of the Project only its `Id` and `Name`, and in `Model.js` what making a plan needs of the tree and the project. The Folder's step adds the project's folders and its export, and the session finds a project by its id; the rest of the Project comes with its own step.
- The eight operations become faces: thread, reply, resolve, apply, reanchor, delete_thread, list_threads, waiting.

## How it is tested

- **Every member by itself,** over a store, with no server: what it does, the object it answers with each of its properties, and what it leaves kept.
- **The roles held still:** the tests of roles reach Consensus through its API and are not changed. A check that was dropped in the move fails them.
- **Every refusal from both sides:** the person who may, and each kind of person who may not, with the sentence.
- **Two at once:** writes that arrive together on one plan come out in order and whole.
- **The faces held still:** the tests that reach Consensus through its API pass unchanged at every step. That they need no change is the proof that nothing but the inside moved.

## What this plan leaves out

- The store's port and the runner's. The objects use the store as it is, and the Run is handed the runner and the records of runs and uses them as they are; the Plugin is handed what runs the plugins, what asks on their behalf and what debugs one, in the same way; the Server's own is handed the registry of accounts, what asks a connection's service, and the address, the guide and whether people are identified, which the instructions are made with; drawing the ports is The Model's Ports.
- The script's way of writing, where setting a property acts. The objects are here; joining `plan.State =` to `SetState` is the BASIC host's, in Basic-Script Integration.

## Decided by the agent

- The order is Thread, Plan, Folder and the tree, Project, Run and Task, Plugin, the Server's own.
- No operation is renamed, added or removed in this plan, and no answer changes, but for one that was missing a field: a plugin's refusal of a reply names the plugin, as its refusal of every other act does.
- A member refuses with the numbers the operations use today (400, 403, 404, 409). The model keeps them as its own numbers of refusal; they are no longer read as HTTP there.
- A property of an object is read only, and an act is a method that is waited for.
- An object holds what was read when it was made, and is not kept up to date behind the caller's back; an act answers a fresh one.
- The model is one more file, `Model.js`, which holds what every object needs. No object reaches into `Operations.js`.
- An object is written beside the operation it replaces and the operation is switched over in the same step: there is never a second way to do one thing for longer than a step.
