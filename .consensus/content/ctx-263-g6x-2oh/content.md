# Consensus

This is the project's background, read by everyone who works on it, people and agents alike. It says what is true today. The record of how it came to be is in the plans (the Finished folder) and their build logs, not here.

## Purpose

Consensus is a tool for settling a plan between a person and an LLM, thread by thread. A plan is a text; a thread is a comment on a passage of it or on the whole of it; the plan is settled when every thread is resolved and applied to the text. Everything is kept as plain files in the project's own folder, meant for source control.

The product's public name is **Consensus-AI** (titles, brand, the first sentence of a page); in prose and in examples it is Consensus. It is not consensus.app, and the landing page and Getting started say so. Version 0.5.2. The code is public at https://github.com/mchiver/consensus-ai and the site is at https://consensus-ai.mchiver.com/.

## The four applications

All four are Electron applications over one shared page (`public/`), and install beside each other.

- **Consensus Sidecar** (`sidecar/`): one window over one local project folder, with a server of its own on 127.0.0.1. No sign-in, no license, no users or roles, no LLM connections or tasks. The LLM is the agent session beside it, through the API or MCP. Free.
- **Consensus Client** (`client/`): one project on one Server per window. No local folder and no server of its own. Needs an account (Registered).
- **Consensus Desktop** (`desktop/`): several Servers at once, each a root of one tree, with one sign-in for all. Never a local folder. Needs a Personal license.
- **Consensus Server** (`server/`): opens local folders and serves them to the Client and the Desktop. It holds the users and roles, the LLM connections and tasks, and the registry of projects. It runs in a window, or headless (`consensus serve`, the Docker image).

There is also the headless form for one folder, `node bin/consensus.js <folder>`, which serves that project alone.

Every edition serves `/api`, `/api/mcp` and `/instructions` on a localhost address, so an agent beside any window can work. The Sidecar and the Server answer from their own store. The Client and the Desktop have none: they forward to the window's Server with the signed-in person's token (`electron/Proxy.js`).

**Tiers**, set by the license on the signed-in account, kept 14 days without a check: Unlicensed (the Sidecar), Registered (the Client), Personal (the Desktop, and the Server on this machine), Professional (the Server on the network). Sign-in is through Clerk, one instance, ours.

## Where things live

