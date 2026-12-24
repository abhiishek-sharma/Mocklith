---
title: Finding work and reading reports
level: intermediate
---

## JQL from the first query
The search box finds a word. Real questions are more exact: "Which bugs did we get this week that nobody has taken?" For this, Jira has a query language, **JQL** (Jira Query Language). You type it in the advanced mode of the search page. The result is always a list of items.

### The shape of a query

A query consists of **clauses**. Each clause has a field, an operator and a value. You join clauses with `AND` and `OR`, and you can end with `ORDER BY`.

```jql
project = SHOP AND type = Bug AND created >= -7d
ORDER BY priority DESC, created ASC
```

This reads: bugs in the project SHOP that were created in the last seven days, with the most important first, and the oldest first among equals.

JQL looks a little like SQL, but there is no `SELECT`, no `JOIN` and no counting or sums. It only decides which items are in the list. Numbers come from reports and dashboards.

### Operators

| Operator | Meaning | Example |
|---|---|---|
| `=`, `!=` | is, is not | `type != Epic` |
| `>`, `>=`, `<`, `<=` | compares dates, numbers, priorities | `due <= 3d` |
| `IN`, `NOT IN` | one of a list | `status IN (Review, Testing)` |
| `~`, `!~` | contains words, for text fields | `summary ~ "return"` |
| `IS EMPTY`, `IS NOT EMPTY` | the field has no value, has one | `assignee IS EMPTY` |
| `WAS`, `CHANGED` | looks into the history | next lesson |

Put quotes around values and field names with spaces: `status = "In Progress"`, `"Story Points" > 5`. Upper and lower case do not matter.

### The trap of empty fields

Look at three items:

| Key | Labels |
|---|---|
| SHOP-1 | urgent |
| SHOP-2 | web |
| SHOP-3 | (none) |

`labels != urgent` returns only SHOP-2. SHOP-3 is missing, because a field without a value takes no part in the comparison. The same happens with `NOT IN`, and with `assignee != currentUser()`, which leaves out all items without an assignee. If you want them too, say so:

```jql
project = SHOP AND (labels != urgent OR labels IS EMPTY)
```

This mistake is dangerous because nothing looks wrong. The list is only a little shorter than it should be.

### AND binds stronger than OR

```jql
project = SHOP AND type = Bug OR priority = Highest
```

Jira reads this as `(project = SHOP AND type = Bug) OR priority = Highest`. So it returns the most urgent items of **all** projects. Write parentheses whenever you mix the two:

```jql
project = SHOP AND (type = Bug OR priority = Highest)
```

### Dates

A date can be fixed, as in `created >= "2026-03-01"`, or relative to now: `-7d` is seven days ago, `3d` is in three days. The units are `m` for minutes, `h` for hours, `d` for days and `w` for weeks.

Watch out for the time. `created = "2026-03-01"` means midnight at the start of that day, so it finds almost nothing. For a whole day, give both ends:

```jql
created >= "2026-03-01" AND created < "2026-03-02"
```

In the same way, `created <= "2026-03-31"` leaves out nearly all of March 31. Use `< "2026-04-01"`.

### Open and finished

Status names differ between teams. One has "Done", another "Closed" or "Released". The **status category** is the same everywhere, so use it in shared searches:

```jql
assignee = currentUser() AND statusCategory != Done
ORDER BY updated ASC
```

This finds everything open that belongs to the person who looks at it, with the forgotten items first.

### Searching text

`~` searches words and not exact text. `summary ~ "return button"` finds items that contain both words, in any place. For the exact phrase, add inner quotes: `summary ~ "\"return button\""`. A star at the end finds beginnings: `summary ~ "retur*"`. `text ~ "voucher"` searches in the summary, the description, the comments and other text fields.

### Exercise

Write a query for this request: "All open items in SHOP and PAY that are bugs or have the label customer, that nobody has taken, oldest first."

### Solution

```jql
project IN (SHOP, PAY)
  AND statusCategory != Done
  AND (type = Bug OR labels = customer)
  AND assignee IS EMPTY
ORDER BY created ASC
```

The parentheses keep the `OR` together. Without them, the query would return all items with the label in any project, finished ones too. Line breaks are allowed and make long queries readable.

