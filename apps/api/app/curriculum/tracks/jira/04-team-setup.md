---
title: Set up Jira for a real team, step by step
level: advanced
---

## Step 1: Design a workflow
In this chapter you set up a project for one team. The team builds the returns feature of a shop, fixes bugs, and has four developers, one tester and a product owner. Step one is the **workflow**: the statuses an item can have and the ways between them.

### Start on paper

Ask the team how an item really moves today. Write down only the steps in which something different happens or someone else takes over. For our team this gives:

```text
To do --> In progress --> Review --> Testing --> Done
              ^             |          |
              +-------------+----------+
                 back when something is wrong
```

Five statuses are enough. Every extra status costs a click for each item, and people skip clicks. "Waiting for review" and "In review" are worth two statuses only if you want to measure the waiting time and will act on it.

### Statuses and transitions

A **status** is a state. A **transition** is a named move from one status to another, such as "Send to review". Transitions have a direction. If there is no transition from To do to Done, nobody can make that jump.

A **global transition** can be used from every status. "Cancel" is a good example. If every transition is global, the workflow has no rules at all. That can be right for a small team, because freedom causes few problems there and strict rules cause many.

### Rules on a transition

In a company-managed project, a transition can carry three kinds of rules. The new editor describes them in plain words, but interviews still use the classic names:

| Name | When it acts | Example |
|---|---|---|
| Condition | decides if the move is offered at all | only the tester sees "Accept" |
| Validator | checks the input when you click | a cancel reason must be filled in |
| Post function | runs after the move | set the resolution, assign the item to the reporter |

The difference between the first two matters to users. With a condition, the button is missing, and people ask why. With a validator, the button is there and the error message explains what to do. So prefer a validator when the person can fix the problem.

### Status and resolution

This point causes more wrong reports than any other. An item has a **status** and also a **resolution**, such as Done, Won't do or Duplicate. Jira treats an item as unresolved while the resolution field is **empty**, no matter which status it has. Several gadgets and reports, such as created and resolved, look at this field.

So in a company-managed workflow:

1. Each transition into a final status sets a resolution, by a post function or by asking on a screen.
2. Each transition out of a final status clears it.
3. No resolution is called "Unresolved". It would be a value, so the item would count as resolved.

This query finds what went wrong: `statusCategory = Done AND resolution IS EMPTY`. In a team-managed project, Jira sets the field itself when an item enters a status of the category Done.

### Done or not done

A "Won't do" is a result too. Do not make a separate status for each reason. Use one final status and let the resolution say why. Then you need only one column.

### Changing a workflow that is in use

Workflows are shared through **workflow schemes**: a scheme says which workflow each item type uses, and projects use a scheme. A change to a shared workflow hits every project that uses it. Before you change one:

- look up which projects use it, and copy it if only one team wants the change
- edit the draft, and publish it when it is complete
- when you remove a status, choose where its items go
- check boards for unmapped columns, and filters and automation rules that name the old status

### Exercise

Your company wants an approval by the legal department before anything is released. A manager proposes the statuses "Waiting for legal", "Legal in progress", "Legal rejected" and "Legal approved" for all items. What do you propose?

### Solution

First ask which items need this. If only one item in twenty touches contracts, a status for all of them is wrong. A better way is a checkbox or label "needs legal" and a validator on the move to Done that asks for a filled "Approved by" field when it is set. If legal wants its own queue, give it a project with linked items. Then its work is visible, and the board of the team stays at five columns.

### Key points

- Model the real steps, with as few statuses as possible.
- Conditions hide a transition, validators check the input, and post functions act afterwards.
- An item is resolved only when its resolution field has a value, whatever its status says.
- A shared workflow affects every project that uses it, so find the projects before you edit.

### Questions

Question: What is the difference between a condition, a validator and a post function?
Answer: A condition decides whether a transition is offered to the user at all. A validator runs when the transition is used and stops it with a message if the input is wrong. A post function runs after a successful move, for example to set the resolution or notify someone.

