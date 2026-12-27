# Changes

Every change to the project, newest first: a plan's build, work with no plan, a release, a change to the project's own documents. Each entry is a record: it opens no thread and waits on no one. A plan's build gets a short entry that points at the plan, where the detail is.

Until 2026-12-04 this document held only work that belonged to no plan; the owner then asked for everything to go here, so that the Readme stays a description of what is true today.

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
