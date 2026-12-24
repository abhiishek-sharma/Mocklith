---
title: Scrum, Kanban and good stories
level: intermediate
---

## Scrum: roles, events and lists
**Scrum** is a small framework for building complex products. It gives a team a fixed rhythm: plan a little, build it, show it, improve, and start again. The rules fit on a few pages, and interviews ask for them exactly.

### The sprint

A **sprint** is a fixed period of one month or less. Two weeks is common. Every sprint has one **sprint goal**, a sentence that says why this sprint is worth doing, such as "A buyer can return one item without calling us". A new sprint starts right after the last one ends. The length stays the same, so the team learns how much fits.

### Three roles

A Scrum team is small, usually ten people or fewer, and has three kinds of responsibility.

| Role | Responsible for | Does not |
|---|---|---|
| Product owner | the value of the product and the order of the backlog | tell people how to build it |
| Scrum master | Scrum being understood and working, and removing obstacles | assign tasks or act as the boss |
| Developers | how the work is done, its quality, and the plan for the sprint | wait for someone to hand out work |

"Developers" means everyone who builds the product, including testers and designers. The product owner is one person and not a committee, because a list needs one final decision about its order. The team manages itself: it decides who does what.

### Five events

The sprint itself is an event that contains the others.

| Event | Question it answers | Longest time for a one-month sprint |
|---|---|---|
| Sprint planning | Why, what and how in this sprint? | 8 hours |
| Daily scrum | Are we on the way to the goal, and what do we change today? | 15 minutes, always |
| Sprint review | What did we build, and what should come next? | 4 hours |
| Sprint retrospective | How can we work better? | 3 hours |

For a two-week sprint the meetings are usually about half as long.

The **daily scrum** is for the developers. It is not a report to a manager. A useful form is to walk the board from right to left and ask what each card needs in order to be finished.

The **review** is about the product. Users and other interested people see the working result and talk about what to do next. The **retrospective** is about the team's way of working. It ends with one or two concrete changes. Teams that list fifteen problems and change nothing soon stop talking.

### Three lists with a promise

| Artifact | What it is | Its commitment |
|---|---|---|
| Product backlog | the ordered list of everything the product may need | product goal |
| Sprint backlog | the sprint goal, the chosen items and the plan | sprint goal |
| Increment | the usable result, together with everything before it | definition of done |

The **definition of done** is a shared list of conditions for every item, for example: reviewed, tested, documented, and running in the test environment. If an item does not meet it, it is not part of the increment and is not shown in the review. It returns to the product backlog.

### What Scrum does not contain

Many things that people call Scrum are only common additions: user stories, story points, velocity, burndown charts, and Jira. They can help, but a team can use Scrum without them. A "sprint 0" of preparation or a "hardening sprint" for testing is also not part of Scrum. Such a sprint shows that items were not really done.

### Changes during a sprint

The scope may be discussed with the product owner as the team learns, but no change may put the sprint goal in danger. If the goal itself makes no sense any more, the product owner, and only the product owner, can **cancel** the sprint. This is rare.

### When Scrum goes wrong

- The team commits to a list of tickets and has no goal. Then every ticket is equally important, and there is nothing to decide when time runs short.
- The scrum master assigns work, so the team stops thinking for itself.
- The review is a slide show without real users.
- Every sprint, half of the items move to the next one. The team is planning too much or its items are too large.

### Exercise

On day 6 of 10, the sales director asks a developer directly for a small export, "just two hours". What should the developer do in a Scrum team?

### Solution

Thank the director and bring in the product owner, who owns the order of the work. The product owner decides whether the export can wait for the next sprint. If it cannot, the developers and the product owner look at the sprint goal and take something of similar size out. The work gets an item either way, so it is visible. Saying yes in private is the worst choice: the sprint loses two hours, and nobody knows why.

### Key points

