---
title: Observability and alerting
level: intermediate
---

## Observability: metrics, logs and traces working together
An alert says that 4 percent of the payments fail. Now you need answers to questions that nobody prepared: Only with one bank? Only from the new app version? Only when the basket is large? A system is **observable** if you can answer new questions about its inside from the data it already sends, without a new release.

### Three signals, one way

| Signal | Answers | Cost |
|---|---|---|
| **Metrics**: numbers over time | Is something wrong? Since when? How bad? | low, grows with the number of label combinations |
| **Traces**: the path of one request | Which step is slow or fails? | medium, usually only a sample is kept |
| **Logs**: records of events | What exactly happened there? | high, grows with traffic |

A normal search goes from left to right. The metric calls you, the trace shows the service, and the log shows the reason. This works only if you can jump from one to the next. The key is a common **trace id** in all three: every log line contains the id of its request, and every service passes it on.

### Structured logs

Compare:

```text
Payment failed for order 5531 because bank timed out after 3000ms
```

```json
{"level": "error", "event": "payment_failed", "order": 5531,
 "reason": "timeout", "bank": "north", "ms": 3000,
 "version": "2.4.1", "trace_id": "4bf92f3577b34da6"}
```

A program can filter and count the second: all failures by bank, all by version. A few habits make logs useful:

- One event, one line, always with the same names for the same thing.
- Write a line at the end of each request with everything you know about it: route, status, duration, user type, version. One rich line is worth more than ten small ones.
- Use levels with a meaning. An `error` is something that somebody should look at. If 2000 errors per hour are normal, they are no errors.
- Never write passwords, tokens or card numbers, and as little personal data as possible.
- Decide how long you keep logs. Keep all errors, and a share of the successes.

### The four golden signals

For a service that people use, four things tell most of the story:

1. **Latency**: how long requests take, separately for successful and failed ones.
2. **Traffic**: how much is asked of the system.
3. **Errors**: the share that fails, also with wrong content.
4. **Saturation**: how full the scarcest resource is, and what waits.

The first three are what the callers feel. The fourth looks ahead: a connection pool at 95 percent works well today and fails at the next peak. For each service, ask which resource will be the first to end: processor, memory, connections, threads, disk, or a limit at another provider.

### Known and unknown questions

Dashboards answer questions that you had before. An incident brings new ones. So you need places where you can split data by any field: by customer, by version, by region. Fields with many values, such as customer numbers, are too expensive as metric labels, but natural in logs and traces. This is why you need more than metrics.

A useful test after each incident: "Which question could we not answer?" Add the missing field. In a year, this makes a system observable that nobody could look into before.

### Views from outside

Everything so far comes from inside your system. Add checks that behave like a user: open the page every minute from another network, log in, put something into the basket. They find problems before the load balancer, such as DNS or certificates, and they work at night when no real user is there. Mark their traffic, so it does not appear in the numbers of the business.

### What it costs

Observability can cost as much as the system itself. Keep control:

- Metrics: no labels without a limit on their values.
- Traces: keep a small share of normal requests, and all with errors or long durations.
- Logs: short time for details, long time for important records.

Ask of each data stream when somebody last used it.

### Exercise

The payment log contains only the text line above. In the last incident, it took 40 minutes to find that only app version 7.2 with one bank was affected. List what you change, so that this takes two minutes next time.

### Solution

1. Write one structured line per payment with bank, app version, result, reason, duration and trace id.
2. Add a counter for payments with the labels `bank` and `result`. Both have few values. The app version can also be a label, if only a handful of versions exist.
3. Pass the trace id from the app to the bank call.
4. Prepare a saved query or panel "share of failed payments, by bank and by version", linked from the alert.

The last point matters. Data that nobody finds in the night does not help.

### Key points

- Metrics show that and when, traces show where, and logs show why.
- A shared trace id connects the three signals.
- Write structured logs, one rich line per request.
- The golden signals are latency, traffic, errors and saturation.
- After an incident, add the field that would have answered the open question.