Question: An item has the status Done, but a report counts it as open. Why?
Answer: Its resolution field is empty. Many reports use the resolution and not the status. The transition into Done has to set it, and the old items need a bulk change.

Question: A team wants fourteen statuses "for transparency". What do you answer?
Answer: Each status must be kept up to date by hand, and with so many, people move cards only when they are told to. Then the data is wrong and nothing is transparent. I would ask which decision each status supports, and keep those with a different action or a handover.

Question: What do you check before you delete a status from a workflow?
Answer: Which projects share the workflow, how many items are in that status and where they go, which board columns map to it, and which filters, dashboards and automation rules use its name.

## Step 2: Fields, screens and permissions
The workflow stands. Now the team decides what to fill in and who may do what. Both are places where Jira installations grow out of control.

### Fields: ask for less

Every field that must be filled in makes people write "x" or "n/a". For each field, ask who reads it and what they do with it. If nobody can answer, leave it out.

Our team keeps the standard fields and adds one **custom field** for bugs: "Found in", with the choices Test and Production. The product owner uses it to see how many bugs reach users.

Some good habits with custom fields:

- Look for an existing field first. Large sites often have "Customer", "Customer name" and "Client", and no report works with all three.
- Prefer a list of choices to free text, since "Prod", "production" and "live" cannot be counted together.
- Limit the field to the projects that need it by its **context**.
- Use labels for short experiments, and components for stable parts of the product. A component can have a lead who gets its items automatically.

### Screens

A **screen** is a list of fields that are shown together. An item can have one for creating, one for editing and one for viewing, and a transition can show its own. So you ask for a field at the moment when people know the answer. "Found in" belongs on the create screen of a bug. "Reason for canceling" belongs on the screen of the Cancel transition.

### The idea of schemes

In company-managed projects, settings are bundled in **schemes** which projects share:

| Scheme | Decides |
|---|---|
| Item type scheme | which types the project has |
| Workflow scheme | which workflow each type uses |
| Screen schemes | which screen appears for each type and action |
| Permission scheme | who may do what in the project |
| Notification scheme | who gets an email for which event |
| Security scheme | who may see single items with a security level |

The benefit is that twenty projects can follow one rule. The danger is the same sentence. Before an edit, always look at which projects use the scheme. Team-managed projects do not use these schemes. Their settings live in the project itself.

### Permissions and roles

There are three layers:

1. **Product access** and **groups**: who can open Jira at all.
2. **Global permissions**: such as administering Jira or making bulk changes.
3. **Project permissions**: such as browsing the project, creating, assigning, moving and deleting items.

Project permissions are given in the permission scheme. Give them to **project roles** and not to persons or groups. A role such as Developers is a placeholder that each project fills with its own people. So one scheme works for all projects, and a project lead can add a new colleague to the role without an administrator.

```text
Permission scheme "Product teams"
  Browse project      role: Viewers, Developers, Administrators
  Create items        role: Developers, Administrators
  Transition items    role: Developers, Administrators
  Delete items        role: Administrators
  Administer project  role: Administrators
```

Without the browse permission, a person sees nothing: no board, no search result, and not even the title when a link is shown. When someone "cannot find" an item that you can see, compare permissions first.

Give very few people the right to delete. A deleted item is gone, with its comments and history. Close it with the resolution "Won't do" or "Duplicate" and keep it.

### Hiding single items

Sometimes a project is open, but one item is not, for example a report about a security hole. An **item security level** limits who can see it. Set the level when the item is created, because an email with the content may already go out in the next second. If half of the project is secret, a separate project is simpler.

### Notifications

New sites send too many emails, people filter them all away, and then miss the one that matters. Reduce the scheme to a few events: an item is assigned to me, I am mentioned, or something changes that I watch. A person can also **watch** an item to follow it, without being responsible for it.

### Exercise

An external tester should be able to see and comment on items in SHOP, and nothing else on the site. How do you set this up?

### Solution

Give the person an account with access to Jira but only in a group that has no rights in other projects. Create a project role "External testers", give the role browse and comment rights in the permission scheme of SHOP, and add the person to it. Then check the other projects. If one of them gives browse rights to "any logged-in user", the tester can read it. This is the most common hole in such setups. Test with the account itself, or with the permission helper in the administration.