- **Stack:** Node 22 or later, Express, AngularJS, Bootstrap, CodeMirror 6 (the default editor) and Monaco (the other choice), marked. Electron and electron-builder for the applications. No TypeScript, few dependencies.
- **`src/`, the server.** The modules that matter most:
  - `Operations.js`: every operation defined once and performed by one function (78 of them). The REST API, the MCP tools and a run's tools are three faces of this one definition.
  - `Api.js` (the routes only), `Mcp.js` (the protocol, no library), `Rules.js` (the consensus rules, pure functions), `Store.js` (the files), `Tree.js`, `Anchors.js`, `Ids.js`.
  - `Interaction.js`: the parameters of interaction (the project's switches, a plan's Personality) and the sentence each tells an agent.
  - `Instructions.js`: the text served at `/instructions`; what each plugin returns for `Instructions_Requested` is added to it under the plugin's name.
  - Who is calling: `Participants.js`, `Users.js`, `Roles.js`, `Clerk.js`, `License.js`, `Gate.js`.
  - `model/`: the object model (plan The Model's Objects). `Model.js` is made once, answers a session that acts as one participant, and holds the one check of roles; `Thread.js` is the thread with its replies and its acts, and the eight operations of a thread are faces over it; `Plan.js` is the plan or document with its revisions and its acts, and eleven operations are faces over it; `Folder.js` is the folder, `Items.js` what a folder and a plan share in the tree (found, moved, copied, exported, archived, restored, trashed) and `Trash.js` the trash, and twelve operations are faces over them; `Project.js` is the project with its settings, its roles and its acts, and the session answers the projects, and ten operations are faces over them; `Run.js` is the run and the tasks, handed the runner and the records of runs, and eight operations are faces over it; `Plugin.js` is the plugin, a plugin's question and a kept answer, handed what runs the plugins, and eight operations are faces over it; `User.js` is the accounts and their tokens, `Llm.js` the LLM connections and `Settings.js` the settings, the look, the instructions and what a participant is told of itself, and the last 21 operations are faces over them; the page's stream is a listener of the model's events; `Collection.js` and `Refusal.js` are what every object uses. The model's own rules are in `model/` too (plan The Model as a Package, Step 1), thirteen files that the lines here name without their folder: `Rules.js`, `Tree.js`, `Anchors.js`, `Ids.js`, `Interaction.js`, `Instructions.js`, `Participants.js`, `Roles.js`, `Tasks.js`, `Llms.js`, `Report.js`, `ProjectPort.js` and `View.js`. `test/ModelBoundary.test.js` holds that no file of the folder requires one of Consensus outside it or reads one by its place (Step 2): what is outside is handed to the model when it is made. `model/index.js` is the way in, the one file of the model that `Operations.js` requires. `Guide.js`, outside the model, reads the guide and the report's stylesheet, hands the model their text, and serves `/instructions`. `model/readme.md` is the folder's own page, with a program of 21 lines that is Consensus with no server and no window; `test/ModelAlone.test.js` runs that very program. The names of the model's 81 events are its own list (`model/Events.js`, `NAMES`), and an operation names the ones it raises out of it.
  - `model/Events.js`: the model's events. A change is asked about before it and told after it through this one component; every operation that changes something raises its events and names them in its definition; those of what belongs to no project are heard by the machine's plugins alone.
  - Plugins: `Plugins.js` (loads, builds and runs a plugin's BasicScript scripts; it listens to the model's events and answers each with the procedure of its name), `PluginGate.js` (asks the person before a script reaches outside), `PluginDebug.js` (in a Sidecar, offers one plugin to the engine's Studio to be debugged), `PluginWorld.js` (what a script is handed, described once for the engine and the Studio). The engine is `@mchiver/basic-script` 0.1.4, from npm; About shows its version.
  - LLM runs on a Server: `Tasks.js`, `Llms.js`, `Runner.js`, `Runs.js`, `Package.js`, `Tools.js`, and `Loop.js` with its adapters `Anthropic.js`, `OpenAI.js`, `Ollama.js`.
  - The rest: `Report.js`, `ProjectPort.js` (export and import), `View.js` (the look), `Git.js`, `Sidecar.js` (the one-project address), `Host.js`, `Probe.js`, `Atomic.js`, `Events.js`, `Files.js`, `Start.js`, `Server.js`.
- **`electron/`:** what the four applications share (`App.js`, `Windows.js`, `Page.js`, `Proxy.js`, `Settings.js`, `Servers.js`, `CurrentUser.js`).
- **`public/`:** the one page. `index.html`, `js/` (services and factories), `components/<name>/` (one folder per AngularJS component: `.js`, `.html`, `.css`), `css/consensus.css`.
- **`bin/`:** `consensus.js` (headless), `consensus-server.js`, `mcp.js` (the stdio relay), `docs.js`, `smoke.js`, `shell-menu.js`.
- **`build/`:** one electron-builder config per application. `npm run dist` builds four NSIS installers into `~dist/<desktop|server|sidecar|client>/`.
- **`docs/`:** the public site. `index.html` (the landing page), `pricing.html`, `guide/*.md` with the rendered `.html` beside each (15 pages, in `guide/pages.json`'s order), `images/` (60 pictures, made by the script, never by hand), `demo/recipe-box.json` (the demo project the pictures show).
- **`.guides/`:** `build-with-consensus.md` and `build-with-sidecar.md` (what an agent is served at `/instructions`), `plugin-author.md` (every event a plugin can answer, with what it is handed), `run-the-smoke.md`. **`.definitions/`:** `sidecar-mode.md`.
- **`test/`:** 62 files, 454 tests, `node --test`.
- **Deployment:** `Dockerfile`, `compose.yaml` (the Server, headless, port 3500). No server is deployed anywhere today.

## Data

- **A project** is a folder with a `.consensus` in it:
  - `project.json`: Id, Name, the tree, Archive, States, Include, Exclude, Commands, View (the look), Interaction (the three switches).
  - `content/<id>/`: `content.json`, `content.md`, `threads.json`, `revisions/`. A plan's Personality is in its `content.json`.
  - `archive/<id>/`, `trash/<id>/`.
  - `sidecar.json`: the Sidecar's own settings (the person's name, theme, size, what the window remembers). In git by the owner's choice.
  - `~sidecar.json`: the address of the server on this folder while it runs. Out of git by its tilde.
- **The config folder** is `<user>/.consensus` unless `--config` names another:
  - `consensus.json`: the Server's settings (Name, Port, Scope, States, Owner, Clerk, Tasks, Llms, View) and its registry of projects. Each entry holds Path, Mounted, Llm, Tasks and Roles, so nothing of one machine's Server is in a project's own files.
  - `Users.json` (the Server's accounts, tokens as hashes), `runs/<id>.json` (the run records), `~host.json` (the Server's address while it runs).
  - `user.json`: the person signed in on this machine.
  - `desktop.json`, `client.json`, `server.json`: each application's own settings.
- **Ids:** `<kind>-xxx-xxx-xxx`, base36, unique across servers, so a project travels with its ids.
- **Kinds:** a plan has revisions, threads and a state; a document has revisions only. Documents live in a project's Context folder and nowhere else.

## The rules

- **A thread** is contested, then resolved, then applied.
  - Resolved by the one who started it or an Owner of the project.
  - Applied by anyone with write access, as a new revision of the text.
  - A reply to a resolved thread reopens it. An Owner may delete any thread.
- **Who a thread waits on:** contested, its parties minus the last to reply; resolved, the LLM speakers who apply it, never a person; applied, nobody.
- **A plan's states** (Draft, Plan, Working, Finished, from the settings) are set by an Owner and never depend on its threads.
- **Who is calling.** In the Sidecar a request with no token is the user, and an agent names itself with the header `X-Consensus-Service`. A Server refuses a request with no token: a Clerk session or a token minted for a person is its account. What an LLM posts carries the byline "<service> by <person>".
- **Roles on a Server**, per project: Owners, Members, Service, Watchers. The Administrator is the first Personal or Professional sign-in; Managers are a flag on an account.
- **LLM runs on a Server** are tasks (Answer, Enhance, Work, Explain, Session, and any the Administrator adds). Each is one tool loop inside the Server: no token reaches a model or a prompt. One run per plan and per connection at a time, the rest queued.
- **The parameters of interaction** (`src/model/Interaction.js`):
  - A project has three switches, all on by default: Departure threads, Structure report, Change log.
  - A plan has a Personality: Discretion (Assistant, Partner, Autonomous) and Pushback (None, Disagreement, Disagreement and haste, Debate). Partner and Disagreement and haste are the defaults.
  - An agent may object to a resolved thread, which reopens it, marked; Resolve then waits for an answer in words.
  - No preference, beside Resolve, resolves a thread and marks that the one resolving had no preference.

## How the work is done

- **Conventions** are in `CLAUDE.md`: tabs, braces on new lines, spaces inside brackets, no arrow functions, async/await; UPPER_CASE constants, lower_case locals, PascalCase parameters and exports, never camelCase but for AngularJS registration names. Files and folders that start with `~` stay out of git.
- **The build loop.** A plan with every thread applied is built on an Owner's word. The agent sets it Working, builds only what it says, tests, and posts a build log as a contested whole-document thread, naming its model. Resolving the log accepts the build; a reply sends it back. Then: apply, commit (titled after the plan), set Finished, update this Readme.
- **With the switches on:** each departure of a build from its plan is a thread on its passage; the build log has a Structure part (facts for the owner, not acted on); every change gets an entry in the document Changes, in the Context folder.
- **Git is the owner's.** Nothing commits, pushes, branches or publishes on its own. The agent commits and pushes by hand, on the owner's word each time. Commits carry no attribution trailers.
- **Servers are the owner's to start.**
- **The agent works through the API, never the files** of `.consensus`.
- **Tests.** `node --test`. The ones that need no browser are run one file at a time (`--test-concurrency=1`): 261. `Ui`, `InteractionUi` and `Docs` drive an installed Chrome or Edge (`Docs` also Electron). `ClerkSmoke` runs only with the Clerk keys set. `npm run smoke` is the end-to-end look by hand and is never run by the tests.
- **The site.** `node bin/docs.js build | screenshots | publish`. Publish syncs `docs/` to the S3 bucket `consensus-ai.mchiver.com`, served over HTTPS through CloudFront, with the AWS profile `code1` (this machine has no default profile). On the owner's word each time. Last published 2026-12-04.
- **Releases.** `npm run dist`, then a GitHub release with the four installers. The latest is v0.5.2 (2026-12-04): https://github.com/mchiver/consensus-ai/releases/tag/v0.5.2
- **`docs/guide/features.md`** is kept current with every feature.

## Where the plans are

- **Finished:** every built plan, with its threads and build log. The last is The Model's Events (2026-12-31).
- **Drafts:** Consensus Object Model, in the state Plan: the object model as the core of Consensus, in the way of the Office applications, with three Subplans for its steps (events, objects, package). The first, The Model's Events, is Finished. The second, The Model's Objects, is Finished: all seven of its steps (the Thread, the Plan, the Folder and the tree, the Project, the Run and the Task, the Plugin, the Server's own) are built, and every one of the 78 operations is a face over the model. The third, The Model as a Package, is Working with all three of its steps built: the model's own rules moved into its folder; what is outside handed in, and the way in; a program that is Consensus by itself, and the folder's Readme. The Model's Ports (a store beside the files, the runner, the working copy) is a Draft by itself, no longer a Subplan: set aside by the owner, to revisit some day. Basic-Script Integration, a survey of where BasicScript can do more in Consensus, waits on the object model; nothing of it is built.
- **Open:** UI Tweaks XI, empty so far.
- **Deprecated:** plans kept as the record and not to be built as written, among them Teams (with User Management, LLM Tasks and Promotion and Monetization beneath it), The Server, Installer, Agent Feedback 2026-12-02 and Consensus Philosophy. Much of what they settled was built under later plans.
- **Archive:** Monetization.
- **Context:** this Readme, and Changes: the record of every change, newest first. A change is recorded there, never here.

## Open work

Later plans, on the owner's word:

- **Signing the installers.** Decided in the Installer plan: Certum Code Signing in the Cloud through SSLmentor. Until then Windows SmartScreen warns once.
- **Auto update** over GitHub Releases. The four builds each write a `latest.yml` under the same name, which has to be settled first; the 0.5.2 release carries none. Then Mac and Linux.
- **`sidecar.json` for every edition.** The owner sees it as a settings file for all four applications, not the Sidecar alone: what it holds, what it is called and who reads it.
- **No preference and objections for any participant,** a person included. The rules are not settled.
- **Participant and environment contexts,** as a plugin: a folder outside the project and outside source control, shared between projects.
- **A git workflow** (branches, worktrees) for builds.
- **Monetization** (the paid line, managed runs, a hosted tier) and the launch steps of Promotion and Monetization.
- **The site:** search in the guide, a published npm package or Docker image.

For the owner's judgement, from the last Structure report:

- `src/Operations.js` is at 2,102 lines, down from 4,848: every object has moved into `src/model/`.
- A project's two Settings sections save in two ways: the look with Save, the switches as they are changed.
- The opening of the This project section is written twice, on the server and in the page.
- `readme.md` and the landing page do not yet say the idea in six lines; the wording is the owner's.

Known faults and things not checked:

- **The 0.5.2 installers** were not installed or run before the release. The release notes say the 0.5.1 installer was the Desktop under another name, which was inferred and not tested.
- **The smoke** has not been run since before Parameters of Interaction. Its Sidecar part still expects no `~sidecar.json` (`bin/smoke.js`), which the Sidecar now writes, so that check should fail.
- **A flaky test:** "a taken port steps up to the next one in the range" (`test/Sidecar.test.js`) fails now and then in a full run and never alone. Cause not found.
- **The API connections** (Claude, ChatGPT, Gemini, Grok, OpenAI-compatible) are untried against a real service.
- **Clerk:** whether the production instance is set up is not recorded here. The development test account's plan value was once the old "User", to be changed by hand to "personal"; not checked since.
- **Stale comments:** `bin/docs.js` (publish "with the default profile"), `src/model/Ids.js` (a Default project with the id `default`), and a "trusted-network" line in `.guides/build-with-consensus.md`.
- **Plan states:** the step subplans of UI Components, Markdown Editor and Rearchitecturation were built and left in the state Plan.
- **`~dist`** still holds old installers and three half-made folders (`client-check`, `sidecar-check`, `win-unpacked.tmp`) from a failed build on 2026-10-28.

## Glossary

- **Plan:** a text with revisions, threads and a state. **Subplan:** a plan under a plan. **Document:** a text with revisions only.
- **Thread:** a comment on a passage (anchored) or on the whole document. **Apply:** putting a resolved thread's outcome into the text, as a new revision.
- **Context folder:** a project's first folder, documents only. **Readme:** this document.
- **Sidecar mode:** an agent session open beside an open Consensus, prompted with "check consensus" or "your turn". Defined in `.definitions/sidecar-mode.md`.
- **Personality:** a plan's two settings for how an agent behaves on it, Discretion and Pushback.
- **Objection:** an agent's marked reply that reopens a resolved thread. **No preference:** a resolve marked as made with no preference.
- **Departure:** a place where a build differs from its plan, raised as a thread on the passage.
- **Edition:** one of the four applications.

## History

Until 2026-12-04 this Readme was a running log of every plan and step, about 118,000 characters. That form ends at revision 125, which is kept among this document's revisions and in git. It was rewritten on the owner's word to say only what is true today.