### Questions

Question: What is the difference between monitoring and observability?
Answer: Monitoring watches known conditions and tells me when they occur. Observability is the property that I can answer new questions about the system from the data it sends, without changing the code. In practice it needs rich logs and traces that can be split by any field, in addition to metrics.

Question: What are the four golden signals?
Answer: Latency, traffic, errors and saturation. The first three describe what callers feel. Saturation shows how near a resource is to its limit, so it can warn before users are affected.

Question: How do you find the reason for errors that affect only 1 percent of requests?
Answer: I split the errors by the fields that I have, such as version, region, customer type and dependency, until one value stands out. Then I look at traces and logs of some of these requests. If no field explains it, a field is missing in the data, and I add it.

Question: Why not put the customer number as a label on metrics?
Answer: Every value creates new time series, so memory and cost grow with the number of customers. Logs and traces keep such details per event without that problem. In metrics I use a small group, such as the type of the contract.

## Alerts that deserve a phone call
A phone rings at 3:10. If the person finds nothing to do, two things are lost: a night's sleep and some trust in the next alert. After twenty such nights, the real alert is ignored too. This state is called **alert fatigue**, and it is behind many long outages.

### Three classes

| Class | Condition | Way |
|---|---|---|
| **Page** | users are hurt now or very soon, and a person must act | phone, day and night |
| **Ticket** | must be done in the next days | task list |
| **Record** | useful for a later search | dashboard or log |

There is no fourth class "good to know". An email or a chat message that nobody must react to is not an alert. It trains people to look away.

### Four questions for each page

1. Are users affected, or will they be within hours?
2. Is there something to do that a program cannot do?
3. Must it happen now, and not tomorrow morning?
4. Does the alert say enough to begin?

If one answer is no, it is not a page.

### Symptoms before causes

Wake people for what users feel: failed payments, slow pages, missing data. Not for a possible cause, such as a busy processor or a restarted server. There are countless causes, and new ones appear with every release. There are few symptoms, and a good alert on them also finds the causes that nobody imagined.

Two exceptions are useful. The first is a resource that will certainly be used up soon, such as a disk that is full in four hours, because then prevention is much cheaper. The second is a lost protection that no user sees, such as a replica that has been down for a day. That one is a ticket.

### What the message contains

```text
[PAGE] Checkout: 6.2 % of payments fail (limit 1 %), for 8 minutes
Affected: all regions, since 14:02
Dashboard: https://monitor.example.com/d/checkout
Runbook:   https://runbooks.example.com/checkout-errors
Last changes: checkout 2.4.1 at 13:58
```

A tired person knows within ten seconds how bad it is, since when, and where to begin. The line with the last changes answers the most frequent question.

### Limits and noise

- Use shares and not absolute numbers, together with a minimum of traffic. One failed request of three at night is no incident.
- Look at a window of some minutes, not at one moment.
- Compare with normal behavior where a fixed limit does not fit, for example orders compared with the same hour last week.
- One problem, one message. Group alerts by service, and hold back the consequences while the cause is firing.
- Also alert when data is **missing**. A dead service sends no errors.

### Care for alerts

Count for each page: was it real, what was done, how long did it take? Then go through the list every week:

```python
pages = [
    ("checkout errors", 3, 3),
    ("high cpu", 21, 0),
    ("disk almost full", 6, 2),
    ("pod restarted", 34, 1),
]
total = sum(count for _, count, _ in pages)
useful = sum(acted for _, _, acted in pages)
print(f"{useful} of {total} pages led to an action ({useful / total:.0%})")
for name, count, acted in sorted(pages, key=lambda p: p[1] - p[2], reverse=True):
    print(f"{name}: {count - acted} for nothing")
```

Output:
```text
6 of 64 pages led to an action (9%)
pod restarted: 33 for nothing
high cpu: 21 for nothing
disk almost full: 4 for nothing
checkout errors: 0 for nothing
```

