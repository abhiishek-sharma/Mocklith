---
title: Less manual work, safer changes
level: intermediate
---

## Toil: finding it, measuring it, removing it
Every Monday, someone creates accounts for new employees, clears a full disk, restarts the import and copies a report. Each task is small. Together they eat two days a week, and next year it will be three. This kind of work is called **toil**.

### What toil is

Not all unpleasant work is toil. These signs belong to it:

- **manual**: a person does it by hand, or starts a script by hand
- **repeated**: it comes again and again
- **automatable**: a program could do it, because no judgment is needed
- **reactive**: something from outside starts it
- **without lasting value**: afterwards, the system is as it was before
- **growing with the service**: twice as many customers mean twice the work

The last one is the most dangerous. Meetings and expense reports are not toil. They are overhead. A difficult incident is not toil either, because it needs thinking. Cleaning up an old configuration is unpleasant but has lasting value, so it is engineering.

### Measure it

People underestimate toil, because each piece is short. For two weeks, let everyone write down each task with its duration. Then sort:

```python
tasks = [
    ("reset stuck import", 18, 15),
    ("create customer account", 40, 10),
    ("clean disk on log server", 4, 30),
    ("rotate certificate by hand", 1, 180),
    ("answer 'is it down?'", 60, 4),
]
total = sum(count * minutes for _, count, minutes in tasks)
for name, count, minutes in sorted(tasks, key=lambda t: -t[1] * t[2]):
    share = count * minutes / total
    print(f"{count * minutes / 60:4.1f} h  {share:4.0%}  {name}")
print(f"{total / 60:.1f} hours a month")
```

Output:
```text
 6.7 h   33%  create customer account
 4.5 h   22%  reset stuck import
 4.0 h   20%  answer 'is it down?'
 3.0 h   15%  rotate certificate by hand
 2.0 h   10%  clean disk on log server
20.2 hours a month
```

Add the hidden costs: each interruption costs more than its minutes, and work by hand causes mistakes. The certificate has only 15 percent of the time, but a forgotten one causes an outage. So risk counts too.

### Four ways to remove it

Ask in this order:

1. **Can it disappear?** Why does the import get stuck? If the fault is repaired, nothing must be automated. Often a task exists only because nobody asked.
2. **Can those who need it do it themselves?** A form or a command for creating customer accounts, with checks built in. This is **self-service**.
3. **Can it be automated completely?** Certificates renew themselves, logs are deleted by age.
4. **Can it at least be simplified?** One script instead of twelve steps.

Automating a broken process makes it break faster. So the first question is really the first.

### Is it worth it?

```python
def months_until_worth(build_hours, saved_hours_per_month, care_hours=0.5):
    gain = saved_hours_per_month - care_hours
    return build_hours / gain if gain > 0 else None


print(round(months_until_worth(20, 6.7), 1))
print(round(months_until_worth(60, 2.0), 1))
```

Output:
```text
3.2
40.0
```

20 hours for the customer accounts pay back in about three months. 60 hours for the disk would need more than three years, so look for something simpler, such as a setting that limits the size of the logs. Automation needs care itself: it breaks, and somebody must understand it.

Time is not the only reason. A failover that a person does in 20 minutes and a program does in 20 seconds is worth much more than 20 minutes.

### Levels of automation

| Level | Example: switching to the second database |
|---|---|
| 1 | a page with instructions |
| 2 | a script on the laptop of one person |
| 3 | a shared, tested script that everybody can start |
| 4 | the system suggests the step, and a person confirms |
| 5 | the system does it and tells people |

Not everything must reach level 5. A wrong automatic switch can do more harm than a slow one by hand. Go up one level at a time, and collect trust.

### Safe automation

A script that acts on 500 servers can break 500 servers. Build in:

- a **dry run** that shows what it would do
- small steps, with a check after each
- a limit, such as "never more than 5 percent of the servers per hour"
- a stop button that everyone knows
- a log of who or what did it, and why
- idempotence, so it can be repeated after an interruption

### A limit for the team

Many teams set an upper limit of 50 percent for operational work. If they are above it for a month, they stop taking new duties, or give a service back to its developers until it is better. The number itself matters less than the fact that somebody looks at it and acts.

### Exercise

A team restarts a service by hand 12 times a month, because its memory grows. Each time costs 10 minutes and a short interruption for users. Somebody suggests a nightly automatic restart. Discuss this, and propose a plan.

### Solution

The nightly restart removes the toil within an hour of work, and for the moment it is right. But it hides the fault: if the leak grows, the restart comes too late, and nobody learns of it until then. A plan:

1. Today: restart automatically when the memory passes a limit, one server at a time, so users notice nothing. Count these restarts in a metric.
2. This month: find the leak with a memory profile, and repair it.
3. Then remove the automatic restart, or keep it as a protection with an alert if it is used at all.

### Key points

- Toil is manual, repeated work without lasting value that grows with the service.
- Measure it for two weeks before you decide.
- First ask whether the task can disappear, and only then automate it.
- Automation needs limits, a dry run and a stop button.
- A limit for operational work protects the time for improvement.

### Questions

Question: What is toil, and what is not?
Answer: Toil is manual, repetitive work that could be automated, has no lasting value, and grows with the service, such as restarting a job by hand every day. Meetings are overhead, and solving a new, difficult problem is engineering, even during an incident.

Question: How do you decide what to automate first?
Answer: I measure the tasks by time and frequency and add the risk of mistakes. Then I ask first whether the cause can be removed. From the rest, I take what pays back within a few months or what reduces a serious risk, such as expiring certificates.

