---
title: Agile work and your first items
level: basic
---

## Why teams work in small steps
Imagine that a shop asks for a new returns system. One way to work is to write down everything, design everything, build everything, test everything and then release it once, a year later. Each phase must finish before the next one starts. This is called the **waterfall** way of working.

It has one big weakness. You learn the most important things at the end. Only when buyers use the system do you find out that nobody wants to print a label, or that the payment provider refuses partial refunds. By then a year is gone and changes are expensive.

### The idea of agile

**Agile** work turns this around. You build a small part that already helps someone, show it, learn from it, and choose the next part with what you now know. Two words describe it:

- **Incremental**: the product grows piece by piece, and each piece works.
- **Iterative**: you return to the same piece and improve it after feedback.

For the returns system, the first piece could be a button that sends an email to the shop, and a person handles the rest by hand. It is ugly inside, but buyers can return things in week two, and the shop learns how many returns there are.

### What the word stands for

In 2001 a group of software developers wrote down a short text of values and principles, the Agile Manifesto. In simple words, it says that some things matter more than others:

| Matters more | Still useful |
|---|---|
| people and how they talk to each other | processes and tools |
| software that works | long documents |
| working together with the customer | arguing about the contract |
| reacting to change | following the first plan |

The right column is not worthless. A plan and a document are useful. But when the two sides conflict, the left one wins. Notice the first row. A tool such as Jira is on the right side. It supports the conversation and does not replace it.

### Agile, Scrum, Kanban and Jira

These four words are often mixed up, also in interviews.

- **Agile** is a set of values. It does not tell you which meetings to hold.
- **Scrum** is a framework: a few roles, meetings and lists that put the values into practice, with work in fixed periods.
- **Kanban** is a method for managing a steady flow of work, with limits on how much is open at once.
- **Jira** is a tool. It stores the work and shows it. It can support Scrum, Kanban, or no method at all.

So "we use Jira, therefore we are agile" is wrong. A team can put a one-year waterfall plan into Jira, and a team with paper cards on a wall can be very agile.

### When small steps are hard

Agile works best when you can release often and when you do not know everything at the start. Most software is like that. It is harder when a change costs a lot after release, for example in a bridge, in medical hardware, or in a system that must pass one large official test. Even there, teams use short cycles for the parts that can be tested early. A fixed date is not a reason against small steps either. If the date is fixed, let the **scope** move: the most important parts come first, and the rest is left out if time runs out.

### What it asks from you

Small steps only work if each step is really finished. If the team "finishes" ten parts but none is tested, all the risk is still at the end, and you have waterfall with shorter meetings. This is why so much of this course is about small items, clear conditions for done, and honest numbers.

### Exercise

A company plans a booking app for its meeting rooms. The plan has three phases: a database with all data (one month), a server with all functions (one month), and all screens (one month). Rewrite the plan in small steps that each help someone. Name the first three steps.

### Solution

One good answer:

1. Show a page with today's bookings for one room, entered by the office by hand. People already stop walking to a room that is taken.
2. Let anyone book a free hour in that room.
3. Add the other rooms, and let people cancel.

Each step goes through the database, the server and the screen, but only as far as needed. After step one you can already ask people what they miss. In the old plan, nobody can use anything for three months.

### Key points

- Agile means small working steps, feedback after each one, and a plan that changes with what you learn.
- Agile is a set of values, Scrum and Kanban are ways to practice it, and Jira is only a tool.
- With a fixed date, order the work by importance and let the scope move.
- A step that is not tested and usable is not finished, and it hides risk.

### Questions

Question: What is the main difference between waterfall and agile work?
Answer: Waterfall finishes one phase for the whole product before the next begins, so real feedback comes at the end. Agile work builds small usable parts, gets feedback after each, and changes the plan with what was learned. The risk is found early, when changes are still cheap.

Question: What is the difference between iterative and incremental?
Answer: Incremental means the product grows by adding working pieces. Iterative means you return to a piece and improve it after feedback. Agile teams normally do both.

Question: A company says it is agile because every team uses Jira. What do you think?
Answer: Jira only stores and shows work. What makes a team agile is that it delivers small usable parts, gets feedback and adapts its plan. A team can keep a rigid one-year plan in Jira, so I would ask how often users see something new and what changed because of it.

Question: The release date is fixed. Can a team still work in an agile way?
Answer: Yes. If date and people are fixed, the scope has to be flexible. The team orders the work by value, finishes the most important parts first, and can release a useful product on the date even if the last items are missing.

## Spaces, work items and their types
Jira keeps work in containers. A container used to be called a **project**, and newer versions of Jira Cloud call it a **space**. Inside it are the pieces of work. They used to be called **issues**, and newer versions call them **work items**. You will meet both pairs of names, since many menus, queries and addresses still use the old ones. This course says "project" and "item".