### Key points

- Add a field only if someone uses it for a decision, and prefer choices to free text.
- Show a field on the screen where people know the answer.
- Schemes are shared, so check which projects use one before an edit.
- Give permissions to project roles and not to single persons.
- Close items and do not delete them.

### Questions

Question: Why should permissions be given to project roles?
Answer: A role is filled separately in each project, so many projects can share one permission scheme. When people come or go, the project lead changes the members of the role and nobody touches the scheme. With names in the scheme, every change needs an administrator and old rights stay behind.

Question: A colleague says an item does not exist, but you can open it. What do you check?
Answer: Whether they have the browse permission in that project, and whether the item has a security level that leaves them out. I also check if the item was moved and has a new key.

Question: What are the signs that a Jira site has too many custom fields?
Answer: Several fields mean the same, forms are long, required fields contain "n/a", and reports disagree because teams use different fields. I would list the fields with their use, merge duplicates, limit contexts, and ask for a named owner for each new one.

Question: Team-managed or company-managed: what does it mean for permissions?
Answer: In a team-managed project, access is set inside the project with simple levels and its own roles. In a company-managed project, permission schemes decide, which administrators maintain for many projects. The second gives more control and needs more care.

## Step 3: Automation rules and the REST API
Our team now has a clean setup. Some work is still boring: moving the parent when all subtasks are finished, reminding people about old reviews. Let the tool do that.

### Automation rules

A **rule** has up to four parts:

- a **trigger**: the event that starts it, such as "item moved to Done" or "every weekday at 8"
- **conditions**: checks that stop the rule when they fail
- **actions**: what it does, such as edit, comment, move, create or send a message
- **branches**: they run actions for related items, such as the parent or the subtasks

```text
Rule: close the story when its subtasks are finished
  When   an item changes to the status category Done
  If     the item is a subtask
  For    the parent
    If     all subtasks have the status category Done
    Then   move the parent to Review
```

Notice the last line. It moves the story to Review and not to Done, because someone should still look at the whole.

**Smart values** put data of the item into a text. They are written in double braces: `{{issue.key}}`, `{{issue.summary}}`, `{{issue.assignee.displayName}}`. A daily reminder could post this:

```text
When   every weekday at 09:00, for each item from the query
         project = SHOP AND status = Review
         AND NOT status CHANGED AFTER -2d
Then   send to the team chat:
         {{issue.key}} has waited for a review for two days: {{issue.summary}}
```

### Keeping rules under control

- Every run is written to the **audit log** of the rule. Look there first when a rule did not work.
- Rules act as a certain user. If that user may not edit the item, the action fails.
- By default, a change made by one rule does not start another. Turning this on makes chains possible, and also endless loops.
- Plans in Jira Cloud limit how many runs are allowed per month. A rule that starts on every edit in every project uses them up quickly. Choose the narrowest trigger.
- Give each rule a clear name, a description and an owner. With twenty rules that nobody owns, items change and nobody knows why.

### Work from commits

When the code host is connected, **smart commits** can act on items. The commit message has the key and then a command:

```text
SHOP-42 #comment Button added for delivered orders #time 1h 30m
SHOP-44 #done
```

This works only if the email address of the commit author matches a Jira user, and the command for a move must be the name of an available transition. Many teams use only the key in the message, and let an automation rule move the item when the pull request is merged.

### The REST API

Everything else can be done by a script. Jira Cloud has a REST API that answers with JSON. A script signs in with an email address and an **API token**, which belongs in a secret store and never in the code.

| Task | Request |
|---|---|
| Read an item | `GET /rest/api/3/issue/SHOP-42` |
| Create an item | `POST /rest/api/3/issue` |
| Change fields | `PUT /rest/api/3/issue/SHOP-42` |
| Move an item | `POST /rest/api/3/issue/SHOP-42/transitions` |
| Search with JQL | `POST /rest/api/3/search/jql` |

