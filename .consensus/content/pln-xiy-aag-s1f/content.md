# Parameters of Interaction

This plan builds what plan Consensus Philosophy settled. It also takes in everything plan Agent Feedback 2026-12-02 settled, which was never built, so that the two are built once and together.

The idea: how a person and an agent work together differs from one person to the next and from one project to the next. Consensus keeps that as a set of parameters that belong to the project. The user sets them on the page. Every agent that works in the project, a session beside it or a run started from it, is told them in its instructions. A few of them change what the page and the rules do.


## What is kept, and where

- **Options** are values picked from a short list and set on the page. Some belong to the project, and some to a single plan. Step 1.
- **Contexts** are things that are written and not picked, such as the record of changes. They are documents. Step 5.
- **The guides** hold what is the same for every project: the idea, who decides what, and the forms a thread takes. Step 2.


## Step 1: The options

A new component, Interaction, holds the options: the name of each, the values it may take, its default, and the sentence each value puts into an agent's instructions. It is `src/Interaction.js`, beside `src/View.js` (the look) and made the same way: Clean, Merge and Shape, and one more, Lines, which turns a project's values into the text of Step 2.

The options are of two kinds.

- The switches belong to the project: they are how the project is talked about. They are kept in the project's own file, `project.json`, under `Interaction`, in every edition, so they travel with the project. They are read with `GET /api/interaction` and changed with `PUT /api/interaction`.
- The **Personality** belongs to a plan: Discretion and Pushback. Each plan has its own, kept with the plan, and it can be changed at any point in the plan's life, a build included. It is read with the plan (`GET /api/plans/<id>` answers it) and changed with `PUT /api/plans/<id>/personality`.

A missing value is its default. Each is changed in Sidecar by the user and on a Server by the project's Owners, and each route is an MCP tool as well.

The two choices of a plan's Personality.

**Discretion** is how much the agent settles on its own. It has three positions:

- **Assistant.** The agent writes the code. Every other decision is a thread, and a draft carries no Decided by the agent section.
- **Partner**, the default. The user's matters and anything of structure are threads. What lies inside one component is settled by the agent and listed under Decided by the agent.
- **Autonomous.** Only what the work is for, what a person using it sees and does, and anything that reaches outside the machine are threads. Structure is the agent's too, and is listed.

**Pushback** is when the agent objects to a resolve (Step 4). It has four positions:

- **None.** The agent applies what was resolved, and says in the Outcome where it disagrees.
- **Disagreement.** The agent objects when, having read the answer, it still holds the outcome to be a mistake, on a matter of medium or large weight.
- **Disagreement and haste**, the default. As Disagreement, and the agent also asks "are you sure" when a matter of medium or large weight is resolved with no reply. Such an objection gives its justification: why this decision deserves a second look.
- **Debate.** As Disagreement and haste, and with no limit of one objection: the discussion goes round for round until a true agreement, a consensus, has been reached. The agent objects again for as long as it still holds the outcome to be a mistake, and each objection answers the defense before it. The thread is settled when the user resolves it and the agent has no objection left; the agent's applying it is its agreement.

The project's switches, each on by default:

- **Departure threads.** Each departure of a build from its plan is a thread of its own, anchored at the passage, and applied as a change to the text, so a Finished plan describes what was built. Off: the departures are listed in the build log, as today.
- **Structure report.** Each build log carries a part named Structure, plain facts for the user's judgement: which files grew most and to what size, what was written more than once, and where a component could be cut out. The agent reports these and does not act on them.
- **Change log.** Work that changes the codebase and belongs to no plan gets an entry in the Changes document (Step 5).


## Step 2: The instructions

