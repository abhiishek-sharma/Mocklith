---
title: On call and incidents
level: intermediate
---

## On call that people can live with
Somebody must react when a system fails at night. If this is badly organized, good people leave, and tired people make outages longer. If it is well organized, it is a normal part of the work, and it teaches a lot about the system.

### The rotation

A **rotation** is the plan of who is on call and when. Common rules:

- One person is **primary** and gets the call. A **secondary** is called if the first does not answer within some minutes.
- A shift lasts a week, or a day. Shorter shifts fit services with many calls.
- For a weekly shift with day and night, you need about eight people in one place, or six at each of two places with different time zones. Then each person has one week in several, with time to recover.
- With two places, nobody works at night. This is called **follow the sun**.
- Nights and weekends are paid or given back as free time.
- Handover happens at a fixed time on a working day, never on a Friday evening.

A person on call does not have to sit at the desk, but must answer within the agreed time, for example five minutes, and be able to work on a laptop. During that week, the person gets no important project work, because it would be interrupted anyway.

### The handover

A handover takes ten minutes and answers: What happened? What is still open? Which risky changes come this week? Which alert was noise and is being repaired? A short written note is enough. Without it, the next person begins each problem from zero.

### Learning to be on call

Nobody should begin alone. A good path:

1. **Read** the overview of the system, the runbooks and the last reviews.
2. **Follow** an experienced person for a week and get the same alerts, without responsibility.
3. **Practice** with a game: one person plays an old incident, and the new one says what to look at. The leader tells what the screens would show.
4. **Lead**, with the experienced person as a silent second.
5. **Alone**, with the clear right to wake others.

The last point needs to be said aloud: calling for help is never wrong. Many long outages have one person at their beginning who did not want to disturb anybody.

### Runbooks

A **runbook** is a page of instructions for one alert or one task. The reader is tired and in a hurry:

```text
Alert: checkout errors above 1 %

Meaning: customers cannot pay. This is the most important alert we have.

1. Look at the dashboard, row "By bank". If only one bank fails:
   switch it off with  shopctl bank disable <name>
2. Was there a release in the last hour? Then go back first:
   shopctl rollback checkout
3. Is the database full of waiting connections (row "Database")?
   See the runbook "database connections".

If this does not help within 15 minutes, call the payment team (list 3)
and open an incident with severity 1.

Last tested: 12 November, by Asha
```

Good runbooks have these things in common:

- They begin with the meaning, so the person can judge the size.
- The first steps make users happy again. The search for the reason comes later.
- Commands can be copied, and dangerous ones have a warning.
- They say when to stop trying and whom to call.
- They have a date. An old runbook can be worse than none.

If a runbook contains only steps that never need a decision, it should be a program. Runbooks are a stage on the way to automation.

### Healthy numbers

Track for each week: the number of calls, how many at night, how many without an action, and hours of work outside normal time. More than two incidents per shift on average is too much. If the numbers stay high, the team stops other work and repairs the causes. This must be allowed by the management, or the numbers are useless.

### Exercise

A team of three carries day and night duty for a service with 25 calls a week, most of them at night. Two people want to leave. Name four measures, two that work this week and two for the next months.

### Solution

This week: go through the 25 calls, and turn off or downgrade every alert that led to no action. This usually removes more than half. Then get help from other teams for the rotation, and give free time after bad nights.

Next months: make the most frequent real cause disappear, with time that is officially reserved for it. And widen the rotation to at least six to eight people, for example by including the developers of the service, who then also have a reason to improve it. If both are impossible, talk about the promise: perhaps the service does not need support at night.

### Key points

- A primary, a secondary, a fair rotation and a real handover are the base.
- New people learn by following and practicing before they carry a shift alone.
- A runbook gives the meaning, first steps with commands, and the point at which to call others.
- Too many calls are a fault of the system, and time must be reserved to repair it.

### Questions

Question: How do you prepare a new colleague for on call duty?
Answer: The person reads the system overview and old reviews, follows an experienced colleague for a shift, and practices with replayed incidents. Then they take a shift with a second person in the background. Above all I make clear that waking others is expected when they are stuck.

