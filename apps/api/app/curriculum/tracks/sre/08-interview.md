---
title: Interview preparation
level: advanced
---

## How reliability is asked in interviews
Interviews for reliability work usually have several rounds: knowledge of systems such as Linux and networks, some programming, a design, a search for a fault, and a talk about incidents that you have lived through. This lesson gives you the core for each, and shows what the interviewer listens for.

### The rounds

| Round | Typical question | What counts |
|---|---|---|
| Troubleshooting | "The site is slow. What do you do?" | method, questions, calm |
| Systems | "What happens when you type an address into a browser?" | depth where you know it, honesty where not |
| Design | "Design a system for sending notifications" | failures, limits, operation |
| Programming | "Find the ten most frequent addresses in a log" | working, readable code |
| Practices | "How do you set an SLO?" | users first, trade-offs |
| Experience | "Tell me about an outage" | learning, no blame |

### The core in numbers

- 99.9 percent: 43 minutes in 30 days. 99.99 percent: 4.3 minutes.
- Burn rate 14.4: 2 percent of a 30-day budget in one hour.
- Three layers with three attempts each: 27 requests.
- Five parts in a row with 99.9 percent each: 99.5 percent.
- With three zones and one that may fail: at most two thirds of the capacity in use.
- Requests in the system: rate times duration.

### Short definitions

| Term | One sentence |
|---|---|
| SLI, SLO, SLA | measured share, internal target, contract |
| Error budget | the failures that the target allows, spent on change |
| Toil | manual, repeated work without lasting value |
| Blast radius | how much a failure or change can hit |
| Canary | a small share of traffic for a new version, compared with the old |
| Circuit breaker | stops calls that will fail, and tests now and then |
| Load shedding | refuses work early to keep the rest alive |
| Idempotent | a second time has no further effect |
| RPO, RTO | accepted loss of data, accepted time to recover |
| Failure domain | everything that fails together |

### The troubleshooting round

The interviewer plays the system and answers your questions. The aim is not to guess the solution quickly. Use this order and say it aloud:

1. **Clarify.** "Slow for whom? Since when? All pages?"
2. **Size.** "Are users losing orders? Then I reduce the harm first."
3. **Changes.** "What was changed near the start?"
4. **Narrow down.** From the outside to the inside, by halves: "Is it slow directly at the server too?"
5. **Guess and test.** "I suspect the database, because the processor is idle. I would look at the active queries."
6. **Repair, check, prevent.**

If you do not know a command, describe what you want to see: "I want the list of connections by state. On Linux, `ss` shows it." That is enough.

### A small program

Tasks are often about logs. Practice this until it is easy:

```python
from collections import Counter

log = """\
10.0.0.4 GET /pay 500 31
10.0.0.7 GET /tea 200 12
10.0.0.4 GET /pay 200 45
10.0.0.9 GET /pay 500 29
10.0.0.4 GET /tea 200 10
"""

totals, errors = Counter(), Counter()
for line in log.splitlines():
    _, _, path, status, _ = line.split()
    totals[path] += 1
    if status.startswith("5"):
        errors[path] += 1

for path, count in totals.most_common():
    print(f"{path}: {errors[path]}/{count} failed ({errors[path] / count:.0%})")
```

Output:
```text
/pay: 2/3 failed (67%)
/tea: 0/2 failed (0%)
```

Then expect questions: What if the file has 200 GB? Read it line by line, so memory depends only on the number of different paths. What about broken lines? Count and skip them. How would you do it with the tools of the shell? `awk` with an array, or `sort | uniq -c`.

### Telling about an incident

Prepare two stories. Each has five parts, and takes three minutes: the situation and the effect on users, your role, what you did and why, the result, what changed afterwards. Choose one in which you made a mistake. "I restarted the primary database, because I thought it was the replica. After that, we gave the prompts different colors, and the tool asks for the name." This shows more than a story in which you save everybody.

