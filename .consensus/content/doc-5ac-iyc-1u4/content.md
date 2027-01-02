# Changes

Every change to the project, newest first: a plan's build, work with no plan, a release, a change to the project's own documents. Each entry is a record: it opens no thread and waits on no one. A plan's build gets a short entry that points at the plan, where the detail is.

Until 2026-12-04 this document held only work that belonged to no plan; the owner then asked for everything to go here, so that the Readme stays a description of what is true today.

## 2027-01-01: The Model as a Package, Step 3 accepted

- **What and where:** the owner resolved the build log and its two departures; each is applied to the plan's text. The Readme is updated: 62 test files, 454 tests, the folder's Readme and its program, the model's own list of events, all three steps built. The plan has no step left; its state is the owner's to set.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model as a Package, Step 3 built: the program of twenty lines, the folder's Readme

- **What and where:** `src/model/readme.md` (new) with a program of 22 lines that is Consensus by itself; `test/ModelAlone.test.js` (new) runs that very program; the names of the model's 81 events are the model's own (`src/model/Events.js`), where the operations filled them in. The build log and two departures are on the plan. Not committed.
- **How it was checked:** the tests as the build log gives them.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model as a Package, Step 2 accepted

- **What and where:** the owner resolved the build log and its six departures; each is applied to the plan's text. The Readme is updated: 450 tests, the boundary with no exception, the way in, `src/Guide.js`, Steps 1 and 2 built.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model as a Package, Step 2 built: what is outside handed in, the way in

- **What and where:** `src/model/` requires nothing of Consensus outside itself and reads no file by its place; `src/Guide.js` (new) hands it the guide and the report's stylesheet and serves the instructions; `src/model/index.js` (new) is the way in, and `src/Operations.js` requires it alone; the API's check of a tool call is removed. The build log and six departures are on the plan. Not committed.
- **How it was checked:** the boundary's test 5 of 5, the non-browser tests and the Desktop's 382 of 382, Ui 49 of 49.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model as a Package, Step 1 accepted

- **What and where:** the owner resolved the build log and its one departure; the departure is applied to the plan's text. The Readme is updated: 61 test files, 449 tests, the thirteen files named as the model's, the plan Working with Step 1 built.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model as a Package, Step 1 built: the model's own rules moved in

- **What and where:** thirteen files of rules moved from `src/` into `src/model/` with no change to what they do; the paths that require them changed in 58 files; `test/ModelBoundary.test.js` holds the boundary. The build log and one departure are on the plan. Not committed.
- **How it was checked:** the boundary's test, a check of every require, and the tests as the build log gives them.
- **Model:** Claude Fable 5.2

## 2027-01-01: Consensus Object Model updated, The Model as a Package rewritten

- **What and where:** Consensus Object Model now says where it stands (the form and the events built, the ports set aside, the boundary open) and has four steps, the last being the package. The Model as a Package is rewritten against the code as it is, without the ports: the model's own rules moved into its folder, what is outside handed in, one way in, a program of twenty lines; three steps. Three questions are open as threads on it. Nothing is built.
- **How it was checked:** what the model requires from outside its folder was counted in `src/model/`; the threads read back anchored and none of the parent's detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Ports set aside

- **What and where:** on the owner's word the plan is no longer a Subplan of Consensus Object Model: it is moved into the Drafts folder and stays a Draft, with its four open threads, to revisit some day. Only its store for a project serves "files today, a database later"; the rest served other goals. The Readme says so.
- **How it was checked:** the tree read back with the plan in Drafts.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Ports drafted

- **What and where:** the plan The Model's Ports is rewritten against the code as it stands after The Model's Objects: the store's port call by call in two halves, three stores, the runner's port, the working copy's, the clock and the ids, and seven steps. Four questions are open as threads on it. Nothing is built.
- **How it was checked:** the calls were counted in `src/Store.js` and in `src/model/`; the threads read back anchored.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 7 accepted: the Server's own

- **What and where:** the owner resolved the build log and its four departures; each is applied to the plan's text (what of the Server's own is asked of the session; the eight faces that call the accounts and the connections themselves; the one assertion changed; what the Server's own is handed). The Readme is updated: 60 test files, 445 tests, `src/Operations.js` at 2,102 lines, all seven objects built and every operation a face. The plan has no step left; its state is the owner's to set.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 7 built: the Server's own (awaiting acceptance)