Question: What belongs in a runbook?
Answer: What the alert means for users, how to check its size, the first steps that reduce the harm, with commands that can be copied, and when to call whom. It has a date of the last test. Steps without any decision should be automated instead.

Question: How do you know that the on call load is too high?
Answer: I count incidents per shift, calls at night and calls without an action. More than about two incidents per shift leaves no time for proper work on the causes. Then I remove noise, reserve time for the main causes, and spread the duty over more people.

## Running an incident: roles, severity and communication
At 14:05, checkout fails. Within minutes, twelve people write in the chat. Three of them restart servers, without telling each other. A manager asks for news every two minutes. Nobody knows who decides. The technical problem is small, and the disorder makes it long. A simple structure prevents this.

### When is it an incident?

If users are clearly affected, if a second person is needed, or if it is not solved within fifteen minutes, call it an **incident**. Do it early. Closing an incident that was harmless costs nothing. Starting the structure too late costs a lot.

### Severity

Agree on levels before you need them:

| Level | Meaning | Reaction |
|---|---|---|
| SEV1 | the most important function fails for many users, or data is in danger | everyone needed, day and night, news every 30 minutes |
| SEV2 | an important function is limited, or there is a way around it | the team on call, news every hour |
| SEV3 | small effect | in working time |

If you are not sure between two levels, take the higher one. You can lower it later.

### Roles

- The **incident commander** leads. This person decides, gives out tasks, keeps the overview, and does **not** repair anything. If the commander begins to read logs, nobody leads.
- The **operations lead** works on the system with the people needed. Only this group changes anything.
- The **communications lead** informs users, support and management, so the others can work.
- A **scribe** writes down times, decisions and results.

In a small incident, one person has several roles. The important point is that everybody knows who has which: "I am the commander. Tomas works on the database. Li writes the updates." When somebody leaves, the role is handed over aloud.

### The flow

1. **Notice.** An alert or a report comes.
2. **Judge.** How many users, which functions, since when? Set the severity.
3. **Reduce the harm.** Go back to the last version, send traffic elsewhere, switch a function off.
4. **Find the cause**, as soon as users are safe, or while the harm is being reduced.
5. **Repair** properly, and watch.
6. **Close** when the numbers have been normal for some time. Say so clearly.
7. **Learn**, which is the subject of the last lesson of this chapter.

The third step comes before the fourth. This feels wrong to engineers, who want to understand. But users do not wait for your understanding. Save logs, a memory dump or one sick server for later, and then roll back.

### Communication

Use one channel for the work and one for the news. Updates have a fixed form:

```text
14:20 SEV1 checkout, update 2
Effect:   about 30 % of payments fail, all countries
Status:   we are going back to version 2.4.0, 50 % done
Next:     update at 14:40, or earlier if something changes
Lead:     Asha
```

- Say what users feel, in their words.
- Never promise a time for the repair that you do not know. Promise the time of the next message, and keep it, even if there is nothing new.
- Do not guess the reason in public. "We are investigating" is honest.
- Tell users on a status page. It must not run on the same system that has failed.

### Changes during the incident

Every change is said aloud before it is made: "I restart node 3 now." One change at a time, then look at the effect. If three people change three things in one minute and it gets better, you do not know why. If it gets worse, you do not know what to undo.

After four hours, people make mistakes. The commander plans a change of people, and sends somebody to sleep even if that person does not want to.

### Exercise

You are called at 9:12. The support reports: "Since about 9:00, many users cannot log in." Two colleagues are already searching. Write what you say in the channel in the first five minutes.

### Solution

> 9:14 I am the commander for this incident. SEV1, because login is the entrance to everything. Tomas, please find out the share of failed logins and since when. Li, please look at which changes went out since 8:30, for login, network and database. Nobody changes anything before saying it here.

> 9:16 First update for support: "Since 9:00, a part of the users cannot log in. We are working on it. Next message at 9:35."

> 9:18 Li found a change of the login configuration at 8:57. We take it back now. Li does it. Tomas watches the numbers. Before that, please save the logs of one login server.