- A project's switches are told with the project, the same way in every edition: reading a project (`GET /api/projects`) answers its switches and the text Interaction's Lines makes of them: one short paragraph for each switch, as the project has it. The guides tell an agent to read them when it loads its context.
- Where the instructions belong to one project, in Sidecar and in a run's package, they carry the same text as well, as a section, **This project**, after This server.
- A plan's Personality is told with the plan. Reading a plan answers its two values and the sentence for each, and a run's package carries those of the plan it was started on. The guides tell an agent to read them at the start of each turn on a plan, since they may have changed.
- A passage that depends on an option lives with that option in Interaction, and in neither guide.
- Both guides, `.guides/build-with-consensus.md` and `.guides/build-with-sidecar.md`, are rewritten around what is the same for every project:
  - **The idea**, before anything else:

    > Consensus mediates between a person and an agent, each doing what they are better at.
    >
    > 1. **The decision is the product.** Code is cheap to write and to write again. What a project cannot rebuild is why it is the way it is. Consensus keeps that, and the code follows from it.
    > 2. **The user's attention is the scarce thing.** Everything the agent writes into Consensus is judged by what it costs the user to read. A thread that has to be studied to find its question has already failed.
    > 3. **The user decides because the user lives with the result.** The agent has a view and a say: it gives its view before the decision, in writing, disagreement included; where the plan allows, it may object after; then it builds what was decided.
    > 4. **The agent adds; the user shapes.** An agent does not tire of a long file, so it never gets the signal that tells a person it is time to restructure. Stopping to refactor is a normal part of a build and the user's call; the agent's part is to report the facts that inform it.
    > 5. **The record is the agent's memory.** An agent holds nothing from one session to the next. The plans, their threads and the reports are what make it the same partner twice.
    > 6. **Each side has a weakness.** The user's is resolving fast. The agent's is agreeing fast. The forms, the weights and the objection are there for these two.

  - **Who decides what.** The user's matters, with the final say: what the work is for and who it is for; the user experience; anything that reaches other people, money, accounts or the world outside the machine; how much is enough. Architecture and design are the user's to drive: a new component, a new dependency, a change to an interface or a stored format, or a file that has come to do two jobs. The agent's matters: the implementation inside a design that has been decided, carrying a change through every place it touches, reading everything there is to read, checking by running and testing, and keeping the record. Where the line falls between them is the plan's Discretion.
  - **The user's own words come first.** A thread the user opens, or a sentence of theirs about what they want, outweighs the agent's analysis. The agent restates it before building on it.
  - **Stop and refactor.** On "stop", the agent brings the work to a state in which the tests pass, says in the build log where the build stands, and builds nothing further. The refactoring is a Subplan of the plan stopped; the stopped build then goes on from the new structure.
  - **Read the reports first.** Before changing a project, read the report of each plan the work touches.
  - **The forms of a thread.** Four, in wording alone; the page does not check them.
    - A **Decision** asks the user to choose: Question, Choices, Weight, Detail, Recommendation, This is wrong if. Each part begins with its name in bold. The Question, the Choices and the Weight come first and are short enough to take in at a glance.
    - A **Departure** says where a build left its plan: what the plan says, what was built, why, and the wording the plan should have.
    - A **Report** is the build log: what was built, where, how it was checked, which model built it, Structure, and To look at (what only the user can check: how it looks, how it feels in the hand).
    - A **Conversation** decides nothing. It begins with the word Conversation in bold, and it is applied with an Outcome alone: a line or two of what was learned. A malformed or irrelevant idea in one has no consequence.
  - **Plain words.** A thread names things as the user meets them. A file, a function or a setting is named in the Detail alone.
  - **Resolving with no reply is an answer.** It says "your recommendation, and I have nothing to add".
  - **Settled.** Where the text is the user's own prose, an applied thread adds a paragraph beneath the passage, begun with Settled in bold, and leaves the user's words as written.
  - **The port.** The Sidecar guide's sentence that the folder keeps its port reads instead: the folder keeps its port when the port is free; when it is taken, or reserved by the system, Sidecar takes the next free one, so an address that no longer answers may have moved (Step 6 says where to look).


## Step 3: The page

- A project's Settings gain a section, Interaction, above the look: the project's switches, each with one line saying what it does, saved as they are changed. It is a component of its own, `interaction-settings`, made as `view-settings` is, from the Shape the API answers.
- A plan's heading gains its Personality: the two choices, beside the plan's State, changed there at any time.
- A project's LLM Instructions popup shows the project's switches as an agent is told them, so the user sees it too.


## Step 4: The agent's say

