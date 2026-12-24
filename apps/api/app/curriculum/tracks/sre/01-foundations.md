---
title: Targets for reliability
level: basic
---

## What site reliability engineering is
Two teams share a product. The developers want to release new features every day. The operators want the system to stay up, and they know that most outages follow a change. So one side pushes, the other side blocks, and both are doing their job. **Site reliability engineering**, SRE, is a way out of this conflict.

### The idea

SRE treats operations as a problem of software engineering. Three thoughts carry it:

1. **Reliability is a feature with a target.** It is not "as high as possible". The team and the business agree on a number, for example 99.9 percent of requests succeed.
2. **The rest is a budget.** If 99.9 percent must work, 0.1 percent may fail. This room is used for releases and experiments. As long as something is left, the team may move fast. When it is used up, stability comes first. Nobody has to argue, because the number decides.
3. **Repeated manual work is replaced by software.** People who restart servers by hand have no time to remove the reason for the restarts.

### What the work looks like

A site reliability engineer writes code and also carries responsibility for running systems. Typical tasks are:

- define targets with product people, and measure them
- build monitoring and alerts that show the pain of users
- be on call, lead incidents, and learn from them
- make releases small, automatic and easy to undo
- plan capacity and test what happens under load
- advise developers on designs that survive failures
- automate the work that comes back every week

Many teams limit the share of operational work, such as tickets and incidents, to half of the time. The other half belongs to projects that reduce it. Without such a limit, the daily work grows until nothing else is left.

### SRE, DevOps and platform teams

| Term | Core |
|---|---|
| DevOps | a culture: development and operations share goals and responsibility |
| SRE | a concrete practice with targets, budgets and roles that fits this culture |
| Platform engineering | builds internal tools so that teams can run their services themselves |

They do not exclude each other. A short answer for an interview: DevOps says what should be better, and SRE gives one set of methods for how.

### How teams are organized

- **Embedded**: a reliability engineer works inside a product team.
- **Central**: one team takes care of several important services together with their developers.
- **Advising**: the team builds tools and helps for some weeks, and the developers operate their services themselves.
- **No title**: in a small company, two developers do this work part of the time. The practices work without the name.

In all forms, one point decides: the developers must feel the effects of their system. If a separate team takes all the night calls, those who could repair the cause never learn about it.

### What SRE is not

- It is not a new name for the operations team. If nothing changes except the title, the conflict stays.
- It is not the goal to prevent every failure. That is not possible, and trying it stops all progress.
- It is not only for very large systems. A shop with one server also has users, a sensible target and a need for a tested backup.

### A first look at the thinking

Suppose a service had two outages last month, both after a release. A traditional reaction is a new rule: "Releases need three approvals and happen only on Tuesdays." The releases become larger and rarer, so each one is riskier.

The reaction of SRE is to ask: How do we notice a bad release in two minutes instead of forty? How can only 1 percent of users see it at first? How do we go back with one button? The number of releases may stay the same or grow, while the harm of each bad one shrinks.

### Exercise

A team has 300 tickets a month, and 200 of them say "please restart the import". Four people do nothing but tickets. A manager wants to hire two more. What would you suggest, with numbers?

### Solution

First, look at the 200 restarts, two thirds of all tickets. If each takes 15 minutes, they cost 50 hours a month. Find out why the import hangs, and repair that. Until then, let a health check restart it by itself and count how often this happens, so that the fault stays visible. This frees about a third of one person's month, every month. After that, measure again what the largest group of tickets is. New people without this step would only be more people who restart things.

### Key points

- SRE applies software engineering to operations, with agreed targets instead of "as reliable as possible".
- The allowed share of failures is a budget for change.
- Operational work is limited, so that time remains to reduce it.
- Making releases small, visible and easy to undo is better than making them rare.

### Questions

Question: What is site reliability engineering, in your own words?
Answer: It is the practice of running systems with the methods of software engineering. Teams agree on a measurable target for reliability, use the allowed failures as a budget for changes, and replace repeated manual work with software. The people on call can also change the system.

Question: What is the difference between DevOps and SRE?
Answer: DevOps is a culture in which development and operations share goals and responsibility. SRE is a concrete way to do that, with service level objectives, error budgets, limits for manual work and blameless reviews. They fit together and are not rivals.

