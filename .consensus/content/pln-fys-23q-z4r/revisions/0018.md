# Basic-Script Integration

## Purpose

To uncover where BasicScript can do more inside Consensus. This plan is a survey: it lists the opportunities, says what each would give a person and what it needs, and settles which come first. It starts from an object model of Consensus, in the way of the Office applications, and every opportunity is written against it. It builds nothing itself. Each opportunity that is chosen becomes a Subplan of this plan, designed and built on its own.

## Where the integration stands

Consensus runs the BasicScript engine at 0.1.4, and About shows the version.

- **A plugin** is a folder of BASIC scripts, the project's or the machine's, switched on in Project settings.
- **Three moments** run a plugin's procedures: a plan's state changes, a thread is resolved, a thread starts waiting on a person. Before the first two a script may refuse, with a sentence.
- **What a script is handed** is the plan, the thread and the project, to read and never to change.
- **Reaching outside:** files, programs and the internet, each asked of the person first.
- **Debugging:** in a Sidecar, Debug opens the plugin in the Studio, which holds a script at a line during a real moment.

So a plugin today can refuse, and can tell the world outside. It cannot do anything in Consensus, is never started by a person, and shows nothing on the page.

## What the engine has that Consensus does not use

- **Forms.** A script can describe a form with text boxes, buttons, lists and tables, drawn in a place of a web page.
- **Automatable Subs.** A script marks the procedures that are meant to be called from outside, and the host can list them.
- **Events from the host.** A script can listen to an object of the host and be called when something happens to it.
- **Objects to act through.** A host can hand a script an object whose methods do things, behind the same question to the person that guards files and programs.
- **The Studio in a page.** The editor and debugger as a library, inside the application's own window.

## The Consensus object model

What a script writes against is specified in a plan of its own, Consensus Object Model: the objects of Consensus, their properties, methods and events, each over one operation. That plan comes first. This one waits on it and is taken up again once the model is settled; everything below is written against it.

## The whole picture

What a plugin is once everything below is built, told through one plugin. The nine opportunities are the parts of one system, and the number in brackets says which part is at work. Every name of a procedure or an object here is for illustration; each is settled in its own Subplan.

### How it fits together

A plugin's code runs for one of three reasons: something happened in Consensus (a moment), a person pressed something (an interface element), or an LLM asked (a tool). Whichever it was, the code is handed what it is about, to read, and one object to act through. It may show a form. Whatever it does in Consensus goes through the same rules as a person's act, and whatever it does outside is asked of the person first.

```
   something happens        a person presses        an LLM asks
      (a moment)          (an interface element)      (a tool)
           \                       |                     /
            +----------- a procedure of the plugin -----+
                                   |
        reads: the plan, the thread, the project, its own settings
        acts:  in Consensus, and outside once the person allows it
        shows: a form
```

### One plugin: House Rules

A team wants its plans kept to a few rules of its own, and its release notes written without anyone remembering to.

A plugin is written by the people of a project, for their own project. It travels with the repository, or is copied as a folder to another project. Plugins made to be given to strangers are not designed in this plan, and nothing in it is written so as to shut them out.