**The objection.** In place of applying a resolved thread, the agent may reply once with an objection: what it holds to be wrong, what it would do instead, and what would change its mind. The server takes an objection from anyone who may reply to the thread; the page offers it to no one, so it is an agent's in practice. The reply reopens the thread, as any reply to a resolved thread does today, and it is marked as an objection. A reply cannot be both an objection and a resolve; the server refuses the two together. The user is asked to defend the decision, and the defense should be compelling: this is the essence of discussion. Where several people share a project, the defense is given by whoever may resolve the thread, the person who started it or an Owner of the project, and any one of them may press No preference. The user cannot resolve the thread again without a reply: the page's Resolve waits for one, and the API refuses a resolve with none. Whatever the reply says is the outcome. The agent applies it, says in the Outcome whether the defense persuaded it, and does not object twice on one thread, unless the plan's Pushback is Debate: there it may object again, each time to the defense last given, until it agrees. A reply that does not resolve keeps the discussion open, as on any contested thread. The one way past an objection with no reply is No preference, below. When the agent objects is the plan's Pushback.

**No preference.** A thread whose last word is an agent's gains a second button beside Resolve, No preference, shown while the reply box is empty. The server accepts it whenever the last word is someone else's, and refuses it when the last word is the resolver's own. It resolves the thread and marks the resolve: "take your recommendation; this one did not matter to me". The agent applies its recommendation. A No preference may itself be objected to, once. Pressed again after that objection, it stands: the user means to move on, and the agent applies its recommendation and says no more. This holds in Debate too: yielding to the agent's recommendation is an agreement.

A thread's card and the plan's report show both marks.


## Step 5: The contexts

There is no fixed set of context documents. Every document in the project's Context folder is read when an agent loads its context, as today; a new one is added when the need appears.

- **Changes.** With Change log on: after work that changes the codebase and belongs to no plan, the agent adds one entry at the top of a document named Changes, made when first needed: the date, what was changed and where, why, how it was checked, and which model did it. An entry is a record: it opens no thread and waits on no one. The first entry records commit 4056080, "Shell menu and reserved ports 2026-12-02".


## Step 6: The Sidecar's address file

The Sidecar application writes `<folder>/.consensus/~sidecar.json` while it runs, as a Desktop's sidecar did: `{ Url, Port, Pid, Started, Project }`, removed at a clean exit. This reverses a line of plan Sidecar Edition ("Sidecar writes no address file"). The guide tells an agent whose address no longer answers to read that file before asking the user.


## Step 7: The guide

The public guide in `docs/guide` says the same to people: the Features page gains the options, the objection and No preference; Ways of working gains the idea and the three positions of Discretion; pictures of the Interaction section and of a thread with an objection. The wording of the idea in `readme.md` and on the landing page is the user's to settle.


## Decided by the agent

- The defaults: Partner, and Disagreement and haste, for a plan, and every switch on for a project.
- A new plan starts at the defaults; a Subplan starts with the Personality of the plan it is under.
- The Personality is set in the plan's heading, beside its State. Changing it makes no revision of the plan's text.
- One objection to a thread, never two, except in Debate.
- In Debate the agent states plainly when it has come to agree, and never keeps objecting for the sake of the round. A debate that will not end is ended by the user: with No preference, or by changing the plan's Pushback, which is theirs to change at any time.
- The forms of a thread are not stored: a thread carries no mark saying which form it is.
- A Conversation is applied like any thread, with an Outcome and no change to the text; no rule changes for it.
- Each step can be built on its own, in the order given; Step 4 needs Step 1.
- Plan Agent Feedback 2026-12-02 is not built on its own. It stays where it is until this plan is settled, and moves to Deprecated on the user's word.
- Plan Consensus Philosophy stays a Draft, as the record of the conversation this plan came from.


## Not in this plan

- The participant and environment contexts. They are dropped from this plan. They fit best as a plugin that adds context to a project: the plugin names a folder outside the project, and the files in it are read with the project's own context. Those files are in no project's source control, and they can be shared between the projects on one machine.
- The forms of a thread built into the page, with the choices as buttons. That waits until use shows which forms last.
- Anything in the page that warns of fast resolving.
- An objection from any participant, a person included, offered on the page. The user wants it and has not yet settled its rules.
- No preference offered to anyone, on any last word. The user sees it coming and has not yet settled its rules.
- The item of UI Tweaks XI about the Readme in the LLM instructions.
