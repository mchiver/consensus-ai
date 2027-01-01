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

Every operation that changes something raises an event before it and one after it (`src/model/Events.js`; each operation names its events in `src/Operations.js`, and `GET /api/plugins` lists them as `Events`). A plugin answers an event by having a procedure of its name. It has the ones it wants.

- A `Function` named `..._Before...` is run before the act: the sentence it returns refuses the act.
- A `Sub` is run after the act. Nothing waits for it, and the events are told one after another, in the order they happened.
- `By` is who did it, as their replies are signed.

The events of a project, heard by the project's plugins and the machine's:

```vb
Function Plan_BeforeCreate(Project, Title, Kind, Place, By)      Sub Plan_Created(Plan, By)
Function Plan_BeforeRename(Plan, NewTitle, By)                   Sub Plan_Renamed(Plan, OldTitle, By)
Function Plan_BeforeTextChange(Plan, NewText, By)                Sub Plan_TextChanged(Plan, By)
Function Plan_BeforeStateChange(Plan, FromState, ToState, By)    Sub Plan_StateChanged(Plan, FromState, ToState, By)
Function Plan_BeforePersonalityChange(Plan, NewPersonality, By)  Sub Plan_PersonalityChanged(Plan, By)
Function Plan_BeforeArchive(Plan, By)                            Sub Plan_Archived(Plan, By)
Function Plan_BeforeRestore(Plan, By)                            Sub Plan_Restored(Plan, By)
Function Plan_BeforeTrash(Plan, By)                              Sub Plan_Trashed(Plan, By)
Function Plan_BeforeMove(Plan, Place, By)                        Sub Plan_Moved(Plan, FromPlace, By)
Function Plan_BeforeCopy(Plan, Place, By)                        Sub Plan_Copied(Plan, Copy, By)

Function Thread_BeforeOpen(Plan, Thread, By)                     Sub Thread_Opened(Plan, Thread, By)
Function Thread_BeforeReply(Plan, Thread, Text, By)              Sub Thread_Replied(Plan, Thread, Reply, By)
Function Thread_BeforeResolve(Plan, Thread, By)                  Sub Thread_Resolved(Plan, Thread, By)
Function Thread_BeforeApply(Plan, Thread, Outcome, NewText, By)  Sub Thread_Applied(Plan, Thread, By)
Function Thread_BeforeMove(Plan, Thread, Passage, By)            Sub Thread_Moved(Plan, Thread, By)
Function Thread_BeforeDelete(Plan, Thread, By)                   Sub Thread_Deleted(Plan, Thread, By)
                                                                 Sub Thread_WaitingOnPerson(Plan, Thread, Person)
                                                                 Sub Thread_Committed(Plan, Thread)

Function Folder_BeforeCreate(Project, Name, Place, By)           Sub Folder_Created(Folder, By)
Function Folder_BeforeRename(Folder, NewName, By)                Sub Folder_Renamed(Folder, OldName, By)
Function Folder_BeforeDelete(Folder, By)                         Sub Folder_Deleted(Folder, By)
Function Folder_BeforeMove(Folder, Place, By)                    Sub Folder_Moved(Folder, FromPlace, By)
Function Folder_BeforeCopy(Folder, Place, By)                    Sub Folder_Copied(Folder, Copy, By)

Function Run_BeforeStart(Plan, Task, Llm, By)                    Sub Run_Started(Run, By)
                                                                 Sub Run_Ended(Run)
Function Run_BeforeDelete(Run, By)                               Sub Run_Deleted(Run, By)

Function Project_BeforeChange(Project, Changes, By)              Sub Project_Changed(Project, By)
Function Trash_BeforeEmpty(Project, By)                          Sub Trash_Emptied(Project, By)

Function Instructions_Requested(Project, By)                     ' the text returned is added to the LLM Instructions
```

The events of what belongs to no project, heard by the machine's plugins alone:

```vb
Function Project_BeforeCreate(Name, Path, By)                    Sub Project_Created(Project, By)
Function Project_BeforeDelete(Project, By)                       Sub Project_Deleted(Project, By)
Function Project_BeforeImport(Name, How, By)                     Sub Project_Imported(Project, By)
                                                                 Sub Project_Mounted(Project, Mounted, By)
                                                                 Sub Project_Moved(Project, By)

Function User_BeforeCreate(Login, AccountType, By)               Sub User_Created(User, By)
Function User_BeforeChange(User, Changes, By)                    Sub User_Changed(User, By)
Function User_BeforeDelete(User, By)                             Sub User_Deleted(User, By)
Function Token_BeforeMint(User, Name, By)                        Sub Token_Minted(User, Name, By)
                                                                 Sub Token_Revoked(User, Name, By)

Function Llm_BeforeCreate(Name, Kind, By)                        Sub Llm_Created(Llm, By)
Function Llm_BeforeChange(Llm, Changes, By)                      Sub Llm_Changed(Llm, By)
Function Llm_BeforeDelete(Llm, By)                               Sub Llm_Deleted(Llm, By)

Function Settings_BeforeChange(Changes, By)                      Sub Settings_Changed(Changes, By)

                                                                 Sub Plugin_Answered(Plugin, Question, Allowed, By)
                                                                 Sub Plugin_AnswerForgotten(Plugin, Answer, By)
```

