# Debugging Plugins

A person who writes a plugin should be able to hold its script at a line, step through it and look at what it was handed, while Consensus runs. They would do it in the Studio, the editor that belongs to the BasicScript engine. This plan says how Consensus offers one of its plugins to the Studio.

Nothing here is built. Today a plugin's author has two things to go by: what the script prints, which goes to Consensus's log, and the faults listed in Project settings.

## What there is to build on

- **The engine has a debugger.** Breakpoints, steps into, over and out, the variables of each procedure on the stack, a hold on an error that nothing handles, and the `Stop` statement. It is in version 0.1.1 of the engine, on npm since 2026-12-26.
- **The engine can connect an application to the Studio.** The engine's package holds the application's half of the connection. Consensus gives it a plugin's running program, the plugin's folder and the name of a pipe; the Studio connects to the pipe, is told of every procedure that runs, and can hold one.
- **The Studio is a desktop application.** It lives in the engine's repository. It is not in the npm package and has no installer. Started with the name of a pipe, it opens the application's folder of scripts and shows its runs.
- **Consensus already keeps what is needed.** Each plugin is one program, kept between moments and built again when its files change. A procedure runs at one of the three moments, limited in statements and to ten seconds. While the debugger holds a script, no limit of time runs.
- **Consensus uses version 0.1.1 of the engine,** named exactly. Its plugin tests pass on it.

## How it would work

1. In Project settings, each plugin that is on has a **Debug** button.
2. Pressed, Consensus opens a pipe for that plugin and starts the Studio on it. The Studio opens the plugin's folder.
3. The person sets a breakpoint in the Studio, then causes a moment in Consensus: they change a plan's state, or resolve a thread. The procedure is held at the line. The Studio shows where it is, how it came there, and the plan and the thread it was handed.
4. The person steps, or lets it go on. The moment then ends as the procedure says: it goes on, or it is refused with the procedure's sentence.
5. A file saved in the Studio is a changed script like any other. Consensus builds the plugin again at the next moment, as it does today, and the debugging follows the new program. The answers kept for the plugin end, as they do whenever its scripts change.
6. Debugging ends when the Studio is closed, or when **Stop debugging** is pressed in Project settings. A script that is held at that time is stopped. A procedure run before a moment that is stopped refuses the moment, as a procedure that fails does.

While a plugin is being debugged, Project settings says so on its row, and the title bar carries a mark, so that nobody wonders why a state change waits. The mark is a component of its own on the page, beside the one for a plugin's questions.

## While a script is held

A moment whose procedure is held waits with it. A state change or a resolve that a held procedure may refuse is not answered until the procedure goes on, whoever asked for it: the person in the window, or an agent through the API. A procedure run after a moment holds nothing up, as today.

## Where the Studio comes from

Consensus starts the Studio from a folder that the machine's settings name. The folder is a copy of the engine's repository in which the Studio has been set up. Where no folder is named, the Debug button says how to name one and starts nothing.

## Who may debug, and where

- **A person's press only.** Debugging is started and stopped by the person. A caller that names itself a service is refused, as it is for the answers to a plugin's questions.
- **In a Sidecar.** The Studio is a window on the same machine as the project's files. A Server has no such window and offers no Debug button.
- **One plugin at a time,** with one Studio.
- **The project's plugins and the machine's alike.**

## On the server

The debugging is a component of its own on the server, beside Plugins and the gate. It holds the connection to the Studio for the one plugin being debugged, is told by Plugins when that plugin is built again, and is told by the operations when to start and stop. Plugins itself changes in two places: it says when it has built a plugin's program, and it gives the engine the types a script may name. What a script is handed is described once, in a component of its own, which Plugins and the debugging both read.

## Left out for now

- **Running a script that is not saved.** The Studio can ask an application to run the text in its window. Consensus answers that it cannot. A plugin's script runs at a moment, with a plan and a thread, and the Studio has neither.
- **Causing a moment by hand.** There is no way to run a procedure on a made-up plan. The person causes a real moment in the window.
- **Debugging on a Server.**

## Steps

Three steps, each built on the owner's word.

1. **The engine at 0.1.1.** The owner publishes version 0.1.1 of the engine on npm, and Consensus names that version. Nothing a person sees changes. The plugin tests are run on it.
2. **Debug a plugin.** The Debug button, the pipe, the Studio started on it, moments held, the mark while a plugin is debugged, and the end of debugging.
3. **The Studio knows what a plugin is handed.** Consensus tells the Studio what a plugin's script is handed: Files, Programs and Web, and the types of a plan and a thread with their members. A procedure may name those types, and the Studio then offers the members in it. The Studio then offers them while typing and does not mark them as unknown. A script may name three types: PlanInfo, ThreadInfo and ProjectInfo, the last for a plan's project.

## Decided by the agent

- The Studio is started for one plugin and opens that plugin's folder, not the folder of all plugins.
- A plugin that is off has no Debug button: it has no program to hold.
- The pipe's name is made new for each debugging and is not kept.
- When the Studio is closed, a held script is stopped and is not let go on: nobody is left who could look at it.
- Debugging is not kept across a restart of Consensus.
- The limits of statements stay as they are while debugging. The limit of time does not run while a script is held, which the engine sees to.
- A plugin's questions (before it reaches a file, a program or the internet) are asked while debugging as at any other time.
- The mark in the title bar looks like the one that says a plugin asks. It is not pressed: debugging is stopped in Project settings.
