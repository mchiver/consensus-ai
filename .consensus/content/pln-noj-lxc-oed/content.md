# Consensus Philosophy

I want to have an exploratory conversation about the `Agent Feedback 2026-12-02` plan. Dont take any actions, I am just looking for your point of view.

I think that it is important to outline the underpinning rationale for the design of Consensus. I believe that, by accurately describing it, we will be able to either validate the existing design or come up with a better design.

## Promote the LLM from Assistant to Partner

One of the central tenets of Consensus is to treat the human-LLM workflow as a partnership rather than a director-assistant relationship. It is my belief that each participant in the workflow (You and Me) brings something important to the table.

**Settled:** The agent is to have a real say, and the rules change to give it one, such as an objection that is recorded and that the user must answer. How much say is a point on a spectrum of operating styles. At one end is vibe coding, where the agent is given wide discretion and autonomy. At the other is the coding assistant, where the agent only generates code and every other decision is the user's. The author's own place is in between: the agent is trusted to write efficient and correct code, and the user's guidance balances the decisions that keep the record usable over time.

I bring wisdom, experience, and a holistic understanding of the user experience. I know that the most direct or quickest solution is not always the best solution. Sussing out the architectural tradeoffs in a decision sometimes comes down to a feeling or intuition that is weighed against years of experience.

You bring the ability to manage and correlate a large amount of detail. In addition to your excellent implementation (coding) skills, you are able to keep track of sweeping changes and how they impact different areas of the codebase.

**Settled:** The agent holds nothing from one session to the next. Its side of the partnership is carried by the record Consensus keeps: the plans, their threads and the reports. The record is what makes the agent the same partner twice.

I want to explore both sides of this relationship so that we can model Consensus as an effective solution for User-LLM interaction. A successful solution will be one that successfully transmits comprehension between the participants.

**Settled:** Each side has a weakness, and each is the reason for a part of the design. The user's is resolving fast. The agent's is agreeing fast: given a direction, it tends to build it and to find reasons that it is right.

**Settled:** Comprehension has to travel both ways. The agent's reasoning is its part of the conversation and is kept as such. What the user's answers teach the agent is written into the Participant Context, where the user can read and correct it. Two ideas are recorded and not yet designed: an answer of "I don't care", apart from Resolve, for a thread with no meaningful effect on the project; and pushback from the agent when a matter it holds to be important is resolved quickly. How much pushback is appropriate is again a point on a spectrum.

## The Modus of Interaction

In the `Agent Feedback` plan, we identified a problem with how threads are being used to settle unknowns. At times, thread prose gets convoluted by addressing multiple issues at once. Furthermore, prose tends to sacrifice cohesion by using a type of referential shorthand that is difficultfor a biological to follow.

We came up with a hueristic to use a single thread to address a single issue and to avoid bundling multiple issues into a single thread.

We also introduced the concept of a structured thread containing clear sections.
The sections allow a biological to more easily classify and comprehend the issue being presented. Rather than trying to pack a lot of references into a single passage, we can properly expose the communicated concepts by fully stating them.

I wonder if it makes sense to formalize this structure and perhaps recommend a number of templates for different purposes. The primary way we use Consensus Threads today is to perform elicitation through a question and answer process. We use them in this way to provide structure to our communication which is difficult to manage within a flat console-based chat.

**Settled:** The forms are wording in the guides for now, informal and flexible, since it is not yet known exactly what is being built. They are built into the page later, once use shows which forms last.

**The templates:** There are four, one for each use the record shows. A **Decision** asks the user to choose: Question, Choices, Weight, Detail, Recommendation, This is wrong if. A **Departure** says where a build left its plan: what the plan says, what was built, why, and the wording the plan should have. A **Report** is the build log: what was built, how it was checked, Structure, To look at. A **Conversation** is the fourth, described below: the only one that asks the user for nothing.

**Settled:** A thread can be a conversation that decides nothing. It is marked as one, ends with a comment, and changes no text. It stays with the plan as a record of what was considered and what was learned. A malformed or irrelevant idea in a conversation has no consequence, so tangential ideas can be discussed without disturbing the cohesion of the plan. For now this is a template in wording and not a kind of its own.

## The Meta-Context

The need for a `Context / Changes` document was proposed. This caused me to consider if there are other maintainable contexts that can be used to improve comprehension and cohesion.

**Settled:** Context documents are added as the need appears, with no fixed set. One job for each is a good guide and not a rule; as an example: plans hold decisions, the Readme the project, Changes the events, a Participant Context a person or an agent, the Environment Context the machine. If this cannot be conveyed to an agent through its instructions, a predefined set is the fallback.

Ideas that come to mind:
- `Participant Context`: A context for each participant to track individual preferences, inclinations, and styles.
  - **Settled:** One document for each participant, each biological and each agent, since they will grow long. An agent's is written from what happened, not from how the agent describes itself. Their purpose is that the participants come to understand each other.
- `Environment Context`: A context to track details of the operating environment.
  - **Settled:** It belongs to the machine, not to the project.

Both kinds of context are shared between projects. Where they are stored and how they are maintained is out of scope here: it means keeping state that is not the project's inside a tool that is, most of all in Sidecar. It may become a separate service.

## The Parameters of Interaction

What this plan is reaching for is a system of parameters that describe the nature and structure of the interaction between a user and an agent. Those named so far:

- How much discretion the agent has, from vibe coding to coding assistant.
- How much the agent pushes back, when it disagrees or when a matter is resolved quickly.
- The forms a thread takes.
- The contexts that are kept, and for whom.