- **Started (9).** In Project settings, New plugin makes the folder "house-rules" with a script to fill in. The team starts from the example "Guarded states" that comes with Consensus.
- **Its settings (7).** Project settings shows the plugin's own values, and the team fills them in: the words a plan may not use, the days a thread may wait, the document the release notes go to. Another project uses the same plugin with other values.
- **It hears (1).** When a thread is opened, the plugin looks for a recommendation in it and refuses the thread without one, with a sentence that says why. When a plan goes to Plan, it refuses while a thread is contested, as a plugin can today.
- **It acts (2).** When a plan is set to Finished, the plugin adds a line to the release notes document: the plan's title and its date. When a thread comes to wait on a person, it replies with the team's reminder. Each of these reads "house-rules by" the person whose act set it off.
- **It is pressed (3).** A plan's menu has a new entry, Check house rules, connected to a routine of the plugin. Beside the state picker is a button, Finish, connected to a routine of one line.
- **It shows (4).** Check house rules opens a form: a table of what it found, each row with the passage and the rule, and a button that opens the thread. A button, Back to Draft, asks why on a small form, sets the state and opens a thread with the answer.
- **An LLM asks (5).** The plugin's function that checks a wording against the rules is offered to every LLM run and agent session as a tool, so an agent checks its reply before it posts it.
- **An LLM is told (6).** Before a task's package is made, the plugin adds the team's house rules to it, and the notes each person keeps on their own machine, outside the project.
- **It is written here (8).** Edit, on the plugin's row in Project settings, opens its scripts in the Consensus window. A breakpoint holds the script while a real plan is being set to Finished.

### What the script looks like

One procedure of it, for the moment a plan is Finished:

```vb
Sub Plan_StateChanged(Plan As PlanInfo, FromState, ToState, By)
    If ToState <> "Finished" Then Exit Sub
    Dim notes As String
    notes = Settings("ReleaseNotes")                         ' (7) the plugin's own value
    Consensus.Project.Documents( notes ).AppendLine "- " & Plan.Title & ", " & Date   ' (2) an act in Consensus
End Sub
```

### What the picture shows

- **Acting (2) is the part the others lean on.** A pressed routine, a form's button and a tool are all worth little while a script can only read.
- **Interface elements (3) and forms (4) are the two parts with a face,** and they meet: an element opens a form, and a form's button is an element of a kind.
- **Three parts are about the person who writes a plugin** and not the one who uses it: starting one (9), its settings (7), and the Studio in the window (8).

## The opportunities

Each is named for what a person would get. Their order is not settled. Each is first described in full, and the order is decided from that.

### 1. More moments

The events of the object model. Today a plugin hears three things: a plan's state changes, a thread is resolved, a thread waits on a person.

Every operation of Consensus that changes something is a moment. Each has a procedure before it, which may refuse, and one after it, named on the object it happens to. The table is in the plan Consensus Object Model, under The events.

- **Today's five procedures stay,** with their names and their arguments, so a plugin written today runs unchanged.
- **No moment that nobody sets off.** A plugin runs only when a person or an agent does something. There is no daily or timed moment.
- **What a moment costs.** A procedure before an operation holds that operation until it returns, for everyone, under the limits a procedure has today: a million statements, ten seconds. A plugin that cannot be loaded refuses every operation it could have refused, as today.
- **Needs:** one place where every operation passes, at which the procedures are found and run, and the objects of the model to hand them.
- **Size:** medium.

### 2. Plugins that act in Consensus

The methods of the object model, and the properties that can be set. Today a script can only read what it is handed and say no.

A script may call every operation Consensus has, except the two that are a person's alone: answering a plugin's question and taking an answer back. It reaches them as an LLM does through the API and MCP: the model is made over the one definition of the operations, and each member performs one of them, so the same rules hold and the same refusals come back. A refusal is an error in the script, with the sentence, which the script may handle and go on.

- **Whose name an act carries.** Every reply, state change and revision in Consensus has a name on it. A plugin's act carries the name of the person whose act set the procedure off, with the plugin named beside it, as an agent's is: "house-rules by andre". The plugin can do what that person may do, and no more.
- **Whether the person is asked.** A plugin is asked about before it reaches a file, a program or the internet. For acts in Consensus it is asked about once for each kind of act, in one sentence: "house-rules wants to change threads. Allow?" The kinds are the groups the operations fall into: plans and documents, threads, the tree, runs, projects, plugins, LLM connections, accounts, the Server. The answer is kept as the answers about files are, and until there is one the act fails as a file does.
- **Before a moment, a script does not act.** A procedure run before a moment can read and refuse. An act in it is a fault. Otherwise a refused state change could leave a reply behind it.
- **Acts set off moments.** A state set by a script is a state change, and plugins hear it. Two rules keep this from running without end: a plugin does not hear its own acts, and an act made while answering another plugin's act is refused at the third step.
- **Needs:** the objects of the model, in the server and in the page, and the name an act carries through to the reply or revision it makes.
- **Size:** medium.