```bash
curl -s -u "$JIRA_USER:$JIRA_TOKEN" -H "Content-Type: application/json" \
  -X POST "https://jira.example.com/rest/api/3/search/jql" \
  -d '{"jql": "project = SHOP AND type = Bug", "fields": ["status"],
       "maxResults": 50}'
```

Things that surprise newcomers:

- You cannot set the status as a field. You ask for the available transitions and send the **id** of one, because the workflow decides what is allowed.
- Custom fields have names such as `customfield_10016`, and the number differs between sites.
- Results come in pages. The answer has a token for the next page, and the script must go on until there is none.
- In version 3, long texts such as the description are JSON documents and not plain text.
- The server limits the number of requests. On an answer with status 429, wait as long as it says.

This script counts items per status from one page of a search:

```python
import json
from collections import Counter

page = json.loads("""
{"issues": [
  {"key": "SHOP-42", "fields": {"status": {"name": "Review"}}},
  {"key": "SHOP-44", "fields": {"status": {"name": "In progress"}}},
  {"key": "SHOP-47", "fields": {"status": {"name": "Review"}}}
], "isLast": true}
""")

counts = Counter(i["fields"]["status"]["name"] for i in page["issues"])
for status, number in sorted(counts.items()):
    print(f"{status}: {number}")
```

Output:
```text
In progress: 1
Review: 2
```

For the other direction there are **webhooks**. Jira sends a request to your server when something happens, so you do not have to ask every minute.

### Exercise

Write a rule in words: when a bug with "Found in" = Production is created, it should get the highest priority, and the team chat should hear about it. What could go wrong?

### Solution

When an item is created, if the type is Bug and "Found in" is Production, then set the priority to Highest and send a message with `{{issue.key}}` and `{{issue.summary}}`. Two things can go wrong. The rule does not run when someone corrects the field later, so a second trigger for changes of this field is needed. And if every production bug is Highest, the word loses its meaning. Perhaps the message is enough, and a person sets the priority.

### Key points

- A rule consists of a trigger, conditions, actions and branches to related items.
- Check the audit log first when a rule does not do what you expect.
- Status changes through the API go through transitions and not through a field.
- Keep API tokens in a secret store, follow the pages, and respect the limits.

### Questions

Question: An automation rule did not run. How do you find out why?
Answer: I open its audit log. No entry means that the trigger did not match or the rule is off or belongs to another project. An entry shows which condition stopped it or which action failed, often because the rule's user lacks a permission or a required field was missing.

Question: Why can you not set the status of an item with a normal update in the API?
Answer: Because the workflow decides which moves are allowed and what happens during them. You read the available transitions of the item and send the id of one. Then conditions, validators and post functions apply, as with a click.

Question: What is the difference between polling the API and a webhook?
Answer: With polling, my script asks again and again, which costs requests and reacts late. With a webhook, Jira calls my server when an event happens. The server must check that the call is genuine and must handle repeated or missing calls, so a nightly check with the API is still useful.

Question: Should a story close itself when all subtasks are done?
Answer: I would move it to review and not close it. Finished subtasks do not prove that the story meets its acceptance criteria. Someone should check the whole first.

## Step 4: Releases, forecasts and several teams
The team has worked for two months. Now the head of sales asks: "When can all buyers use returns?" This lesson turns the data in Jira into an honest answer, and shows what changes when several teams work together.

### Versions and releases

A **version** in Jira stands for a release, such as "Shop 4.13". Two fields use it:

- **Affects version**: where a bug was seen
- **Fix version**: where the change will ship, or did ship

The page of a version shows how much is finished, in progress and open. When you mark it as released, Jira asks what to do with the unfinished items. Release notes can be built from it, so write summaries that a reader understands. Teams that release ten times a day often do not need versions. A link from the item to the deployment tells them more.

### A forecast is a range

One date hides the risk. Look at how many items the team finished per week, and ask how probable each date is. The idea: any week in the future will be similar to one of the past weeks. The program below adds one week after another and keeps the probability of each total.