- **What and where:** the accounts and their tokens (`src/model/User.js`), the LLM connections (`src/model/Llm.js`), and the settings, the look, the instructions and who you are (`src/model/Settings.js`) are objects of the model, reached from the session. The last 21 operations are faces: all 78 now check roles in the model. `src/Operations.js` is 2,102 lines and holds no rule; `Shared` of `Model.js` is removed.
- **How it was checked:** `test/ModelServer.test.js` (7 new); all non-browser files 368 of 368, with one assertion of `test/Operations.test.js` changed (a departure); the 78 definitions compared; a mutation of the checks of who may; Ui 49 of 49.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 6 accepted: the Plugin

- **What and where:** the owner resolved the build log and its three departures; each is applied to the plan's text (the further members of the Plugin and where the questions, the answers and StopDebug are asked; the four faces that call the plugins themselves; what runs the plugins handed to the model). The Readme is updated: 59 test files, 438 tests, `src/Operations.js` at 2,690 lines, one object remains.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 6 built: the Plugin (awaiting acceptance)

- **What and where:** the Plugin, a plugin's Question and a kept Answer are objects of the model (`src/model/Plugin.js`); a project answers its plugins (`Project.Plugins()`), and the session what belongs to no project (`Session.Plugins()`). list_plugins, plugin_debug, debug_plugin, stop_plugin_debug, list_plugin_questions, answer_plugin_question, list_plugin_answers and forget_plugin_answer are faces. `src/Operations.js` is 2,690 lines.
- **How it was checked:** `test/ModelPlugin.test.js` (5 new); all non-browser files 361 of 361 with no existing test changed; the 78 definitions compared with the last commit; a mutation of the checks of who may; plugin pages 9 of 9. Ui run once and failed at test 41, the older failure reported in Step 5.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 5 accepted: the Run and the Task

- **What and where:** the owner resolved the build log and its three departures; each is applied to the plan's text (the further members of the Run, the session, the Project and the Plan; the five faces that call the runs themselves; the runner handed to the model and used as it is). The Readme is updated: 58 test files, 433 tests, `src/Operations.js` at 2,777 lines, two objects remain.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 5 built: the Run and the Task (awaiting acceptance)

- **What and where:** the Run and the tasks are objects of the model (`src/model/Run.js`); the session answers a run, the runs and the tasks; a Project and a Plan have `Packable`, `Package` and `StartRun`. list_tasks, run_lists, package_run, start_run, list_runs, read_run, stop_run and delete_run are faces. `Run_Started` and `Run_Ended` are told from `Run.js`. `src/Operations.js` is 2,777 lines.
- **How it was checked:** `test/ModelRun.test.js` (8 new); all non-browser files 356 of 356 with no existing test changed; the 78 definitions compared with the last commit; a mutation of the role check; plugin pages 9 of 9. Ui is not steady: test 43 fails on and off since Step 4's commit and test 41 since before; the build log of the step has the table and what was ruled out.
- **Model:** Claude Fable 5.2

## 2027-01-01: The Model's Objects, Step 4 accepted: the Project

- **What and where:** the owner resolved the build log and its three departures; each is applied to the plan's text (a write of a project that changes nothing is told to the page by its face; the Project's and the session's further members; a project is found for an act). The Readme is updated: 57 test files, 425 tests, `src/Operations.js` at 2,954 lines, three objects remain.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 4 built: the Project (awaiting acceptance)

- **What and where:** the Project is an object of the model (`src/model/Project.js`), and the session answers the projects (`Session.Projects()`). list_projects, create_project, update_project, delete_project, move_project, mount_project, import_project, set_roles, read_interaction and write_interaction are faces. One change of a project's settings is one function, `Projects.Change`, which write_view uses too. A project is found for an act (`Session.Project( Id, { For } )`), and what an item holds asks who may read (`src/model/Items.js`). `src/Operations.js` is 2,954 lines.
- **How it was checked:** `test/ModelProject.test.js` (9 new); all non-browser files 348 of 348 with no existing test changed; the 78 definitions compared with the last commit; a mutation of the role check; Ui 49 of 49 on the third run (the first two failed at the task buttons test, which has failed on and off before); plugin pages 9 of 9.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 3 accepted: the Folder and the tree

