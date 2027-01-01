# Plugins

A plugin adds a rule or a reaction to Consensus without a change to Consensus itself. It is a folder of small scripts that Consensus runs whenever something changes: a plan, a thread, a folder, a run, the project's settings, and on your own machine the projects, accounts, LLM connections and settings too. A script can **refuse** a change before it happens, with a sentence that says why, or be **told** of it afterwards. It can also add words of its own to the LLM Instructions.

A plugin's scripts are written in BASIC and run inside Consensus by the [BasicScript](https://github.com/mchiver/basic-script) engine. A script reads what it is handed and cannot change it. It can also read and write files, run programs and reach the internet, and before a project's plugin does any of that, you are asked.

## A plugin, whole

This plugin keeps a plan in Draft while any of its threads is still contested. It is one folder with two files.

`.consensus/plugins/house-rules/plugin.json` says what the plugin is:

```json
{
	"Name": "house-rules",
	"Description": "No plan leaves Draft with a contested thread.",
	"Version": "1.0.0"
}
```

`.consensus/plugins/house-rules/Rules.bas` is its script:

```vb
Option Explicit

Function Plan_BeforeStateChange(Plan, FromState, ToState, By)
    If FromState = "Draft" And Plan.Contested > 0 Then
        Plan_BeforeStateChange = Plan.Title & " has contested threads. Settle them first."
    End If
End Function
```

It runs once the project's `.consensus/project.json` names it:

```json
"Plugins": [ "house-rules" ]
```

From then on, setting such a plan to another state is refused, in the page and through the API alike, and the sentence is what the person or the agent is shown.

## Where a plugin is kept

The place says whose the plugin is.

| Place | Folder | Named in | Whose |
|---|---|---|---|
| The project | `<project>/.consensus/plugins/<name>/` | `Plugins` of `<project>/.consensus/project.json` | A rule of the project. It goes into source control and runs for everyone who works on the project. |
| The machine | `<config>/plugins/<name>/` | `Plugins` of `<config>/plugins.json` | Your own, or the Administrator's on a Server. It runs for every project opened there. |

`<config>` is the config folder, `.consensus` in your home folder unless another was named when Consensus was started. The machine's list is a file you write yourself:

```json
{
	"Plugins": [ "my-notes" ]
}
```

- **A plugin runs only when a list names it.** A folder that no list names does nothing.
- **The order of a list is the order the plugins run in.** The project's run first, then the machine's.
- **The same name in both places is two plugins,** and both run.
- **A name is one word:** letters, digits, dots, dashes and underscores.

Plugins run where the project's files are: in the Sidecar and on the Server. The Client runs none; the Server it is connected to does.

## The events

Everything that changes in Consensus raises an event before it happens and one after. A plugin has a procedure for each event it cares about, found by its name. This guide calls the event a moment where it speaks of one happening.

- **Refusing.** A procedure run before a change is a `Function`. The sentence it returns refuses the change; returning nothing lets it go on. The first plugin that refuses ends the matter. The refusal is the same in the page, through the API and for an LLM's run.
- **Being told.** A procedure run after a change is a `Sub`. It cannot undo the change, and Consensus does not wait for it. The events are told one after another, in the order they happened.
- `By` is who did it, as their replies are signed (`andre`, or `Claude-CLI by andre` for an agent). `Person` is the person the thread now waits on.

### A plan or a document

A document is a plan of another kind, so its events are the plan's.

| Before, may refuse (a `Function`) | After, is told (a `Sub`) |
|---|---|
| `Plan_BeforeCreate(Project, Title, Kind, Place, By)` | `Plan_Created(Plan, By)` |
| `Plan_BeforeRename(Plan, NewTitle, By)` | `Plan_Renamed(Plan, OldTitle, By)` |
| `Plan_BeforeTextChange(Plan, NewText, By)` | `Plan_TextChanged(Plan, By)` |
| `Plan_BeforeStateChange(Plan, FromState, ToState, By)` | `Plan_StateChanged(Plan, FromState, ToState, By)` |
| `Plan_BeforePersonalityChange(Plan, NewPersonality, By)` | `Plan_PersonalityChanged(Plan, By)` |
| `Plan_BeforeArchive(Plan, By)` | `Plan_Archived(Plan, By)` |
| `Plan_BeforeRestore(Plan, By)` | `Plan_Restored(Plan, By)` |
| `Plan_BeforeTrash(Plan, By)` | `Plan_Trashed(Plan, By)` |
| `Plan_BeforeMove(Plan, Place, By)` | `Plan_Moved(Plan, FromPlace, By)` |
| `Plan_BeforeCopy(Plan, Place, By)` | `Plan_Copied(Plan, Copy, By)` |