### 3. Interface elements of your own

A person adds menu entries and buttons to the Consensus window. Each is connected to one routine of a BasicScript plugin.

**What a person sees.** Project settings has a section, Interface elements: a list of the elements in the project, each with its label, where it shows and the routine it calls, and a New element button. A new element is filled in on a small form:

- **Label and icon:** what the entry or the button says. The icon is picked from the ones Consensus has.
- **Place:** where it shows. For entries, the places are a plan's menu (where New Comment, New subplan and Report are), a thread's menu, the menu of a row of the tree and the application menu in the title bar. For buttons, they are a plan's heading beside the state picker, the title bar, a thread's card and the foot of the tree.
- **Shows when:** always, or only for some states of the plan, only for a plan or only for a document, only to an Owner.
- **Routine:** picked from the routines of the project's plugins.

Saved, the element is in the window at once, for everyone who works in the project. An element looks like the entries and buttons Consensus has of its own, and it is told apart by a small mark, so that nobody takes a project's button for a part of Consensus.

**The routine.** A public Sub of a plugin, with no parameters. What the press was on, it reads from the window:

```vb
Sub Finish()
    Consensus.Window.Plan.State = "Finished"
End Sub
```

An element is never connected to a function of Consensus directly. A script can call them, so a button that sets a state is a routine of one line, and there is one way for an element to do anything. A fault in a routine shows a sentence and is listed under the plugin, as a fault at a moment is. Where a routine runs is decided with forms, in section 4.

**Two places an element is written down.** In the project: made on the form above, connected to a routine of one of the project's plugins. In a plugin: A plugin's folder may hold elements beside its scripts, in the same form as the project's. They show while the plugin is switched on and go when it is switched off, and the list in Project settings shows them with the plugin's name.

**How it is kept.** An element does one thing: it calls one routine.

An element is a few lines of the project's file, so it travels with the repository:

```json
{ "Label": "Finish", "Icon": "check", "Place": "plan-heading",
  "When": { "States": [ "Working" ], "Role": "Owner" },
  "Plugin": "house-rules", "Routine": "Finish" }
```

**What it needs from the rest.**

- From opportunity 2: everything. What an element does is an act of a script, so acting is built first.
- From opportunity 4: a routine that wants to ask or to show something has only a sentence until there are forms.
- From the engine: nothing new. A routine is found by its name, as a moment's procedure is. The engine's Automatable mark is for a Sub of a class, and a routine is a Sub of a module.

**Size:** medium. The parts are: the eight places in the window that take elements, the form in Project settings, and the calling of a routine.

### 4. Forms: a plugin with a face

A plugin shows a form of its own in the Consensus window: a question, a table of what it found, a few boxes to fill in.

**What a form is.** The engine has forms: a `Page` block in a script, with text boxes, buttons, lists and tables, and procedures for what a person does on it. The Studio has a designer for them.

```vb
Page WhyDraft
    Title = "Back to Draft"
    Label lblAsk
        Caption = "Why is this plan going back?"
    End Label
    TextBox txtWhy
    End TextBox
    Button btnOk
        Caption = "Set to Draft"
    End Button

    Sub btnOk_Click()
        Consensus.Window.Plan.State = "Draft"
        Consensus.Window.Plan.Threads.Add "", txtWhy.Text
        Close
    End Sub
End Page
```

**Where a form shows.** In a popup of the window, like the popups Consensus has of its own, in Consensus's light or dark look.