The message contains roles, a level, two clear tasks and a rule for changes. The change from 8:57 is taken back without proof that it is the cause, because this is quick and safe.

### Key points

- Declare an incident early, and choose the higher level when in doubt.
- The commander leads and does not repair.
- Reduce the harm first and search for the cause afterwards.
- One change at a time, announced before it is made.
- Regular updates name the effect, the status and the time of the next message.

### Questions

Question: What does an incident commander do?
Answer: The commander keeps the overview, sets the severity, gives out tasks, decides, and makes sure that communication and handovers work. The commander does not search in logs or change systems, because then nobody would lead.

Question: Would you roll back before you know the cause?
Answer: Yes, if a recent change is a likely reason and the way back is safe. Users benefit at once, and the cause can be studied later with saved logs. I would only be careful if the rollback itself has risks, for example after a change of the data format.

Question: What do you write in an update when nothing is new?
Answer: I still send it at the promised time: what users feel, what was tried and excluded, what happens next, and when the next message comes. Silence makes people ask, and that disturbs the ones who work.

Question: Three engineers try different repairs at the same time. What is the risk?
Answer: They can disturb each other, and nobody knows which change had which effect. If it gets worse, it is not clear what to undo. The commander allows one announced change at a time and has the result observed before the next.

## Finding the cause under pressure
Some people find the reason of a fault in ten minutes, while others search for hours. It is rarely genius. They follow a method, and they do not fall in love with their first idea.

### A method in five steps

1. **Describe the problem exactly.** What fails, for whom, where, since when? And what does **not** fail? "The site is slow" is no description. "Searches by logged-in users take 6 seconds since 10:40, other pages are normal" is one.
2. **Ask what changed.** Most incidents follow a change: a release, a configuration, a certificate, a growing table, a new customer, a change at a provider. Put the time of the first error next to a list of changes.
3. **Form a few guesses** that explain all observations, also the negative ones.
4. **Test the guess that is cheapest to exclude.** A good test can prove you wrong.
5. **Repeat** with what you learned.

Write down the guesses and results in the incident channel. Others then do not test the same thing again, and at the change of shift nothing is lost.

### Divide the system

A request passes through a chain: browser, DNS, load balancer, web server, service, database. Do not walk along it from the beginning. Cut it in the middle. Is the answer slow when you ask the service directly, without the load balancer? If yes, the fault is behind that point. Each cut halves the search.

The same works for groups: one region or all? One version? One customer? One type of request? The most useful question is: **what do the failing ones have in common that the healthy ones do not have?**

```python
from collections import Counter

failed = [
    ("2.4.1", "eu", "north"), ("2.4.0", "eu", "north"), ("2.4.1", "us", "north"),
    ("2.4.0", "us", "north"), ("2.4.1", "eu", "north"),
]
healthy = [
    ("2.4.1", "eu", "south"), ("2.4.0", "us", "south"), ("2.4.1", "us", "west"),
    ("2.4.0", "eu", "west"), ("2.4.1", "eu", "south"),
]
for index, name in enumerate(("version", "region", "bank")):
    bad = Counter(row[index] for row in failed)
    good = Counter(row[index] for row in healthy)
    print(name, dict(sorted(bad.items())), dict(sorted(good.items())))
```

Output:
```text
version {'2.4.0': 2, '2.4.1': 3} {'2.4.0': 2, '2.4.1': 3}
region {'eu': 3, 'us': 2} {'eu': 3, 'us': 2}
bank {'north': 5} {'south': 3, 'west': 2}
```

Version and region are spread equally, so they explain nothing. All failures belong to one bank. A good log system does this comparison for you, over all fields.

### Typical patterns

| Picture | Often means |
|---|---|
| a step up at one moment | a change or a failed part |
| a slow rise over hours or days | a leak, growing data, a full disk |
| a saw blade: rise and sudden fall | memory leak with restarts, or a cache that is emptied |
| errors at every full hour | a scheduled job |
| exactly 1 of 4 requests fails | one of four servers is sick |
| everything takes 5 or 30 seconds more | a timeout is waiting for something dead |
| slow, but the processor is idle | waiting for locks, a pool, or another service |

