---
title: In depth
level: advanced
---

## Races and bugs that come and go
If a bug appears only sometimes, look for something that changes between runs: timing, thread order, the clock, random data, or state left by an earlier run. A classic race is check then act. Two workers both read that one item is left, and both sell it. Looking harder at the code with a debugger may make the bug vanish, because pausing changes the timing. Instead, run the case many times under load, add short delays at suspicious points to make the bad order more likely, record the order of events, and use tools such as a race detector where your language has one. The fix is to make the check and the change one atomic step, not to add a sleep.

```python
stock = 1
seen_by_a = stock
seen_by_b = stock
if seen_by_a > 0:
    stock -= 1
if seen_by_b > 0:
    stock -= 1
print("items left:", stock)
```

Output:
```text
items left: -1
```

### Key points

- It suggests a timing problem such as a race, because pausing changes the order of events.

### Questions

Question: A bug disappears whenever you step through the code with a debugger. What does that suggest, and what do you do next?
Answer: It suggests a timing problem such as a race, because pausing changes the order of events. Repeat the case many times under load, add delays or a recorded order of events, or use a race detector, then make the check and the change one atomic step.

## Finding a memory leak
A leak in a language with garbage collection means that something still refers to objects you no longer need. Usual suspects are a cache with no limit, event listeners that are never removed, and global lists that only grow. First confirm it: under a steady load, does memory after each garbage collection keep rising? High but flat memory is normally not a leak. Then take two heap snapshots some time apart, compare which kinds of object grew, and follow the chain of references that keeps them alive. That chain points at the code to fix. Restarting the service every night only hides the problem.

```python
import tracemalloc

seen = {}


def handle(request_id):
    seen[request_id] = bytes(1000)


tracemalloc.start()
before = tracemalloc.take_snapshot()
for i in range(1000):
    handle(i)
after = tracemalloc.take_snapshot()
growth = after.compare_to(before, "lineno")[0].size_diff
print("grew by more than 900 kB:", growth > 900_000)
print("entries kept:", len(seen))
```

Output:
```text
grew by more than 900 kB: True
entries kept: 1000
```

### Key points

- Watch memory after garbage collection under a steady load.

### Questions

Question: How do you tell a real memory leak from a program that simply uses a lot of memory?
Answer: Watch memory after garbage collection under a steady load. If it levels off, the program just needs that much. If it keeps rising, objects are being kept alive, and comparing heap snapshots shows which ones.

## Fix the cause, not only the symptom
During an outage, first stop the damage: roll back, turn off the feature or add capacity. That is mitigation, and it buys time. The root cause is a separate question, and it needs evidence. Save logs, metrics and a memory or thread dump before you restart anything, since a restart destroys them. State a cause as something you can test: "if the pool is full, then waiting requests should rise at 10:02". Try to prove yourself wrong. Something that happened just before the failure is not always the reason for it.

After the fix, ask why the mistake was possible and why nobody noticed sooner. The answers lead to a test, an alert or a safer design. Serious failures often need several conditions at once, so do not stop at the first one, and do not end at "someone made an error".

### Key points

- It removes the symptom but does not explain the failure, so the same fault can return with the next release.

### Questions

Question: Why is a rollback not the end of the work after an outage?
Answer: It removes the symptom but does not explain the failure, so the same fault can return with the next release. You still need to find the cause with evidence, fix it, and add a test or alert that would catch it earlier.
