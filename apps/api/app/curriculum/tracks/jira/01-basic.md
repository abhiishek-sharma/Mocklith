---
title: The basics
level: basic
---

## Epics, stories, tasks and bugs
Jira stores work as issues, which newer versions also call work items. Each has a key such as `SHOP-42`, a type, a status and an owner. A story describes something a user needs. A task is work that has no direct user value, such as updating a server. A bug is something that does not work as agreed. An epic groups many of these into one larger goal, and a subtask is a small step inside one issue. Put the key in branch names and commit messages, so people can find the reason for a change later. Many teams use the wrong level. An epic that never ends is only a label, and a story that takes a month is really an epic.

```text
SHOP-10  Epic    Customers can return an order
SHOP-42  Story   As a buyer, I can ask for a return within 30 days
SHOP-43  Task    Create the return address in the shipping system
SHOP-44  Bug     Return button is missing on old orders
```

### Key points

- A story is one piece of user value that a team can finish in a few days, while an epic is a larger goal made of many stories.

### Questions

Question: What is the difference between a story and an epic, and why does the size matter?
Answer: A story is one piece of user value that a team can finish in a few days, while an epic is a larger goal made of many stories. If a story is as big as an epic, it stays open for weeks and nobody can see real progress.

## Scrum boards and Kanban boards
A board shows work as cards that move through columns such as To do, In progress, Review and Done. Scrum and Kanban are two ways of working behind it. In Scrum, the team picks work for a fixed period called a sprint, often two weeks, with one goal. It shows the result at the end and talks about how to work better. In Kanban, there are no sprints. Work flows all the time, and the team limits how many cards may be in progress. Scrum suits work that you can plan in steps. Kanban suits work that arrives without warning, such as support. A short daily meeting is for making a plan together. If it becomes a report to a manager, it loses its use.

### Key points

- Scrum plans a fixed set of work for a sprint, and urgent requests would break that plan each time.

### Questions

Question: A support team gets urgent requests every day. Why might Kanban suit it better than Scrum?
Answer: Scrum plans a fixed set of work for a sprint, and urgent requests would break that plan each time. Kanban lets new work enter whenever there is room and uses a limit on open work to keep it moving.
