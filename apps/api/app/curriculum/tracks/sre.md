---
title: Site reliability
group: devops
summary: Set reliability targets, alert on real pain, run incidents calmly and learn from each one.
aliases: SRE, site reliability engineering, SLO, SLI, incident management
---

# Basic

## Indicators, objectives and agreements
A service level indicator, or SLI, is a measurement of what users get, such as the share of requests that succeed. A service level objective, or SLO, is the target you set for it, for example 99.9 percent over 30 days. A service level agreement, or SLA, is a promise to customers with a consequence if you miss it, so it is usually looser than your own SLO. Measure as close to the user as you can. A server can report full health while users see errors from a broken load balancer in front of it.

Question: Why should the internal objective usually be stricter than the promise in the customer agreement?
Answer: It gives you warning and time to act. You notice that you missed your own target while you are still inside the promise, before customers are owed anything.

## Error budgets
No service is perfect, and each extra nine costs much more than the last. An error budget is the failure that your objective allows. A 99.9 percent objective allows 0.1 percent of requests to fail. While budget is left, the team can take risks and ship often. When it is spent, the team slows risky changes and works on reliability. This turns an argument between "ship faster" and "be careful" into a number that both sides agreed on earlier. The trap is a budget with no agreed result: if nothing changes when it runs out, it is only a chart.

```python
minutes = 30 * 24 * 60
for target in (0.99, 0.999, 0.9999):
    print(f"{target:.2%} allows {minutes * (1 - target):.1f} minutes of full outage")
```

Output:
```text
99.00% allows 432.0 minutes of full outage
99.90% allows 43.2 minutes of full outage
99.99% allows 4.3 minutes of full outage
```

Question: How does an error budget help when one team wants to release faster and another wants more stability?
Answer: It gives both a shared rule that they agreed on before. If budget is left, releasing is fine; if it is spent, reliability work comes first. The decision rests on user impact, not on who argues better.

## Being on call
On call means that one person is responsible for urgent problems during a set period. Their first job is to reduce harm to users, not to find the deepest cause. They need three things: alerts that matter, access to the systems, and short instructions called runbooks. They also need a second person to call when they are stuck. After each shift, the team should fix what woke people for no reason. Too many pages make people tired, and tired people start to ignore alerts. Repeated manual work, called toil, should be automated or removed instead of being accepted as normal.

Question: You are on call and errors rise just after a release. Do you look for the bug first or roll back first, and why?
Answer: Roll back first if it is safe, because the first job is to stop the harm to users. You can search for the cause afterwards, with logs and the old version running.

# Intermediate

## Alert on symptoms, not causes
A symptom is what users feel, such as failed checkouts or slow pages. A cause is something inside, such as high CPU. Page people for symptoms. High CPU may be harmless, and a failure you never imagined will still show up as a symptom. Put causes on dashboards, where they help you find the reason. An alert that wakes someone should be urgent, need a person and have an action. If it can wait until morning, make it a ticket. A few cause alerts are worth a page when they predict certain harm, such as a disk that will be full in a few hours.

```yaml
- alert: CheckoutFailing
  expr: job:checkout_errors:ratio5m > 0.02
  for: 5m
  labels:
    severity: page
  annotations:
    summary: Customers cannot finish checkout
    runbook: https://runbooks.example.com/checkout
```

Question: Your team gets paged every time CPU passes 90 percent, and usually nothing is wrong. What would you change?
Answer: Page on what users feel, such as error rate or response time, and move the CPU number to a dashboard. Then every page means real harm, and people keep trusting the alerts.

## Roles during an incident
Large incidents go wrong when everybody debugs and nobody leads. Name an incident lead who decides priorities and does not type commands. Others investigate, and one person writes updates for support and customers. In a small team one person may hold two roles, but say so aloud. Keep one channel and write down each action with its time, because this record helps the next person and the later review. Give updates at a fixed rhythm even when there is no news. The trap is several people changing things at once: when it improves, nobody knows why, and one change can hide another.