### Traps of thinking

- **The first idea.** After ten minutes, you see only what fits it. Ask: which observation speaks against it?
- **Two things at the same time** are not cause and effect. The load rose and errors rose. Perhaps users press "reload" because of the errors.
- **"It cannot be X."** Check it. Yesterday's certainty is a frequent cause of long incidents.
- **The interesting explanation.** A rare error in the kernel is more exciting than a full disk. The full disk is more likely.
- **"Nothing changed."** Something always did: the data, the traffic, the time, a certificate, a provider.

### When you are stuck

Say aloud, to another person, what you know and what you only assume. Half of the time, you hear the gap yourself. Compare a healthy system with the sick one, setting by setting. Take a break of five minutes. And ask somebody who has not looked at it yet.

### Exercise

Since 11:00, about a third of the pages needs exactly 10 seconds longer. There was no release. There are three equal web servers, a shared cache with two nodes, and one database. The database is quiet. Give two guesses and the cheapest test for each.

### Solution

Exactly 10 seconds looks like a timeout, and a third looks like one of three web servers.

Guess 1: one web server cannot reach something and waits 10 seconds. Test: split the duration by server in the dashboard, or ask each server directly with `curl`. If only one is slow, take it out of the load balancer.

Guess 2: one cache node is dead, and requests whose key lives there wait for the timeout. Then all three servers have slow pages, and with two nodes I would expect about half of the lookups, though not of the pages. Test: connect to each cache node from a web server.

The split by server decides between the two in one minute, so it comes first.

### Key points

- Describe what fails and what does not, and since when.
- Compare the first error with the list of changes.
- Cut the chain in the middle, and look for what the failing requests have in common.
- Test the cheapest guess first, and look for facts that speak against it.
- Round numbers of seconds point to timeouts, and simple fractions to one of several servers.

### Questions

Question: How do you proceed when you search for the cause of an outage?
Answer: I describe exactly what fails, for whom and since when, and what still works. I compare the start with recent changes. Then I form guesses that fit all facts, test the cheapest one first, and narrow the system down by halves. All results go into the incident channel.

Question: Requests take exactly 30 seconds longer than usual. What do you suspect?
Answer: A timeout. Some part waits for an answer from a dead or unreachable system and goes on after 30 seconds. I look for a setting with this value and use a trace to see which call takes the time.

Question: Everyone says that nothing changed. What do you check?
Answer: Things outside of releases: configuration, feature flags, certificates, scheduled jobs, traffic, the amount of data, changes at the cloud provider or partner, and full disks or limits. Something is always different, even if nobody changed it on purpose.

Question: How do you avoid following a wrong idea for too long?
Answer: I write the guess down with the observation that would disprove it, and I test that first. I set a time limit, for example fifteen minutes, and then explain the facts to somebody new. Facts that do not fit are more valuable than those that do.

## Learning from incidents: the blameless review
The service runs again. Everyone is tired and wants to return to the interrupted work. But the outage was expensive, and you paid for knowledge. A **postmortem**, also called an incident review, collects it, so that the same thing does not hurt you twice.

### Blameless

A review asks how the system allowed the failure, not who is guilty. This is not kindness. It is needed to learn the truth. If people are punished, they hide what they did, and the next incident finds the same trap.

Take the sentence: "Tomas deleted the wrong database." It ends the thinking. Now ask further. Why could one command delete it? Why did the prompts for test and production look equal? Why did the backup take five hours? Each answer leads to something that you can change. The person acted sensibly with the information of that moment. Another person would have done the same.

Blameless does not mean that nobody is responsible. The actions at the end have names.

### When to write one

Decide in advance: every SEV1 and SEV2, each loss of data, every incident that used a large part of the error budget, and near misses that taught something. Write it within a few days, while people still remember.

### The parts