Each project has a short **key**, for example `SHOP`. Each item gets the key and a number: `SHOP-42`. The key never changes by itself, so people use it as the name of the work in chats, branch names and commit messages. If an item moves to another project, it gets a new key, and Jira sends links with the old key to the new one.

### Types of items

The **type** says what kind of work an item is. The common ones are these:

| Type | Use it for | Example |
|---|---|---|
| Epic | a larger goal made of many items | Customers can return an order |
| Story | one piece of value for a user | As a buyer, I can ask for a return |
| Task | work without direct user value | Renew the server certificate |
| Bug | something that does not work as agreed | Return button missing on old orders |
| Subtask | a small step inside one item | Write the text of the email |

They form three levels. An epic is the **parent** of stories, tasks and bugs. Each of these can be the parent of subtasks. A story and a task are on the same level, so a task is not "smaller" than a story.

```text
SHOP-10  Epic      Customers can return an order
  SHOP-42  Story     As a buyer, I can ask for a return within 30 days
    SHOP-51  Subtask   Add the button to the order page
    SHOP-52  Subtask   Write the confirmation email
  SHOP-43  Task      Create the return address in the shipping system
  SHOP-44  Bug       Return button is missing on old orders
```

### Choosing the right level

The wrong level is one of the most common mistakes.

- An epic needs an end. "Customers can return an order" can be finished. "Backend" or "Improvements" never ends, so it is only a label. Use a label or a component for that.
- A story should fit into a few days. If it takes a month, it is really an epic.
- A subtask should help the person or people working on one item. If a subtask can be released alone or is done by another team, make it an item of its own.

### The fields of an item

An item is a form with **fields**. These matter every day:

| Field | Meaning |
|---|---|
| Summary | the title, one line that a stranger understands |
| Description | the background, the details and the acceptance criteria |
| Status | where the item stands in its workflow, such as In Progress |
| Assignee | the one person who looks after it now |
| Reporter | the person who asked for it and can answer questions |
| Priority | how important it is compared with others |
| Labels | free words for searching |
| Components | parts of the product, defined by the project |
| Fix versions | the release in which the change will ship |
| Parent | the epic or story above it |

There is **one assignee**, and this is on purpose. If two people own something, often nobody does. When you wait for someone, either assign the item to that person or keep it and write a comment that mentions them with `@name`.

**Priority** and **severity** are not the same. Severity says how bad the damage is. Priority says how soon to act. A crash on a page that nobody uses is severe but can wait. A wrong price on the front page breaks nothing in the code but must be fixed now.

### Links between items

Items on the same level can be connected with a **link**. "SHOP-44 is blocked by SHOP-43" tells everyone that one waits for the other. Other common links are "relates to", "duplicates" and "is cloned by". Use a blocking link and not a sentence in a comment, because links can be searched and shown in plans.

### Working with an item

1. Pick the top item that is ready, assign it to yourself and move it to In Progress.
2. Create a branch with the key, such as `SHOP-42-return-button`.
3. Put the key at the start of commit messages and in the title of the pull request. When Jira is connected to your code host, the item then shows the branch, the commits and the build.
4. Write decisions into the item. A chat message is gone from view after a week.
5. Move the item when the work moves, and not on Friday for the whole week.

### Exercise

Give a type for each piece of work, and say which one is the parent:

- "Buyers can pay by bank transfer" (about two months of work)
- "As a buyer, I see the bank details after I order"
- "Update the payment library to the new version"
- "The bank details show the wrong currency"

### Solution

The first is an **epic**, because it is a goal that takes many items and can be finished. The second is a **story**, the third a **task**, and the fourth a **bug**. The epic is the parent of the other three. The task belongs under the epic only if the epic needs the new library. If the update is ordinary maintenance, it stands alone.

### Key points

- An epic groups stories, tasks and bugs, and each of those can have subtasks.
- An epic must be a goal that can be finished, and a story should take a few days at most.
- Put the item key in branches, commits and pull requests, so the reason for a change can be found.
- Severity is how bad it is, and priority is how soon to act.
- One item has one assignee.

### Questions

Question: What is the difference between a story and an epic, and why does the size matter?
Answer: A story is one piece of user value that a team can finish in a few days. An epic is a larger goal made of many items. If a story is as big as an epic, it stays open for weeks, nobody can see real progress, and feedback comes late.

Question: When do you use a task and when a subtask?
Answer: A task stands on its own next to stories and bugs, for work without direct user value. A subtask is a step inside one parent item and makes sense only there. If the piece can be planned or released separately, it should be a task or story.

Question: Give an example of high severity with low priority.
Answer: A crash in an old export that one person uses once a year is severe, because it fails completely. It has low priority, since few people are hurt and there is time or a workaround. Priority also counts how many people are affected and how urgent it is.

Question: Why should the item key be in the commit message?
Answer: It connects the change to its reason. Years later, someone can go from a line of code to the commit and then to the item with the discussion and the acceptance criteria. Connected tools also use the key to show commits and builds inside the item.