Question: What are the dangers of automation?
Answer: It can do a wrong thing very quickly in many places, it can hide faults, and people forget how to do the task by hand. So I use small steps with checks, limits, logs and a stop button, and I practice the manual way from time to time.

## Releases: small, gradual and easy to undo
Most incidents begin with a change. A team that never changes anything would be stable and soon out of business. So the goal is changes that are so small, so visible and so easy to undo that a bad one hardly matters.

### Why small is safer

Suppose each change has a 2 percent chance of a fault:

```python
def chance_of_fault(changes, risk=0.02):
    return 1 - (1 - risk) ** changes


for changes in (1, 5, 50):
    print(f"{changes} changes in one release: {chance_of_fault(changes):.0%}")
```

Output:
```text
1 changes in one release: 2%
5 changes in one release: 10%
50 changes in one release: 64%
```

The total number of faults is the same in both ways. But if a release with one change fails, you know which one it was. With 50, you search, and you cannot take back the bad one without the 49 good ones.

### Strategies

| Strategy | How | Advantage | Price |
|---|---|---|---|
| **Rolling** | replace servers in small groups | simple, no extra servers | two versions at once, slow way back |
| **Blue-green** | a complete second set, then switch the traffic | switch and way back in seconds | double resources, all users at once |
| **Canary** | first 1 percent of traffic, then 10, 50, 100 | a fault hits few users | needs good measurement |
| **Feature flag** | the code is there but switched off | release and activation are separate | old flags must be removed |
| **Shadow** | the new version gets a copy of the traffic, its answers are dropped | no risk for users | cannot be used for writing without care |

They combine well: a rolling release of code whose new function sits behind a flag, which is then opened for 1 percent of users.

### A canary that decides

A canary helps only if somebody compares. Do it automatically: the new version against the old version **at the same time**, with the same kind of traffic:

```python
def judge(old, new, minimum=1000):
    if new["requests"] < minimum:
        return "wait"
    old_share = old["errors"] / old["requests"]
    new_share = new["errors"] / new["requests"]
    if new_share > max(2 * old_share, 0.005):
        return "roll back"
    return "continue"


old = {"requests": 99_000, "errors": 99}
print(judge(old, {"requests": 200, "errors": 2}))
print(judge(old, {"requests": 1500, "errors": 2}))
print(judge(old, {"requests": 1500, "errors": 30}))
```

Output:
```text
wait
continue
roll back
```

Without enough requests, there is no judgment. In the last case, 2 percent errors stand against 0.1 percent. A real tool compares latency and business numbers too, and uses statistics. Comparing with yesterday is weak, because the traffic was different.

Some faults appear late: a memory leak needs hours, and an error in the invoice appears at the end of the month. So keep the way back open for longer than the canary lasts.

### The way back

- A rollback is one command or one button, and it takes minutes.
- It is used regularly, not only in an emergency.
- The old version still works with the present data. This is the difficult part.

For a database, use the pattern **expand and contract**. To rename a column: first add the new one, and write to both. Then copy the old data. Then read from the new one. Only when no old version runs any more, remove the old column. Four small releases instead of one, and each can be undone.

### Configuration is a change too

Many of the largest outages came from configuration, not from code: a wrong rule, a limit set to zero, a flag for all users at once. Such changes often go to all servers within seconds. Treat them like code: in Git, with review, with an automatic check, and rolled out gradually. The same is true for DNS, firewall rules, certificates and data that controls behavior.

### When not to release

A general stop on Fridays is a sign that you do not trust your way back. But it is sensible to avoid releases when nobody would watch, and before the most important days of the year. After a long stop, be careful: many collected changes come out at once.

### Release engineering

The way from code to production is a product itself. It should give the same result every time: a build in a clean environment, an artifact that is built **once** and then moves through all stages, a clear version, tests as a gate, and a record of what runs where. If every build is made again for production, you test one thing and ship another.

### Exercise

You must change the format of a message in a queue. The sender and the receiver are separate services with several servers each. A receiver of the old version cannot read the new format. Plan the releases.

### Solution

1. Release the receiver so that it understands **both** formats. Wait until all its servers run this version.
2. Release the sender with the new format behind a flag. Switch it on for 1 percent of the messages, watch the errors of the receiver, then go to 100.
3. When no old messages are left in the queue, and a rollback of the sender is no longer needed, remove the old format from the receiver.

The receiver goes first, because it must be ready for everything that may arrive. Until step 3, each step can be undone alone.

### Key points

- Many small releases are safer than a few large ones, because causes are clear and the way back is easy.
- A canary compares the new version with the old one at the same time and needs enough traffic.
- Database and message changes use expand and contract.
- Configuration, flags and DNS need the same care as code.
- Build an artifact once and move it through all stages.

### Questions

Question: What is the difference between blue-green and canary?
Answer: Blue-green has two complete environments and switches all traffic at once, so the way back is very quick, but a fault hits everybody. Canary sends a small share to the new version and increases it step by step while comparing errors and latency. It limits the harm but needs good measurement.

Question: How do you rename a database column without downtime?
Answer: In steps that work with both versions: add the new column, write to both, copy old data, read from the new column, and remove the old one when no old code runs. Each step is a separate release that can be undone.

Question: Why does releasing more often make a system more stable?
Answer: Each release is smaller, so it is easier to test, the cause of a fault is clear, and only little must be taken back. The team also practices the process all the time. Rare big releases collect risk and make every problem hard to find.

Question: A canary with 1 percent of traffic was fine, but at 100 percent the database failed. What did the canary not show?
Answer: Effects that depend on the total load, such as more queries per request or more connections. With 1 percent they are invisible. I add a load test, compare the number of queries per request between the versions, and increase the share in more steps with time in between.