```python
from collections import Counter
from fractions import Fraction

per_week = [3, 5, 2, 4, 6, 3, 4, 5]
left = 24

totals = {0: Fraction(1)}
for week in range(1, 9):
    after = Counter()
    for total, chance in totals.items():
        for done in per_week:
            after[total + done] += chance / len(per_week)
    totals = after
    reached = sum(c for total, c in totals.items() if total >= left)
    if week >= 5:
        print(f"{week} weeks: {float(reached):.0%}")
```

Output:
```text
5 weeks: 10%
6 weeks: 57%
7 weeks: 92%
8 weeks: 99%
```

The answer for the head of sales is: "Six weeks is only a little better than an even chance, seven weeks is likely, and eight weeks is almost sure." The average is 4 items a week, so a simple division gives exactly 6 weeks, which is missed in more than four of ten cases. Many tools do the same with random draws, which is called a **Monte Carlo simulation**.

This forecast assumes that the scope stays the same. It seldom does. If two new items appear each week, add them to what is left. Update the forecast every week, and say openly when it changes.

### Epics and the timeline

The **timeline** view shows epics as bars over weeks. It is a good picture for talking about order. Do not read the end of a bar as a promise. Many teams use a simpler form: **now, next, later**. Now is in progress, next is clear enough to start, and later is only an idea.

### When several teams share a goal

With more teams, most waiting time comes from **dependencies**: team A cannot finish before team B has done its part. In order of preference:

1. Remove the dependency. Give a team everything it needs for a whole feature: the page, the server and the data. Such a team is called a feature team.
2. Make it smaller. Agree on the interface first, so that both can start with a test double.
3. Make it visible. Use a blocking link, and look at these links together once a week.

Jira has a feature for plans over several teams, called **Plans**, in its larger editions. It takes items from many projects and shows dates, capacity and dependencies. It is only as good as the data below it.

Frameworks for many teams, such as Scrum of Scrums, LeSS and SAFe, add shared planning and roles. Scrum of Scrums is the smallest: one person per team meets often to talk about what crosses the borders. LeSS keeps one product backlog and one product owner for several teams. SAFe is the largest, with fixed planning intervals of several sprints for a group of teams. Start with the smallest one that solves your problem.

### Measures that are fair

Across teams, use measures that mean the same for everyone and that a team cannot improve by changing its estimates:

- how long a change takes from the commit to production
- how often the team releases
- how many releases cause a failure, and how fast the service is back
- if users do what the feature was meant for

### Exercise

A team has 40 open items for a goal and finishes 5 per week. Each week, 1 new item is added to the goal. When is it finished on average, and what do you say to the customer?

### Solution

The remaining work shrinks by 5 - 1 = 4 items per week, so it takes about 40 / 4 = 10 weeks, and not 8. To the customer, give a range from the spread of past weeks, such as "between 10 and 12 weeks if new wishes keep coming at this rate". Then offer the choice: with no new items for this goal, about 8 weeks on average.

### Key points

- The fix version says where a change ships, and the affects version says where a bug was seen.
- Give a forecast as a range with a level of confidence, and update it when the scope changes.
- Dividing the work by the average speed gives a date that is missed about half the time.
- Remove dependencies between teams before you try to manage them.

### Questions

Question: How do you answer the question "When will it be done?"
Answer: I count the items left and look at how many the team finished in past weeks. From that I give a range with confidence, for example "six weeks is a little better than even, seven weeks about 90 percent likely". I say what the forecast assumes, above all the scope, and I update it regularly.

Question: What is the difference between affects version and fix version?
Answer: Affects version is the release in which a bug was observed. Fix version is the release that contains or will contain the change. The release page and the release notes use the fix version.

Question: Two teams always wait for each other. What do you do?
Answer: First I look for a way to remove the dependency, for example by moving a skill or a part of the code so that one team can finish the whole feature. If that is not possible now, the teams agree on the interface early and work against a test double. I make the remaining cases visible with blocking links and a short regular meeting.

Question: Why is the average speed a poor basis for a promised date?
Answer: The average is reached or beaten only about half the time, so the date is missed in about half of the cases. A higher level of confidence needs the spread of past weeks. Added scope makes the simple division even more wrong.