### Key points

- A clause is a field, an operator and a value, joined with AND and OR.
- `!=` and `NOT IN` leave out items whose field is empty, so add `IS EMPTY` when you want them.
- AND binds stronger than OR, so use parentheses.
- A date without a time means midnight at the start of that day.
- Use `statusCategory` when status names differ between teams.

### Questions

Question: Your filter for items that are not labelled urgent returns too few results. What is missing?
Answer: Items with no label at all are left out, because an empty field does not match the not equal comparison. I add `OR labels IS EMPTY`, with parentheses around both conditions.

Question: What is wrong with `project = SHOP AND type = Bug OR type = Incident`?
Answer: AND binds stronger, so the query returns the bugs of SHOP and the incidents of every project. The right form is `project = SHOP AND type IN (Bug, Incident)`.

Question: How do you find everything that was created in March 2026?
Answer: With `created >= "2026-03-01" AND created < "2026-04-01"`. A date without a time is midnight at the start of the day, so `<= "2026-03-31"` would lose almost the whole last day.

Question: How does JQL differ from SQL?
Answer: JQL only selects items and sorts them. It has no choice of columns, no joins and no sums or groups. Columns belong to the view, and totals come from reports, dashboard gadgets or an export.

## JQL functions, history and shared filters
A query with a fixed name or date is out of date tomorrow. **Functions** give a query values that change with the reader and the day. With them, one saved query can serve a whole team for years.

### Useful functions

| Function | Returns |
|---|---|
| `currentUser()` | the person who runs the query |
| `membersOf("web-team")` | the people in a group |
| `openSprints()`, `closedSprints()`, `futureSprints()` | sprints in that state |
| `startOfDay()`, `startOfWeek()`, `startOfMonth()` | the beginning of the period |
| `endOfDay()`, `endOfWeek()`, `endOfMonth()` | the end of the period |
| `unreleasedVersions()`, `releasedVersions()` | versions of the project |
| `linkedIssues("SHOP-42")` | items that are linked to this one |

Date functions take a shift: `startOfWeek("-1w")` is the beginning of last week, and `endOfDay("+1d")` is the end of tomorrow. The calendar version and `-7d` are different. On a Wednesday, `created >= startOfWeek()` covers a few days, while `created >= -7d` always covers seven.

```jql
project = SHOP AND sprint IN openSprints() AND assignee IN membersOf("web-team")

project = SHOP AND created >= startOfMonth("-1M") AND created < startOfMonth()
```

The second query always shows last month, whenever you run it.

### Asking about the past

Normal clauses look at the item as it is now. `WAS` and `CHANGED` look into the history of some fields, such as status, assignee, priority and fix version.

```jql
status CHANGED TO Done AFTER startOfWeek()

status WAS "In Review" AND statusCategory != Done

status CHANGED FROM Review TO "In Progress" DURING (startOfDay("-30d"), now())

assignee WAS currentUser() AND assignee != currentUser()
```

The first finds what was finished this week. The third finds work that a review sent back in the last 30 days, which is a good topic for a retrospective. You can add `BY` for the person who made the change, and `BEFORE`, `AFTER`, `ON` or `DURING` for the time.

`status WAS Done` is true if it was ever Done, also when it is still Done now. For items that were **reopened**, combine the past with the present: `status WAS Done AND statusCategory != Done`.

### Parents, links and flags

- `parent = SHOP-10` lists the items directly under this epic. Older versions use `"Epic Link" = SHOP-10` for it.
- `parent = SHOP-42` lists the subtasks of a story, by the same rule.
- `issueLinkType = "is blocked by"` finds items that wait for another one.
- `Flagged IS NOT EMPTY` finds the cards that someone marked as stuck.

JQL cannot follow a chain of links or say "items whose blocker is still open". For such questions, teams use add-ons, an export, or a small script that uses the API.

### Saving a filter

A saved query is a **filter**. It has a name, an owner and rules about who may see and edit it. Many things in Jira are built on filters:

- a company-managed board shows the items of one filter
- dashboard gadgets draw charts from filters
- a **subscription** sends the result by email on a schedule
- other filters can use it: `filter = "Shop open bugs" AND priority = Highest`