## Boards, columns and the backlog
A list of three hundred items tells nobody what is happening today. A **board** shows the current work as cards in **columns**. Each column is a step, and a card moves from left to right as work goes on.

```text
TO DO        IN PROGRESS      REVIEW         DONE
SHOP-47      SHOP-42 (Mina)   SHOP-39 (Leo)  SHOP-36
SHOP-48      SHOP-44 (Leo)                   SHOP-37
SHOP-49
```

You drag a card to move it. This changes the **status** of the item itself, and not only the picture.

### Columns are made of statuses

A status belongs to the item. A column belongs to the board. The board settings say which statuses are shown in which column, and one column can hold several. For example, the column In Progress may hold "In development" and "Waiting for design".

This explains a classic surprise. If a status is not mapped to any column, items in that status are **not visible on the board**. They still exist, and a search finds them. When someone says "my card disappeared", check the unmapped statuses first.

Every status also has a **category**: To Do, In Progress or Done. Jira uses it for colors and in searches and reports, so give each new status the right one.

### A board is a view

In the larger kind of project, a board does not contain items at all. It shows the result of a saved search, a **filter**. One project can have several boards, such as one per team, and one board can show items from several projects. The item is the same everywhere. If you move it on one board, it has moved on all.

### The backlog

The **backlog** is the ordered list of work that has not started. Order is its whole point. The item at the top is the most important one, and the team takes work from the top. Items near the top should be small and clear. Items far down can be one rough line, because they may change or never happen.

Someone must own the order, usually the **product owner**. If everything has the priority "Highest", nobody has decided anything. The rank in the list forces a decision, because only one item can be first.

Going through the backlog, adding details, splitting large items and deleting old ones is called **refinement**. Do it a little every week. Be ready to close items. A backlog with 800 entries from four years ago is not a plan. If an old idea is important, it will come back.

### Ways to look at a board

- **Swimlanes** are horizontal rows, for example one per assignee, per epic, or one for urgent work at the top.
- **Quick filters** are buttons that show only some cards, such as "Only mine" or "Bugs".
- **Card colors and fields** can show the epic, the priority or the number of days in a column.

Keep a board simple. If a stranger cannot see within a minute what the team is doing, it has too many columns.

### Two kinds of projects

When you create a project, Jira asks for a template, such as Scrum or Kanban, and in Jira Cloud also for the kind of management.

| Question | Team-managed | Company-managed |
|---|---|---|
| Who sets it up | the team itself | Jira administrators |
| Fields, workflow, access | only for this project | shared by many projects through schemes |
| Good for | one independent team | many teams that need the same rules and reports |
| Weak point | hard to compare across teams | small changes need an administrator |

Choose with care, because moving from one kind to the other later means moving the items into a new project, and some settings and data do not come along.

> Self-hosted Jira, called Data Center, has only the company-managed kind. If a menu in this course is missing in your version, that is a likely reason.

### Using the board every day

Read a board **from right to left**. The cards on the right are closest to helping a user. So the first question in the morning is "What can we finish today?" and not "What can I start?". Look for cards that have not moved for days, and ask what they wait for. A card that nobody has touched for a week is the most useful thing on the board.

### Exercise

Omar moves SHOP-60 to the new status "Ready for legal". The card disappears from the team board. He creates the item again, and now there are two. What happened, and what should be done?

### Solution

The new status is not mapped to a column. The original item still exists, and `key = SHOP-60` in the search finds it. Someone with the right to change the board should map "Ready for legal" to a column, for example Review. Omar's second item should be closed as a duplicate and linked to SHOP-60, so that comments written there can still be found.

### Key points

- A column shows one or more statuses, and a status without a column hides its items from the board.
- A board is a view of items, so the same item can be on several boards.
- The backlog is ordered, one person owns the order, and the top is small and clear.
- Read the board from right to left and finish before you start.

### Questions

Question: What is the difference between a status and a column?
Answer: A status is a value of the item and part of its workflow. A column is part of one board and shows one or more statuses. If a status is mapped to no column, its items are not shown on that board.

Question: What is backlog refinement and why is it done all the time?
Answer: The team and the product owner go through the coming items, clarify them, split large ones, estimate and reorder them. Doing a little every week keeps the top of the list ready, so planning is short and work does not start with open questions.

Question: When would you choose a company-managed project over a team-managed one?
Answer: When many teams need the same workflow, fields and permissions, or when reports have to compare them. The settings are shared through schemes and an administrator controls them. For one independent team that wants to change things quickly, team-managed is simpler.

Question: Every item in the backlog has the priority High. What do you do?
Answer: The field no longer says anything, so I would use the order of the backlog. I ask the product owner to put the items in one line, starting with "If we could finish only one, which one?". I would also define what each priority means, with examples.