Question: Why is 100 percent the wrong target for reliability?
Answer: Each step closer to 100 costs much more, and users cannot see the difference, because their own network and devices fail more often. It would also forbid every change, since each change has a risk. So the target should be as high as users need, and not higher.

## Measuring reliability: availability, nines and repair times
"Our system is very stable" says nothing. You need numbers to compare months, to promise something to a customer, and to decide where to spend time.

### Availability

**Availability** is the share in which a system works. There are two ways to count:

- **By time**: minutes in which the system worked, divided by all minutes. Simple, but what is "worked" if a third of the users saw errors?
- **By requests**: good requests divided by all requests. This is fairer, because an outage at noon counts more than one at night.

People speak of **nines**. 99.9 percent is "three nines". What a number means in practice:

```python
def downtime(percent, days):
    seconds = round(days * 86_400 * (100 - percent) / 100)
    return f"{seconds // 3600}h {seconds % 3600 // 60}m {seconds % 60}s"


for target in (99, 99.5, 99.9, 99.95, 99.99, 99.999):
    print(f"{target:>7}  month {downtime(target, 30):>11}"
          f"  year {downtime(target, 365):>12}")
```

Output:
```text
     99  month   7h 12m 0s  year   87h 36m 0s
   99.5  month   3h 36m 0s  year   43h 48m 0s
   99.9  month  0h 43m 12s  year   8h 45m 36s
  99.95  month  0h 21m 36s  year   4h 22m 48s
  99.99  month   0h 4m 19s  year   0h 52m 34s
 99.999  month   0h 0m 26s  year    0h 5m 15s
```

Learn two rows by heart: 99.9 is about 43 minutes a month, and 99.99 is about 4 minutes. Four minutes is less than a person needs to wake up and open a laptop. So from 99.99 on, repair must be automatic. Each further nine is not a little more work. It needs another kind of system.

### Two ways to be more available

An outage has two sides: how often it happens and how long it lasts.

```text
availability = time between failures / (time between failures + time to repair)
```

One failure in 30 days with an hour of repair gives 99.86 percent. You can halve the number of failures or halve the repair time, and the result is the same. Making repair faster is often much easier: better alerts, a quick way back to the last version, a tested failover.

### The times of an incident

| Short name | Meaning |
|---|---|
| MTTD | mean time to detect: from the start until somebody or something notices |
| MTTA | mean time to acknowledge: until a person takes it |
| MTTR | mean time to repair, or to recover: until users are fine again |
| MTBF | mean time between failures |

Different teams start and stop the clock at different points, so say what you mean. The most useful is a line of time for each incident: start, noticed, taken, cause understood, users fine. It shows which part is longest. If detection takes 25 of 40 minutes, a faster repair does not help much.

Be careful with these averages. Incidents are few and very different. Nine of ten minutes and one of ten hours give an average of 69 minutes, which describes none of them. Look at single incidents and at the longest ones.

### Four numbers about delivery

A widely used set describes how well a team delivers changes:

1. **Deployment frequency**: how often changes reach production.
2. **Lead time for changes**: from the commit to production.
3. **Change failure rate**: the share of changes that cause a problem.
4. **Time to restore**: how long it takes to recover from a failed change.

The surprising result of long studies is that teams which release often are usually also more stable. Small changes are easier to check and to undo.

### Numbers can lie

- An average over all customers hides the one customer who had a complete outage.
- Planned maintenance is also downtime for a user who needs the service at that moment. Decide openly whether you count it.
- If the number of incidents becomes a personal goal, people stop reporting them. Use numbers to improve the system, never to judge a person.

### Exercise

A service had three incidents in a 30-day month: 10 minutes with all requests failing, 40 minutes with a quarter of the requests failing, and 5 minutes at night with everything failing, when traffic is a tenth of the usual. Assume 1000 requests per minute in normal times and ignore the lower traffic of other nights. Calculate the availability by time (any failure counts) and by requests.

### Solution