- Three roles: product owner (value and order), scrum master (the process works), developers (how the work is done).
- Five events: the sprint, planning, daily scrum, review and retrospective.
- Three lists: product backlog, sprint backlog and increment, with product goal, sprint goal and definition of done.
- The review looks at the product, and the retrospective looks at the way of working.
- Story points, velocity and burndown charts are not part of Scrum itself.

### Questions

Question: What is the difference between a sprint review and a retrospective?
Answer: The review looks at the product. The team shows the working result to interested people and they discuss what comes next. The retrospective is for the team and looks at how it works, and it ends with a few concrete improvements.

Question: Is the scrum master the team's project manager?
Answer: No. The scrum master helps the team and the organization to use Scrum well and removes obstacles. They do not assign tasks or own the deadline. The product owner orders the work, and the developers decide how to do it.

Question: Who can cancel a sprint and when?
Answer: Only the product owner. It makes sense when the sprint goal has become useless, for example because the law or the market changed. Finished work is reviewed, and the rest returns to the product backlog.

Question: Definition of done and acceptance criteria: what is the difference?
Answer: The definition of done applies to every item, such as reviewed, tested and documented. Acceptance criteria belong to one item and say what it must do. An item is finished only when both are met.

## Running a sprint in Jira
Jira supports Scrum with a **Scrum board**. It has a backlog view, where you plan, and a board view, which shows only the running sprint. This lesson follows one sprint of a team from planning to the end.

### Before planning

Items at the top of the backlog should be **ready**: clear, small enough, estimated if the team estimates, and not blocked by others. If you clarify twenty items during planning, the meeting takes four hours and people stop listening.

### Planning

1. In the backlog view, create a sprint. Jira shows it as a box above the backlog.
2. Agree on the sprint goal first. Then choose the items that serve it.
3. Drag items into the sprint. Jira adds up the estimates at the top of the box.
4. Compare the sum with what the team finished in recent sprints, and correct it for holidays.
5. Start the sprint with its dates and its goal.

How much fits? Look at the last few sprints and at who is there:

```python
finished = [21, 26, 19, 24]
typical = sum(finished) / len(finished)

people, days = 5, 10
days_off = 6
share = (people * days - days_off) / (people * days)

print("typical:", typical)
print("share of days present:", share)
print("plan about:", round(typical * share))
```

Output:
```text
typical: 22.5
share of days present: 0.88
plan about: 20
```

This is a guide and not a target. Plan a little less if the work is new to the team or if support requests usually arrive.

### During the sprint

The board shows the columns. Items that are added after the start count as a **scope change**, and the reports show them as such. This is good. It makes the cost of interruptions visible, so do not hide it by using a private list.

Mark an item that cannot go on with a **flag** and a comment that says what it waits for. The card gets a clear color, and the flag can be searched later.

Avoid making the item larger while you work on it. If you find a second problem, create a second item.

### Finishing

When you complete a sprint, Jira looks at each item. An item counts as finished when it is in the **rightmost column** of the board. All others are unfinished, and Jira asks where to put them: into the next sprint, a new sprint or the backlog.

This leads to two rules of care:

- If the last column is "Ready for release" and there is a status "Done" that is mapped to no column, the numbers will be wrong.
- Unfinished items should not move on by habit. Return them to the backlog and ask again if they are still the most important work.

An item that is 90 percent finished counts as zero in this sprint. Some teams split it and close the "finished part" in order to save the number. If the part does not help anyone, this only makes the numbers lie.

### Subtasks

A story is done when all its subtasks are done, but Jira does not always close it by itself. A story with only finished subtasks can stay in In Progress and look unfinished in the report. Check this on the last day, or let an automation rule move it.

### After the sprint

The **sprint report** lists what was finished, what was not, and what was added or removed after the start. It is good material for the retrospective. Ask what the added items were and why the open ones are open. Do not ask whose fault it was.

> Do not close the sprint a week late "to finish the last items". The fixed length is what makes sprints comparable. End it on the day and learn from what is open.

### Exercise

A team planned 24 points. During the sprint, 8 points of urgent work were added. It finished 20 points, 6 of them urgent. The manager says: "You only reached 20 of 24." Explain the numbers.

