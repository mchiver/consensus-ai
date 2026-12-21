# Plugins

A plugin adds a rule or a reaction to Consensus without a change to Consensus itself. It is a folder of small scripts that Consensus runs at certain moments: when a plan's state changes, when a thread is resolved, and when a thread comes to wait on a person. A script can **refuse** a moment before it happens, with a sentence that says why, or be **told** of it afterwards.

A plugin's scripts are written in BASIC and run inside Consensus by the [BasicScript](https://github.com/mchiver/basic-script) engine. A script reaches nothing outside itself: no file, no program, no address on the internet. It reads what it is handed, and it cannot change it.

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

## The scripts

- Every `.bas` file in the plugin's folder, and in the folders under it, is loaded into **one program**: a procedure, a class or a public variable of one file is seen by the others. The files are loaded in the order of their names, which matters only for code outside any procedure.
- **Two plugins are two programs** and see nothing of each other.
- A program is kept between moments, so a public variable keeps its value until the plugin's files change or Consensus is restarted.
- A changed file is seen at the next moment. Nothing is restarted.
- `Debug.Print` writes a line to Consensus's log.
- The language is described in the [BasicScript reference](https://github.com/mchiver/basic-script/blob/main/docs/language.md).

## When a script breaks

- **Before a moment,** a procedure that fails, or returns something that is not a sentence, refuses the moment. The sentence names the plugin and says how to turn it off.
- **After a moment,** a fault is recorded and nothing else happens. The next plugin still runs.
- **A named plugin that cannot be loaded** (its folder is not there, it has no `plugin.json`, a script does not compile) refuses every state change and every resolve until it can, and says why. A guard that is broken does not let everything through.
- **Limits.** Each procedure may run a million statements and ten seconds. A script cannot catch either limit.

To turn a plugin off, take its name out of the list that names it.

## Seeing them

**Project settings** lists the plugins that run for the project, in their order: each with its version, whose it is, what it says of itself, the moments it has a procedure for, why it cannot run when it cannot, and its last fault. Faults are kept while Consensus runs.

The same is served by [the API](api.html) as `GET /api/plugins`, and a project's list is set with `PUT /api/projects/<id>` and `Plugins`.

## What a plugin cannot do yet

- **Reach outside.** Files, programs and the internet come with a later version, each act asked of you first.
- **Add anything to the page,** or an operation to the API.
- **Hand an agent documents to read.**
- **Take values from whoever installs it,** such as an address or a key.