```text
Title:      Checkout failed for 47 minutes
Date:       12 November, severity 1
Effect:     31 % of payments failed, about 5,200 orders. 38 % of the
            error budget for 28 days.

Time line (UTC):
  13:58  release 2.4.1 starts
  14:02  first errors
  14:13  alert "checkout errors"
  14:16  Asha takes the call
  14:25  incident declared, Tomas joins
  14:36  rollback starts
  14:49  errors back to normal

Causes:     The new version opened a second database connection per
            request. The pool was exhausted under full load.

What went well:    The rollback worked at the first attempt.
What went badly:   The alert came 11 minutes after the first errors.
                   The canary step had too little traffic to show it.
Where we had luck: It happened at noon and not on Friday evening.

Actions:
  1. Canary gets 5 % of traffic for 15 minutes      Li, 20 November
  2. Alert on burn rate instead of a fixed limit    Asha, 22 November
  3. Load test covers the checkout                  Tomas, 5 December
```

The section about luck is worth its place. What went well only by chance is the next incident.

### More than one cause

People look for "the root cause". Real incidents have several conditions that came together: the error in the code, the missing test, the canary that saw nothing, the late alert. Remove any one, and the incident would have been smaller or would not have happened. So the question "why?" has branches. Follow several of them, and stop when you reach something that you can change.

"Human error" is never the end of the search. It is the point where the interesting part begins.

### Good actions

| Weak | Strong |
|---|---|
| "Be more careful with releases" | the pipeline stops if errors rise in the canary |
| "Train the team" | the command asks for the name of the database before it deletes |
| "Improve monitoring" | alert when the pool has more than 20 waiting requests |
| "Investigate later" | a task with a name and a date |

Prefer actions that work without anybody remembering them. Three actions that are done are better than fifteen that are listed. Check them every month. Open actions of old reviews are the best prediction of the next incident.

Think of three directions: prevent it, notice it earlier, make the damage smaller. The last two also help with incidents that nobody can imagine today.

### Making use of it

Put all reviews in one place where everyone can read and search. Discuss the interesting ones in a regular round, also with other teams. Once or twice a year, look at all together: which cause returns? If six of ten incidents come from configuration changes, you know what the next project is.

### Exercise

Rewrite these sentences from a review without blame, and add one strong action: "At 16:20 Ravi carelessly changed the firewall and cut off the payment system. He did not follow the procedure."

### Solution

"At 16:20, a firewall change for the reporting system was applied. It also removed a rule that the payment system needs, which was not visible, because the rules have no description of their users. The procedure asks for a review by a second person, but outside of working hours nobody is available for it, so it is often skipped."

Action: firewall rules are kept in code with an owner for each rule, and the pipeline tests the connection from the payment system to its bank after each change and takes the change back if the test fails. Responsible: network team, 1 December.

The new text shows two weaknesses that the first version hid.

### Key points

- Blameless reviews ask how the system made the failure possible.
- A review has the effect, a time line, causes, what went well or badly, and actions with names and dates.
- There is usually no single root cause but several conditions.
- Strong actions work without anyone having to remember them.
- Follow the open actions, and look for patterns over many reviews.

### Questions

Question: What does blameless mean, and does it mean that nobody is responsible?
Answer: It means that we look for weaknesses in the system and the process instead of judging people, because only then do people tell what really happened. Responsibility stays: every action has an owner and a date. Someone acted reasonably with the information they had, and we ask why this information or protection was missing.

Question: Why is "human error" not an acceptable root cause?
Answer: People always make mistakes, so this cause cannot be removed. The useful question is why a single mistake could do so much harm, and why nothing stopped it. The answers lead to changes in tools, tests and access rights.

Question: What makes an action item good?
Answer: It is concrete, has an owner and a date, and works without someone remembering it, such as an automatic check. It prevents the problem, detects it earlier, or limits the damage. "Be more careful" is not an action.

Question: Your team writes good reviews, but the same incidents come back. What is wrong?
Answer: Probably the actions are not done, because nobody reserves time for them. I would track them like other work, report open ones every month, and reduce the number to the few that matter most. The error budget policy can give them priority over features.