- **What and where:** the owner resolved the build log and its four departures; each is applied to the plan's text (an event may carry what else changed with it; the Folder's and the session's further members; the two faces that call the tree; the Project's folders and export). The Readme is updated: 56 test files, 416 tests, `src/Operations.js` at 3,360 lines, four objects remain.
- **How it was checked:** the plan's threads read back applied and none detached.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 3 built: the Folder and the tree (awaiting acceptance)

- **What and where:** the Folder is an object of the model (`src/model/Folder.js`); what a folder and a plan do in the tree is in `src/model/Items.js` (found, moved, copied, exported, a plan archived, restored, trashed); the trash is `src/model/Trash.js`. create_folder, rename_folder, delete_folder, move_item, copy_item, archive_item, restore_item, delete_plan, list_trash, empty_trash, export_item and export_project are faces. An after event may carry what else changed with it, which the page's stream reads. `src/Operations.js` is 3,360 lines.
- **How it was checked:** `test/ModelFolder.test.js` (9 new); all non-browser files 339 of 339 with no existing test changed; the 78 definitions compared with the last commit; a mutation of the role check; Ui 49 of 49; plugin pages 9 of 9. One ModelPlan test failed once under load and did not fail again.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 2 accepted: the Plan

- **What and where:** the build log and its three departures were resolved by the owner and applied to the plan's text (revision 13); the Readme says the Plan is built (55 test files, 407 tests, `src/Operations.js` 3,823 lines); the step is committed.
- **How it was checked:** as the entry below; no code changed since.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 2 built: the Plan (awaiting acceptance)

- **What and where:** the Plan is an object of the model (`src/model/Plan.js`), and list_plans, create_plan, read_plan, rename_plan, write_text, set_state, write_personality, list_revisions, read_revision, report and report_markdown are faces over it. The page's stream is a listener of the model's events, each listener in a line of its own (`src/model/Events.js`), and the commit of a resolved build log is the event `Thread_Committed` (in both plugin guides). `src/model/Project.js` holds a Project's `Id` and `Name`. `src/Operations.js` is 3,823 lines.
- **How it was checked:** `test/ModelPlan.test.js` (8 new) and `test/ModelThread.test.js` (9); all non-browser files 330 of 330; the 78 definitions compared with the last commit; a mutation of the role check; Ui 49 of 49; plugin pages 9 of 9.
- **Model:** Claude Fable 5.2

## 2026-12-31: The Model's Objects, Step 1 accepted

- **What and where:** the plan The Model's Objects (pln-f0w-t23-0k2), Working. Step 1 was accepted: its build log and five departures applied to the plan's text, and committed (3341f1d). The Readme names the model's files and the new size of `src/Operations.js`. One thread waits on the owner before Step 2: how the page's stream comes to hear the model's events. Step 2 is not begun.
- **How it was checked:** nothing new was run; Step 1's checks stand.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Objects, Step 1: the Thread

- **What and where:** the plan The Model's Objects (pln-f0w-t23-0k2), set to Plan by the owner and now Working. Step 1 is built: `src/model/Model.js` (the model, the session, the one check of roles), `src/model/Thread.js` (the Thread, its replies, its collection, what waits), with `Plan.js`, `Collection.js` and `Refusal.js`; the eight operations of a thread are faces over it in `src/Operations.js` (4,848 to 4,127 lines); `src/Api.js` asks the model who may and leaves these eight to their members. The build log and five departures wait on the owner in the plan; Step 1 is not committed.
- **How it was checked:** `test/ModelThread.test.js` (8); every test file that needs no browser, 321 of 321 with no test changed; the check of roles taken out for one run, which failed a test of the API, and put back; the plugin pages (9 of 9) and the `Ui` file (49 of 49 on the second run; the first failed on the late "Saved." known from before).
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Objects, two decisions applied

- **What and where:** the plan The Model's Objects (pln-f0w-t23-0k2), Draft. The owner decided that the check of roles moves into the model, in one place, and that the model is objects all the way. Both are applied to the plan's text, with what follows from the second: properties are read, acts are methods, a face turns an object into the API's answer. Nothing is built.
- **How it was checked:** no test was run; no code changed.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Objects, brought up to date