### Solution

Of the 24 planned points, the team finished 14 (20 minus 6). In total it finished 20, which may be its normal amount. So the team was not slow. The urgent work pushed out planned work. Good next steps are to find out where the 8 points came from, to keep some room free for such work in the next plan, and to judge the sprint by its goal: was the goal reached or not?

### Key points

- Agree on the sprint goal first, and then choose items that serve it.
- Plan from what the team finished before, corrected for the people who are present.
- An item counts as finished only in the rightmost column of the board.
- Work that is added during the sprint should be visible as a scope change.
- Unfinished items return to the backlog and compete again.

### Questions

Question: How does a team decide how much work to take into a sprint?
Answer: It starts from the sprint goal, looks at what it really finished in the last few sprints, and corrects that for holidays and known interruptions. The developers make the final decision. The number is a guide and not a promise.

Question: Items are finished, but Jira counts them as incomplete when the sprint closes. What do you check?
Answer: I check whether their status is mapped to the rightmost column of the board, because only this column counts as done. I also look for stories whose subtasks are finished while the story itself was never moved.

Question: Is it fine to give points for an item that is almost finished?
Answer: No. Partly done work has no value for users, and the remaining part is hard to judge. The item counts fully in the sprint in which it is finished. Over several sprints, the average is still right.

## Kanban and limits on open work
Some teams cannot plan two weeks ahead. A support team or an operations team gets new work every day, and a plan is out of date by Tuesday. **Kanban** fits such work. It has no sprints. Work flows all the time, and the team manages the flow.

### The practices

You start with the way you work today and improve it step by step:

- **Make the work visible.** Every item is on the board, with columns that match the real steps.
- **Limit work in progress.** Each column has a maximum number of cards.
- **Manage the flow.** Watch how long cards take and where they wait.
- **Write down the rules.** For example: what must be true before a card may enter Review?
- **Improve together**, with small experiments and real numbers.

### Pull and not push

The limit is called a **WIP limit**, from work in progress. If Review has a limit of 3 and holds 3 cards, a developer who finishes coding may not add a fourth. So they help with a review. When a place becomes free, the next card is **pulled** in.

```text
TO DO    DEVELOP (3)      REVIEW (2)       DONE
A        D                F                H
B        E                G
C        free             full: help here
```

Without limits, work is pushed. Everyone starts new things while old things wait, and all of it is half finished.

### Why fewer open items are faster

There is a simple law of queues, called **Little's law**. In a steady system:

average time in the system = average number of items in it / average number finished per day

```python
def average_days(open_items, finished_per_day):
    return open_items / finished_per_day


for open_items in [18, 12, 6]:
    print(open_items, "open:", average_days(open_items, 2), "days each")
```

Output:
```text
18 open: 9.0 days each
12 open: 6.0 days each
6 open: 3.0 days each
```

The team finishes two items a day in each case. With fewer open items, each one simply waits less. In practice the team often also finishes more, because people switch between tasks less often. The law speaks about averages over a stable period. It does not predict one single item, and it fails if work piles up more and more.

### The numbers of a Kanban team

| Measure | Meaning |
|---|---|
| Work in progress | how many items are started and not finished |
| Cycle time | how long an item takes from start to finish |
| Lead time | how long it takes from the request to the finish |
| Throughput | how many items are finished per week |
| Work item age | how long an open item has been in progress |

Teams draw the start line at different points, so say what you measure. The person who asked cares about lead time. The team can influence cycle time most directly. **Age** is the most useful number in the daily meeting, because you can still do something about an item that is open.

### Setting a limit

Start with a number near today's average, or about one card per person, and lower it slowly until it hurts a little. The pain is the information. If Review is always full, reviews are the **bottleneck**, and the answer is more help there and not more coding. Jira shows a column in another color when it is over its limit. It does not stop you from adding a card. Keeping the limit is an agreement among people.

### Urgent work

Give really urgent items their own lane at the top, often called **expedite**, with a limit of one. Everyone sees that it interrupts the rest. If this lane is always full, the word urgent has lost its meaning.