Two rules cause 54 of 58 useless calls. Remove `high cpu`, and replace `pod restarted` with a ticket when a container restarts more than five times in an hour. The week after, the phone rings a few times, and people believe it.

As a rough guide, a person should not have more than about two incidents in a shift of twelve hours. More than that leaves no time to work on the causes.

### Exercise

Decide for each: page, ticket or record? (a) One of six web servers does not answer, the others carry the load. (b) The nightly backup failed. (c) No order for 15 minutes on a Tuesday at noon, usually 40 per minute. (d) The certificate of the shop expires in 20 days. (e) Processor load at 92 percent for 10 minutes, pages are fast.

### Solution

(a) Ticket. The design works as planned, but the protection is smaller. If more servers fail and users feel it, the symptom alert will page. (b) Ticket for the same morning. No user is hurt now, but a second failure must not be accepted silently. (c) Page. This is a strong symptom, even if all technical numbers are green. (d) Ticket, and it becomes a page if less than two days are left. (e) Record. It helps with planning.

### Key points

- Page only if users are hurt, a person must act, and it cannot wait.
- Alert on symptoms, and keep causes for dashboards and tickets.
- A message contains the size, the start, the recent changes and links.
- Count which pages led to an action, and remove the others every week.
- Missing data needs its own alert.

### Questions

Question: What is alert fatigue, and how do you fight it?
Answer: People get so many alerts without a need to act that they stop reacting to all of them. I measure how many pages led to an action, delete or downgrade the rest, alert on symptoms instead of causes, and group related alerts. A short weekly review keeps it that way.

Question: Should you page when one of ten servers fails?
Answer: No, if the others carry the load, because users are not affected. It becomes a ticket, so the redundancy is restored during the day. If the failure hurts users, the alert on errors or latency will page anyway.

Question: What information should a page contain?
Answer: What is wrong in the words of a user, how bad it is and since when, which service, the latest changes, and links to the dashboard and the runbook. The person should be able to start without searching.

## Burn rate alerts for objectives
Your target is 99.9 percent over 30 days. When should the phone ring? If you alert as soon as more than 0.1 percent fail, every small disturbance wakes somebody. If you wait until the budget is gone, it is too late. The answer is to look at the **speed** at which the budget is used.

### Burn rate

The **burn rate** says how many times faster than allowed the budget is being used. At a rate of 1, it lasts exactly for the whole period. At a rate of 10, it is gone after a tenth of the period.

```text
burn rate = share of errors / allowed share of errors
```

```python
def burn(error_share, target):
    return error_share / (1 - target)


for share in (0.001, 0.005, 0.0144, 0.1, 1.0):
    rate = burn(share, 0.999)
    hours = 30 * 24 / rate
    print(f"{share:.2%} errors: burn rate {rate:.1f}, empty in {hours:.1f} h")
```

Output:
```text
0.10% errors: burn rate 1.0, empty in 720.0 h
0.50% errors: burn rate 5.0, empty in 144.0 h
1.44% errors: burn rate 14.4, empty in 50.0 h
10.00% errors: burn rate 100.0, empty in 7.2 h
100.00% errors: burn rate 1000.0, empty in 0.7 h
```

A share of 0.5 percent errors sounds small. But it uses the budget of a month in six days.

### Fast and slow

One rule cannot cover both a big outage and a slow leak. Use at least two:

| Kind | Window | Burn rate | Budget used when it fires | Reaction |
|---|---|---|---|---|
| fast | 1 hour | 14.4 | 2 percent | page |
| medium | 6 hours | 6 | 5 percent | page |
| slow | 3 days | 1 | 10 percent | ticket |

The numbers belong together. 2 percent of a 30-day budget in one hour means a rate of 0.02 * 720 = 14.4. For another period or another share, calculate them again with this formula:

```text
burn rate = share of the budget * hours in the period / hours in the window
```

### A second, short window

A window of one hour has a problem: after the repair, the bad minutes stay in it, and the alert goes on for almost an hour. So combine it with a short window, about a twelfth of the long one. Both must be above the limit:

