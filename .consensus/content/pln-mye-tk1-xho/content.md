# The Model's Events

## Purpose

Step 2 of Consensus Object Model: every change in Consensus raises the model's events, before it and after it, through one component. Plugins hear all of them. It is the smallest of the steps and the first piece of the model to exist as code.

## Where this stands today

- Every face of Consensus, the API, MCP and a run's tools, calls one function, `Perform( Name, Participant, Arguments )` in `src/Operations.js`.
- Three moments exist. Each is written into the operation it belongs to, which calls the plugins by name: before a state change and before a resolve, where a plugin may refuse, and after those two and when a thread comes to wait on a person.
- What a plugin is handed is made in `Operations.js`: a plan and a thread as plain values to read.
- The page is told of changes on its own path, the stream in `src/Events.js`, called from fifteen places.

## What is built

**One component, the model's events.** The first file of a new folder, `src/model/`, which is where the model grows from here on. It knows nothing of plugins. A listener is added for one event by its name, or under the name `*` for every event; it is handed what the event is about, and the event's name:

- `Before( Name, Listener )`: a listener that may refuse, by the sentence it returns.
- `On( Name, Listener )`: a listener told after.
- `Requested( Name, Listener )`: a listener whose text is added to something being made.
- `Ask( Name, Handed )`: runs the before listeners in their order and answers the first refusal, or nothing.
- `Tell( Name, Handed )`: runs the after listeners, and does not wait for them. The events are told one after another, in the order they were raised: the listeners of one have all run before the next is told. `Settled()` says when all that were told have run; the tests wait on it.
- `Gather( Name, Handed )`: runs the requested listeners and answers what each returned.
- A listener that fails is told of and never breaks the act. A before listener that fails refuses, as a plugin's fault does today.

**Every changing operation raises its events,** from inside itself: after it has checked the request and before it writes, and again once it has written. A run is one exception: it starts and ends in its own time, so `Run_Started` and `Run_Ended` are told from what the runs say, and a run that waited and was stopped ends without having started. An account and a token are the other: the checks of a login, an email and a token's name are made as they are written, so their before is asked ahead of those checks. The names and what is handed are the tables of Consensus Object Model, The events and What each event is handed. An operation that only reads raises no before and no after; it may raise a requested event, as `instructions` does. A change that changes nothing raises nothing either: the title a plan has, the state it is in, the name a folder has, the settings a project has, a trash with nothing in it. An act on a plan or a folder that takes what it holds with it raises the events of the item named, and none for what it holds.

**Each operation says which events it raises,** as a field of its definition beside its Name and its Parameters. So the list of events is read from the definition, as the API page and the MCP tools are.

**The plugins become a listener.** `src/Plugins.js` listens to the model's events and calls a plugin's procedure of that name. A project's plugins hear the events of their project; the machine's plugins hear those and the events of what belongs to no project. A refusal answers as today, with the plugin's sentence. A plugin that cannot be loaded refuses a state change and a resolve, as today, and nothing else. A change of a project's list of plugins is not asked about, though it is told of: no script keeps itself, or another, switched on.

**What is handed** is what the tables say, to read and never to change: the plan and the thread as plugins have them today, the plan with its Kind, Discretion and Pushback added. A Place is its Kind (folder, plan or project), Id and Name; a Reply its Id, By, At, Text and Objection; a NewPersonality its Discretion and Pushback. A Folder is its Id, Name, the count of its Items and its Project; a Run its Id, Status, Task, Llm, PlanId, PlanTitle, By, Started, Ended, Error and Project. Changes is text, the names of the settings that change. A run on the project hands `Run_BeforeStart` a plan with no Id. Members that act are not part of this step. An event of what belongs to no project is handed by the same rule; the plugin author's guide lists each. A User is its Id, Login, Display, Type and Manager; an Llm its Id, Name, Kind, Model and Url. A token's value, a connection's Key and an account's email are handed to no plugin.

**`Instructions_Requested`.** When the LLM Instructions are made, the text each plugin returns is added under a heading that names the plugin, after This project and before the guide. In a Sidecar they are made for its one project, and the project's plugins and the machine's answer. On a Server they are of no project: the machine's plugins alone answer, handed a project with no Id. What a run is given in place of the instructions, and the page a Client or a Desktop serves at its own address, get none of it.

## The steps

1. **The component, and the three moments moved onto it.** Nothing changes for a plugin or a person: the plugin tests there are pass as they are.
2. **The events of a thread and of a plan:** opened, replied, applied, moved, deleted; made, renamed, text changed, personality changed, archived, restored, trashed, moved, copied.
3. **The events of a folder, a run, a project and the trash.** The trash is emptied for every project at once: its events are raised once for each project that has something in its trash, and one refusal leaves every trash as it was.
4. **The events of what belongs to no project,** heard by the machine's plugins: projects made, deleted, imported, shown and ordered; accounts, tokens, LLM connections, settings (the look among them on a Server; in a Sidecar the look is the project's, and raises the project's events); the answers given to plugins, which are kept on the machine and told to its plugins alone.
5. **`Instructions_Requested`.**
6. **The guides:** the plugin author's guide lists every event with what it is handed; the user's guide and the features page say what a plugin can now hear.

## How it is tested

- **The component by itself:** order of listeners, the first refusal wins, an after is not waited for, a failing listener is told of and breaks nothing.
- **Every row of the tables:** the event is raised, with what the table says it is handed; a before that refuses leaves the store as it was; an after sees the change.
- **Nothing forgotten:** a test walks the definition and fails when an operation that changes something names no event.
- **Through a plugin:** a BASIC plugin with a procedure for each event hears it, and its refusal reaches the person as a sentence.
- **Nothing else moved:** the tests Consensus has, which reach it through the API, pass unchanged.

## What this plan leaves out

- Scripts that act. A procedure still only reads and refuses. Acting is the plan Basic-Script Integration.
- Objects with members. The operations keep their insides; that is the next step, The Model's Objects.
- The page's stream. It stays on its own path for now and becomes a listener of the model's events when the objects are moved.

## Decided by the agent

- An operation raises its events from inside itself, at the point where the request is checked and the write is next, and not from a wrapper around `Perform`. A wrapper would ask a plugin about an act that is then refused for another reason, and would hand it less than the table says, since what was there before is only known inside. The test that walks the definition is what makes it one gate.
- A before holds the operation until it returns, under the limits a procedure has today. An after is not waited for.
- The folder `src/model/` begins with this step.
- The five procedures plugins have today keep their names and what they are handed.
