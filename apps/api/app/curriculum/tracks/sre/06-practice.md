---
title: Putting it into practice
level: advanced
---

## Production readiness: before a service goes live
A new service is finished. The developers have tested it, and tomorrow the customers will come. Who asks what happens when the database is slow, who will be called, and whether the backup works? A **production readiness review** is a conversation with a list, held some weeks before the start, while changes are still cheap.

### The areas

**Purpose and targets**

- Who uses it, and what do they lose when it fails?
- Which indicators and objectives exist, and who agreed to them?

**Architecture**

- A drawing with all dependencies, each marked as hard or soft.
- What happens when each one is missing or slow? Was it tried?
- Is there a part that exists only once?

**Changes**

- Is a release automatic, gradual, and undone with one command?
- Can the last version work with the present data?
- Are configuration and infrastructure in version control?

**Capacity**

- What is the limit per server, and what breaks first?
- Are there limits on queues, connections and requests per client?

**Operation**

- Dashboard, alerts on symptoms, runbooks for each alert.
- Who is on call, and have these people practiced?
- Structured logs with trace ids, and no secrets in them.

**Data and security**

- Backups with a tested restore, RPO and RTO.
- Rights as small as possible, secrets in a safe place, certificates that renew themselves.
- A date for deleting personal data.

### How to use the list

Do not use it as an exam at the end. Send it when the project begins, so that the answers grow with the design. In the review, talk about the weak points, and sort them: must be done before the start, must be done within a month, accepted with a name and a reason. Nobody has a perfect list. The aim is that risks are known and chosen.

A small internal tool does not need all of this. Make three levels: for experiments, for normal services, for the few on which the company depends.

```python
service = {
    "objective agreed": True,
    "rollback tested": True,
    "alerts with runbook": False,
    "restore tested": False,
    "load test": True,
    "second on call person": False,
}
required = {
    "experiment": {"rollback tested"},
    "normal": {"rollback tested", "alerts with runbook", "objective agreed"},
    "critical": set(service),
}
for level, checks in required.items():
    missing = sorted(check for check in checks if not service[check])
    print(f"{level}: {'ready' if not missing else 'missing ' + ', '.join(missing)}")
```

Output:
```text
experiment: ready
normal: missing alerts with runbook
critical: missing alerts with runbook, restore tested, second on call person
```

Many of these points can be checked by a program: is there an alert, is there an owner, was the restore tested in the last 30 days? A page that shows this for all services, a **scorecard**, does more than a document that is read once.

### The day of the launch

- Start with few users: a flag, an invitation, one country.
- Have a list of steps with names, and one person who leads.
- Decide before which numbers mean "stop and go back".
- Warn support, and prepare the text for the status page.
- Stay with it for some days, and hold a short review afterwards, also if all went well.

### Who operates it?

If a separate reliability team takes over a service, there is an entrance condition, for example the points of the level "critical", and an exit: if the service produces too much work for months, it goes back to its developers. This sounds hard, but it is the only thing that keeps the interest of both sides in good quality.

### The end of a service

Old services that nobody owns are a danger. A shutdown needs a plan too: find the remaining users in the logs, warn them, switch it off for one hour as a test, wait, switch it off completely, keep a backup for a fixed time, and delete rights, DNS records and costs.

### Exercise

A team wants to start a service next week that sends invoices as PDF by email. It has a dashboard with processor and memory, a daily database backup and a runbook with the text "restart the service". Name five gaps, in the order in which you would close them.

### Solution

1. No indicator for the real purpose: the share of invoices that were sent within a time, compared with the number of orders. Without it, nobody notices that invoices are missing.
2. No protection against sending twice, for example after a restart in the middle. It needs a stored state per invoice.
3. The restore was never tested.
4. What happens when the mail provider is down: a queue with retries, a limit, and an alert on the age of the oldest entry.
5. The runbook has no meaning and no steps. And who is called, and does it need a night call at all? Probably a ticket is enough, since an invoice may come some hours later.

The first two come before the start, the rest within a month.

### Key points

- A readiness review makes risks visible while changes are still cheap.
- It covers targets, dependencies, changes, capacity, operation, data and security.
- Sort the gaps: before the start, soon, or accepted by a named person.
- Launch in small steps with conditions for stopping.
- Services need an owner and a planned end.

### Questions

Question: What do you ask in a production readiness review?
Answer: What users lose when it fails and which objectives exist, what each dependency does to us when it is slow or missing, how a release is undone, where the capacity limit is, which alerts and runbooks exist, who is on call, and whether a restore was tested. I sort the gaps by risk.

Question: A team says there is no time for the review before the launch. What do you do?
Answer: I reduce it to the points that cannot be repaired later: a tested way back, a backup with restore, one alert on the main symptom, and a named contact. And I suggest a start with few users. The rest gets dates. The person who decides signs the open risks.

Question: What is a hard dependency, and why do you list them?
Answer: It is a part without which the service cannot work at all. Each one limits our availability and can take us down. The list shows where a cache, a queue or a fallback is worth the most.

## Project: objectives, alerts and a runbook for a small shop
You will now use the whole first half of the course on one example. The shop `kettle` sells tea. It has a web front, a service for orders, a PostgreSQL database, an external payment provider and a worker that sends emails. Two people operate it. There have been three outages this year, and each was reported by customers.

### Step 1: journeys and indicators