So one wrong edit of a shared filter can empty a board and three dashboards. Look at where a filter is used before you change it, or save a copy.

A filter does not give access. Everyone sees only the items that their permissions allow. This is why two people can see different numbers with the same filter.

> A common support case: a colleague opens your dashboard and sees an error or nothing. The dashboard is shared, but the filter behind it is still private. Share both.

### Recipes for a team

| Purpose | Query |
|---|---|
| My day | `assignee = currentUser() AND statusCategory != Done ORDER BY priority DESC` |
| Stuck work | `statusCategory = "In Progress" AND updated <= -5d` |
| Nobody cares | `statusCategory = "To Do" AND updated <= -180d` |
| Missing data | `type = Story AND "Story Points" IS EMPTY AND sprint IN futureSprints()` |
| Broken items | `statusCategory = Done AND resolution IS EMPTY` |

The last one matters for reports, as the next chapter explains.

### Slow queries

On a large site, start with the project or another clause that cuts the list strongly. Avoid history clauses and text searches over all projects without a time limit. A gadget on a dashboard runs its query for each person who opens it.

### Exercise

You prepare a retrospective. Write two queries for SHOP: bugs that were closed and opened again in the last 60 days, and items in the running sprint that have not changed for three days and are not finished.

### Solution

```jql
project = SHOP AND type = Bug
  AND status CHANGED FROM Done AFTER -60d

project = SHOP AND sprint IN openSprints()
  AND statusCategory != Done AND updated <= -3d
ORDER BY updated ASC
```

The first uses a change **from** Done, so it also finds bugs that were fixed again since then. With `status WAS Done AND statusCategory != Done` you would get only those that are open at this moment.

### Key points

- Functions such as `currentUser()` and `startOfWeek()` keep a shared filter correct for everyone and every day.
- `WAS` and `CHANGED` search the history of fields such as status and assignee.
- Boards, gadgets and email subscriptions depend on filters, so check the uses before you edit one.
- A filter never shows items that the reader has no permission to see.

### Questions

Question: Two people open the same filter and see different numbers. Name two reasons.
Answer: The query may use `currentUser()`, which is a different person each time. Or their permissions differ, since a filter shows only items that the reader may see. Relative dates in different time zones can also cause small differences.

Question: How do you find bugs that were reopened?
Answer: With the history: `type = Bug AND status CHANGED FROM Done`, with a time limit such as `AFTER -60d`. If only those that are open now matter, `status WAS Done AND statusCategory != Done` works.

Question: What is the difference between `-7d` and `startOfWeek()`?
Answer: `-7d` is a moving window of exactly seven days before now. `startOfWeek()` is the beginning of the current calendar week, so the window is short on the first day and grows. For a weekly report I would use the calendar form.

Question: Someone edits a filter, and a board becomes empty. Why?
Answer: A company-managed board shows the items of its filter. The edit changed what the filter returns. I would restore the old query, look at who may edit the filter, and use a copy for experiments.

## Burndown, flow charts and dashboards
Reports are only useful if someone changes something because of them. This lesson shows how to read the common ones, and what a strange shape usually means.

### The burndown chart

A **burndown chart** shows how much work is left in the sprint, day by day. A gray guide line falls evenly from the full amount to zero. The real line moves down when an item is finished, and up when work is added or an estimate grows.

```text
points left
24 |*---.
18 |     '--*--*
12 |              *--*
 6 |                    *--*
 0 +---+---+---+---+---+---+---> days
```

| Shape | Likely meaning |
|---|---|
| Flat for days, then a cliff on the last day | large items, or cards are moved only at the end |
| Goes up in the middle | work was added after the start |
| Always far above the guide line | too much was planned, or something blocks |
| Reaches zero after half the time | too little was planned |

The line never goes down for "80 percent finished" work, which is a good thing.

A **burnup chart** has two lines: finished work and total scope. It shows added scope clearly, and a burndown can hide it. If the team finishes 5 points while 5 are added, the burndown stays flat and it looks as if nothing was done.

### The velocity chart

For each past sprint you see two bars: the points that were planned when the sprint **started**, and the points that were finished. If the first bar is always much taller, the team plans too much. Items that are added later are not in the first bar, but count in the second if they get finished.