```promql
(
  job:errors:ratio_rate1h{job="checkout"} > 14.4 * 0.001
    and
  job:errors:ratio_rate5m{job="checkout"} > 14.4 * 0.001
)
or
(
  job:errors:ratio_rate6h{job="checkout"} > 6 * 0.001
    and
  job:errors:ratio_rate30m{job="checkout"} > 6 * 0.001
)
```

The long window says "this matters", and the short one says "it is still going on". The names on the left are saved results of recording rules, because the calculation over six hours is expensive. `0.001` is the allowed share for 99.9 percent. A `for` is not needed, since the windows already smooth the value.

### How fast is it?

The window of one hour does not mean that you wait for an hour. If everything fails, the share over one hour passes 1.44 percent after less than a minute. With 10 percent errors, it takes 0.0144 / 0.1 of an hour, which is about nine minutes:

```python
for share in (1.0, 0.5, 0.1, 0.05, 0.02):
    print(f"{share:.0%} errors: page after {60 * 0.0144 / share:.1f} minutes")
```

Output:
```text
100% errors: page after 0.9 minutes
50% errors: page after 1.7 minutes
10% errors: page after 8.6 minutes
5% errors: page after 17.3 minutes
2% errors: page after 43.2 minutes
```

This is the beauty of the method: the worse the problem, the faster the call.

### Latency works the same way

If the goal is "99 percent of searches within 300 milliseconds", an event is bad when it takes longer. The allowed share is 1 percent, and all formulas stay the same. So one method serves every indicator that has the form of good and valid events.

### Little traffic

A service with 10 requests per hour and a target of 99.9 percent: one failure is 10 percent of the hour, a burn rate of 100, and the phone rings. There are several answers:

- Create artificial requests with a probe, so there is enough data.
- Put small services together under one objective.
- Lower the target, because with so few users each failure can be handled personally.
- Demand a minimum number of failures in addition.

Also, a target near 90 percent does not work with these numbers. A burn rate of 14.4 would need 144 percent errors. Then choose smaller factors.

### Exercise

The target is 99.5 percent over 28 days. You want a page when 3 percent of the budget was used within 2 hours. Calculate the burn rate, the share of errors that is the limit, and a sensible short window.

### Solution

```python
period_hours = 28 * 24
rate = 0.03 * period_hours / 2
limit = rate * 0.005
print(round(rate, 2), f"{limit:.2%}", 2 * 60 / 12, "minutes")
```

Output:
```text
10.08 5.04% 10.0 minutes
```

The rule: the share of errors over 2 hours is above 5.04 percent, and the share over 10 minutes is too.

### Key points

- The burn rate is the share of errors divided by the allowed share.
- At rate 1 the budget lasts exactly for the period, and at rate 14.4 it lasts 50 hours of 30 days.
- Use a fast rule and a slow rule, for a page and for a ticket.
- A short second window ends the alert soon after the repair.
- Services with little traffic need probes, grouping or another target.

### Questions

Question: What is a burn rate alert, and why is it better than a fixed limit?
Answer: It compares the present share of errors with the share that the SLO allows and fires when the budget is used too fast. Big problems are reported within minutes, and small ones only if they last. A fixed limit is either too nervous or too slow, and it has no relation to the target.

Question: Where does the number 14.4 come from?
Answer: It is the rate at which 2 percent of a 30-day budget is used in one hour: 0.02 times 720 hours. For another period, another window or another share of the budget, the factor must be calculated again.

Question: Why do you combine a long and a short window?
Answer: The long window makes sure that the problem is significant. The short one checks that it is still going on, so the alert ends a few minutes after the repair. With only the long window, it would go on firing with old errors, and with only the short one, brief peaks would page.

Question: Your service has only 20 requests per hour. Are burn rate alerts useful?
Answer: Not directly, because a single failure is already a high share. I would add synthetic requests, combine several small services in one objective, or require a minimum number of failures. Sometimes a simple check of the most important function is better.
