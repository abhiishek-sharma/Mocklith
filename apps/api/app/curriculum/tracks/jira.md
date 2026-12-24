---
title: Jira and agile work
group: tools
summary: Plan, track and forecast team work with boards, good stories and honest numbers.
aliases: Jira, Atlassian Jira, Scrum, Kanban, JQL, agile development
---

# Basic

## Epics, stories, tasks and bugs
Jira stores work as issues, which newer versions also call work items. Each has a key such as `SHOP-42`, a type, a status and an owner. A story describes something a user needs. A task is work that has no direct user value, such as updating a server. A bug is something that does not work as agreed. An epic groups many of these into one larger goal, and a subtask is a small step inside one issue. Put the key in branch names and commit messages, so people can find the reason for a change later. Many teams use the wrong level. An epic that never ends is only a label, and a story that takes a month is really an epic.

```text
SHOP-10  Epic    Customers can return an order
SHOP-42  Story   As a buyer, I can ask for a return within 30 days
SHOP-43  Task    Create the return address in the shipping system
SHOP-44  Bug     Return button is missing on old orders
```

Question: What is the difference between a story and an epic, and why does the size matter?
Answer: A story is one piece of user value that a team can finish in a few days, while an epic is a larger goal made of many stories. If a story is as big as an epic, it stays open for weeks and nobody can see real progress.

## Scrum boards and Kanban boards
A board shows work as cards that move through columns such as To do, In progress, Review and Done. Scrum and Kanban are two ways of working behind it. In Scrum, the team picks work for a fixed period called a sprint, often two weeks, with one goal. It shows the result at the end and talks about how to work better. In Kanban, there are no sprints. Work flows all the time, and the team limits how many cards may be in progress. Scrum suits work that you can plan in steps. Kanban suits work that arrives without warning, such as support. A short daily meeting is for making a plan together. If it becomes a report to a manager, it loses its use.

Question: A support team gets urgent requests every day. Why might Kanban suit it better than Scrum?
Answer: Scrum plans a fixed set of work for a sprint, and urgent requests would break that plan each time. Kanban lets new work enter whenever there is room and uses a limit on open work to keep it moving.

# Intermediate

## Acceptance criteria and splitting stories
Acceptance criteria are the conditions that must be true before a story counts as done. They turn a vague wish into something you can test, and they show disagreements before anyone writes code. Include the error cases, not only the good path. If a story is too big, split it so that each part is useful to someone. For example, first allow returns for one item, then for several. Do not split by layer, such as one story for the database, one for the API and one for the page. None of them helps a user alone, and problems show up only when the last one is joined to the others. The team also keeps a shared definition of done, for example "reviewed, tested and released", which applies to every story.

```text
Story: As a buyer, I can ask for a return within 30 days

Given an order delivered 30 days ago
When I open the order
Then I see the return button

Given an order delivered 31 days ago
When I open the order
Then I see a note that the return period has ended
```

Question: Why is it a poor idea to split a feature into a database story, an API story and a page story?
Answer: None of the parts is useful to a user or can be tried alone, so there is no early feedback. Problems between the layers appear only at the end. Split by small user outcomes that go through all layers.

## Finding work with JQL
JQL is Jira's query language. A query has fields, operators and values, joined with `AND` and `OR`, and it can end with `ORDER BY`. Saved queries, called filters, feed boards, dashboards and notifications, so one good filter can serve a whole team. Useful functions are `currentUser()`, `openSprints()` and `startOfWeek()`. Relative dates such as `-7d` keep a filter correct over time. There is a trap with empty values. `labels != urgent` does not return issues that have no label at all, because an empty field does not match the comparison. Add `labels IS EMPTY` when you want those too, and use parentheses when you mix `AND` with `OR`.

```jql
assignee = currentUser() AND statusCategory != Done
  ORDER BY priority DESC, updated ASC

project = SHOP AND type = Bug AND created >= -7d

project = SHOP AND sprint IN openSprints()
  AND (labels != urgent OR labels IS EMPTY)
```

Question: Your filter for issues that are not labelled urgent returns too few results. What is missing?
Answer: Issues with no label at all are left out, because an empty field does not match the not equal comparison. Add a condition for empty labels with OR, inside parentheses.

# Advanced

## Story points, velocity and forecasts
Story points estimate the size of work compared with other work, not hours. Their best use is the conversation. If one person says 2 and another says 8, they see different work, and that is worth finding out early. Velocity is the number of points a team finishes per sprint. It helps that team to plan its next sprint. It is not a measure of how good a team is, and you cannot compare teams, because each has its own scale. If managers set velocity as a target, estimates grow and nothing else does.

For a longer forecast, look at how many items the team finished in past weeks and give a range with a level of confidence, such as "likely by the end of May, almost surely by mid June". One exact date hides the risk. Update the forecast when the scope changes, and say so openly. Counting finished items often forecasts about as well as points when stories are of similar size.

Question: A manager wants to compare two teams by their velocity. What do you answer?
Answer: Points are a private scale of each team, so the numbers cannot be compared. As a target, velocity also pushes people to raise their estimates. Compare results such as delivered value, time to deliver or quality instead.

## Cycle time and limits on open work
Cycle time is how long an item takes from start to finish. For most items, much of that time is waiting: for a review, a decision or a test system. The number of open items has a direct effect. In a steady system, average cycle time equals the average number of items in progress divided by the average number finished per day. So a team that starts more work does not finish sooner. It makes everything take longer. A limit per column forces people to help finish items before they start new ones, and it shows where work piles up.

Keep the workflow in Jira close to how work really moves. A status for each small step, with required fields and approvals, makes people move cards only when someone asks, and then the numbers are wrong. Look at percentiles, not only the average, since a few very old items hide in it. Use the data to improve the system, not to judge individuals.

```python
def cycle_time(in_progress, finished_per_day):
    return in_progress / finished_per_day


print("12 open items:", cycle_time(12, 2), "days")
print("6 open items:", cycle_time(6, 2), "days")
```

Output:
```text
12 open items: 6.0 days
6 open items: 3.0 days
```

Question: Why can a team deliver each item sooner by starting fewer items at once?
Answer: If the team finishes work at the same rate, fewer open items means each one waits less. Average time per item is the items in progress divided by the items finished per day, so halving the open work halves the time.