### Scrum or Kanban?

| Point | Scrum | Kanban |
|---|---|---|
| Rhythm | fixed sprints | continuous flow |
| Roles | three defined roles | keeps the roles you have |
| Limit | what fits into the sprint | cards per column |
| Change of plan | mostly between sprints | whenever a place is free |
| Main number | reaching the goal, often velocity | cycle time and throughput |

Many teams mix them, for example sprints with WIP limits. That is fine if they know why. Kanban is not "Scrum without meetings", and a board without limits is only a list with columns.

### Exercise

A team of four has 20 cards in progress and finishes 2 a day. How long does a card take on average? What happens if the team stops starting new work until 8 cards are open?

### Solution

On average a card takes 20 / 2 = 10 days. With 8 open cards it takes 8 / 2 = 4 days, at the same speed of work. The change needs patience: for about six days, people only finish and help each other, and nothing new begins. Requesters may complain in that week and are glad afterwards.

### Key points

- Kanban has no sprints. It makes work visible, limits it, and manages the flow.
- A WIP limit makes people help to finish work before they start more.
- Average cycle time is open items divided by items finished per day, in a steady system.
- Cycle time starts when work starts, and lead time starts when it is requested.

### Questions

Question: A support team gets urgent requests every day. Why might Kanban suit it better than Scrum?
Answer: Scrum plans a set of work for a sprint, and urgent requests would break that plan again and again. Kanban lets new work enter whenever a place is free, and WIP limits keep items moving. Cycle time then gives a realistic answer to "When will it be done?".

Question: Why can a team deliver each item sooner by starting fewer items at once?
Answer: By Little's law, the average time per item is the number of open items divided by the number finished per day. At the same rate of finishing, half the open items means half the time. Less switching between tasks helps too.

Question: The Review column is at its limit, and you just finished coding. What do you do?
Answer: I do not start a new item. I help to clear the review column, for example by reviewing one of the cards. If that column is often full, we talk about the cause, such as large changes or too few reviewers.

Question: What is the difference between lead time and cycle time?
Answer: Lead time runs from the request to the delivery and is what the requester feels. Cycle time runs from the start of work to the end. A big gap between them means that items wait a long time before anyone starts.

## User stories, acceptance criteria and splitting
"Add returns" is not a good item. Each reader imagines something else, and the difference shows up after two weeks of work. This lesson is about items that a team can build, test and finish.

### The story format

A common form is: **As a** [kind of user], **I want** [something], **so that** [reason].

```text
As a buyer, I want to ask for a return on the order page,
so that I do not have to call the shop.
```

The third part is the most valuable, and it is the one people leave out. If you know the reason, you can find a cheaper way to reach it. The form is only a help. A story like "As a database, I want an index" has no user and no benefit in it. Write it as a task.

A story is a reminder to talk. The written part, the conversation about it, and the criteria that confirm it belong together.

### Acceptance criteria

**Acceptance criteria** are the conditions that must be true before the story counts as done. They turn a wish into something that you can test. A popular form is Given, When, Then:

```text
Given an order delivered 30 days ago
When I open the order
Then I see the return button

Given an order delivered 31 days ago
When I open the order
Then I see a note that the return period has ended
```

Notice the two examples. They sit on both sides of the limit and answer the question "Is day 30 still allowed?". A simple list is just as good when the story has no steps:

- The button is hidden for gift cards.
- If the server does not answer, the page says so and keeps the text that was typed.

Include the error cases. Do not describe the solution, such as "a blue button with an 8 pixel radius", unless it really is a requirement.

### Checking a story

The word **INVEST** collects six qualities:

| Letter | Meaning | Warning sign |
|---|---|---|
| Independent | can be done without waiting for others | "first we need five other stories" |
| Negotiable | the how is open | it reads like a contract |
| Valuable | someone notices when it is done | only a technical layer |
| Estimable | the team has an idea of the size | "no idea, depends" |
| Small | fits into a few days | it is on the board for weeks |
| Testable | you can check it | "should be fast and nice" |