The owner names three things that matter: people find tea, they can pay, and they get a confirmation.

| Journey | Good event | Valid event | Measured at |
|---|---|---|---|
| browse | page without a server error within 800 ms | requests to pages, without health checks | load balancer |
| pay | order accepted or card refused, within 4 s | payment requests | order service |
| confirm | email handed to the provider within 5 minutes | accepted orders | database |

A refused card counts as good, because the system did its work.

### Step 2: targets

Look at the past eight weeks: browse 99.95, pay 99.6, confirm 98.9 percent. The payment provider promises 99.9.

Decision with the owner, over 28 days: browse 99.9, pay 99.5, confirm 99.0. The third target is above the present value, so there is work to do. The reason was found quickly: when the worker restarts, it loses the emails in its memory.

### Step 3: budgets

```python
targets = {
    "browse": (0.999, 900_000), "pay": (0.995, 24_000), "confirm": (0.99, 15_000),
}
for name, (target, events) in targets.items():
    budget = events * (1 - target)
    print(f"{name:8} {budget:4.0f} bad events in 28 days, {budget / 28:.1f} a day")
```

Output:
```text
browse    900 bad events in 28 days, 32.1 a day
pay       120 bad events in 28 days, 4.3 a day
confirm   150 bad events in 28 days, 5.4 a day
```

These numbers show the traffic too: 24,000 payments in 28 days are about 36 an hour, and at night perhaps two. That matters in the next step.

### Step 4: alerts

For browsing, burn rate alerts work well: 14.4 with one hour and five minutes for a page, 6 with six hours and 30 minutes for a page.

For payment, the traffic is small. With a target of 99.5, the fast rule means more than 7.2 percent errors in an hour, which is three of 36. At night, one failure of two would be enough. So add a minimum:

```promql
(
  pay:errors:ratio_rate1h > 14.4 * 0.005
    and pay:errors:ratio_rate5m > 14.4 * 0.005
    and pay:bad_events:increase1h > 3
)
```

And because silence is the worst case, add a probe that runs a test order every five minutes with a test card, and an alert when it fails three times in a row.

For the emails: a ticket when the oldest unsent email is older than 15 minutes, because this value is easy to measure and shows every kind of standstill. Nobody is called at night for it.

### Step 5: the runbook

```text
Alert: payments fail (page)

Meaning: customers cannot pay. In a normal hour about 36 people pay.

1. Dashboard "kettle", row Pay. Errors from the provider or from us?
2. From the provider: open their status page. If they have a fault,
   switch on "pay later":  kettlectl flag on pay-later
   Orders are kept, and customers get a payment link by email.
3. From us, and a release in the last 2 hours: kettlectl rollback
4. Database full of connections (row Database, over 90 of 100)?
   kettlectl restart orders --one-by-one
5. After 20 minutes without success: call the second person, and
   write a notice on the status page.
```

Step 2 exists only because the team built the option "pay later" after a talk about hard and soft dependencies. The provider is no longer a hard dependency.

### Step 6: repair the biggest hole

The confirmation misses its target. The worker gets a table in the database as its queue: the order service writes the email job in the same transaction as the order. The worker reads it, sends, and marks it as done. A restart loses nothing. To avoid sending twice after a crash, the job has a unique number that the provider also gets.

### Step 7: agree on the policy

Half a page, signed by the owner: if a budget is used up, new features wait, and corrections go first. After each page, a short review. Once a month, 30 minutes for the numbers, the alerts and the open actions.

### Result after three months

Such a project should be able to answer: How many pages came, and how many were useful? Did customers still report faults before the alerts? Is a target always reached with room to spare, or never? Then change targets and alerts. The first version is never the last.

### Exercise

In the second month, the provider had a fault of 50 minutes on a Saturday at noon, before "pay later" existed. 70 payments failed. Everything else gave 20 failures in 28 days, with 24,000 payments. Was the target reached? What would you do about the budget?

### Solution

90 failures of 24,000 are 0.375 percent, so the result is 99.625 percent. The target of 99.5 was reached, with 75 percent of the budget used. A single event used 58 percent. By the policy, an event of this size needs a review, although it was "not our fault". The review leads to "pay later", which would have saved most of the 70 orders. Nothing needs to be stopped, but the rest of the period has only 30 failures left, so a risky change of the payment part should wait.

### Key points

- Begin with what the owner says matters, and make three indicators out of it.
- Targets come from the past, the dependencies and the owner, and may be above the present value where work is wanted.
- Services with little traffic need a minimum number of events and a probe.
- A runbook begins with steps that help customers, and good design gives it better steps.

### Questions

Question: How would you introduce objectives in a team that has none?
Answer: I begin with one important service and ask what users must be able to do. I define two or three indicators that we can measure now, look at the past weeks, and agree on first targets. Then I replace noisy alerts with alerts on these targets and review everything after some weeks. One good example convinces more than a big program.

Question: Why do you use a test order as a probe in addition to error rates?
Answer: With little traffic, real requests are too rare to show a fault quickly, and when nobody can reach the shop, there are no failed requests at all. A regular test order checks the complete way, also at night. I mark it, so it does not appear in the numbers of the business.

Question: How do you avoid losing work when a worker crashes?
Answer: The job is stored durably, ideally in the same transaction as the business data, and is marked as done only after it was carried out. After a crash, it is done again. So the action must tolerate a repeat, for example through a unique number that the receiver recognizes.