### A thread

| Before, may refuse (a `Function`) | After, is told (a `Sub`) |
|---|---|
| `Thread_BeforeOpen(Plan, Thread, By)` | `Thread_Opened(Plan, Thread, By)` |
| `Thread_BeforeReply(Plan, Thread, Text, By)` | `Thread_Replied(Plan, Thread, Reply, By)` |
| `Thread_BeforeResolve(Plan, Thread, By)` | `Thread_Resolved(Plan, Thread, By)` |
| `Thread_BeforeApply(Plan, Thread, Outcome, NewText, By)` | `Thread_Applied(Plan, Thread, By)` |
| `Thread_BeforeMove(Plan, Thread, Passage, By)` | `Thread_Moved(Plan, Thread, By)` |
| `Thread_BeforeDelete(Plan, Thread, By)` | `Thread_Deleted(Plan, Thread, By)` |
|  | `Thread_WaitingOnPerson(Plan, Thread, Person)` |
|  | `Thread_Committed(Plan, Thread)` |

- A thread that is posted already resolved asks `Thread_BeforeOpen`, then `Thread_BeforeResolve`.
- An apply that changes the text is two things: it asks `Thread_BeforeApply`, then `Plan_BeforeTextChange`, and a refusal of either refuses the apply.

### A folder, a run, the project and the trash

| Before, may refuse (a `Function`) | After, is told (a `Sub`) |
|---|---|
| `Folder_BeforeCreate(Project, Name, Place, By)` | `Folder_Created(Folder, By)` |
| `Folder_BeforeRename(Folder, NewName, By)` | `Folder_Renamed(Folder, OldName, By)` |
| `Folder_BeforeDelete(Folder, By)` | `Folder_Deleted(Folder, By)` |
| `Folder_BeforeMove(Folder, Place, By)` | `Folder_Moved(Folder, FromPlace, By)` |
| `Folder_BeforeCopy(Folder, Place, By)` | `Folder_Copied(Folder, Copy, By)` |
| `Run_BeforeStart(Plan, Task, Llm, By)` | `Run_Started(Run, By)` |
|  | `Run_Ended(Run)` |
| `Run_BeforeDelete(Run, By)` | `Run_Deleted(Run, By)` |
| `Project_BeforeChange(Project, Changes, By)` | `Project_Changed(Project, By)` |
| `Trash_BeforeEmpty(Project, By)` | `Trash_Emptied(Project, By)` |

- `Run_Started` and `Run_Ended` come in the run's own time. A run that waited its turn and was stopped ends without having started.
- `Project_BeforeChange` is asked for the project's settings, its role folders and its switches of interaction. `Changes` names what changes, as in "Name, States".
- **The list of plugins is not asked about.** Turning a plugin on or off is told of afterwards and cannot be refused, so no script keeps itself, or another, switched on.
- **The trash is emptied for every project at once.** Its events are raised once for each project that has something in its trash, and one refusal empties nothing.

### What belongs to no project

These are heard by the machine's plugins alone, never by a project's.

| Before, may refuse (a `Function`) | After, is told (a `Sub`) |
|---|---|
| `Project_BeforeCreate(Name, Path, By)` | `Project_Created(Project, By)` |
| `Project_BeforeDelete(Project, By)` | `Project_Deleted(Project, By)` |
| `Project_BeforeImport(Name, How, By)` | `Project_Imported(Project, By)` |
|  | `Project_Mounted(Project, Mounted, By)` |
|  | `Project_Moved(Project, By)` |
| `User_BeforeCreate(Login, AccountType, By)` | `User_Created(User, By)` |
| `User_BeforeChange(User, Changes, By)` | `User_Changed(User, By)` |
| `User_BeforeDelete(User, By)` | `User_Deleted(User, By)` |
| `Token_BeforeMint(User, Name, By)` | `Token_Minted(User, Name, By)` |
|  | `Token_Revoked(User, Name, By)` |
| `Llm_BeforeCreate(Name, Kind, By)` | `Llm_Created(Llm, By)` |
| `Llm_BeforeChange(Llm, Changes, By)` | `Llm_Changed(Llm, By)` |
| `Llm_BeforeDelete(Llm, By)` | `Llm_Deleted(Llm, By)` |
| `Settings_BeforeChange(Changes, By)` | `Settings_Changed(Changes, By)` |
|  | `Plugin_Answered(Plugin, Question, Allowed, By)` |
|  | `Plugin_AnswerForgotten(Plugin, Answer, By)` |