"Fast" becomes testable as "the list appears within one second for 1,000 orders".

### Splitting a large story

Split so that each part still helps someone. A thin piece that goes through all layers is called a **vertical slice**.

| Split by | Example for returns |
|---|---|
| Steps of the process | first only the request, later the label, later the refund |
| Rules | first one item per order, then several |
| Kinds of data | first orders from one country |
| Simple before complete | first a list, then search and sorting |
| Quality | first correct, then fast |

Do **not** split by layer, with one story for the database, one for the server and one for the page. None of them can be used or shown alone, and the problems appear when the last one is joined to the others.

If you do not know enough to estimate, create a **spike**: a short item with a time limit whose result is an answer and not a feature. "Two days: can the payment provider refund part of an amount?"

### Bug reports

A good bug report lets another person see the problem without asking you.

```text
Summary: Return button missing for orders with a gift card

Steps
1. Sign in as a buyer with a delivered order that has a gift card
2. Open the order

Expected: the return button is shown for the other items
Actual:   no button and no message
Seen in:  web, test environment, version 4.12, Firefox and Chrome
Impact:   about 3 of 100 orders, support can create the return by hand
```

The title names what is wrong and where. "Returns broken" does not help anyone who searches next month.

### Definition of ready

Some teams also agree on what an item needs before it may enter a sprint: a reason, criteria, a size, no open blockers. This is useful as a checklist. It becomes harmful as a gate, when people refuse to talk about an item because one box is empty.

### Exercise

Split this story into three vertical slices: "As a user, I can export my invoices as PDF or CSV, for any period, by email or download."

### Solution

1. As a user, I can download last month's invoices as one PDF file.
2. As a user, I can choose the period.
3. As a user, I can also download a CSV file.

Sending by email comes last, and perhaps nobody asks for it once the download exists. Each slice can be released alone. The order is a decision for the product owner. If accountants need CSV most, that part goes first.

### Key points

- The reason in a story is its most useful part, because it allows other solutions.
- Acceptance criteria are testable conditions, with limits and error cases.
- Split by small outcomes for users, and not by technical layers.
- A spike is time-limited work whose result is an answer.
- A bug report has steps, the expected result, the actual result, the environment and the impact.

### Questions

Question: Why is it a poor idea to split a feature into a database story, an API story and a page story?
Answer: None of the parts is useful to a user or can be tried alone, so there is no early feedback. Problems between the layers appear only at the end. It is better to split by small user outcomes that go through all layers.

Question: What makes acceptance criteria good?
Answer: Each one can be checked with a clear yes or no. They cover the limits and the error cases as well as the good path. They say what must be true and leave the way to build it open.

Question: The team says a story cannot be estimated. What do you do?
Answer: I ask what is unknown. If it is a decision, the product owner answers it. If it is technical, we create a spike with a fixed time limit to find out. If the story is just too large, we split it and start with the part we understand.

Question: A story says "The page should load quickly". How do you improve it?
Answer: I make it testable with a number and a condition, for example "The order list appears within one second for a customer with 1,000 orders on a normal connection". I agree on the number with the product owner, because each step faster has a cost.

## Estimation, story points and velocity
"How long will it take?" is a fair question with a hard answer. People are bad at saying how many hours a task takes, but quite good at comparing: this is about twice as big as that. Agile estimation uses this ability.

### Story points

A **story point** is a unit for the relative size of an item. It covers the amount of work, how difficult it is, and how much is uncertain. It is not a number of hours.

The team picks one or two well-known small items as a **reference**, for example "adding a field to the profile page was a 2". Every new item is compared with it. Most teams use a scale with growing gaps: 1, 2, 3, 5, 8, 13. The gaps are honest. Nobody can tell a 20 from a 21, and large items are more uncertain than small ones.

An item of 13 or more is a sign to split it.

### Planning poker

1. Someone reads the item, and the team asks questions.
2. Everyone chooses a card in secret.
3. All cards are shown at the same time.
4. The people with the lowest and the highest card explain why.
5. The team votes again until the numbers are close.