- **What and where:** the plan The Model's Objects (pln-f0w-t23-0k2), Draft. Its text now says where the code stands after The Model's Events, names the model's file and the session, what a member looks like, and what Step 1 (the Thread) holds. Two threads wait on the owner: whether the check of roles moves into the model, and whether a member answers plain values. Nothing is built.
- **How it was checked:** the facts read from the code (`src/Operations.js`, `src/Api.js`, `src/Rules.js`). No test was run; no code changed.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Finished

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho). Step 6 was accepted: its build log applied and the guides committed. All six steps are built, and the plan is set to Finished. The Readme says so, names `plugin-author.md` among the guides and counts 15 guide pages. Nothing is pushed.
- **How it was checked:** nothing new was run; Step 6's checks stand (313 of 313 without a browser).
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Step 6: the guides

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), Working. Step 5 was accepted: its build log and three departures applied to the plan's text, and committed (1a31de0). Step 6 is built: `.guides/plugin-author.md` lists every event with what it is handed; `docs/guide/plugins.md` has the section The events in place of The moments; `docs/guide/features.md` says what a plugin can now hear. The build log waits on the owner in the plan; Step 6 is not committed.
- **How it was checked:** every event the operations name is in both guides and none that does not exist (a script against the definition); the values and members read against the code; 15 guide pages render; every test file that needs no browser, 313 of 313. The pages were not looked at in a browser.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Step 5: Instructions_Requested

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), Working. Step 4 was accepted: its build log and four departures applied to the plan's text, and committed (42053c6). Step 5 is built: when the LLM Instructions are made, each plugin's Function `Instructions_Requested` is run and its text added under a heading that names the plugin, after This project and before the guide, at `/instructions` and `GET /api/instructions` (`src/Operations.js`, `src/Plugins.js`, `src/Instructions.js`, `src/Server.js`). The build log and three departures wait on the owner in the plan; Step 5 is not committed.
- **How it was checked:** `test/InstructionsRequested.test.js` (3); every test file that needs no browser, 313 of 313; the plugin pages (9 of 9) and the full `Ui` file (49 of 49) in a browser, the last with Step 4's code in it too.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Step 4: the events of what belongs to no project

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), Working. Step 3 was accepted: its build log and five departures applied to the plan's text, and committed (360396c). Step 4 is built: projects made, deleted, imported, mounted and ordered, accounts, tokens, LLM connections, the settings and the answers given to plugins raise their events, heard by the machine's plugins alone (`src/Operations.js`, `src/Plugins.js`, `src/PluginWorld.js`); 44 operations now name events, 79 events in all, and no changing operation is left without one. The build log and four departures wait on the owner in the plan; Step 4 is not committed.
- **How it was checked:** `test/MachineEvents.test.js` (3, through the API with BASIC plugins); every test file that needs no browser, 310 of 310; the plugin pages in a browser, 9 of 9. The full `Ui` file did not pass, 43 of 49: one test waits longer than its ten seconds for a save and five fail after it. The same test fails on a copy of the commit from before this plan, so it is not of this step.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Step 3: the events of a folder, a run, a project and the trash

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), Working. Step 2 was accepted: its build log and four departures applied to the plan's text, and committed (8756d1e). Step 3 is built: a folder made, renamed, deleted, moved and copied, a project's settings, roles and switches of interaction, the trash emptied, and a run started, ended and deleted raise their events (`src/Operations.js`, `src/Runner.js`, `src/PluginWorld.js`); 26 operations now name events, 52 events in all. The guide's pages were rendered again. The build log and five departures wait on the owner in the plan; Step 3 is not committed.
- **How it was checked:** `test/FolderRunProjectEvents.test.js` (3, through the API with BASIC plugins and a stand-in model); every test file that needs no browser, 307 of 307; the plugin pages and the full `Ui` file in a browser.
- **Model:** Claude Fable 5.2.