```python
minutes = 30 * 24 * 60
by_time = 1 - (10 + 40 + 5) / minutes

failed = 10 * 1000 + 40 * 1000 * 0.25 + 5 * 100
by_requests = 1 - failed / (minutes * 1000)
print(f"by time {by_time:.3%}, by requests {by_requests:.3%}")
```

Output:
```text
by time 99.873%, by requests 99.953%
```

By time, the month misses a target of 99.9 percent. By requests, it reaches it. Neither is wrong, but you must choose one before the month begins. Counting by requests describes better what users felt.

### Key points

- Availability can be counted by time or by requests, and requests are usually fairer.
- 99.9 percent allows about 43 minutes in 30 days, and 99.99 about 4 minutes.
- Fewer failures and faster repair both raise availability, and repair is often the easier part.
- A line of time per incident shows more than an average of all incidents.

### Questions

Question: How much downtime does 99.9 percent allow in a month, and what about 99.99?
Answer: About 43 minutes in 30 days for 99.9, and about 4 minutes for 99.99. With 4 minutes, there is no time for a person to react, so failures must be handled automatically.

Question: What is the difference between availability by time and by requests?
Answer: By time, each minute is either good or bad, whatever the traffic. By requests, I divide good requests by all requests, so partial failures and busy hours are weighted correctly. For services with steady traffic, the second describes the users' experience better.

Question: How can you raise availability without preventing a single failure?
Answer: By shortening the time to detect and to recover. Better alerts, quick rollbacks, automatic failover and practiced steps reduce the length of each outage. Mathematically, halving the repair time has the same effect as halving the number of failures.

Question: Why is mean time to repair a doubtful number?
Answer: Incidents are few and differ a lot, so one long outage changes the average completely. Also, teams define the start and the end differently. I use the time line of single incidents to find the longest phase, and look at the average only over a long period.

## User journeys and service level indicators
Your monitoring has 4000 metrics. Which of them says whether users are happy? A **service level indicator**, SLI, is a number that answers this. Choosing it is the most important step, because everything else is built on it.

### Start with the user, not with the server

Write down what people want to do with your product. For a shop:

1. find a product
2. put it into the basket
3. pay
4. see the state of an order

These are **user journeys**. Sort them by importance. If payment fails, the company loses money at once. If the list of similar products is empty, almost nobody notices. So payment gets the strictest target, and similar products may not need one.

### The form of a good indicator

Use a share of **good events** among all **valid events**:

```text
SLI = good events / valid events
```

The result always lies between 0 and 100 percent, 100 is perfect, and all indicators can be read in the same way. For payment: "the share of payment requests that end without a server error within one second".

| Kind | Good means | Fits |
|---|---|---|
| Availability | answered without an error of ours | web services, APIs |
| Latency | answered within a limit | everything with waiting people |
| Freshness | data is younger than a limit | dashboards, search index, copies |
| Correctness | the result is right | billing, reports, data processing |
| Completeness | all records were processed | pipelines, imports |
| Durability | stored data can still be read | storage, backups |

Two or three indicators per journey are enough.

### Valid and good need decisions

The sentence looks simple, but it has details that you must decide and write down:

- Does a request with status 404 count as bad? Usually not. The user typed a wrong address. But if a release breaks all links, a flood of 404 answers is your fault.
- A refused card is a correct answer, not a failure.
- Requests from health checks and from attackers are not valid events. Leave them out.
- A request that the user cancelled after ten seconds appears nowhere as an error, although it was a failure for this user. With an indicator for latency you can see it.
- An answer with status 200 and the text "something went wrong" counts as good, unless you change the code.

### Latency without an average

Use a limit and a share: "95 percent of searches within 300 milliseconds". Often two limits describe it best: 90 percent within 300 milliseconds and 99 percent within 1 second. The first is about the normal feeling, the second about the worst cases.

```python
durations = [120, 180, 90, 2400, 210, 150, 170, 3100, 140, 160]
average = sum(durations) / len(durations)
fast = sum(1 for d in durations if d <= 300) / len(durations)
print(f"average {average:.0f} ms, within 300 ms: {fast:.0%}")
```

Output:
```text
average 672 ms, within 300 ms: 80%
```

The average of 672 milliseconds describes nobody: eight people had a fast page and two had a very slow one. The share says it honestly.

### Where to measure