- A project that is opened from a folder that holds one already is a project made here: the same two events.
- `How` says how an import comes in: `new`, `copy`, `merge` or `into` (its items into a project that is here).
- The look is saved with the settings on a Server and raises `Settings_BeforeChange` with "View". In a Sidecar the look is the project's, and raises `Project_BeforeChange` instead.
- A token's value, a connection's Key and an account's email are handed to no plugin.

### What raises nothing

- **A change that changes nothing:** the title a plan has, the state it is in, the name a folder has, settings as they are, a trash with nothing in it.
- **What goes along.** An act on a plan or a folder that takes what it holds with it (to the trash, to the archive, moved or copied) raises the events of the item named, and none for its Subplans or for what the folder holds.
- **Reading.** Nothing that only reads raises a before or an after.

### Adding to the LLM Instructions

```vb
Function Instructions_Requested(Project, By)
    Instructions_Requested = "In " & Project.Name & ", every thread you open ends with a recommendation."
End Function
```

When the LLM Instructions are made, this `Function` is run in every plugin that has it, and the text it returns is added under a heading that names the plugin, after the project's own section. An agent that reads the instructions reads it.

- A plugin that returns nothing adds nothing.
- In a Sidecar the project's plugins and the machine's are run. On a Server the instructions are one text for every project: the machine's plugins alone are run, and `Project` has no `Id`.
- What an LLM run by Consensus itself is given in place of the instructions has none of it.

### What a procedure is handed

`Plan`:

| Member | |
|---|---|
| `Id`, `Title`, `State`, `Revision`, `Created`, `Updated` | The plan. After a state change, `State` is the new one. |
| `Kind` | `plan` or `document`. |
| `Discretion`, `Pushback` | Its Personality. |
| `Threads`, `Contested`, `Reopened`, `Resolved`, `Applied`, `Detached` | Its count of threads, in all and by status. `Resolved` counts the ones still to be applied. |
| `Project.Id`, `Project.Name` | Its project. |

`Thread`:

| Member | |
|---|---|
| `Id`, `Status`, `Reopened`, `Detached`, `Created` | The thread. `Status` is `contested` or `resolved`. |
| `Anchor` | The passage it is on; empty for a thread on the whole plan. |
| `By`, `Text` | Who opened it, and their words. |
| `Replies` | How many replies it has, the opening one counted. |
| `LastBy`, `LastText` | Who spoke last, and their words. |

A thread that is about to be opened has no `Id` yet.

The others:

| Handed | Type | Members |
|---|---|---|
| `Project` | `ProjectInfo` | `Id`, `Name`. |
| `Place`, `FromPlace` | `PlaceInfo` | `Kind` (`folder`, `plan` or `project`), `Id`, `Name`. The project stands for its root; a plan's `Name` is its title. |
| `Reply` | `ReplyInfo` | `Id`, `By`, `At`, `Text`, `Objection`. |
| `NewPersonality` | `PersonalityInfo` | `Discretion`, `Pushback`, as they would be. |
| `Folder`, `Copy` of a folder | `FolderInfo` | `Id`, `Name`, `Items` (how many it holds itself), `Project`. |
| `Run` | `RunInfo` | `Id`, `Status`, `Task`, `Llm`, `PlanId`, `PlanTitle`, `By`, `Started`, `Ended`, `Error`, `Project`. `Task` and `Llm` are the names you see. |
| `User` | `UserInfo` | `Id`, `Login`, `Display`, `Type`, `Manager`. |
| `Llm` of a connection's events | `LlmInfo` | `Id`, `Name`, `Kind`, `Model`, `Url`. |

