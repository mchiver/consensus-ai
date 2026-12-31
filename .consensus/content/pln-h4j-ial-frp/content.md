# The Model's Ports

## Purpose

Step 4 of Consensus Object Model: what the model asks of others is drawn as ports. The store first, so that a project can be kept in something other than files; then the runner of LLM runs, the working copy and the clock.

## Where this stands today

- `src/Store.js` answers some thirty-five calls for projects, plans, revisions, the trash and the settings. It is shaped like folders: a project is made at a path, and it has calls about roots, folders it could not find and the path of the settings file.
- Accounts and tokens, the records of runs, the answers given to plugins and the look are each kept in files by their own code.
- An apply saves the text and the threads in two calls.
- Runs are carried out by `src/Runner.js` and `src/Runs.js` with the adapters for three services; a run's files and git are `src/Files.js` and `src/Git.js`. The model's objects call them directly.

## What is built

**The store's port, written down call by call:** what each is handed and answers, in groups: projects, plans and documents, revisions, threads, the trash, accounts, runs, answers to plugins, settings and the look.

- A project is known by its id. Where a store keeps it is told to the store when it is opened.
- The writes of one act are handed over together and kept together.
- Ids and times come from the model.

**Three stores.**

- **The files,** as today, behind the port: `.consensus` in the project's folder, unchanged on the disk, so a project still travels with its repository and goes into every commit.
- **Memory:** nothing kept. It makes the model's tests fast and proves the port needs no disk.
- **The registry of stores:** a Server has several, and each project is kept in one. A project's record says which.

A database store is not built here. The battery of tests below is what one has to pass.

**The runner's port.** The model hands over a run: who asked, the plan, the task, the package. The runner carries it out and tells how it ended. Today's runner is the first one, moved behind the port whole: a small harness that is distinct from Consensus proper.

**The working copy's port.** The folder a run works in, and its pull, commit and push. A project with no working copy has none of the settings that belong to one, and a task that writes files is refused there.

**The clock and the ids,** handed to the model when it is opened.

## The steps

1. The store's port written down, and the file store put behind it with no change on the disk.
2. The memory store, and the battery run against both.
3. Accounts, runs, answers and the look brought through the port.
4. The writes of one act handed over together.
5. A project known by its id; the registry of stores.
6. The runner's port.
7. The working copy's port; the clock and the ids.

## How it is tested

- **One battery for every store,** written against the port and run against each: everything the port promises, among them that a write is whole or not at all and that a revision never changes.
- **The model over memory:** the model's own tests run with no disk.
- **A runner that is no runner:** the model's tests of runs use one that answers at once, so no test calls a service.
- **Nothing else moved:** the tests that reach Consensus through its API pass unchanged, over the files.

## What this plan leaves out

- A database store. It comes after the port, as a plan of its own.
- Moving a project between stores by anything but export and import.

## Decided by the agent

- The files on the disk do not change in this plan: a `.consensus` folder written before it is read after it, and the other way round.
- The memory store is shipped with the model, for tests and for trying things.
- The store comes before the runner, since the owner's examples, a database and a phone, lean on it most.