What is handed:

- `Plan` (`PlanInfo`): `Id`, `Title`, `State`, `Revision`, `Created`, `Updated`, `Threads`, `Contested`, `Reopened`, `Resolved`, `Applied`, `Detached`, `Kind` (plan or document), `Discretion`, `Pushback`, `Project.Id`, `Project.Name`. A document is a plan of another `Kind`: its events are the plan's.
- `Thread` (`ThreadInfo`): `Id`, `Status`, `Reopened`, `Detached`, `Created`, `Anchor`, `By`, `Text`, `Replies`, `LastBy`, `LastText`. A thread about to be opened has no `Id`.
- `Reply` (`ReplyInfo`): `Id`, `By`, `At`, `Text`, `Objection`.
- `Place`, `FromPlace` (`PlaceInfo`): `Kind` (folder, plan or project), `Id`, `Name`. The project stands for its root; a plan's `Name` is its title.
- `NewPersonality` (`PersonalityInfo`): `Discretion`, `Pushback`.
- `Folder` (`FolderInfo`): `Id`, `Name`, `Items` (how many it holds itself), `Project`.
- `Run` (`RunInfo`): `Id`, `Status`, `Task`, `Llm`, `PlanId`, `PlanTitle`, `By`, `Started`, `Ended`, `Error`, `Project`. `Task` and `Llm` are the names a person sees, here and in `Run_BeforeStart`. A run on the project hands `Run_BeforeStart` a plan with no `Id`.
- `Project` (`ProjectInfo`): `Id`, `Name`. Where the LLM Instructions are of no project, it has no `Id`.
- `User` (`UserInfo`): `Id`, `Login`, `Display`, `Type`, `Manager`. `Llm` (`LlmInfo`): `Id`, `Name`, `Kind`, `Model`, `Url`.
- `Changes` is text, the names of the fields that change: "Name, States". `How` is new, copy, merge or into. `Mounted` and `Allowed` are true or false. The rest is text.
- A token's value, a connection's Key and an account's email are handed to no plugin.
- Everything handed is read-only (error 440 on a write).

What raises what:

- A change that changes nothing raises nothing: the title a plan has, the state it is in, the name a folder has, settings as they are, a trash with nothing in it.
- An act on a plan or a folder that takes what it holds with it (trash, archive, restore, move, copy) raises the events of the item named, and none for its Subplans or what the folder holds.
- A thread posted resolved asks `Thread_BeforeOpen`, then `Thread_BeforeResolve`. An apply that changes the text asks `Thread_BeforeApply`, then `Plan_BeforeTextChange`; a refusal of either refuses the apply.
- A change of a project's list of plugins is not asked about, though it is told of.
- The trash is emptied for every project at once: its events are raised once for each project that has something in it, and one refusal empties nothing.
- `Run_Started` and `Run_Ended` come in the run's own time. A run that waited and was stopped ends without having started.
- The look raises `Settings_...` on a Server; in a Sidecar it is the project's and raises `Project_...` with "View".
- For an account and a token, the before is asked ahead of the checks of the request itself (a login that is taken).
- `Instructions_Requested` is run when the LLM Instructions are made. The text it returns is added under a heading that names the plugin; nothing returned adds nothing. On a Server the machine's plugins alone are run.
- A parameter cannot be named `Type` in BASIC.

## Rules to write by

- Declare every parameter of a procedure. A call with the wrong number of arguments is a fault.
- A `Function` run before an act returns a sentence to refuse, and nothing to let it go on. Anything else is a fault, and a fault before an act refuses it.
- A plugin that cannot be loaded refuses every state change and every resolve, and nothing else. Keep a plugin compiling.
- All `.bas` files of the folder, and of the folders under it, are one program. Two plugins share nothing.
- A script reaches outside through `Files.Read`, `Files.Write`, `Programs.Run`, `Web.Get` and `Web.Post`. A name that is no whole path is taken from the project's folder, and a command runs there.
- A project's plugin is asked about before each such act, by kind: files in the project (reading, writing), a file elsewhere by path, a program by name, the internet by site. Until the person has answered, the call fails with error 70; handle it (`On Error Resume Next`, `Err.Number = 70`) where the plugin can go on without the act.
- Do not reach outside in a procedure run before an act unless the act should wait on the person: with no answer yet the act is refused.
- Code outside any procedure cannot reach outside. A machine's plugin is not asked about.
- An answer is a person's. An agent never answers a plugin's question or takes an answer back; the API refuses it.
- Limits for each procedure: a million statements, ten seconds.
- `Debug.Print` goes to Consensus's log.

## Trying one

1. Write the folder and name it in the list.
2. Open **Project settings**: the plugin is listed with the events it has a procedure for, or with why it cannot run.
3. Make the event happen. A refusal shows the sentence; a fault shows under the plugin in the settings, with its file and line.

A changed file is seen at the next event; nothing is restarted.

To try a script without Consensus: `npx basic-script --call Main file.bas`.
