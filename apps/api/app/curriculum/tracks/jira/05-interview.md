---
title: Interview preparation
level: advanced
---

## How agile and Jira questions are asked
Few interviews are only about Jira. The questions come up in talks for developers, testers, analysts, product owners and scrum masters, often after the technical part. The interviewer wants to learn three things: do you know the terms, have you really worked this way, and do you use judgment or repeat rules?

### Three kinds of questions

| Kind | Example | What helps |
|---|---|---|
| Terms | "What is the definition of done?" | one exact sentence, then an example |
| Experience | "Tell me about a sprint that failed." | a real case with your own part in it |
| Judgment | "The manager adds work every day. What now?" | reasons, options and a first step |

For experience questions, tell the situation in two sentences, then what **you** did, then the result and what you learned. Do not say only "we". Do not blame people. A story in which something went wrong and improved later is stronger than a perfect one.

For judgment questions, start with a question or a cause. "First I would find out why the work is so urgent" sounds like someone who has done it. "Scrum does not allow that" does not.

### Pairs that people mix up

| Pair | The difference in one line |
|---|---|
| Agile and Scrum | values, and one framework that follows them |
| Product backlog and sprint backlog | everything ordered, and the goal and plan of this sprint |
| Definition of done and acceptance criteria | for every item, and for one item |
| Review and retrospective | the product, and the way of working |
| Velocity and throughput | points per sprint, and items per week |
| Lead time and cycle time | from the request, and from the start of work |
| Status and resolution | where it stands, and how it ended |
| Severity and priority | how bad, and how soon |
| Epic and version | a goal, and a release |
| Condition and validator | hides the move, and checks the input |

### Statements that are not true

Interviewers like to say something wrong and watch your reaction. These are common:

- "The scrum master runs the daily scrum." It belongs to the developers, and they can hold it alone. The scrum master makes sure that it happens and stays short.
- "Story points are part of Scrum." The framework does not mention them.
- "No change is allowed in a sprint." Details and scope may change with the product owner. What must be protected is the sprint goal.
- "Kanban has no rules." It has explicit rules and limits on open work.
- "Agile teams do not write documents." They write what is useful, and no more.
- "A sprint ends when all items are done." It ends on its date.
- "The product owner accepts the work in the review." The review is a talk about the result with interested people. Good teams check items during the sprint.
- "Higher velocity means a better team." It is a private scale.

Correct such a statement in a friendly way and give the reason.

### Questions about the tool

If the role includes Jira administration, expect small practical tasks: write a query, explain why a card is missing on the board, say why two reports differ, design a workflow for a given team. Speak while you think. For "the card is missing", list the causes in order: the status is not mapped to a column, the filter of the board leaves it out, the item is still in the backlog or a future sprint, you lack the permission, or a quick filter is active.

### Questions that you can ask

Good questions at the end show that you know what matters: "How long does a change usually take from the start to production?" "Who decides the order of the backlog?" "What did the last retrospective change?" The answers also tell you if you want to work there.

### Exercise

Answer in under a minute: "What is the difference between Scrum and Kanban, and when would you use which?"

### Solution

"Both make work visible and improve it step by step. Scrum has fixed sprints with a goal, three defined roles and regular meetings. It fits product work that we can plan in small steps and want feedback on. Kanban has no sprints. It limits the open work in each step and manages the flow, so it fits work that arrives without warning, such as support. My last team did product work in sprints, but used a limit on the review column, because reviews were our bottleneck."

The answer names what they share, the difference, when to use each, and one real experience.

### Key points

- Define a term in one exact sentence, and then give an example from your work.
- In stories, say what you did yourself, what came out of it, and what you learned.
- For judgment questions, look for the cause first and do not quote rules.
- Know the pairs that people mix up, above all done and criteria, review and retrospective, status and resolution.

### Questions

Question: Who runs the daily scrum, and what is it for?
Answer: The developers own it. In at most 15 minutes, they check the progress toward the sprint goal and adapt the plan for the day. The scrum master makes sure it takes place and stays useful. It is not a status report to a manager.

