# The Model's Ports

## Purpose

Step 4 of Consensus Object Model: what the model asks of others is drawn as ports. The store first, so that a project can be kept in something other than files; then the runner of LLM runs, the working copy and the clock.

## Where this stands today

The Model's Objects is built. What Consensus does is read in `src/model/`, and every one of the 78 operations is a face over it.

- **The store is one object for everything.** `src/Store.js` (1,336 lines) answers 35 calls, and the model uses 29 of them. It holds the Server's settings, the list of projects and every project's plans at once, and it is shaped like folders: a project is made at a path, a project is read with its `Path`, and it has calls about roots, folders it could not find and the path of the settings file.
- **Four things are kept by their own code, beside the store:** the accounts and their tokens (`src/Users.js`), the records of runs (`src/Runs.js`), the answers given to plugins (`src/PluginGate.js`), and the plugins' scripts (`src/Plugins.js`). The look is not one of them: it is part of the settings on a Server and of the project's record in a Sidecar, and goes through the store already.
- **An apply saves the text and the threads in two calls.** So does a save of the text.
- **The store makes ids and times.** A new plan's id, a revision's id and every `Updated` are made inside `Store.js`.
- **The model is handed the rest whole:** the runs with their queue and their records (`src/Runs.js`), the runner, git, the plugins, what asks on a plugin's behalf, what debugs one, the registry of accounts, and what asks a connection's service. It uses each as it is.
- **A run's queue and its records are the runner's today.** `src/Runs.js` decides which run waits behind which, keeps each record, and carries the run out with `src/Loop.js`, the adapters and `src/Tools.js`.
- **A project's folder is read as `Project.Path`** wherever something needs files: a run's tools, the pull and the commit, the walk of included files, a plugin's debugging.

## What is built

### The store's port

What the model asks of whatever keeps things, written down call by call. It is in two halves, since a Server has one store for its own things and a store for each project.

**The Server's store.** One for a Server.

| Group | Call | What it is handed and answers |
|---|---|---|
| Settings | `ReadSettings()` | the settings, or nothing when none are kept |
| | `WriteSettings( Settings )` | kept whole |
| Projects | `ListProjects()` | one entry for each project, in their order: its Id, which store keeps it and where, whether it is shown, and the Server's own about it (roles, connection, tasks) |
| | `WriteProjectEntry( Entry )` | a new entry, or one changed |
| | `DeleteProjectEntry( Id )` | the entry gone; the project's store is told separately |
| | `MoveProject( Id, Before )` | its place in the order |
| Accounts | `ListUsers()` | every account, each with its tokens as hashes |
| | `WriteUser( Record )` | a new account, or one changed |
| | `DeleteUser( Id )` | |
| Runs | `ListRuns()` | every record, newest first, without what the run was given and answered |
| | `ReadRun( Id )` | one record whole |
| | `WriteRun( Record )` | a new record, or one changed |
| | `DeleteRun( Id )` | |
| Answers to plugins | `ListAnswers()` | the answers people gave and kept |
| | `WriteAnswers( Answers )` | kept whole |
| The Server's plugins | `ListPlugins()`, `ReadPlugin( Name )` | as a project's, below |

**A project's store.** One for each project; it holds that project and nothing else.

| Group | Call | What it is handed and answers |
|---|---|---|
| Project | `ReadProject()` | the project's record: its name, its tree, its states, its settings, its version |
| | `WriteProject( Record )` | kept whole |
| | `Delete()` | everything of the project gone |
| Plans and documents | `ListPlans()` | every record, without text |
| | `ReadPlan( Id )` | the record, the text and the threads |
| | `Write( Id, Changes )` | one act's writes together: any of the record's fields, a new revision with its text, the threads |
| | `WritePlan( Whole )` | a plan with its text, threads and every revision, as an import or a move brings it |
| | `RemovePlan( Id )` | the plan gone from this store, after a move to another |
| | `ArchivePlan( Id )`, `RestorePlan( Id )` | |
| Revisions | `ListRevisions( Id )` | each revision's record |
| | `ReadRevision( Id, Number )` | one, with its text |
| Trash | `TrashPlan( Id )`, `ListTrash()`, `EmptyTrash()` | |
| Plugins | `ListPlugins()` | each plugin's name and when its scripts last changed |
| | `ReadPlugin( Name )` | its plugin.json and the text of each script |
| Working copy | `WorkingCopy()` | the folder the project lives in, or nothing |

**What every store promises.**

- A write happens whole or not at all.
- A revision, once written, never changes.
- Writes to one plan are done one after another, never interleaved.
- It makes no id and reads no clock: the record it is handed is the record it keeps.

**What changes to make it so.**

- **A project is known by its id.** No call takes or answers a path. Where a store keeps things is told to it when it is opened.
- **The writes of one act go together.** `Write` replaces `UpdatePlan`, `WriteText` and `WriteThreads`. The files stage every file of the act beside its place and then put each in place, so a write that fails leaves the plan as it was.
- **Copying is the model's.** A copy is a plan read whole and written whole under a new id; `CopyPlan` and `MovePlan` are no call of the port. A move between two projects of the same files is still a folder moved, inside that store.
- **Ids and times come from the model,** which is handed what makes them.

