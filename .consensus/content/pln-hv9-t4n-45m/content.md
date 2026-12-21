# Plugins

A plugin adds something to Consensus that Consensus does not ship with, without a change to Consensus itself. This plan is in two parts. The first, written here, is a brainstorm: what could a plugin be? The second, begun under The mechanism, is how a plugin is made, found and run. The candidates come first so that the mechanism is designed for real uses.

Nothing here is decided to be built. Consensus has no plugin mechanism today.

## Candidates

There are eighteen candidates in six groups. Each says what it would do for the person using it, and what it would need from Consensus.

**Chosen:** the mechanism is designed around four of them: participant and environment contexts (1), guarded states (5), notifications (7) and a git workflow (8). Between them they add documents to the context, are told of changes and refuse an operation. All of that is on the server and none of it on the page. The other fourteen wait, and the mechanism does not have to serve them. Since then documents were left out of plugins for now (see "A plugin's file"), so the first of the four waits too, and the mechanism is built for the other three.

### Context: more for an agent to read

1. **Participant and environment contexts.** A folder outside the project and outside source control, whose files are read with the project's own context: who the person is and how they like to work, and what this machine has. Shared between the projects on one machine. This is the owner's own idea, from Parameters of Interaction. *Needs:* to add documents to what Load your context reads.
2. **Codebase facts.** A document made fresh each time it is read: the largest files and their sizes, the number of tests, the tree of folders. The Readme's numbers would no longer be kept by hand, and the Structure report would have its facts ready. *Needs:* to add a document whose text is computed, and to run a command in the project's folder.
3. **Issues as context.** The open issues of the project's tracker (GitHub, for one) as read-only documents, so a plan can be drafted against what people reported. *Needs:* to add documents, and to reach a service outside with a key.

### Interaction: more ways to say how the work is done

4. **More switches.** A project's switches are three today (Departure threads, Structure report, Change log), each a sentence in an agent's instructions. A plugin adds one: "Tests first", "Security review of every build", "Ask before adding a dependency". *Needs:* to add a switch with its label, its help and its sentence.
5. **Guarded states.** A plan cannot be set to Plan while a thread on it is contested, or to Finished while a build log is unresolved. From the deprecated plan Workflows. *Needs:* to refuse an operation before it is performed, with a sentence saying why.
6. **Thread forms.** The four forms (Decision, Departure, Report, Conversation) are wording alone today. A plugin offers each as a template when a thread is started, and may add forms of its own. *Needs:* to add to the page where a thread is written, and to the instructions.

### Reactions: something happens when something happens

