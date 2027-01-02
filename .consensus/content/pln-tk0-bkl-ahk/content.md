# The Model as a Package

## Purpose

Step 4 of Consensus Object Model: the model is a folder of its own that needs nothing above it, and a program can load it and be Consensus with no server and no window.

## Where this stands today

The Model's Objects is built: what Consensus does is read in `src/model/`, and every one of the 78 operations is a face over it. The ports are set aside, so the model is handed the store, the runs and the rest as they are, and this plan does not change that.

- **The model reaches outside its folder for sixteen files of `src/`.**
  - Thirteen are rules of the model that were never moved in, some 5,000 lines: the rules of threads (`Rules.js`), the finding of a passage (`Anchors.js`), the tree (`Tree.js`), the roles (`Roles.js`), who is asking (`Participants.js`), the switches of interaction (`Interaction.js`), the report (`Report.js`), export and import (`ProjectPort.js`), the ids (`Ids.js`), the connections' records (`Llms.js`), the tasks (`Tasks.js`), the look (`View.js`) and the instructions (`Instructions.js`).
  - Three are things outside the model that it reads a list or a default from: the plugins' moments and names (`Plugins.js`), the kinds of question a plugin asks (`PluginGate.js`), and what asks a connection's service (`Llm.js`), used when the model is handed none.
- **It reads two versions itself,** Consensus's and the engine's, from their package.json.
- **One file makes a model:** `src/Operations.js`, which requires three files of the folder to do it. The API, the MCP server and a run's tools reach the model through the faces of `Operations.js` and know nothing of its inside.
- **Two checks are left over from before the objects:** the API's check of a route's role and the one the MCP server is handed. Every operation checks in the model now, and neither is reached for one. The header of `Operations.js` still describes the file as it was.

## What is built

**The boundary.** No file of `src/model/` requires a file of Consensus outside the folder. A test reads the folder and fails when one does.

- The model's own rules move in. The thirteen files go into `src/model/` under the names they have, and what else in `src/` uses one requires it from there.
- What is outside is handed in. The model asks the plugins it is handed for their moments, and the gate it is handed for its kinds of question. The rule of a plugin's name is the model's own, and what runs the plugins takes it from the model. It is always handed what asks a connection's service, and the two versions.
- Two of the thirteen read a file of Consensus by its place: the report its stylesheet, and the instructions the guide. The model is handed the text of both by a file outside it, `src/Guide.js`, which also holds the route that serves the instructions: that was in `Instructions.js`, and answering a request is not the model's.

**The way in.** One file, `src/model/index.js`, is what a program requires: it answers what makes a model, the refusal, the events, and each of the model's own rules by its name. `Operations.js` requires that one file.

**The leftovers go.** The check of a tool call, which is no longer reached, is removed from the API; the check of a route stays for the one route that is no operation, the MCP transport's own, and the header of `Operations.js` says what the file is today: the faces.

**A program of twenty lines,** as a test and as the example in the folder's Readme: it opens a store, makes a model, takes a session as a person, makes a plan, sets its state and hears the event, with no server and no window. It requires the way in and the store and nothing else of Consensus. For that the model knows its own events: their names are a list in `model/Events.js`, an operation names the ones it raises out of them, and a model raises no other.

**The folder's Readme:** what the model is, how it is made and what it is handed, in one page.

The folder gets no package.json of its own in this plan.

## The steps

Each step is built, posted and accepted by itself.

1. **The model's own rules moved in,** and the boundary's test, which still allows the three outside files.
2. **What is outside handed in;** the boundary's test allows nothing; the way in; the leftovers removed.
3. **The program of twenty lines** and the folder's Readme.

## How it is tested

- **The boundary,** by the test that reads the folder.
- **The model alone:** the program of twenty lines is run by a test.
- **Nothing else moved:** every test Consensus has passes unchanged, but for the paths of the files that moved and, in Step 2, five lines of three tests: where the guide is read, and the versions handed to the model; and, in Step 3, the model's tests no longer name the events to the model they make, and one assertion of `test/ModelPlugin.test.js` expects the model's own names.

## What this plan leaves out

- The ports. The store, the runner and the working copy are handed to the model as they are; The Model's Ports is set aside.
- The description of the model as data, and the test that holds every face to a member. They wait for the BASIC host, which is their first user, in Basic-Script Integration.
- The BASIC host as a user of the model. It is Basic-Script Integration.
- A server with no window. `bin/consensus.js` is one already.
- Publishing, and a phone application or a second window.

## Decided by the agent

- A file that moves keeps its name and its contents; only paths change: those that require it, and until Step 2 the three by which the report finds its stylesheet and the instructions the guides.
- The model's tests stay in `test/`, with the others.
- What makes a model keeps its name and its arguments but for three: `Guide` answers the guide's text where it was the guide's place, and `ReportStyle` and `Versions` are added.
- No operation is renamed, added or removed, and no answer changes.
- The model may require node's own modules and `marked`, which finding a passage and the report use today.