Question: Why should the person who leads a big incident avoid debugging it themselves?
Answer: Debugging takes full attention, so they would lose sight of priorities, other people's work and communication. The lead keeps the overall picture and coordinates changes, so that two people do not work against each other.

## Blameless postmortems
A postmortem is a written review after an incident. It says what users felt, a timeline, what made the failure possible, what went well and what will change. Blameless means that you assume people acted reasonably with what they knew. If you punish the person who ran the command, the next person hides a mistake and you learn nothing. Ask why the system let one command do so much damage. Serious failures usually have several causes, so do not stop at the first. End with a few actions, each with an owner and a date. "Be more careful" is not an action.

Question: An engineer deleted the wrong database during maintenance. What does a useful postmortem ask, instead of who did it?
Answer: It asks why the mistake was easy and why the damage was large, for example unclear names, wide access rights, no confirmation step or slow restore. The actions change those things, each with an owner and a date.

# Advanced

## Burn rate alerts
A fixed threshold such as "errors above 1 percent" does not know how much your objective can bear. Burn rate does: it is the speed at which you use the error budget. A burn rate of 1 spends exactly the whole budget by the end of the period. At 14.4, one hour uses 2 percent of a 30 day budget, which deserves a page. A slow burn over days deserves a ticket. Use a long window to be sure the problem is real, and a short window as well, so that the alert stops soon after the problem ends. Services with very little traffic need care, because one failed request can look like a disaster.

```python
hours_in_period = 30 * 24
budget = 1 - 0.999
for burn, hours in ((14.4, 1), (6, 6), (1, 72)):
    used = burn * hours / hours_in_period
    print(f"burn {burn}: error ratio {burn * budget:.2%}, {hours} h uses {used:.0%} of the budget")
```

Output:
```text
burn 14.4: error ratio 1.44%, 1 h uses 2% of the budget
burn 6: error ratio 0.60%, 6 h uses 5% of the budget
burn 1: error ratio 0.10%, 72 h uses 10% of the budget
```

Question: Why does a burn rate alert often use a long window and a short window together?
Answer: The long window shows that enough budget was really spent, so a tiny spike does not page anyone. The short window shows that the problem is still happening, so the alert ends soon after recovery.

## Retries can keep a service down
A cascading failure starts small. One slow server answers late, clients time out and retry, and the retries add load to servers that were already busy. Soon the whole service fails, and it may stay down after the first cause is gone, because the retries alone are enough to overload it. Protect yourself on both sides. Clients use few retries, waits that grow, and random jitter so they do not all return together. Servers reject extra work early and cheaply, which is called load shedding, and drop requests whose caller has already given up. Retry at one layer only: three layers with three attempts each can turn one request into 27.

```python
import random


def wait_before_retry(attempt, base=0.2, limit=10.0):
    longest = min(limit, base * 2**attempt)
    return random.uniform(0, longest)
```

Question: The original problem is fixed, but the service stays overloaded. How can that happen, and what do you do?
Answer: Clients keep retrying, so the retry traffic alone is more than the service can handle. Reduce the load, for example by shedding or limiting requests and letting traffic back slowly, and fix the retry rules afterwards.

## Dependencies limit your availability
If a request needs five services and each one works 99.9 percent of the time, all five work together only about 99.5 percent of the time, if they fail independently. Your objective cannot be better than what your hard dependencies allow, unless you change the design. You can make a dependency soft: show the page without recommendations when that service is down. You can cache the last good answer, or do the work later through a queue. Copies help as well, but only if they do not fail together. Two replicas that share one power supply, one configuration push or one bad release are not independent.

```python
print(f"five services in a row: {0.999**5:.3%}")
print(f"two independent copies at 99%: {1 - 0.01**2:.3%}")
```

Output:
```text
five services in a row: 99.501%
two independent copies at 99%: 99.990%
```

Question: On paper, two copies at 99 percent give 99.99 percent. Why is the real number often much lower?
Answer: The calculation assumes that the copies fail independently. In practice they share things such as a release, a configuration, a network or a database, so one mistake can take both down at the same time.
