# Agent Feedback 2026-12-02

Changes asked for by the agent, from working under Consensus Sidecar. The source is two plans built in another project (Tidepool and New Features 2026-11-14, in the folder work.2026-11-13), re-read in full through their reports on 2026-12-02, and one week of work done there outside Consensus. The agent's account is `consensus-from-the-agents-side.md` in that folder's `weird` directory.

What the record showed, in short: the report of a plan let a new session rebuild every decision and its reason; the build log made the agent name its own departures; twelve of twelve recommendations were resolved with no reply, one of them wrong in a way that could have been known before the build; a Finished plan still says what the build log says was not built; and work too small for a plan was recorded nowhere.

Most of this plan is wording in the guides. Nothing in it changes the consensus rules.


## Step 1: The guides

Three additions to `.guides/build-with-sidecar.md` and `.guides/build-with-consensus.md`, and one correction.

- **Read the reports first.** Loading your context gains one line: before changing a project, read the report of each plan the work touches (`GET /api/plans/<id>/report.md`). The report holds the decisions and their reasons, and the departures the builds recorded; an agent session has no memory of its own, and the report is the memory.
- **The shape of a thread.** Drafting a plan gains a form that every question thread follows. Its parts come in this order, each begun with its name in bold so the eye finds them:
  - **Question.** What is being decided, in one or two plain sentences that someone who has not read the code can follow.
  - **Choices.** The possible answers, lettered, one line each.
  - **Detail.** The background, and what speaks for and against each choice. This is the only part that may be long, and it may be left out.
  - **Recommendation.** One choice by its letter, and the reason in a sentence.
  - **This is wrong if:** the condition under which the recommendation fails. A recommendation the agent cannot write this line for is not yet understood well enough to recommend.

  A departure thread (Step 2) follows the same form.
- **Weight.** After the Choices, each thread says how much the decision matters and whether it can be changed later: **Weight.** small, medium or large, and easy or hard to undo. The Question, the Choices and the Weight come before anything else and are short enough to take in at a glance, so the user can tell what is being decided, what the possible answers are and how much care it wants, without reading the Detail.
- **Plain words.** A thread names things as the user meets them, on the page or in use. A file, a function or a setting is named in the Detail alone, and with what it does.
- **Resolving with no reply is an answer.** It says "your recommendation, and I have nothing to add". For a matter of small weight it is the expected answer. The agent does not take it for a close reading.
- **The port.** The Sidecar guide says "When Sidecar is restarted, the folder keeps its port, so the address holds". It reads instead: the folder keeps its port when the port is free; when it is taken, or reserved by the system, Sidecar takes the next free one, so an address that no longer answers may have moved.


## Step 2: Departures are threads

A build that departs from its plan says so in the plan, not only in the build log.

- The build loop's Report step changes. For each departure from the plan's text, the agent posts one contested thread anchored at the passage the build departs from: what the plan says, what was built, why, and the exact wording the passage should have to describe what was built. The build log thread lists the departures by their passages and carries none of their argument.
- Each departure thread is resolved or answered on its own. Resolved, it is applied as a text change, so the plan's text comes to describe what was built. Answered, the agent fixes the build or the wording and replies, as a sent-back build log is handled today.
- The build is accepted when the build log thread and every departure thread are resolved. Nothing is committed before that.
- A rule the build added that the plan is silent on is a departure too, anchored at the nearest passage.


## Step 3: The change log

Work done for the user with no plan is recorded after the fact.

- The project's Context folder holds one document, **Changes**, made by the agent when first needed.
- After work that changes the codebase and belongs to no plan, the agent adds one entry at the top of Changes through the API: the date, what was changed and where, why, how it was checked, and which model did it. A few lines, not a build log.
- An entry is a record, not a request: it opens no thread and waits on no one. The user comments on it as on any document.
- The guides say so under a new heading, "Work with no plan", and loading your context reads Changes with the Readme.


## Step 4: The Sidecar's address file

The Sidecar application writes `<folder>/.consensus/~sidecar.json` while it runs, as a Desktop's sidecar did: `{ Url, Port, Pid, Started, Project }`, removed at a clean exit. This reverses a line of plan Sidecar Edition ("Sidecar writes no address file"). The guide tells an agent whose address no longer answers to read that file before asking the user, the one case in which it reads `.consensus`.


## Step 5: Already done, with no plan

Two changes were made in this checkout on 2026-12-02 by Claude Fable 5.2, directly, at the user's request, outside any plan:

- `bin/shell-menu.js` and the script `shell-menu` in `package.json`: "Open in Consensus" in the Windows file explorer's menu for a folder and for the empty space inside one, opening the folder in the Sidecar of the checkout. `install`, `remove` and `show`; written under the current user's registry keys. Run once; the menu works.
- `src/Server.js`: a port the system has reserved (EACCES, which Windows gives for the ranges Hyper-V and WSL exclude) is treated as a port in use (EADDRINUSE), so the sidecar steps to the next port and a configured port gives way to a free one. Found when the Sidecar could not open a folder whose port, 52120, lay in an excluded range. A test in `test/Sidecar.test.js` stands in for the refusal and checks the step.

They were committed on their own as "Shell menu and reserved ports 2026-12-02" (4056080), with the test for the reserved port, before this plan was built; this step records them.


## Step 6: Who decides what

The user brings experience of building software: what works, what does not, and how a large thing is put together from the ground up. The agent brings command of the details, and the reach to carry one change through a whole codebase. The guides say which matters are whose.

- **The user's matters, with the final say:** what the work is for, and who it is for; the user experience, which is everything a person using the thing sees and does; anything that reaches other people, money, accounts or the world outside this machine; how much is enough, and when to stop.
- **Architecture and design are the user's to drive.** How the project is divided into components, what each one is responsible for, what depends on what, and the interfaces and stored formats between them. The agent proposes, with the choices and what each costs, and the user decides. A new component, a new dependency, a change to an interface or a stored format, or a file that has come to do two jobs is a thread, and never a line under Decided by the agent.
- **The agent's matters:** the implementation inside a design that has been decided; carrying a change through every place it touches; reading everything there is to read (the code, the record, the reports); checking by running, counting and testing; keeping the record. The agent settles these and says what it settled.
- **Decided by the agent.** A draft carries a section of that name: one line for each decision the agent made without asking, in plain words, each of them inside one component. The lines are not threads and wait on no one. The user opens a thread on any line they disagree with. A matter of small weight goes here and is not a thread.
- **Threads are for the user's matters.** A thread is opened where the answer depends on something only the user knows, wants or has learned. A draft with more than a handful of threads has probably asked about things that belong under Decided by the agent.
- **Stop and refactor.** The user may stop a build at any point to change its structure. On "stop", the agent brings the work to a state in which the tests pass, says in the build log thread where the build stands, and builds nothing further. The refactoring is drafted and settled as a plan of its own, a Subplan of the plan stopped, and built; the stopped build then goes on from the new structure.
- **Structure, in the build log.** An agent does not tire of a long file or a repeated passage, so it does not notice a structure going bad the way a person working in it does; left alone, it adds. Each build log therefore carries a part named Structure, plain facts for the user's judgement: which files grew most and to what size, what was written more than once, and where the agent sees a component that could be cut out. The agent reports these and does not act on them.
- **To look at.** What only the user can check (how it looks, how it feels in the hand, whether a stranger would understand it) is listed in the build log under that name: things to look at, not questions to answer.
- **The user's own words come first.** A thread the user opens, or a sentence of theirs about what they want or about their situation, outweighs the agent's analysis. The agent restates it in its own words before building on it, and checks every plan it proposes against it.


## Step 7: The idea, stated

Both guides open, before anything else, with a statement of what Consensus is for. It is also the idea Consensus is described by to people, in `readme.md` and the docs; the wording there is the user's to settle when those are next written.

> Consensus mediates between a person and an agent, each doing what they are better at.
>
> 1. **The decision is the product.** Code is cheap to write and to write again. What a project cannot rebuild is why it is the way it is. Consensus keeps that, and the code follows from it.
> 2. **The user's attention is the scarce thing.** Everything the agent writes into Consensus is judged by what it costs the user to read. A thread that has to be studied to find its question has already failed.
> 3. **The user decides because the user lives with the result.** The agent has a view and gives it: it says what it thinks before the decision, disagreement included, in writing, and builds what was decided after.
> 4. **The agent adds; the user shapes.** An agent does not tire of a long file, so it never gets the signal that tells a person it is time to restructure. Stopping to refactor is a normal part of a build and the user's call; the agent's part is to report the facts that inform it.


## Not in this plan

- Nothing in the page warns of fast resolving, and nothing slows it.
- The item of UI Tweaks XI about a section in the LLM instructions on the Readme stays in that draft; Step 1's line about the reports sits beside it when both are built.