### The cumulative flow diagram

It has time on the horizontal axis and the number of items on the vertical axis, with one colored band for each column. It is the best chart for flow.

- The **height** of a band on a day is the number of items in that column.
- If a band gets thicker week by week, work piles up there. That column is the bottleneck, or the one after it is.
- If the bands stay parallel, the flow is steady.
- If the band of finished work stays flat, nothing was finished in that time.

### Cycle time and percentiles

The **control chart** shows a dot for each finished item, with the days it took. Look at the spread, and not only at the average. A few very old items pull the average up, and it describes nobody.

```python
import math

days = sorted([2, 3, 3, 4, 2, 5, 3, 21, 4, 3])


def percentile(values, share):
    return values[math.ceil(len(values) * share) - 1]


print("average:", sum(days) / len(days))
print("half are done within:", percentile(days, 0.5))
print("85 percent are done within:", percentile(days, 0.85))
```

Output:
```text
average: 5.0
half are done within: 3
85 percent are done within: 5
```

The function sorts the values and takes the one at which the wanted share of items is reached. "85 percent of our items are done within 5 days" is a sentence that a requester can use. "The average is 5 days" sounds similar, yet half of the items take 3 days or less, and one took 21. That one item is worth a talk: what did it wait for?

### Other reports

- **Created and resolved**: two lines over time. If the created line runs above the other for months, the pile of open bugs grows.
- **Epic and version reports**: what is finished and what is left for one goal or one release.
- **Sprint report**: finished, unfinished, added and removed items of one sprint.

### Building a dashboard

A **dashboard** is a page with small boxes, called **gadgets**. Each one shows a filter as a table, a chart or a number. To build one:

1. Write down the questions first. "Are we getting more bugs than we fix?" is a question. "Bug statistics" is not.
2. Save a filter for each question.
3. Add a gadget per filter, and give it a title that is the question.
4. Share the dashboard and the filters with the people who need them.
5. Remove every gadget that nobody has used in a month.

Five gadgets that lead to decisions are better than twenty that are only nice to see.

### When the numbers lie

Reports show what is in Jira, and not what happened. If people move all cards on Friday, cycle times are wrong. If a report looks strange, check first how the board is used: unmapped statuses, items without a resolution, estimates that were changed after the start.

And be careful with goals. When a number becomes a target for people, they improve the number. Use charts to find problems in the system of work, and not to rank persons.

### Exercise

In a cumulative flow diagram, the band "Testing" has grown from 3 to 14 items in four weeks, while "In progress" is stable. The team lead wants to hire a developer. What do you say?

### Solution

The work piles up before or in testing. Another developer would produce more items for the same queue, so nothing would be finished sooner. Better steps: set a limit on the testing column, let developers help with tests, automate the repeated checks, and look at why items wait, for example for a test system. After that, measure again.

### Key points

- A burndown shows the work that is left, and it rises when scope is added.
- In a cumulative flow diagram, a band that grows is a place where work piles up.
- Percentiles such as "85 percent within 5 days" say more than an average.
- Build each gadget from a question, and share the filters together with the dashboard.
- Reports reflect how people use the board, so check that before you trust a strange number.

### Questions

Question: The burndown is flat for eight days and falls to zero on the last day. What does it tell you?
Answer: Items are finished only at the end, or cards are moved only at the end. Large items and testing in the last days are common causes. I would split items smaller, limit open work, and check whether the board is kept up to date every day.

Question: What does a growing band in a cumulative flow diagram mean?
Answer: More items enter that column than leave it, so work is piling up there. It points to a bottleneck in that step or right after it. The answer is to help that step or to limit what comes in, and not to start more work.

Question: Why do you prefer a percentile over the average for cycle time?
Answer: Cycle times are uneven: many short ones and a few very long ones, which pull the average up. A percentile gives a statement with a level of confidence, such as "85 percent are done within 5 days". That is also what people want to know when they ask for a date.

Question: Which number would you give to a manager who asks how the team is doing?
Answer: I would first ask what decision it is for. In general I would show the trend of cycle time, throughput and bugs that reached users, next to the goals that were met. I would not give velocity as a grade, because it is a private scale and changes when it becomes a target.
