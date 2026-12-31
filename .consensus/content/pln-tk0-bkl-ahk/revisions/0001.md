# The Model as a Package

## Purpose

Step 5 of Consensus Object Model: the model is a folder of its own that needs nothing above it, and a program can load it and be Consensus with no server and no window. Everything else Consensus has becomes a program over it.

## What is built

**The boundary.** `src/model/` asks for nothing outside itself but its ports. A test reads its files and fails when one reaches upward: no server, no route, no page, no BASIC.

**The way in.** One call opens the model with its stores, its runner and its clock, and answers the application object. A session is taken as a person. The names are settled here; Consensus Object Model shows them unsettled.

**The programs over it.** Each is rewritten as a user of the way in, and loses whatever it knew of the inside:

- the API, a face for each member;
- the MCP server;
- the tools of a run;
- the host of the BASIC plugins;
- the Sidecar and the Server, which open the model and put faces on it.

**A server with no window,** as an example a person can run: the model and the API, some twenty lines.

**The package.** The folder with its own package.json, its own tests and its own Readme, which Consensus takes as a dependency of itself. Whether and when it is published is the owner's.

**The description.** One page made from the model: every object, member and event, from which the API page, the MCP tools and the plugin author's guide take what they say.

## The steps

1. The boundary's test, and whatever still reaches upward moved out.
2. The way in, and the Server and the Sidecar opened through it.
3. The API, MCP and a run's tools as users of the way in.
4. The BASIC host as a user of the way in.
5. The example of a server with no window.
6. The package, and the description made from the model.

## How it is tested

- **The boundary,** by the test that reads the folder.
- **The model alone:** its whole battery runs from inside the package, with nothing of Consensus around it.
- **The example:** started by a test and asked a question through its API.
- **Nothing else moved:** the tests that reach Consensus through its API pass unchanged.

## What this plan leaves out

- A phone application, a second window, a database store. This step is what makes them possible, and each is a plan of its own.
- Publishing. The owner publishes.

## Decided by the agent

- The package stays in this repository, as a folder, until the owner decides otherwise.
- The package's name is settled in this plan and not before.