**Where the script runs.** A routine that was pressed runs in the page, in the window of the person who pressed, and its forms with it. The procedures of a plugin's moments run in the server, as today. In the page, a script's `Consensus` calls go through the API as that person, and what reaches outside (`Files`, `Programs`, `Web`) goes through the server and its questions.

**What follows from that.**

- A form is shown by a routine that was pressed. A procedure at a moment cannot show one: it refuses with a sentence, as today.
- The part of a plugin in the page and the part in the server are the same scripts, run twice. They share no values.
- The page loads the engine and its forms runtime when a project has an element, and not before.

**What it needs from the rest.**

- From opportunity 3: an element is how a form gets opened.
- From the engine: nothing new. It runs in a browser today, and its forms runtime draws a form in a place the page gives it.

**Size:** medium.

### 5. Scripts as tools for LLM runs

A plugin's function is offered to an LLM run as a tool, and over MCP to an agent session.

- **Gives:** an agent that can ask the project's own questions: "which plans touch this file", "is this wording allowed here".
- **Needs:** how a function describes itself and its arguments to a model, and which runs may call it.
- **Size:** medium. Consensus already offers its operations as tools from one definition.

### 6. Scripts that shape what an LLM is told

A plugin adds to, or cuts from, what a task packages for a run, and adds context that belongs to a person or to a machine and not to the project.

- **Gives:** the Readme's open item "participant and environment contexts, as a plugin": a folder outside the project, shared between projects.
- **Needs:** a moment before a package is made, and what a script may change in it.
- **Size:** medium.

### 7. Settings of a plugin

A plugin has values of its own that a person sets without editing a script: a channel's address, a limit, a list of names.

- **Gives:** one plugin used in several projects, each with its own values.
- **Needs:** where the values are kept, and a way to edit them. With forms (4) the plugin draws its own; without, a plain list of names and values in Project settings.
- **Size:** small without forms.

### 8. The Studio inside Consensus

A plugin's scripts are edited and debugged in the Consensus window, with no second program to install and name.

- **Gives:** writing a plugin without leaving Consensus, in every edition and not the Sidecar alone.
- **Needs:** the Studio's library built and shipped with Consensus. It is not in the engine's npm package today, so this waits on the engine's side.
- **Size:** large, and part of it is work in basic-script.

### 9. Starting a plugin

A **New plugin** entry in Project settings makes the folder, its plugin.json and a script with the procedures to fill in, and a few plugins that are ready to use come with Consensus.

- **Gives:** a first plugin in a minute, and examples to read.
- **Needs:** which examples. They are best written after 1 to 3, so that they show more than a refusal.
- **Size:** small.

## What this plan leaves out

- Anything in the engine, its Studio or its forms that is not for Consensus. That work is planned in basic-script's own project.
- Plugins made for strangers: published, installed by name, kept up to date. They ask for versions, for names that never change and for a way to trust a plugin one did not write, and what they need is clearer once a few plugins exist.
- Scripts inside a plan's text, run as the plan is read. It would make a plan something other than a document a person wrote, and nobody has asked for it.

## Decided by the agent

- Each chosen opportunity is a Subplan of this plan, with its own threads and its own build. This plan is Finished when the list has been gone through, built or set aside.
- The order of the Subplans is decided once each opportunity is described in full: first the whole, in The whole picture, then each part in its own place, one a turn, beginning with interface elements.
- An opportunity that is set aside stays in this text, with the reason.
- A routine behind an element takes no parameters and reads what the press was on from Consensus.Window.
- A form shows in a popup of the window. Panels that stay open are left for later.
- A script does not act in a procedure run before a moment: it reads and refuses there.
- A plugin does not hear its own acts, and an act made while answering another plugin's act is refused at the third step.
- Small repairs found on the way are done as work with no plan and recorded in Changes, not listed here: the plugin author's guide names the command line runner without the package's scope, and About reads the engine's version from the installed package because the engine does not say its own.
