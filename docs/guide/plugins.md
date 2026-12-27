# Plugins

A plugin adds a rule or a reaction to Consensus without a change to Consensus itself. It is a folder of small scripts that Consensus runs at certain moments: when a plan's state changes, when a thread is resolved, and when a thread comes to wait on a person. A script can **refuse** a moment before it happens, with a sentence that says why, or be **told** of it afterwards.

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

## The moments

A plugin has a procedure for each moment it cares about, found by its name.

| Moment | Before, may refuse | After, is told |
|---|---|---|
| A plan's state changes | `Function Plan_BeforeStateChange(Plan, FromState, ToState, By)` | `Sub Plan_StateChanged(Plan, FromState, ToState, By)` |
| A thread is resolved | `Function Thread_BeforeResolve(Plan, Thread, By)` | `Sub Thread_Resolved(Plan, Thread, By)` |
| A thread comes to wait on a person | | `Sub Thread_WaitingOnPerson(Plan, Thread, Person)` |

- **Refusing.** A procedure run before a moment is a `Function`. The sentence it returns refuses the moment; returning nothing lets it go on. The first plugin that refuses ends the matter.
- **Being told.** A procedure run after a moment cannot undo it. Consensus does not wait for it.
- `By` is who asked, as their replies are signed (`andre`, or `Claude-CLI by andre` for an agent). `Person` is the person the thread now waits on.
- Setting a plan to the state it already has is not a state change.

### What a procedure is handed

`Plan`:

| Member | |
|---|---|
| `Id`, `Title`, `State`, `Revision`, `Created`, `Updated` | The plan. After a state change, `State` is the new one. |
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

All of it is read-only: a script that assigns to a member gets error 440.

A procedure may say what it is handed. The plan is a `PlanInfo`, the thread a `ThreadInfo`, a plan's project a `ProjectInfo`, and the rest is text:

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
- **A named plugin that cannot be loaded** (its folder is not there, it has no `plugin.json`, a script does not compile) refuses every state change and every resolve until it can, and says why. A guard that is broken does not let everything through.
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

**Project settings** lists the plugins that run for the project, in their order: each with its version, whose it is, what it says of itself, the moments it has a procedure for, why it cannot run when it cannot, and its last fault. Faults are kept while Consensus runs. Below them are the answers you gave to plugins' questions, each with its **Take back**.

After the plugins that run come the project's plugin folders that are off: those under `.consensus/plugins` that the project's list does not name. A plugin that is off is shown by what its `plugin.json` says, and none of its scripts is read or run.

Each of the project's plugins has a switch. The switch changes `Plugins` in the project's `project.json`, so it holds for everyone who works on the project once that file is shared. Turned on, a plugin goes to the end of the list and runs last; turned off, its name is taken out. A machine's plugin has no switch: it is named in the machine's `plugins.json`.

The same is served by [the API](api.html): `GET /api/plugins`, the open questions as `GET /api/plugins/questions` and the kept answers as `GET /api/plugins/answers`. Debugging is `GET`, `POST` and `DELETE /api/plugins/debug`. A project's list is set with `PUT /api/projects/<id>` and `Plugins`.

## What a plugin cannot do yet

- **Add anything to the page,** or an operation to the API.
- **Hand an agent documents to read.**
- **Take values from whoever installs it,** such as an address or a key.
