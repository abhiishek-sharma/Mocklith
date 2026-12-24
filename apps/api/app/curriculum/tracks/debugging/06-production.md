---
title: Production and lasting repairs
level: advanced
---

## Working on a live system
It is 14:10, customers cannot pay, and everybody looks at you. Now other rules apply than at your desk. The goal is no longer to understand the fault. The goal is that customers can pay again. Understanding comes afterward, and it must remain possible.

### First stop the damage

This is called **mitigation**. Look at what you can do quickly and safely:

| Measure | Fits when |
|---|---|
| roll back the last release | the failure began with it |
| switch off a feature | only one function is affected |
| take a bad server out of the traffic | one of many is ill |
| add capacity | the load is too high |
| turn to a second system | a machine or region is down |
| limit or delay requests | a few users or jobs overload everything |

Ask "what has changed?" and undo it, even if you are not sure that it is the cause. A rollback costs minutes. If the failure remains, you have learned something. But check before whether going back is possible at all. If the new version has changed the database, the old program may not understand it.

### Save the evidence

A restart often helps, and it destroys what you need for the search. Before you restart, take from **one** affected instance:

1. stack dumps of all threads, three of them some seconds apart
2. a heap dump if memory is the problem
3. the state of the connections, queues and locks
4. logs, if they exist only on this machine
5. the exact time

This takes two minutes. It is even better to take the instance out of the traffic without stopping it, start a new one, and look at the old one in peace.

### Search without making it worse

In production every action is a risk. Some rules:

- **Read before you write.** Look first, and change nothing without telling others.
- **One change at a time**, with a note of the time. The curve then shows its effect.
- **No debugger with breakpoints** on a process that serves customers. It stands still.
- **Careful with heavy tools**: a profiler that samples is fine, a query that reads a table with a billion rows is not.
- **No quick edit on the server.** It disappears with the next release and nobody knows about it.
- **Two people** for dangerous commands, and always check on which system you are.

### Test a hypothesis on a small part

You can use the tools of releases for debugging too. Send 1 percent of the traffic to a version with more log output or with the possible repair, and compare. Or repeat recorded requests against a copy. With feature flags, you turn a function on only for your own test account, in the real environment.

### Work together

In a larger incident, share the roles: one person **leads** and decides, one or two **search**, one **writes** to customers and colleagues. Write everything in one channel with times. It prevents that two people change something at the same moment, and it becomes the basis for the review.

Say regularly what is known and what is not: "Since 14:02 about 30 percent of payments fail. We are rolling back. Next message at 14:30." Do not name a cause that you only suspect.

### After it

The failure is over when the numbers are normal again, not when the rollback is finished. Keep watching for some time. Then the search for the cause begins, with the evidence that you saved. A rollback has removed the symptom, and the defect is still in the code. With the next release it would come back.

### Exercise

After a release at 13:55, response times rise slowly. At 14:40 requests fail with "no free database connection". A restart helps for 40 minutes. What do you do now, and what do you save?

### Solution

A slow rise that begins again after each restart means that something is used up: connections are taken and not returned. The release is the first suspect, because the times fit. So roll it back, after checking that the database did not change. Before that, take one affected instance out of the traffic and save the stacks of its threads and the list of open connections with their last query. Probably many connections stand idle after the same query. This leads to the place in the code. Then compare the changes of the release: look for a new path that leaves early, for example by an exception, without closing the connection. More connections in the pool would only make the 40 minutes longer.

### Key points

- First restore the service, then look for the cause.
- Save stacks, dumps and states from one instance before the restart.
- Change one thing at a time, write down the time and tell others.
- Use a small part of the traffic to test hypotheses.
- A rollback removes the symptom but not the defect.

### Questions

Question: Production is down. What are your first steps?
Answer: I check how many users are affected and since when, tell the team, and look for a quick way to stop the damage, such as a rollback or switching off a feature. Before a restart I save dumps and logs from one instance. The search for the root cause follows when customers can work again.

Question: Why should you not simply restart a server that hangs?
Answer: The restart destroys the evidence: thread stacks, memory, open connections. Without it the failure returns and we start from zero. I take the instance out of the traffic, save the dumps and then replace it. If there is no time, at least one stack dump is taken before.

Question: Why is a rollback not the end of the work after an outage?
Answer: It removes the symptom but does not explain the failure, so the same fault can return with the next release. We still need to find the cause with evidence, fix it, and add a test or alarm that would catch it earlier.

Question: How do you debug something that happens only in production?
Answer: I use logs, metrics and traces, raise the log level for one module or one account, and compare good and bad requests. I test hypotheses on a small part of the traffic or with recorded requests on a copy. I avoid breakpoints and heavy queries on the live system.

