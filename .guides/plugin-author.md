# Writing a plugin

For someone writing a plugin for Consensus. The guide for the person using Consensus is `docs/guide/plugins.md`; the component is `src/Plugins.js`.

## What a plugin is

One folder: `plugin.json` and BASIC scripts (`.bas`), run inside Consensus by the BasicScript engine (the package `@mchiver/basic-script`).

```
.consensus/plugins/house-rules/
	plugin.json        { "Name": "house-rules", "Description": "...", "Version": "1.0.0" }
	Rules.bas
```

It runs when a list names its folder:

- the project's: `"Plugins": [ "house-rules" ]` in `<project>/.consensus/project.json`, folder `<project>/.consensus/plugins/<name>/`
- the machine's: `{ "Plugins": [ "..." ] }` in `<config>/plugins.json`, folder `<config>/plugins/<name>/`

The project's plugins run first, each list in its order.

## The procedures

Found by name. A plugin has the ones it wants.

```vb
Function Plan_BeforeStateChange(Plan, FromState, ToState, By)   ' the sentence returned refuses
Sub      Plan_StateChanged(Plan, FromState, ToState, By)
Function Thread_BeforeResolve(Plan, Thread, By)                 ' the sentence returned refuses
Sub      Thread_Resolved(Plan, Thread, By)
Sub      Thread_WaitingOnPerson(Plan, Thread, Person)
```

- `Plan`: `Id`, `Title`, `State`, `Revision`, `Created`, `Updated`, `Threads`, `Contested`, `Reopened`, `Resolved`, `Applied`, `Detached`, `Project.Id`, `Project.Name`.
- `Thread`: `Id`, `Status`, `Reopened`, `Detached`, `Created`, `Anchor`, `By`, `Text`, `Replies`, `LastBy`, `LastText`.
- Everything handed is read-only (error 440 on a write).

## Rules to write by

- Declare every parameter of a procedure. A call with the wrong number of arguments is a fault.
- A `Function` run before a moment returns a sentence to refuse, and nothing to let it go on. Anything else is a fault, and a fault before a moment refuses it.
- A plugin that cannot be loaded refuses every state change and every resolve. Keep a plugin compiling.
- All `.bas` files of the folder, and of the folders under it, are one program. Two plugins share nothing.
- A script reaches outside through `Files.Read`, `Files.Write`, `Programs.Run`, `Web.Get` and `Web.Post`. A name that is no whole path is taken from the project's folder, and a command runs there.
- A project's plugin is asked about before each such act, by kind: files in the project (reading, writing), a file elsewhere by path, a program by name, the internet by site. Until the person has answered, the call fails with error 70; handle it (`On Error Resume Next`, `Err.Number = 70`) where the plugin can go on without the act.
- Do not reach outside in a procedure run before a moment unless the moment should wait on the person: with no answer yet the moment is refused.
- Code outside any procedure cannot reach outside. A machine's plugin is not asked about.
- An answer is a person's. An agent never answers a plugin's question or takes an answer back; the API refuses it.
- Limits for each procedure: a million statements, ten seconds.
- `Debug.Print` goes to Consensus's log.

## Trying one

1. Write the folder and name it in the list.
2. Open **Project settings**: the plugin is listed with the moments it has a procedure for, or with why it cannot run.
3. Make the moment happen. A refusal shows the sentence; a fault shows under the plugin in the settings, with its file and line.

A changed file is seen at the next moment; nothing is restarted.

To try a script without Consensus: `npx basic-script --call Main file.bas`.