7. **Notifications.** When a thread comes to wait on the person: a message on the desktop, an email, a line in a chat channel, a call to a web address. *Needs:* to be told of every change, and to reach a service outside.
8. **A git workflow.** A branch or a worktree when a build starts, a commit when its build log is resolved, a merge when the plan is Finished. Open work names this, and Consensus already has the smaller form (the Work options of a Server's project). *Needs:* to be told of state changes and resolves, to run git in the project's folder, and the owner's press before each.
9. **Issue sync.** A plan set Finished closes the issue it names; a thread marked for it becomes an issue. The other half of candidate 3. *Needs:* to be told of changes, and to reach a service outside with a key.

### Outputs and inputs: other shapes for the record

10. **Report formats.** The report is markdown or a printable page today. A plugin adds another: a decision record for each applied thread (the ADR form), a Word document, a small static site of a project's plans. *Needs:* to read a plan with its threads, and to add an operation that answers with a file.
11. **Importers.** A folder of markdown files, a set of decision records, or a discussion from elsewhere brought in as plans and threads. *Needs:* to add an operation that writes plans and threads.

### Runs: more for a Server's own LLM runs

These apply to the Server alone; the Sidecar runs no LLM.

12. **LLM services.** A new kind of connection. Consensus already has the shape: the tool loop knows no service, and each service is an adapter of six functions (Anthropic, OpenAI and Ollama today). *Needs:* to add an adapter and the kind's name to the connections form.
13. **Task packs.** Tasks are settings already, and the Administrator adds them by hand. A pack is a set of tasks that can be handed to another Server: "Review for security", "Write the release notes". *Needs:* to add tasks. A pack is data and holds no code.
14. **Run tools.** More for a model to call during a run: a web search, the project's test command with its result read back. *Needs:* to add a tool with its description and the function that runs it.

### The page: more to see

15. **Preview renderers.** Diagrams (Mermaid), mathematics, or a table of a CSV file drawn in the preview and in the report. *Needs:* to add to the rendering of markdown, in the page and on the server.
16. **Themes.** A look beyond light and dark. *Needs:* to add a stylesheet and a name in the look's choices.
17. **Panes.** A pane beside the threads: the files of the project's folder and its git state (the deprecated plan Workspace Files), or the runs of a Server. *Needs:* to add a component to the page and routes to the server.
18. **New operations.** The widest candidate, and the one several others above come down to. Every operation of Consensus is defined once and shown three ways: the REST API, the MCP tools and a run's tools. A plugin that adds an operation would appear in all three at once. *Needs:* to add to the one definition of operations.

### Not a candidate

- **A Claude Code plugin for Consensus,** carrying the guide as a skill (from Promotion and Monetization). It is a plugin for another product and uses that product's mechanism. It needs nothing from this plan.

## What the candidates ask for

Read together, the eighteen ask for seven things. A mechanism would offer some of these and not others.

- **Add documents to the context:** 1, 2, 3.
- **Add sentences to an agent's instructions:** 4, 6.
- **Be told of changes:** 7, 8, 9.
- **Refuse an operation:** 5.
- **Add an operation:** 10, 11, 18.
- **Add to a run:** 12, 13, 14.
- **Add to the page:** 6, 15, 16, 17.

Three more things differ between candidates, and each makes a mechanism harder:

- **Code or data.** Candidates 1, 4, 13 and 16 can be data alone (a folder, a sentence, a list, a stylesheet). The rest run code, and code runs with everything the server may do.
- **The world outside.** Candidates 3, 7 and 9 reach a service and keep a key.
- **Which application.** Candidates 12 to 14 are a Server's alone. The others would be wanted in the Sidecar first.

## The mechanism

What is settled, each line from a thread.

- **Who plugins are for.** Anyone, handed over by hand. A plugin is one folder that describes itself: it can be copied or cloned, and nothing in it depends on the machine it was written on. Whoever installs a plugin reads it and trusts it. Consensus has no listing of plugins and installs none itself.
- **What a plugin is made of.** Scripts, and one file that says what the plugin is. A plugin's code is script, in the BASIC of WebStarter, run inside Consensus by that engine. There are no commands. A script is handed the moment, the project, the plan and the thread. To reach further, to the files and programs of the machine and to the internet, it uses what the engine itself offers, and each such act is gated (see "Before a plugin reaches outside"). No JavaScript of a plugin runs inside Consensus. It follows that a plugin cannot add anything to the page (candidates 15 to 17). Whether a script may later add an operation is left open.
- **Where a plugin is kept.** In either of two places, and the place says whose it is. A plugin in the project (a folder under `.consensus`, in source control) is a rule of the project, for everyone who works on it. A plugin on the machine (a folder in the person's own Consensus folder; on a Server, in the Server's config folder) is the person's own, or the Administrator's, and serves the projects opened there. When the same plugin is in both places, both run, the project's first.
- **Before a plugin reaches outside.** A script on its own can read what it is handed and refuse a moment, and nothing else. It runs without asking. Reaching outside is the engine's to gate. Before a script touches a file, runs a program or sends data to a web address, the engine tells Consensus, and the act goes on only when the person has acknowledged it. Consensus asks the person, keeps the answer on the machine, outside the project, and asks again when the plugin's scripts change. The question is asked by kind of act, with a fence for each:
  - **Files inside the project's folder:** one question for reading and one for writing.
  - **A file outside it:** asked by its path, for reading and for writing each.
  - **Programs:** asked by the program (`git`), not by the whole command. A command that chains others (`&`, `|`, `;`, `>`) is asked whole, each time it differs.
  - **The internet:** asked by the site (`chat.example.com`), not by the whole address.

  The answer is **Allow** or **Deny**, and with it how far it holds: **This time only**, **For this plan**, **For this project** or **Always**. Every answer ends when the plugin's scripts change, and an answer that is kept can be taken back in the Settings.

  The question comes to the person as a mark in the title bar, which says that a plugin asks and opens the question when pressed. When it was the person's own press that set the plugin going, the question opens by itself. An agent's work never opens it.

  So nothing that arrives with a clone or a pull reaches outside unseen, and an agent that writes or changes a plugin cannot reach outside through it without the person's press. While a question has no answer yet, a procedure run before a moment does not wait: the act is refused at once, the question is shown, and the answer counts from the next time on. A procedure run after a moment waits for the press, since nothing else waits on it. A Server with no window has nobody to ask: there the act is refused until the Administrator allows it in the settings. A plugin on the machine is not asked about: the person placed it.
- **Where plugins run.** Where the project's files are: the Sidecar, the Server, and the headless form for one folder. The Client and the Desktop keep no project and run no plugin; the Server they are connected to does.
- **How a plugin is turned on.** By being named in a list. The project's settings name the project's plugins, in the order they run (`Plugins` in `project.json`). One file on the machine names the machine's plugins and keeps which project plugins the person has allowed (`plugins.json`). The machine's file and the machine's plugin folders live in the config folder, `~/.consensus/` unless another is named. A plugin's folder that no list names does nothing.
- **When a script is run.** At a short list of moments made for plugins, each named in plain words. A plugin never names an operation of the API. A procedure of the script is run before a moment, where it may refuse it, or after a moment, where it is told of it. A moment that is wanted and not on the list is added to Consensus.
- **When a script breaks.** A procedure run before a moment that fails or runs too long refuses the moment, with a sentence that names the plugin and says how to turn it off. A procedure run after a moment cannot undo it: its fault is recorded and nothing else happens. A script is limited in the statements it may run, and to ten seconds for what it waits on outside.
- **The moments.** Three to begin with:
  - **State change:** a plan's state is about to change, or has changed. The procedure is handed the state it was in, the state asked for, and who asked.
  - **Thread resolved:** a thread is about to be resolved, or has been.
  - **Waiting on a person:** a thread has come to wait on a person. After only: there is nothing to refuse.

  Each moment also hands the procedure the project, the plan with its state and its count of threads by status, and the thread where there is one.

## A plugin's file

One file in the plugin's folder, named `plugin.json`, in the same form as every other file of Consensus. It says what the plugin is, and nothing else:

```json
{
	"Name": "house-rules",
	"Description": "No plan leaves Draft with a contested thread.",
	"Version": "1.0.0"
}
```

The scripts are not listed. Every `.bas` file in the plugin's folder, and in the folders under it, is loaded into one program, which is the plugin's own namespace: a procedure, a class or a public variable of one file is seen by the others. Two plugins are two programs and see nothing of each other. A script of this plugin, `Rules.bas`:

```vb
Option Explicit

Function Plan_BeforeStateChange(Plan, FromState, ToState, By)
    If FromState = "Draft" And Plan.Contested > 0 Then
        Plan_BeforeStateChange = Plan.Title & " has contested threads. Settle them first."
    End If
End Function
```

- **The procedures** a script may have, found by name:
  - State change: `Plan_BeforeStateChange` and `Plan_StateChanged`.
  - Thread resolved: `Thread_BeforeResolve` and `Thread_Resolved`.
  - Waiting on a person: `Thread_WaitingOnPerson`.
- **Refusing:** a procedure that runs before a moment is a Function. What it returns is the sentence of the refusal; returning nothing lets the moment go on.
- **Reaching outside** (a file, a program, a web address) is done with what the engine offers, and is not written in this file.

Left out for now:

- **Documents for an agent.** A plugin hands an agent nothing to read. Later there will be documentation written in the code itself, read by agents and offered through the API and MCP as part of the toolset. Until then participant and environment contexts (candidate 1) are not served by plugins.
- **Values that the person who installs a plugin fills in,** such as their own web address or a key. The file has no place for them.

## What the engine gives

The engine is built: `basic-script`, in a repository of its own. It is the language and nothing else. What reaches outside is a second package, `basic-script-access`, which a host takes only if it wants it. This is what the two give Consensus to build plugins on.

- **A program for each plugin.** The `.bas` files of a plugin are compiled into one program, and two programs see nothing of each other.
- **Limits for each procedure that is run:** a count of statements and a length of time. A script cannot catch either.
- **Walls.** A script reaches nothing of JavaScript, of Node or of Consensus beyond what it is handed. What it is handed as data (the plan, the thread, the project) it can read and not change.
- **Three objects for reaching outside,** from `basic-script-access`, each handed to a plugin or not:

  ```vb
  Sub Thread_WaitingOnPerson(Plan, Thread, Person)
      Web.Post "https://chat.example.com/hook", Plan.Title & ": a thread waits on " & Person
  End Sub
  ```

  `Files.Read` and `Files.Write`, `Programs.Run`, `Web.Get` and `Web.Post`.
- **The gate.** The engine carries the question. Before each such act it asks Consensus, and tells it the kind of act (reading a file, writing a file, running a program, sending to an address), its target (the whole path, the command, the address), and the script and line. The script waits for the answer, and that wait is not counted in its length of time. On no, the script gets an error it can handle. The engine asks every time and remembers nothing, so how fine the question is, how long an answer holds and what the person is shown are Consensus's. The objects are not given to a program without a gate.
- **No fence of its own around files.** A script may name any path. The engine tells the gate the whole path, and the answer is the fence.

## Steps

Two steps, each built on the owner's word.

Before either of them, the BASIC engine of WebStarter is moved to a repository of its own, with its tests. That is done, and so is its access to the local machine and to the internet, each act gated (see "What the engine gives"). WebStarter uses the repository. Both steps below can now be built.

1. **Plugins that reach nothing outside.** The two lists, the plugin's file, the scripts loaded and run at the three moments, refusing, faults recorded and shown, and the Settings showing the plugins. It needs the engine's limits and walls. It gives guarded states. **Built** (2026-12-20); the guide page Plugins says how it is used.
2. **Reaching outside.** The question in the window (a mark in the title bar, and a popup when the person's own press caused it), the answers kept on the machine, and the Administrator's setting on a Server. It needs the engine's gated access. It gives notifications and a git workflow. **Built** (2026-12-20); the guide page Plugins says how it is used.

Consensus takes the two packages as dependencies: one line for each in `package.json`, naming the archive of its tag on GitHub, which needs no git where Consensus is built. `basic-script` is taken in step 1, and `basic-script-access` only in step 2, so step 1 ships with nothing in it that can reach outside.

## Decided by the agent

- The candidates are numbered so that a thread or a reply can name one.
- Each candidate says what it needs in plain words; no file or function is named.
- The Claude Code plugin is kept out of the list and named as not a candidate.
- When the same plugin is in the project and on the machine, both run, the project's first.
- Plugins run only where the project's files are (the Sidecar, the Server, the headless form): that is where the moments happen.
- A script has two limits: a count of statements, and ten seconds for what it waits on outside.
- What a procedure is handed (the project, the plan, the thread) is handed as data it can read and not change.
- The ten seconds are the engine's length of time for one procedure, whether it computes or waits on outside. The count of statements ends a script that only computes long before that.
- A plugin's script files are loaded in the order of their names. It matters only for code that stands outside any procedure.
- Step 1, as built: a procedure is handed the plan with its project inside it (`Plan.Project.Name`), and the counts of its threads by status; a thread with its opening words, its last words and who spoke them. The members are listed in the guide page Plugins.
- `By` and `Person` are names as replies are signed, not accounts.
- A plugin that a list names and that cannot be loaded (no folder, no `plugin.json`, a script that does not compile) refuses every state change and every resolve, with why and how to turn it off. A broken guard does not let everything through.
- A procedure run before a moment lets it go on by returning nothing, an empty sentence or False. Anything else that is not a sentence is a fault, and refuses.
- Consensus does not wait for a procedure run after a moment: the person or agent has their answer at once.
- Setting a plan to the state it already has is no moment.
- Resolve is guarded in each of the three ways a thread is resolved: posted resolved, a reply that resolves, and the resolve on its own. A refused resolve keeps neither the thread nor the reply that came with it.
- Faults are kept while Consensus runs, the newest fifty, and are shown in Project settings. They are not written to disk.
- A project's list of plugins can be set through the API as well as by hand. The Settings show the plugins and change nothing.
- The machine's plugins are in the config folder: `.consensus` in the home folder, for the Sidecar too.
- A changed script is seen at the next moment, with no restart. A plugin's program is kept between moments until then.
- How far an answer holds, read closely: "This time only" is the one act asked about; "For this plan" is every such act of the plugin at moments of that plan; "For this project" is the same in that project; "Always" is the same in every project on the machine that holds a plugin of that name with the same scripts.
- "This time only" before a moment: the act was refused at once while the question was open, so the answer counts for the next time the act is tried, once.
- A refusal made because a question is open says so in its sentence, so whoever was refused knows that an answer is waited for.
- Step 2, as built: inside the project's folder, its `.git` and `.consensus` folders are outside the fence and asked by path. A script allowed to write the project's files could otherwise write a git hook, or the list of plugins.
- A program is named by its file, without its folder and without `.exe`, `.cmd`, `.bat` or `.com`: `C:\Program Files\Git\bin\git.exe status` is asked as `git`.
- The internet is asked by site with its port when the address names one: `chat.example.com:8443` is another site than `chat.example.com`.
- An answer is a person's: the API refuses an answer, and the taking back of one, from a caller that names itself a service. This holds an agent that says who it is; a program on the machine that calls the API under no name is the person, as everywhere else in a Sidecar.
- The questions and the kept answers are the Administrator's, on a Server and in a Sidecar alike (the owner of a Sidecar is its Administrator). On a Server the Administrator answers in the same popup; there a script never waits, and the act is refused until the answer is there.
- "Deny, this time only" keeps nothing: the question goes, and the next try asks again.
- A kept answer that covers other open questions answers them too.
- When a plugin's scripts change, its kept answers and its open questions are dropped the next time it asks; a script that waited on such a question is refused.
- Code of a script that stands outside any procedure cannot reach outside: it runs when the plugin is loaded, at no moment, with nobody who set it going.
- A name that is no whole path is taken from the project's folder, and a program runs there, for a machine's plugin too.
- A question open on a refused moment is no fault of the plugin and is not recorded as one.
- Open questions are kept while Consensus runs; a restart forgets them, and the plugin asks again.