The secret choice matters. If the most senior person says "that is a 2" first, everyone else says 2 as well. This effect is called **anchoring**. The best result of the meeting is not the number. If one person says 2 and another says 8, one of them knows something, perhaps that the old orders have no delivery date.

Do not take the average of 2 and 8. The number 5 hides the disagreement that you just found.

### Other ways

- **T-shirt sizes** (S, M, L) are good for a rough look at large plans.
- **Sorting**: put many cards in one row from small to large without talking, then draw lines between the groups. This is fast for thirty items.
- **No estimates**: split all items to a similar small size and count them. With small items, counting often forecasts as well as adding points.

Hours are fine for subtasks if a team likes them. Jira can store both an estimate in points and a time estimate, and the board settings say which one the sums use.

### Velocity

**Velocity** is the sum of the estimates of all items that a team finished in a sprint. Only finished items count.

```python
sprints = {"S1": 18, "S2": 25, "S3": 21, "S4": 12, "S5": 24}
values = list(sprints.values())
last_three = values[-3:]

print("average of all:", sum(values) / len(values))
print("average of last three:", sum(last_three) / 3)
print("range:", min(values), "to", max(values))
```

Output:
```text
average of all: 20.0
average of last three: 19.0
range: 12 to 25
```

The range says more than the average. In S4 two people were ill. If you promise 20 points for the next sprint, you will be wrong about half the time. Velocity is useful for one thing: helping **this team** plan its next sprints.

### What velocity cannot do

Velocity does not measure how good a team is, and two teams cannot be compared. Each team has its own scale, so 40 points in one can be less work than 20 in another. When managers make velocity a target, it rises, because an item that was a 3 becomes a 5. Nothing else changes. The same happens if points are used to judge single people. They stop helping each other, since help earns no points.

If someone asks for a comparison, offer better measures: how long an item takes from start to finish, how often the team releases, how many bugs reach users, and whether users do what the feature was for.

### Changing an estimate

Before the sprint, change it whenever you learn something. When the work is running or finished, leave it. If a 3 turned out to be an 8, talk about it in the retrospective and keep the example for the next comparison. Over many items, the errors in both directions partly cancel out. If you correct only the ones that were too low, velocity no longer fits the way you estimate.

### Exercise

In a planning poker round, the cards are 3, 3, 5 and 13. What happens next, and what are two possible results?

### Solution

The person with the 13 and one with a 3 explain their numbers. Perhaps the 13 knows that the change also affects the mobile app, which the others forgot. Then the team may vote again and agree on 8, or it splits the item into web and mobile. Or the 13 thought that a new service was needed, hears that one exists, and moves to 3. In both cases the talk removed a misunderstanding before the work began.

### Key points

- Points measure relative size, including difficulty and uncertainty, and not hours.
- In planning poker everyone shows a number at the same time, and the extremes explain.
- Velocity counts only finished items and helps one team plan its own next sprints.
- Do not compare teams by velocity or make it a target, because the numbers then lose their meaning.

### Questions

Question: Why use story points and not hours?
Answer: People compare sizes more reliably than they predict hours, and hours depend on who does the work. Points also include difficulty and uncertainty. The team's velocity then turns points into time, for example into a number of sprints.

Question: A manager wants to compare two teams by their velocity. What do you answer?
Answer: Points are a private scale of each team, so the numbers cannot be compared. As a target, velocity also pushes people to raise their estimates. I would offer cycle time, release frequency, quality or user results as a better basis.

Question: Why are the cards in planning poker shown at the same time?
Answer: To avoid anchoring. If one person says a number first, the others move toward it and keep their doubts to themselves. Showing all cards at once makes disagreement visible, and the talk about it is the main benefit.

Question: The estimate was 3, and the item took two weeks. Do you change it to 13 afterwards?
Answer: No. Velocity works because estimates are made the same way every time, before the work. I would discuss what we missed, and use the item as an example when we estimate similar work.