The nearer to the user, the more true, and the more difficult:

| Place | Sees | Misses |
|---|---|---|
| Server log or metrics | errors inside the application | requests that never arrived |
| Load balancer | also crashed servers | DNS, network of the user |
| Probe from outside | the whole way, also at night | rare problems, real variety |
| Browser or app of the user | everything | noise from bad devices and networks |

For most teams, the load balancer is the best start: one place, all requests, and it still answers when the application is dead. Add a probe from outside for journeys with little traffic.

### Indicators for work in the background

A pipeline that calculates reports every hour has no requests. Ask what its user expects: "The report shows data that is at most 90 minutes old." Measure the age of the newest data regularly. The indicator is the share of checks in which it was young enough. This finds every kind of failure, also the one in which the job runs without an error but reads an empty file.

### Exercise

A service lets people upload photos and creates small versions in the background. Define three indicators. For each, give the good and the valid events and the place of the measurement.

### Solution

1. **Upload works.** Valid: upload requests with an allowed format and size. Good: answered with success. Measured at the load balancer. A file that is too large is refused correctly and is not valid here.
2. **Upload is fast enough.** Valid: successful uploads up to 5 MB. Good: finished within 3 seconds. Large files would mostly measure the user's connection.
3. **Small versions appear.** Valid: accepted photos. Good: the small version exists within 60 seconds after the upload. Measured by comparing two times in the database or the queue.

The third is the one that is usually forgotten. The upload may be perfect while the background work has been stopped for hours.

### Key points

- An SLI is the share of good events among valid events for something that users want to do.
- Decide and write down what counts as valid and as good.
- Measure latency as a share within a limit, not as an average.
- Measure as near to the user as is practical, often at the load balancer.
- Background work needs indicators for freshness and completeness.

### Questions

Question: What makes a good service level indicator?
Answer: It follows what users feel, it has the form good events divided by valid events, and it is measured near the user. CPU load is not a good indicator, because users can be happy with a busy server and unhappy with an idle one.

Question: Would you count 4xx answers as failures in an availability SLI?
Answer: Normally not, because they are caused by the client, such as a wrong address or missing login. But I watch them separately, since a sudden rise can be caused by our own release. Status 429 needs a decision, because we refuse the request there.

Question: Which indicator would you choose for a nightly data pipeline?
Answer: Freshness and completeness: the share of checks in which the newest data is younger than the promised age, and the share of expected records that arrived. The exit code of the job is not enough, because it can end with success after reading an empty input.

Question: Why measure at the load balancer instead of in the application?
Answer: The load balancer also sees requests that the application never answered, for example when it crashed or was overloaded. Metrics inside a dead process do not exist. It still misses problems before it, such as DNS, so a probe from outside is a useful addition.

## Service level objectives and agreements
The indicator says that 99.93 percent of payments worked. Is that good? You need a line to compare it with. A **service level objective**, SLO, is the target for an indicator over a period.

### The parts of an SLO

> 99.9 percent of valid payment requests are answered without a server error within one second, measured at the load balancer over 28 days.

It has four parts: the indicator, the target (99.9 percent), the window (28 days) and the way of measuring. If one is missing, people will disagree at the worst moment.

### Three terms that sound alike

| Term | Meaning | Who |
|---|---|---|
| SLI | the measured value: 99.93 percent | engineers |
| SLO | the internal target: 99.9 percent | team and product |
| SLA | a contract with consequences: 99.5 percent, or money back | company and customer |

The **service level agreement**, SLA, must be weaker than the SLO. If you promise customers 99.5 and aim at 99.9 yourself, you notice a problem long before you break the contract.

### Finding the number

1. **Look at the past.** What did you reach in the last three months? If users were content with 99.7 percent, this is a sensible start.
2. **Look at the dependencies.** If your service needs a payment provider with 99.9 percent for every request, you cannot promise 99.99.
3. **Ask what users notice.** Over a mobile connection, nobody can feel the difference between 99.99 and 99.999.
4. **Ask what it costs.** From 99.9 to 99.99 usually means a second location, automatic failover and people on call all day.
5. **Write it down as a first version** and look at it again after three months.