## Repairing the cause and preventing the next one
You have found the line. The temptation is great to change it and go home. But a good repair answers three more questions: is this really the cause? Is the same mistake somewhere else? And how did it get past all checks?

### Symptom or cause

```python
def invoice_line(name, price, discount):
    return f"{name}: {price - discount:.2f}"


def discount_for(customer, discounts):
    return discounts.get(customer)


discounts = {"ana": 2}
for customer in ("ana", "bo"):
    try:
        print(invoice_line("pen", 10, discount_for(customer, discounts)))
    except TypeError as error:
        print("failed:", error)
```

Output:
```text
pen: 8.00
failed: unsupported operand type(s) for -: 'int' and 'NoneType'
```

The quick repair is in the line that crashed: `price - (discount or 0)`. Then the crash is gone. But `discount_for` still returns `None` for unknown customers, and the next function that uses it has the same problem. The better repair is where the wrong value is **created**: `discounts.get(customer, 0)`.

Even that is not always the end. Perhaps "bo" should have a discount, and its entry is missing because of a failed import. Then 0 is a silent wrong price. So ask before the repair: what **should** happen here? A crash that is turned into a wrong number is a step backward.

### The check before you finish

1. Can you explain the failure completely, including why it did not appear **before** and why it appears only for some?
2. Does the failure return if you take the repair out again?
3. Does your new test fail without the repair?
4. Where else is the same pattern? Search the code for it.
5. Does wrong data remain in the database? The program is repaired, but the 300 wrong orders are still there.

If you cannot answer the first question, the search is not over. "I do not know why, but now it works" means that it will come back.

### Five times why

A simple technique goes from the direct cause to the deeper ones:

1. Why did payments fail? No free connections.
2. Why were there none? An error path did not return them.
3. Why did nobody notice in the review? The connection is opened by hand in 14 places, each a little different.
4. Why did no test show it? No test covers a failed payment.
5. Why did it take 40 minutes to see it? There is no alarm for the number of used connections.

Each answer allows a measure: one common way to use connections, a test for the error path, an alarm. The method has a weakness: it draws a single line, but serious failures usually need **several** conditions at once. So at each step ask also "and what else had to be true?".

### Review without blame

A **postmortem** is a short text after a serious failure: what happened with times, the effect, the causes, what helped, and what will be changed, each point with a name and a date. It looks for weak points of the **system**, not for guilty people. "Somebody ran the wrong command" is never the end. Why could one command delete the database? Why did production look like the test system? If people fear punishment, they hide what they know, and you lose the information that you need.

Three measures that are really carried out are better than fifteen on a list. Prefer those that make a mistake impossible (a constraint, a type, one function for all) over those that ask for more care. "Be more careful" is not a measure.

### Exercise

A colleague writes this repair for a crash with empty orders: `try: ship(order) except Exception: pass`. What do you say in the review, and what do you suggest?

### Solution

The crash becomes invisible, but the order is still not shipped, and now nobody finds out. The block also swallows every other error in `ship`, such as a lost connection, so real failures disappear too. First the question must be answered how an empty order can come into being. Probably a check is missing when it is created, and this is where the repair belongs. If old empty orders exist, `ship` should refuse them with a clear error, and they must be cleaned up in the data. A test creates an order without lines and expects a refusal.

### Key points

- Repair where the wrong value is created, not only where it crashes.
- You are done when you can explain the failure completely, including why it did not appear earlier.
- Look for the same pattern elsewhere and for wrong data that remains.
- Ask for the conditions behind the failure, and prefer measures that make the mistake impossible.
- A review looks at the system and not for a guilty person.

### Questions

Question: What is the difference between fixing a symptom and fixing the cause?
Answer: A repair of the symptom removes what is visible, for example by catching the exception or adding a check for null. The cause remains and appears elsewhere. A repair of the cause changes the place where the wrong state is created, and I can explain why the failure cannot happen again.

Question: How do you know that a bug is really fixed?
Answer: I can explain it fully, my new test fails without the repair and passes with it, and the original recipe no longer leads to the failure. For rare failures I repeat it often enough. In production I watch the metric that showed it.

Question: What belongs in a postmortem?
Answer: A timeline, the effect on users, the causes and conditions, what helped to find and end it, and a few measures with an owner and a date. It is written without blame, because the aim is to improve the system, and people speak openly only then.

Question: Somebody deleted production data with a wrong command. Is human error the root cause?
Answer: No, it is the beginning of the question. People will always make mistakes. I ask why one command was enough, why the person had these rights, why the systems looked alike and how fast a restore was. The measures belong there, such as limited rights, a second confirmation and tested backups.