## 2026-12-31: The Model's Events, Step 2: the events of a thread and of a plan

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), Working. Every change of a plan and of a thread raises its events from inside its operation (`src/Operations.js`: sixteen operations, thirty-three events), each operation names them in a new field `Events`, and the plugins answer any event by a procedure of its name (`src/Plugins.js`, `src/PluginWorld.js`). The after events are told in the order they were raised (`src/model/Events.js`). A plugin that cannot be loaded refuses a state change and a resolve and nothing else, the owner's decision in the chat. The guide's pages were rendered again. The build log and four departures wait on the owner in the plan; Step 2 is not committed. Step 1 was accepted and committed (763d4b7).
- **How it was checked:** `test/PlanThreadEvents.test.js` (6, every row of the tables through the API with BASIC plugins, and the walk of the definition); every test file that needs no browser, 304 of 304; the plugin pages and the full `Ui` file in a browser.
- **Model:** Claude Fable 5.2.
## 2026-12-31: The Model's Events, Step 1: the component, and the three moments moved onto it

- **What and where:** the plan The Model's Events (pln-mye-tk1-xho), set to Plan by the owner and to Working for the build. `src/model/Events.js` is the first file of the model; the plugins listen to it (`src/Plugins.js`), and a state change, a resolve and a thread coming to wait raise their events through it (`src/Operations.js`). Nothing changes for a plugin or a person. The build log and two departures wait on the owner in the plan; nothing is committed.
- **How it was checked:** `test/ModelEvents.test.js` (8); every test file that needs no browser, 297 of 297; the plugin pages in a browser. `InteractionUi` fails one test in about one run of three, with and without this change.
- **Model:** Claude Fable 5.2.
## 2026-12-30: Consensus Object Model is a Plan, and its four Subplans are drafted

- **What and where:** the owner set Consensus Object Model to Plan: the object model is the core of Consensus, reached in place, with stores, a runner, a working copy and a clock behind ports. Four Subplans, Drafts, one for each step after the first: The Model's Events (pln-mye-tk1-xho), The Model's Objects (pln-f0w-t23-0k2), The Model's Ports (pln-h4j-ial-frp), The Model as a Package (pln-tk0-bkl-ahk). Nothing is built.
- **The Readme:** says where the two plans are.
- **Model:** Claude Fable 5.2.
## 2026-12-30: the plan Consensus Object Model is drafted

- **What and where:** a new Draft in the Drafts folder (pln-gkf-q8c-wa9), asked for by the owner in a thread of Basic-Script Integration: what a script writes against, in the way of the Office applications. Objects with properties, methods and events, each member over one operation. Its first text is the section written in Basic-Script Integration, moved; that plan keeps a pointer and waits on this one. Nothing is built.
- **Basic-Script Integration on the way there:** fourteen threads applied (interface elements call only routines, a plugin acts as the person with its name beside, asked once for each kind of act, forms run in the page, every operation reachable and every change heard, no timed moment).
- **The Readme:** names the new Draft.
- **Model:** Claude Fable 5.2.
## 2026-12-30: the plan Basic-Script Integration is drafted

- **What and where:** a new Draft in the Drafts folder, asked for in the chat: a survey of where BasicScript can do more in Consensus, nine opportunities, each to become a Subplan when chosen. Two threads wait on the owner: which comes first, and what is missing. Nothing is built.
- **The Readme:** names the engine at 0.1.4 and the new Draft; UI Tweaks XI is listed under Open, where it is.
- **Model:** Claude Fable 5.2.
## 2026-12-30: the engine at 0.1.4, its version in About, and `.consensus` in every commit

- **What and where:** work with no plan, asked for in the chat.
  - The BasicScript engine went from 0.1.1 to 0.1.4 (`package.json`, `package-lock.json`). Nothing else had to change.
  - About shows the engine's version on each server's line, "version 0.5.2 · BasicScript 0.1.4": `/api/me` answers `EngineVersion`, read from the installed package (`src/Operations.js`, `public/js/roots.js`, `public/index.html`, the guide's API page).
  - The LLM Instructions say that `.consensus` goes into every commit, since it shows the state of the project at that time (`.guides/build-with-sidecar.md`, `.guides/build-with-consensus.md`). The owner said so, and that the trash is part of it.
  - `.consensus/sidecar.json`, the Sidecar's window file, is ignored and no longer tracked (`.gitignore`), on the owner's word.
  - The test "an API connection's Details" (`test/Ui.test.js`) failed now and then: the form focuses its Name box about a tenth of a second after it opens, and under load that landed while the Key was typed. The test now waits for that focus. The page was not changed.
- **How it was checked:** the eight plugin test files against 0.1.4 (39 tests), `Api` (42), `Operations` (6), `Client` (9), the six files that read the instructions, and `Ui` alone (49 of 49 after the test was steadied). About was not looked at in a window by the agent.
- **Commits:** 1ad760b, 6925436, 5ac0833, d551442, fd1ed15 and 69e9578, with the owner's 577a107 (the license) and 2ba3336 (the project's tree); pushed, origin/master 69e9578.
- **Model:** Claude Fable 5.2.
## 2026-12-26: the Studio knows what a plugin is handed (Debugging Plugins, step 3)