- `Changes` is text: the names of what changes, as in "Name, States". It does not carry the new values.
- `Task` and `Llm` of `Run_BeforeStart` are the two names as text. A run on the project, with no plan, is handed a plan with no `Id`.
- `Mounted` and `Allowed` are true or false. Everything else is text.
- A parameter cannot be named `Type` in BASIC, which is why an account's type is `AccountType`.

All of it is read-only: a script that assigns to a member gets error 440.

A procedure may say what it is handed, by the types above, and the rest is text:

```vb
Function Thread_BeforeResolve(Plan As PlanInfo, Thread As ThreadInfo, By As String)
```

Nothing runs differently for it. The Studio then knows the members: it offers them after the dot and marks a misspelled one. A procedure that says nothing, as in the example above, runs as well, and the Studio offers nothing after its `Plan.`

## The scripts

- Every `.bas` file in the plugin's folder, and in the folders under it, is loaded into **one program**: a procedure, a class or a public variable of one file is seen by the others. The files are loaded in the order of their names, which matters only for code outside any procedure.
- **Two plugins are two programs** and see nothing of each other.
- A program is kept between moments, so a public variable keeps its value until the plugin's files change or Consensus is restarted.
- A changed file is seen at the next moment. Nothing is restarted.
- `Debug.Print` writes a line to Consensus's log.
- The language is described in the [BasicScript reference](https://github.com/mchiver/basic-script/blob/main/docs/language.md).

## Reaching outside

A script has three objects for what is outside it:

| Call | What it does |
|---|---|
| `Files.Read(name)` | The text of a file. |
| `Files.Write name, text` | Writes a file, in place of what was there. |
| `Programs.Run(command)` | Runs a command and gives what it printed. |
| `Web.Get(address)` | The text an address answers with. |
| `Web.Post(address, text [, type])` | Sends text to an address and gives the text of the answer. |

A name that is no whole path is taken from the project's folder, and a command runs there. The calls and their errors are described in [Files, programs and the web](https://github.com/mchiver/basic-script-access/blob/main/docs/access.md).

This plugin tells a chat channel when a thread comes to wait on someone:

```vb
Sub Thread_WaitingOnPerson(Plan, Thread, Person)
    Web.Post "https://chat.example.com/hook", Plan.Title & ": a thread waits on " & Person
End Sub
```

### You are asked first

Before a project's plugin reads or writes a file, runs a program or sends anything, Consensus asks you. So nothing that arrives with a clone or a pull reaches outside unseen, and an agent that writes or changes a plugin cannot reach outside through it.

The question is asked by kind of act:

| The act | Asked about |
|---|---|
| A file inside the project's folder | Once for reading and once for writing, for all of them. |
| A file outside it, or inside its `.git` or `.consensus` folder | That file, by its path, for reading and for writing each. |
| A program | The program (`git`), not the whole command. A command that chains others (with `&`, a pipe, `;` or `>`) is asked whole. |
| The internet | The site (`chat.example.com`), not the whole address. |

You answer **Allow** or **Deny**, and say how far the answer holds:

- **This time only:** this one act.
- **For this plan:** every such act of the plugin at moments of this plan.
- **For this project:** the same, in this project.
- **Always:** the same, in every project on this machine that holds this plugin with the same scripts.

Every answer ends when the plugin's scripts change: a changed script is asked about again. Answers that are kept are kept on your machine, in the config folder's `plugins.json`, never in the project. **Project settings** lists them, each with a **Take back**.

- **How the question comes to you.** A mark in the title bar says that a plugin asks, and opens the question when you press it. The question opens by itself only when your own press set the plugin going. An agent's work never opens it.
- **While a question is open.** A procedure run after a moment waits for your answer. A procedure run before a moment does not: the moment is refused with a sentence that says the plugin's question waits, and your answer counts from the next try. Answered "This time only", it counts for that next try, once.
- **Denied,** the call fails with error 70, which a script can handle.
- **An agent cannot answer.** The API refuses an answer, and the taking back of one, from a caller that names itself a service.
- **A plugin on the machine is not asked about.** You placed it there.
- **On a Server** a script never waits. The act is refused until the Administrator has answered the question, in the page.
- **Code outside any procedure** cannot reach outside. It runs when the plugin is loaded, at no moment.

## When a script breaks

- **Before a moment,** a procedure that fails, or returns something that is not a sentence, refuses the moment. The sentence names the plugin and says how to turn it off.
- **After a moment,** a fault is recorded and nothing else happens. The next plugin still runs.
- **A named plugin that cannot be loaded** (its folder is not there, it has no `plugin.json`, a script does not compile) refuses every state change and every resolve until it can, and says why. It refuses nothing else: a script with a mistake in it does not stop every reply and every edit.
- **Adding to the LLM Instructions,** a procedure that fails or returns something that is no text adds nothing. Its fault is recorded and the instructions are served all the same.
- **Limits.** Each procedure may run a million statements and ten seconds. A script cannot catch either limit.

To turn a plugin off, take its name out of the list that names it. For a project's plugin, the switch in **Project settings** does that.

## Debugging a plugin

A plugin's script can be held at a line, stepped through and looked into while Consensus runs. It is done in the **Studio**, the editor and debugger of the BasicScript engine, in a Sidecar.

1. In **Project settings**, press **Debug** on a plugin that is on. Consensus starts the Studio, which opens the plugin's folder.
2. Set a breakpoint in the Studio.
3. Cause a moment in Consensus: change a plan's state, or resolve a thread. The procedure is held at the line, and the Studio shows where it is, how it came there, and the plan and the thread it was handed.
4. Step, or let it go on. The moment then ends as the procedure says.

- **A moment waits while its procedure is held.** A state change or a resolve is not answered until the script goes on, whoever asked for it: you in the window, or an agent. The plugin's row says that it is being debugged, and so does a mark in the title bar. No limit of time runs while a script is held.
- **A file saved in the Studio** is a changed script like any other. The plugin is built again at the next moment and the debugging follows it. The answers kept for the plugin end, as they do whenever its scripts change.
- **Debugging ends** when you close the Studio or press **Stop debugging**. A script that is held then is stopped; a procedure run before a moment that is stopped refuses the moment.
- **One plugin at a time,** the project's or the machine's, started and stopped by a person only. An agent is refused.
- **The Studio knows what a plugin is handed.** `Files`, `Programs` and `Web` are offered with their calls, and a plan and a thread with their members where the procedure says what they are (see [What a procedure is handed](#what-a-procedure-is-handed)).
- **A Server** offers no debugging: the Studio is a window on the same machine as the project's files.
- **Running the text in the Studio's window** that is not saved is declined: a plugin's script runs at a moment, with a plan and a thread.

### Naming the Studio

The Studio has no installer. It is in the engine's repository, [mchiver/basic-script](https://github.com/mchiver/basic-script). Get a copy of the repository, run `npm install` and `npm run build` in its `editor` folder, and name the copy's folder as `Studio` in the machine's `plugins.json`. Where npm is set not to run install scripts, `npm install` leaves out Electron's program: run `node install.js` in `editor/node_modules/electron` as well. The Debug button says which of these is missing.

```json
{
	"Plugins": [],
	"Studio": "C:/tools/basic-script"
}
```

Where none is named, the Debug button starts nothing and says where to name one.

## Seeing them, and turning them on and off

**Project settings** lists the plugins that run for the project, in their order: each with its version, whose it is, what it says of itself, the events it has a procedure for, why it cannot run when it cannot, and its last fault. Faults are kept while Consensus runs. Below them are the answers you gave to plugins' questions, each with its **Take back**.

After the plugins that run come the project's plugin folders that are off: those under `.consensus/plugins` that the project's list does not name. A plugin that is off is shown by what its `plugin.json` says, and none of its scripts is read or run.

Each of the project's plugins has a switch. The switch changes `Plugins` in the project's `project.json`, so it holds for everyone who works on the project once that file is shared. Turned on, a plugin goes to the end of the list and runs last; turned off, its name is taken out. A machine's plugin has no switch: it is named in the machine's `plugins.json`.

The same is served by [the API](api.html): `GET /api/plugins`, which also names every event as `Events`, the open questions as `GET /api/plugins/questions` and the kept answers as `GET /api/plugins/answers`. Debugging is `GET`, `POST` and `DELETE /api/plugins/debug`. A project's list is set with `PUT /api/projects/<id>` and `Plugins`.

## What a plugin cannot do yet

- **Add anything to the page,** or an operation to the API.
- **Hand an agent documents to read.**
- **Take values from whoever installs it,** such as an address or a key.