If you have no job experience yet, use a project: a broken deployment, a lost file, a server that you repaired. The structure is the same.

### Questions for them

You also choose. Ask: How many calls did the last week on call have? What was the last larger incident, and what changed after it? How much time do people spend on operational work? Who may stop a release? The answers tell you more than any description of the job.

### Exercise

Answer in one minute each: "What is the first thing you would improve in a team with an outage every week?" and "When is reliability good enough?"

### Solution

First: "I would look at the outages of the last three months and sort them by cause and by phase. Usually most follow a change. Then the best first step is a quick, tested way back and smaller releases, because it helps against causes that we do not know yet. If detection takes longest, I begin with alerts on what users feel. I would not begin with new tools."

Second: "When users would not notice an improvement, or when the next step costs more than the failures do. The SLO writes this down. If we are above it with an unused budget, I would rather spend the time on features or on speed. If users complain although we reach it, the indicator or the target is wrong."

### Key points

- Say your method aloud: clarify, size, changes, narrow down, test, repair, prevent.
- Know the few numbers by heart, and calculate the rest.
- Prepare two honest stories about incidents, one with your own mistake.
- For each practice, know its price and when you would not use it.
- Ask about calls, incidents and time for improvement.

### Questions

Question: What happens in the first five minutes after you are paged?
Answer: I confirm the page, look at the size of the effect on users, and check the time line and recent changes. If it is serious or unclear, I open an incident and call others early. If there is a safe way to reduce the harm, such as a rollback, I take it before I search for the cause.

Question: How do you convince a product manager to invest in reliability?
Answer: With their own numbers: lost orders per outage, hours of support, customers who left, and the used error budget. I propose one concrete step with its cost and its expected effect. A shared objective makes the decision less personal, because we agreed on it earlier.

Question: Do you prefer to prevent failures or to recover quickly?
Answer: Both, but if I must choose, quick detection and recovery come first, because they help against unknown causes too. Prevention has limits, since something new always fails. The exception is loss of data and security, where recovery may be impossible, so prevention gets more weight.

Question: What would you do in your first month in a new team?
Answer: Listen and learn: go along with the on call shift, read the last incident reviews, draw the system with its dependencies, and repair one small annoying thing. Then I compare what hurts users with what the team works on, and suggest one or two improvements with numbers.

## Longer scenarios with full answers
Practice these aloud. Read the question, talk for five minutes, then compare. Your answer may be different and still good. What matters is a clear order, numbers, and the risks of your own proposal.

### Scenario 1: checkout fails for some users

"You are paged: 8 percent of checkouts fail. Go."

"I confirm and open an incident, because this is about money. First questions: since when, and is it growing? I look at the errors: which status, which service creates it? At the same time, I ask for the changes of the last two hours. 8 percent is a hint: with twelve servers, one sick server would give about 8 percent. So I split by server first. If one server has all the errors, I take it out of the load balancer, which solves the users' problem in a minute, and keep it running for the search. If the errors are spread evenly, I split by payment method, app version and region. If one payment method fails, I hide it for the moment with a flag. If a release fits the time, I roll back. I send a first update within ten minutes. After the repair, I watch for half an hour, and then we write a review. One of its questions is why one sick server was still in the load balancer: the health check probably tests only whether the process runs."

What is good here: the number is used as a clue, the harm is reduced first, and the end looks at the deeper weakness.

### Scenario 2: objectives for a messaging service

"Define indicators and targets for a chat application."

"I start with what users expect: a sent message arrives quickly, is not lost, not doubled, and in order. So my first indicator is delivery: the share of accepted messages that reach the device of an online receiver within two seconds. The second is acceptance: the share of attempts to send that the server accepts within one second. The third is durability: the share of accepted messages that can still be read a day later, measured with test messages. For the first, I would begin with 99.5 percent, because phones and networks are outside of our control, so I measure from the server to the acknowledgment and only for receivers with a live connection. For acceptance, 99.9 percent. For lost messages, a budget makes little sense to users, so I treat each loss as a fault and check it with counts. Then I compare with the last weeks, agree with the product people, and set burn rate alerts for the first two. I would not set a target for typing indicators, since nobody is harmed when one is missing."