### Three stores

- **The files,** as today, behind the port: `.consensus` in the project's folder and the Server's folder of settings, unchanged on the disk, so a project still travels with its repository and goes into every commit.
- **Memory:** nothing kept. It makes the model's tests fast and proves the port needs no disk.
- **The registry of stores:** what the model is handed. It holds the Server's store and the kinds of project store there are, opens the store of each project the Server's store lists, and finds the project a plan is in. A project's entry says which kind keeps it; an entry that does not say is in the files.

A database store is not built here. The battery of tests below is what one has to pass.

**A new project** is made with a name and, when the Server has more than one kind of store, the kind. A folder for it is the files' own to be told: `Path`, as today, which the files read and no other store does.

### The runner's port

The model knows that a run was asked for, by whom, on which plan, with which task and package, where it stands in the queue, and how it ended. Carrying it out is outside.

- **Into the model:** the queue (one run at a time for a connection and for a plan), the records, and the package a run is given. They are in `src/Runs.js` today.
- **The port:** the model hands over one run that is ready: the connection, the package, the tools it may call and the limits. The runner answers how it ended, with what was said. A run that is on can be stopped. The runner also says which kinds of service it speaks and checks a connection.
- **The tools** a run calls are performed by the model, as a face of it: the runner is handed their descriptions and one function to call.
- **The harness:** today's runner, moved behind the port whole: the loop over the tool calls and the adapters for the services. It is a folder of its own, `src/harness/`, that requires nothing of Consensus, so it could serve something else.

### The working copy's port

The folder a run works in: its files (walked, read and written inside what the project includes) and its pull, commit and push. Today that is `src/Files.js` and `src/Git.js` over `Project.Path`.

- The model asks the project's store for the working copy. The files answer the project's folder; memory answers none.
- The settings that belong to a working copy (Include, Exclude, Commands, GitSync, AutoCommit) are there only when the project has one.
- A task that writes files is refused for a project with none, and so is a plugin's debugging, which opens the plugin's folder.

### The clock and the ids

Handed to the model when it is made: what time it is, and a new id of a kind. A test hands its own and gets the same ids and times every run.

## The steps

Each step is built, posted and accepted by itself, as the steps of The Model's Objects were.

1. **The port written in the code, and the files behind it.** The two halves as the tables give them, the file store answering them with no change on the disk, and the registry of stores with the files as its one kind. The model calls the port and nothing else of the store. A project is known by its id.
2. **The memory store, and the battery** run against both.
3. **Accounts, runs, answers and plugins' scripts** brought through the port.
4. **The writes of one act handed over together.**
5. **A store for each project:** a Server with the files and memory at once, a project made in either, and a plan moved between them.
6. **The runner's port:** the queue and the records into the model, the harness in a folder of its own.
7. **The working copy's port; the clock and the ids.**

## How it is tested

- **One battery for every store,** written against the port and run against each: everything the port promises, among them that a write is whole or not at all and that a revision never changes.
- **The model over memory:** the model's own tests run with no disk.
- **A runner that is no runner:** the model's tests of runs use one that answers at once, so no test calls a service.
- **The harness by itself:** its tests require nothing outside its folder, and one test fails if a file in it does.
- **A fixed clock:** a test of the model that hands its own clock and ids reads the same records twice.
- **Nothing else moved:** the tests that reach Consensus through its API pass unchanged, over the files.

## What this plan leaves out

- A database store. It comes after the port, as a plan of its own.
- Moving a project between stores by anything but export and import. A plan is moved; a project is not.
- What else the model requires from outside its folder (the rules of threads, the tree, the roles, the tasks, the instructions). Making the model a folder that needs nothing above it is The Model as a Package.
- The licence, the sign-in and the Sidecar's own file. They are the application's and are kept by it.

## Decided by the agent

- The files on the disk do not change in this plan: a `.consensus` folder and a Server's folder written before it are read after it, and the other way round.
- The memory store is shipped with the model, for tests and for trying things.
- The store comes before the runner, since the owner's examples, a database and a phone, lean on it most.
- This stays one plan of seven steps, as Consensus Object Model names it one step.
- The look has no calls of its own: it is part of the settings on a Server and of the project's record in a Sidecar, as it is kept today.
- What the Server keeps about a project (its roles, its connection, its tasks, whether it is shown) stays with the Server's store, on the project's entry.
- A plan is found by its id alone, as today: the registry knows which project each plan is in.
- The order of writes to one plan stays the store's promise, as Consensus Object Model says; the files and memory share the one small queue.
- A store that may only be read (a Sidecar opening a Server's settings) says so, and refuses a write as today.
- No operation is renamed, added or removed, and no answer changes for a project kept in the files.
- The names of the calls are the ones in the tables; a name that has to differ in the build is a departure.
- A plugin kept in a store with no folder runs, and cannot be opened in the Studio.