- **What and where:** the build of step 3 of the plan Debugging Plugins, which holds the detail in its build log. The Studio is told of `Files`, `Programs` and `Web` and of the types `PlanInfo`, `ThreadInfo` and `ProjectInfo`, which a script may now name. New: `src/PluginWorld.js`. Changed: `src/Plugins.js`, `src/PluginDebug.js`, the guide's Plugins and Features pages.
- **How it was checked:** one new test in `test/PluginDebug.test.js` (5), the Studio's language service by hand, and the tests named in the build log. Nothing was typed in the Studio's window.
- **Accepted:** the owner resolved the build log and the three departures on 2026-12-26; the plan's text says what was built, and the plan is Finished. The Readme names the new component.
- **Commit:** "Debugging Plugins, step 3", made at the acceptance.
- **Model:** Claude Fable 5.2.
## 2026-12-26: the Debug button names the Electron install step

- **What and where:** work with no plan, asked for in the chat. Where the Studio's `editor/node_modules/electron` is there and Electron's program is not, the refusal now reads: run "node install.js" in that folder (`src/PluginDebug.js`). The guide's Plugins page, under Naming the Studio, says the same.
- **Why:** on the owner's machine `npm install` in the Studio's `editor` folder did not run Electron's install script, so the program was missing, and the old sentence said only to run `npm install` again.
- **How it was checked:** the three sentences were read from made-up folders (nothing installed, the package without its program, all set up), and `test/PluginDebug.test.js` (4) passed. No test was added for the new sentence. The guide's page was not built or published.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-26: a plugin is debugged in the Studio (Debugging Plugins, step 2)

- **What and where:** the build of step 2 of the plan Debugging Plugins, which holds the detail in its build log. In a Sidecar, Debug on a plugin starts the BasicScript Studio on the plugin's running program; a held procedure holds its moment. New: `src/PluginDebug.js`, the page component `plugin-debugging`, three operations at `/api/plugins/debug`, a section in the guide's Plugins page.
- **How it was checked:** `test/PluginDebug.test.js` (4) and `test/PluginDebugUi.test.js` (3), new, and the tests named in the build log; the real Studio was started once and reached the pipe.
- **Accepted:** the owner resolved the build log and the three departures on 2026-12-26; the plan's text now says what was built. The Readme names the plugin components and the plan. Step 3 is not built.
- **Commit:** "Debugging Plugins, steps 1 and 2", made at the acceptance, together with the engine's version below.
- **Model:** Claude Fable 5.2.
## 2026-12-26: the engine is named at version 0.1.1