### Scenario 3: a design with failures in mind

"Design a service that sends one million emails a day, reliably."

"One million a day is about 12 per second on average, and perhaps 100 at the peak, so the load is not the problem. Reliability is. The API writes the job into a database and answers only when it is stored. Workers take jobs from a queue, send them to a mail provider, and mark them as done. After a crash, a job is taken again, so each has a unique number that prevents double sending as far as the provider supports it. Failed attempts are repeated with growing pauses, and after some hours they go to a list for people. A second provider takes over when the first fails, behind a circuit breaker. Important emails, such as a password reset, have their own queue, so that a newsletter cannot block them. My indicator is the share of important emails that were handed over within one minute. I alert on the age of the oldest job, because it shows every kind of standstill. In a readiness review, I would try: provider slow, worker killed in the middle, database restarted. For the limits, I need to know what the provider allows per second."

### Scenario 4: the error budget dispute

"The budget is used up. The sales department has promised a feature to a large customer for Friday."

"I look at what used the budget. If it was the same part that the feature changes, a release is a real risk for all customers. If it was a fault of the cloud provider, a stop would not improve anything. The policy that we agreed on says who may decide. I bring facts to this person: the risk, and what we can do to lower it. For example, we release the feature behind a flag for this customer only. It then touches nobody else, it is watched during the first day, and we can switch it off in seconds. In exchange, the reliability work for the main cause gets a fixed place in the next two weeks. The exception is written down. If we have such a talk every month, the target, the policy or the way in which sales makes promises must change."

### Exercise

Answer this one yourself, in writing, in ten sentences: "Every night at 02:00, latency rises for 20 minutes. Nobody is paged, because it does not last. Should we care, and what do you do?"

### Solution

A regular time points to a scheduled job: a backup, a report, a deletion of old data, the rotation of logs. I would look at the list of jobs on all machines and in the cluster, also those of other teams. A trace from 02:05 shows which call is slow, probably the database.

Should we care? I look at how many users are hit and how much of the budget it uses. If 20 minutes a night exceed the latency target for a few users, this is small. But users in another time zone may have their afternoon at 02:00, and the job grows with the data, so the problem moves slowly into the morning. So I create a ticket, not a page.

Possible repairs are: the job reads from a replica, works in small portions with pauses, gets an index, or moves to a quieter time. Afterwards, I check the chart for a week, and add the job to the annotations, so the next person sees at once what happens at 02:00.

### Key points

- Use the numbers in the question as clues, such as 8 percent and twelve servers.
- Reduce the harm, find the cause, then improve what allowed it.
- In a design, talk about lost and doubled work, limits, alerts and the test of failures.
- Bring facts and a safer third way into a dispute about budgets.
- Say what you would not do, and why.

### Questions

Question: For some minutes, exactly 25 percent of requests have been failing. What is your first idea?
Answer: One of four equal parts is broken, such as one server, one zone or one shard. I split the errors by instance at once and take the bad one out of the traffic if the others can carry the load. Then I ask why the health check did not notice it.

Question: How do you make sure that no job is lost and none is done twice?
Answer: I store the job durably before I confirm it and mark it as done only after the work, so nothing is lost. That means it can run twice after a crash. So the action is made idempotent with a unique number that the receiver or a table checks. Exactly once in effect is at-least-once delivery plus this check.

Question: How would you start with reliability work in a small company without a reliability team?
Answer: With the four things that give the most for little: a check from outside with an alert, a tested backup, a deployment that can be undone with one command, and a short review after each outage. Then one objective for the most important journey. Titles and large tools can wait.
