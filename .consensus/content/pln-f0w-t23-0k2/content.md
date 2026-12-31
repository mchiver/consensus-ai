# The Model's Objects

## Purpose

Step 3 of Consensus Object Model: the insides of the operations move into objects, one object at a time. When it is done, an operation is a face of a few lines that finds the object and calls the member, and what Consensus does is read in `src/model/`.

## Where this stands today

`src/Operations.js` is 4,100 lines: 78 operations, each with its checks, its rule, its write and its answer in one function. The rules of who may are in `src/Roles.js` and `src/Rules.js`. The Model's Events has put the events into each changing operation.

## What is built

**A session.** Every member is called as someone. `Model.As( Person, Service )` answers a session, and the objects reached through it act as that person: the rule of who may is checked in the member, not in the face.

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

**An operation becomes a face.** It keeps its Name, its route, its Description and its Parameters, and its body finds the object and calls the member. What it answers does not change by a letter.

## The steps

One object a step, in the order of the table, Thread first: it is the most used, and its rules are the ones most worth having in one place. Each step:

1. The object and its members, with their own tests, written beside the operations.
2. The operations of that object turned into faces over it.
3. The tests Consensus has, run whole, unchanged.

The page's stream becomes a listener of the model's events in the step of the object it tells of.

## How it is tested

- **Every member by itself,** over a store, with no server: what it does, what it answers, what it leaves kept.
- **Every refusal from both sides:** the person who may, and each kind of person who may not, with the sentence.
- **Two at once:** writes that arrive together on one plan come out in order and whole.
- **The faces held still:** the tests that reach Consensus through its API pass unchanged at every step. That they need no change is the proof that nothing but the inside moved.

## What this plan leaves out

- The store's port. The objects use the store as it is; drawing the port is The Model's Ports.
- The script's way of writing, where setting a property acts. That layer is the BASIC host's, in Basic-Script Integration.

## Decided by the agent

- The order is Thread, Plan, Folder and the tree, Project, Run and Task, Plugin, the Server's own.
- No operation is renamed, added or removed in this plan, and no answer changes.
- An object is written beside the operation it replaces and the operation is switched over in the same step: there is never a second way to do one thing for longer than a step.