Question: Tell me the reasons why a card may be missing on a Scrum board.
Answer: The item is not in the running sprint, its status is mapped to no column, the board's filter excludes it, or a quick filter is active. It may also be that I lack the permission to see it. I would open the item by its key and compare its status, sprint and project with the board settings.

Question: Do you still need testers in a team with a definition of done?
Answer: Yes. The definition of done says what must be true, and someone needs the skill to check it. In a good team, testers work with developers from the start of an item, help to find cases, and automate checks, so testing is not a separate phase at the end.

Question: What would you improve first in a team that is new to you?
Answer: I would first watch for a sprint or two and look at the data: how long items take, where they wait, and how many bugs reach users. Then I would propose one change for the biggest problem, agree on how we see whether it works, and review it in the retrospective.

## Scenarios with full answers
Scenario questions have no single right answer. A strong answer names the likely causes, asks for the missing facts, proposes a first small step and says how you would notice that it works. Read each case, give your own answer aloud, and only then read the solution.

### A frame for any case

1. Say what the real problem is in one sentence.
2. Ask one or two questions, or state what you assume.
3. Name two options with their costs.
4. Choose one and give the first step for tomorrow.
5. Say what you will measure or look at afterwards.

Two warnings. Do not solve a problem between people with a new field in Jira. And do not answer every problem with another meeting.

### The frame used on one case

The case: "Reviews take four days. The developers say that they have no time for them. What do you do?"

1. **The problem.** Finished code waits, so every item takes four days longer than needed. That the developers have no time is a symptom, because they do have time to start new work.
2. **Questions.** How many items are open per person? How large are the changes? Can everyone review, or do all reviews wait for one senior person? I assume three open items each and one main reviewer.
3. **Options.** A fixed review hour each day is easy to start, but adds one more meeting. A limit on the review column touches the cause, and some people will not like it at first.
4. **Choice and first step.** I propose a limit of three cards in Review for two weeks. When it is full, everyone helps there before new work starts. We also agree that a change should be small enough to read in half an hour, and that every developer may approve.
5. **Check.** We look at the time that cards spend in Review, before and after. If it falls below one day, we keep the limit. If not, the size of the changes is the next thing to look at.

Notice what makes this answer strong. It has a number at the beginning and at the end. The trial is short, so it is easy to agree to. And the assumption is said aloud, so the interviewer can correct it.

### What weak answers have in common

- They name a rule and not a cause: "In Scrum, this must not happen."
- They blame: "The developers have to be more disciplined."
- They change five things at once, so nobody can tell what helped.
- They leave out the people who are affected. A change that the team did not agree to disappears after two weeks.
- They end without a check.

If the interviewer adds a new fact, such as "The senior person is the only one who knows this code", do not defend your first answer. Say what changes. Here, the first step would be to review in pairs, so that a second person learns the code.

### Exercise

**The sprint that never finishes.** In each of the last five sprints, about 40 percent of the planned items were not finished. The team is annoyed and works in the evenings. What do you do?

### Solution

The team takes on more than it can finish. The interesting question is why. I would open the last sprint reports and sort the unfinished items into groups: too large, blocked by others, pushed out by added work, or started late. Then I look at how many items were in progress at once.

The first step is in the next planning: plan about 60 percent of the usual amount, in smaller items, and with one sprint goal. The team pulls more work in when it is finished early. If added work was the main cause, I would show the product owner how much it was and reserve room for it. Evening work hides the problem, so it should stop. After two or three sprints, I expect most planned items to be done. If not, the cause was a different one, and we look again.

### Exercise

**Urgent requests.** The head of support sends a developer five "small urgent things" a day by chat. The sprint goal has been missed twice. The head of support is unhappy too. What do you do?

### Solution

I would not start by forbidding it. The requests probably come from real users. For one week, all requests go into Jira with a simple type or label, so we can see how many there are, how long they take and how many were really urgent.