A target that you miss every month is ignored, and a target that you never miss teaches you nothing. A good one is missed now and then.

### Choosing the window

| Window | Advantage | Disadvantage |
|---|---|---|
| Moving, last 28 or 30 days | always the present state, as users feel it | does not begin new |
| Calendar month | fits reports and contracts | on the first day, everything is forgiven |
| One week | fast feedback | restless |

Most teams use a moving window of 28 days. It always contains four full weeks, so weekends do not disturb the comparison.

### Different users, different targets

One number for everything is comfortable and often wrong. Give important journeys a stricter target than others. For a service with a few large customers, look at each one: 99.9 percent in total can hide a customer with 90 percent.

```python
requests = {"small customers": 990_000, "one large customer": 10_000}
failed = {"small customers": 10, "one large customer": 900}
total = 1 - sum(failed.values()) / sum(requests.values())
print(f"total: {total:.2%}")
for name in requests:
    print(f"{name}: {1 - failed[name] / requests[name]:.2%}")
```

Output:
```text
total: 99.91%
small customers: 100.00%
one large customer: 91.00%
```

The total reaches the target, while one customer is about to leave.

### Not too good

If your internal service is always at 100 percent, other teams start to depend on it without any protection. When it fails one day, they all fail. Some teams therefore switch off such a service on purpose, for a few planned minutes, so that everybody sees who depends on it. At least publish the target, so nobody expects more.

### An SLO needs a consequence

A number on a dashboard changes nothing. Together with product people, write down what happens when it is missed. That is the subject of the next lesson. And decide who may change the target. If it is lowered every time it is missed, it has no meaning.

### Exercise

An internal service "send email" has had these results in the last three months: 99.95, 99.4 and 99.9 percent of emails sent within five minutes. The teams that use it complained once, in the second month. Its mail provider promises 99.9 percent. Propose an SLO, and say why not 99.99.

### Solution

"99.7 percent of accepted emails are handed to the provider within five minutes, over 28 days." In the bad month, users complained at 99.4, and at 99.9 they were content, so the line lies between. 99.99 is not possible, because the provider alone may be missing for 43 minutes a month, and five minutes of waiting cover only short gaps. Later, with a second provider, a higher target can make sense, if somebody needs it. After three months, compare the target with complaints again.

### Key points

- An SLO is an indicator with a target, a window and a defined measurement.
- An SLA is a contract, and it is weaker than the internal SLO.
- Choose the number from past results, dependencies, needs of users and costs.
- Look at important customers and journeys separately.
- A target without a consequence is only decoration.

### Questions

Question: What are SLI, SLO and SLA?
Answer: The SLI is the measured share of good events. The SLO is our internal target for it over a window, such as 99.9 percent in 28 days. The SLA is a contract with customers that has consequences, and it is set lower than the SLO, so we react before we break it.

Question: How do you choose the first SLO for an existing service?
Answer: I measure the last months, compare the values with complaints, and check the promises of the services it depends on. Then I set a target that users would accept and that we reach most of the time, agree on it with product people, and review it after a few months.

Question: A manager demands 99.999 percent for an internal tool. How do you answer?
Answer: I show what it means: 26 seconds a month, so no person can react and every part must be doubled and switched automatically. Then I ask what a failure of ten minutes would really cost. Usually we find that 99.5 or 99.9 percent is enough, and the money is better spent elsewhere.

Question: Can a service promise more than the services it depends on?
Answer: Only if it can work without them for a while, for example with a cache, a queue or a second provider. If every request needs the dependency at that moment, its failures are my failures. So either I change the design, or I set a lower target.

## Error budgets: using the room to fail
The target is 99.9 percent. The remaining 0.1 percent is the **error budget**. It is not a failure that you accept with regret. It is a resource like money, and you decide what to spend it on.

### Calculating it

```python
target = 0.999
requests = 12_000_000
failed = 7_800

budget = requests * (1 - target)
print("budget:", round(budget), "failed requests")
print(f"used: {failed / budget:.0%}")
print("left:", round(budget - failed))
```

Output:
```text
budget: 12000 failed requests
used: 65%
left: 4200
```