- **What and where:** `package.json` and `package-lock.json` name `@mchiver/basic-script` at exactly 0.1.1, which the owner published on npm today (tag `v0.1.1` in the engine's repository). `@mchiver/basic-script-access` stays at 0.1.0; it takes any 0.1 engine. Nothing a person sees changes. This is step 1 of the plan Debugging Plugins.
- **Why:** 0.1.1 holds the engine's debugger fixes and the application's half of the connection to the Studio as that plan uses it.
- **How it was checked:** the installed package is the one published (the same integrity as the publish printed) and says 0.1.1. `test/Plugins.test.js` (10), `test/PluginGate.test.js` (7), `test/PluginMoments.test.js` (5), `test/PluginReach.test.js` (3), `test/PluginsUi.test.js` (3) and `test/PluginQuestionsUi.test.js` (3) passed, each run alone. The other tests were not run.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-26: a project's plugins are switched on and off in the settings

- **What and where:** work with no plan, asked for in the chat. In Project settings each of the project's plugins has a switch, and the project's plugin folders that are off are listed after those that run. The switch changes `Plugins` of the project's `project.json` through the operation that already set it: on puts the name at the end of the list, off takes it out. A plugin that is off is shown by its `plugin.json` alone and none of its scripts is read or run. A machine's plugin has no switch. Changed: `src/Plugins.js` (`Unnamed`, and `described`, cut out of `build` so that the file is read in one place), `src/Operations.js` (`list_plugins` answers `Off`), the component `plugin-list`, and the guide pages Plugins, Features and API.
- **Why:** the owner asked for it. Until now a plugin was turned on or off only by editing `project.json` or through the API. The plan Plugins says that the Settings show the plugins and change nothing; that sentence no longer holds.
- **How it was checked:** `test/Plugins.test.js` (10, one new), `test/PluginsUi.test.js` (3, one new and one rewritten: the switch is pressed in a headless browser and the project's list is read back), and the tests of the gate, the moments, the reach, the operations, the API, MCP, the docs and the page passed, each file run alone. `test/Ui.test.js` failed once in one test (UI Tweaks IX) and passed whole when run again. Not done: nothing was looked at in the running Sidecar, which needs a restart to answer `Off`; no screenshot was taken; the docs were not built or published.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-21: the engine's packages come from npm

- **What and where:** the plan basic-script NPM, step 7. `package.json` names `@mchiver/basic-script` and `@mchiver/basic-script-access` at the exact version 0.1.0 on npm, in place of their tags on GitHub; `package-lock.json` holds the registry's addresses. No code changed.
- **Why:** the owner published both packages; the tags were a stopgap between the removal of the old tags and the publish.
- **How it was checked:** the lock file's entries were removed and `npm install` resolved both from the registry; the 35 tests of the plugin files and of the operations passed. Not done: nothing was tried in the running Sidecar; the other test files were not run.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-21: the engine's packages take the scope @mchiver

- **What and where:** the plan basic-script NPM, step 5, where the detail is. Consensus depends on `@mchiver/basic-script` 0.1.0 and `@mchiver/basic-script-access` 0.1.0 in place of the unscoped `basic-script` 1.2.0 and `basic-script-access` 0.1.0; both still come from their tags on GitHub, until npm holds them. Changed: `package.json`, `package-lock.json`, the two `require` lines of `src/Plugins.js`, the author's guide. Nothing a plugin or a person sees changes.
- **Why:** the owner is publishing the two packages on npm under the scope, with the numbering begun again at 0.1.0; the old tags Consensus named are gone.
- **How it was checked:** `npm install`, then the 35 tests of the plugin files and of the operations passed. Not done: nothing was tried in the running Sidecar, which runs the old packages from memory until it is restarted; the other test files were not run.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-20: Plugins, step 2

- **What and where:** the plan Plugins, step 2, where the detail is. A plugin's script reaches outside through `Files`, `Programs` and `Web`, and a project's plugin is asked about first: a mark in the title bar, a popup to answer in (Allow or Deny; this time only, for the plan, for the project, always), the kept answers in Project settings with a Take back. New: `src/PluginGate.js`, four operations under `/api/plugins/questions` and `/api/plugins/answers`, the components `plugin-questions` and `plugin-answers`, and the dependency `basic-script-access` 0.1.0. Changed: `src/Plugins.js`, `src/Operations.js`, `src/Roles.js`, `src/Server.js`, `sidecar/main.js`, the title bar, `public/index.html`, the guide page Plugins, `features.md`, the author's guide, the API reference.
- **Why:** the owner asked for step 2, after settling how far an answer holds and how the question comes to the person.
- **How it was checked:** 13 new tests passed: 7 of the gate, 3 through the API, 3 in a browser. Every other test file passed too, the two unstable browser files included, on one run. Not done: no script of Consensus's tests reaches the internet (the site fence is tested on its own); nothing was tried in the running Sidecar, which runs the code from before the change until it is restarted; no picture for the guide.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-20: Plugins, step 1

- **What and where:** the plan Plugins, step 1, where the detail is. Consensus runs a project's and a machine's plugins (folders of BASIC scripts) before and after a plan's state change and a thread's resolve, and when a thread comes to wait on a person; a script can refuse the first two with a sentence. New: `src/Plugins.js`, the operation `GET /api/plugins`, `Plugins` in a project's settings, the component `plugin-list` in Project settings, the guide page `plugins.md`, the guide `.guides/plugin-author.md`, and the dependency `basic-script` 1.2.0. Changed: `src/Operations.js`, `src/Roles.js`, `src/Server.js`, `sidecar/main.js`, `public/index.html`, `features.md`, the API reference.
- **Why:** the owner set the plan to Working and asked for step 1.
- **How it was checked:** 16 new tests passed: 9 of the component, 5 through the API, 2 in a browser. The whole suite: every test outside a browser passed; the browser files `Ui.test.js` and `InteractionUi.test.js` fail on and off, six tests of the first in the same way on a copy of the last commit, so not from this change as far as was found. Not done: no picture of the plugins in the settings; nothing was tried in the running Sidecar, which runs the code from before the change until it is restarted.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.
## 2026-12-04: The change log records every change

- **What and where:** the Change log switch now tells an agent, in every project, to record every change in the Changes document: a plan's build (a short entry naming the plan) and work with no plan alike. It also tells the agent that the Readme says what is true today and is not a log. Changed: the switch's three texts in `src/Interaction.js`; the section "Work with no plan", now "The change log", in both agent guides in `.guides/`; `features.md` and `ways-of-working.md` in the public guide, rendered.
- **Why:** the owner asked for it: the Changes document is to track changes in all projects, not only work with no plan.
- **How it was checked:** the guide built, 14 pages; 100 tests in the nine test files that read the switches and the instructions passed. Not done: the picture `interaction.png` still shows the switch's old line, and a server running since before the change tells the old words until it is restarted.
- **Commit:** not yet committed when written.
- **Model:** Claude Fable 5.2.

## 2026-12-04: The Readme rewritten

- **What and where:** the project's Readme, cut from a running log of about 118,000 characters (revision 125) to a description of what is true today, about 15,000 (revision 126). Before that, the same day: a release entry and three stale entries corrected (revisions 123 to 125). This document widened to hold every change (revision 2).
- **Why:** the owner found the Readme a mess. An audit found 29 statements in it that were no longer true.
- **How it was checked:** each fact in the new text was checked against the code, the public guide or the plan tree. What could not be checked is listed as such under Open work.
- **Commit:** 013da64 and 4cb785f for revisions 123 to 125; revision 126 and this document not yet committed when written.
- **Model:** Claude Fable 5.2.

## 2026-12-04: Release 0.5.2

- **What and where:** the version set to 0.5.2 in the root `package.json`, `package-lock.json` and the four applications' package files. `npm run dist` built the four installers, which are the GitHub release v0.5.2. The site published twice, the second time after the version changed.
- **Why:** the owner asked for it. It is the first release with four installers; 0.5.1 had one.
- **How it was checked:** the 22 tests that read the version and the manifests passed. The installers were not installed or run. The pictures were not made again after the version changed.
- **Commit:** d7fc67e, "Version 0.5.2"; the tag v0.5.2 points at it.
- **Model:** Claude Fable 5.2.

## 2026-12-04: Parameters of Interaction

- **What and where:** the plan Parameters of Interaction (pln-xiy-aag-s1f), seven Steps in one build: a project's three switches, a plan's Personality, an agent's objection, No preference, this document, the Sidecar's address file, and the guide. The plan and its build log have the detail.
- **Why:** the plan.
- **How it was checked:** 261 tests without a browser, 55 in a browser. The smoke was not run.
- **Commit:** 805582e, "Parameters of Interaction 2026-12-04", and 313d0ab, "Parameters of Interaction: closed".
- **Model:** Claude Fable 5.2.
## 2026-12-02: Shell menu and reserved ports

- **What and where:** `bin/shell-menu.js` and the script `shell-menu` in `package.json`: "Open in Consensus" in the Windows file explorer's menu for a folder and for the empty space inside one, opening the folder in the Sidecar of the checkout (`install`, `remove`, `show`; written under the current user's registry keys). In `src/Server.js`, a port the system has reserved (EACCES, which Windows gives for the ranges Hyper-V and WSL exclude) is treated as a port in use, so the sidecar steps to the next port and a configured port gives way to a free one.
- **Why:** the user asked for the menu; the Sidecar could not open a folder whose port, 52120, lay in a range Windows had reserved (52098 to 52197).
- **How it was checked:** the menu was installed and used once; a test in `test/Sidecar.test.js` stands in for the refusal and checks the step, failing without the fix and passing with it.
- **Commit:** 4056080, "Shell menu and reserved ports 2026-12-02".
- **Model:** Claude Fable 5.2.