Then the product owner, support and the team agree on three things: what "urgent" means, with two examples, one place to ask, and one person per day who handles these requests while the others stay with the sprint goal. The plan gets smaller by the time this takes. In the retrospective we look for repeated requests. If ten of thirty are "please reset an address", support needs a button for it. If such work is more than half of everything, a Kanban board fits the team better than sprints.

### Exercise

**A new release date.** The management has announced a feature for May 1. By your forecast, the team is finished around June 1. It is February. What do you say?

### Solution

I would say it now and with numbers, because in February there are still choices. I show what is left, what we finish per week, and the range: "With the present scope, May 1 has a chance of less than 10 percent."

Then I bring options. We can reduce the scope: which parts must users have on May 1, and which can follow? We can release to a small group on May 1 and to all in June. We can remove other work from the team. More people is the weakest option, since new colleagues need help first and slow the others down for weeks. I would recommend the smaller scope and prepare a list with the product owner. What I would not do is to agree and hope, or to drop the tests. After the decision, I report the forecast every week, so nobody is surprised in April.

### Exercise

**The Jira cleanup.** You take over a site with 90 projects, 400 custom fields and 60 workflows. Teams say that Jira is slow and confusing. Where do you begin?

### Solution

I would first find out what hurts most, by watching five people from different teams create and move an item. Next I collect facts: projects without any change in a year, fields that are used on few items, workflows that are used by one project, and rules that fail.

I start with steps that nobody misses and that can be undone: archive dead projects, limit the context of rarely used fields, and take fields off the create screen before I delete anything. Then I agree on two or three standard workflows with the teams, and move projects over one at a time, beginning with a team that wants it. I always look at board columns, filters and automation after a move. For the future, each new field or status needs a reason and an owner. I would measure success by the time it takes to create an item and by the number of questions from users, not by the number of deleted fields.

### Exercise

**Points as a target.** A new director wants each developer to finish at least 10 points per sprint and asks you for a report per person. How do you react?

### Solution

I ask what worries the director. Usually it is something like "I do not see if we get faster" or "I fear that one person does not contribute". Those are fair concerns, and the report answers neither.

Then I explain what would happen. Estimates rise, people choose easy items, and nobody reviews or helps, because this earns no points. The number improves and the product gets worse. I offer something better: the trend of cycle time and releases for the team, bugs that reach users, and whether the goals were met. If there is a problem with one person, the team lead should talk with that person and look at real work. If the director still insists, I ask for a trial with a clear question and an end date, and we look at the side effects together.

### Key points

- Name the real problem first, and ask for the facts that you need.
- Offer options with their costs, choose one, and give a first small step.
- Bad news about a date belongs at the beginning, together with choices.
- Data about work is for improving the system and not for ranking people.
- Say how you will notice that the change helped.

### Questions

Question: A developer says that the daily meeting is a waste of time. What do you do?
Answer: I ask what makes it useless for them and watch the next few. Often it has become a round of reports. I would try walking the board from right to left, asking what each card needs in order to be finished, and moving long discussions to the people concerned. If there is really nothing to coordinate, the team may be too large or work on unrelated things.

Question: The product owner is never available. What are the effects, and what do you try?
Answer: Questions wait, the team guesses, and the wrong things get built. I would show the waiting time and one expensive example to the product owner. Then I would propose fixed short slots several times a week and a clear rule about which decisions the team can make alone. If the person has no time at all, someone else must get the role with real power to decide.

Question: Two senior developers disagree about an estimate, 3 against 13. The meeting has lasted ten minutes. What do you do?
Answer: I ask each to describe the steps they have in mind, because they probably see different work. If the question is technical and open, we create a spike with a time limit. If the item is too large, we split it. An average would only hide the disagreement.

Question: The team wants to stop estimating. Is that a good idea?
Answer: It can be. If items are small and similar, counting them gives a forecast that is about as good, and time is saved. But the talk during estimation finds misunderstandings, so I would keep a short refinement in which each item is discussed and split. I would try it for a few sprints and compare the forecasts.