In 28 days with 12 million requests, 12,000 may fail. 7800 have failed, so 65 percent of the budget is used. This number is easier to talk about than "99.935 percent". Everybody understands "a third is left, and the period ends in two weeks".

### What spends the budget

- incidents, of course
- risky releases, and a canary release that shows errors to 1 percent of the users
- planned maintenance
- experiments, such as switching off a server on purpose
- a small permanent share of errors that nobody looks at

The last one is often the largest. A steady 0.05 percent of errors uses half of the budget of a 99.9 percent target, every month, without any incident.

### The policy

The budget works only with an agreement that was made in quiet times. An **error budget policy** can be half a page:

| State | What happens |
|---|---|
| More than half is left | normal work, experiments are welcome |
| Less than a quarter is left | risky changes wait or get extra protection, and the largest source of errors is worked on |
| Used up | only corrections, security updates and work on reliability are released, until the budget is positive again |
| One incident used more than 20 percent | a written review with actions is required |

Developers, product people and managers sign it. If the budget is used up and the manager says "but this feature must go out", there is a rule for exceptions: who may allow it, and that it is written down. An exception every week means that the target or the policy is wrong.

### Why this ends the old conflict

Developers now have a reason to care for stability, because failures cost them releases. Operators have a reason to allow changes, because an unused budget is wasted speed. If the budget is never touched, the team is too careful, or the target is too low for the system that you have. Then release faster, or save money.

### Budgets by time

For targets by time, the budget is minutes: 99.9 percent over 28 days gives 40 minutes. An outage of 25 minutes uses 62 percent of it. Budgets by requests are better, because a failure for a tenth of the users counts as a tenth.

### Not every failure is yours

A cloud region fails, and the budget is gone. Should it count? Most teams say yes, because users do not care whose fault it is. And it was your choice to depend on that one region. The policy may say that such an event does not stop releases, because a stop would not help. But the number stays honest.

### Common mistakes

- The budget is measured, but nothing follows. Then it is decoration.
- The stop for releases is used as a punishment. It is meant to give time for repairs.
- Corrections are stopped as well. A correction that lowers the errors must always go out.
- One budget for thirty journeys. Nobody knows what to do when it is empty.
- The numbers are cleaned after each incident until they look good.

### Exercise

The target is 99.5 percent over 28 days, with 2 million requests in the period. On day 10, a release caused 6000 failed requests in one hour. Apart from that, 150 requests fail every day. Is the budget enough until day 28? What do you suggest?

### Solution

```python
budget = 2_000_000 * 0.005
used_day_10 = 6000 + 10 * 150
end = 6000 + 28 * 150
print(round(budget), used_day_10, end)
```

Output:
```text
10000 7500 10200
```

The budget is 10,000. On day 10, 7500 are used, and with the steady errors the result will be 10,200 on day 28, slightly over. Suggest two things: find the reason for the 150 daily errors, because without them the period would end near 7500, and protect the next releases with a canary step and a fast way back. A complete stop is not needed yet, but the room for another accident is small.

### Key points

- The error budget is 100 percent minus the target, counted in failed requests or minutes.
- It is spent on incidents, releases, experiments and permanent small errors.
- A written policy says what happens when it runs low, before it happens.
- An empty budget gives reliability work priority, and a full one means that you may go faster.

### Questions

Question: What is an error budget, and what do you do with it?
Answer: It is the share of failures that the SLO allows, for example 0.1 percent of the requests in 28 days. The team can spend it on releases and experiments. When it is used up, work on reliability gets priority until the budget has recovered.

Question: The budget is used up, but the business wants to release a big feature. What happens?
Answer: The policy decides, and it was agreed before. Normally the feature waits, while corrections and reliability work go on. If there is an exception, a named person takes the decision and it is written down. If exceptions become normal, we have to talk about the target itself.

Question: What does it mean if a team never uses its error budget?
Answer: Either the target is too low compared with what the system delivers, or the team is too careful and could release faster. Other teams may also begin to rely on the better value. I would use the room for more frequent releases or experiments, or discuss the target.

Question: Should an outage of the cloud provider count against your budget?
Answer: I would count it, because users felt it, and the dependency was our decision. The policy can say that such an event does not stop releases. But the honest number shows whether we need a second region or another design.
