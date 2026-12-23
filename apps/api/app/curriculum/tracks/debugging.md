---
title: Debugging
group: tools
summary: Find the real cause of a bug with a steady method instead of guesses.
aliases: troubleshooting, root cause analysis, bug fixing
---

# Basic

## Reproduce the bug first
Before you change anything, find steps that make the bug happen every time. Without them you cannot tell whether your fix worked or the problem just did not show up. Write down the input, the version and the settings. Then make the example smaller: remove data and steps until only what is needed remains. A small example often shows the cause by itself, and it can become an automated test that stops the bug from coming back. The trap is to edit code after one look at the report. You may fix something that was never broken.

```python
def average(values):
    return sum(values) / len(values)


for sample in ([4, 6], [5], []):
    try:
        print(sample, average(sample))
    except ZeroDivisionError as error:
        print(sample, "fails:", error)
```

Output:
```text
[4, 6] 5.0
[5] 5.0
[] fails: division by zero
```

Question: Why should you be able to reproduce a bug before you try to fix it?
Answer: A reliable way to trigger it is the only way to know that your change really fixed it. It also gives you a small case to study and a test to keep.

## Reading a stack trace
A stack trace shows which functions were running when an error happened and which line each had reached. Read the error type and message first, because they say what went wrong. In Python the message and the failing line are at the bottom, while Java and JavaScript put them at the top. Next, look for the frame nearest the error that belongs to your own code, not to a library. That is usually the best place to start. The line that crashed is not always the line that is wrong. A bad value may have been created much earlier and only used here.

```text
Traceback (most recent call last):
  File "shop.py", line 12, in <module>
    print_receipt(order)
  File "shop.py", line 7, in print_receipt
    print("Total: " + order["total"])
TypeError: can only concatenate str (not "int") to str
```

Question: Where do you look first in a Python stack trace, and why may the fix belong somewhere else?
Answer: Start at the bottom, with the error message and the last frame in your own code. The fix may belong earlier, because the wrong value could have been created in another function and only caused the crash here.

## Prints and breakpoints
You need to see what the program really does, not what you believe it does. A print statement is quick and works anywhere, but you must decide in advance what to show and run again for each new question. A breakpoint pauses the program so you can look at every variable, step line by line and go up the call stack. In Python, `breakpoint()` opens the debugger at that line. In JavaScript, `debugger;` pauses when developer tools are open. Print the value and its type, since `5` and `"5"` look the same when printed. Remove these lines before you commit.

```python
def add_fee(price, fee):
    print(f"{price=} {fee=}")
    return price + fee


print(add_fee("5", "2"))
```

Output:
```text
price='5' fee='2'
52
```

Question: When does a breakpoint help you more than a print statement?
Answer: It helps when you do not yet know which value matters. The program pauses and you can inspect every variable, step through the code and look at the callers without editing and running again.

# Intermediate

## Narrowing the search by halves
When the cause could be anywhere, do not read everything. Pick a point near the middle of the path from input to wrong output and check the data there. If it is already wrong, the bug is before that point. If it is right, the bug is after it. Each check removes about half of what is left. The same idea works on a long input file, on a list of settings and on history, where `git bisect` finds the commit that broke something. Change one thing at a time. If you change three things and the bug goes away, you do not know which one mattered.

```python
def works(rows):
    return all(row.isdigit() for row in rows)


rows = ["10", "20", "30", "4O", "50", "60", "70", "80"]
while len(rows) > 1:
    half = len(rows) // 2
    rows = rows[half:] if works(rows[:half]) else rows[:half]
    print(rows)
```

Output:
```text
['10', '20', '30', '4O']
['30', '4O']
['4O']
```

Question: How would you find which part of a ten step data pipeline produces a wrong value?
Answer: Check the data after a step near the middle. If it is wrong there, search the earlier steps, otherwise the later ones, and repeat. Each check halves the steps that could hold the bug.

## Conditional breakpoints and watchpoints
A normal breakpoint in a loop that runs ten thousand times is no help. A conditional breakpoint stops only when an expression is true, for example when `order_id == 981`. A logpoint prints a message without stopping and without a change to the source. A watchpoint, or data breakpoint, stops when a variable or a field changes, which answers the question "who set this to null?". Not every language and debugger has all of these. A complex condition in hot code can slow the program a lot, because the debugger checks it each time, and that can hide bugs that depend on timing.

```python
def total(orders):
    result = 0
    for order in orders:
        if order["price"] < 0:
            breakpoint()  # pauses only for the bad order
        result += order["price"]
    return result
```

Question: A field has a wrong value and many functions can write to it. Which debugger feature fits, and why?
Answer: A watchpoint, because it pauses at the moment the field changes and shows the exact line and call stack that wrote it. You do not need to guess which function to stop in.

## Following one request through the logs
In production you usually cannot pause the program, so logs are your evidence. Useful log lines have a time, a level, an event name and the ids involved. Give each request an id when it arrives, add it to every line and pass it to the services you call. Then one search shows the whole story of a failed request, even when many run at once. Read from the first error forward, because later errors are often only results of it. Never log passwords, tokens or full card numbers. Also avoid logging an error and throwing it again at every layer, since one failure then looks like five.

```python
lines = [
    "req=a1 order received",
    "req=b2 order received",
    "req=b2 stock lookup timed out",
    "req=a1 order saved",
    "req=b2 order failed",
]
for line in lines:
    if line.startswith("req=b2 "):
        print(line)
```

Output:
```text
req=b2 order received
req=b2 stock lookup timed out
req=b2 order failed
```

Question: Why does a request id make production logs much more useful?
Answer: Many requests write to the logs at the same time, so their lines are mixed. A shared id lets you filter to one request and follow it in order, also across services, to the first thing that went wrong.

# Advanced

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

Question: How do you tell a real memory leak from a program that simply uses a lot of memory?
Answer: Watch memory after garbage collection under a steady load. If it levels off, the program just needs that much. If it keeps rising, objects are being kept alive, and comparing heap snapshots shows which ones.

## Fix the cause, not only the symptom
During an outage, first stop the damage: roll back, turn off the feature or add capacity. That is mitigation, and it buys time. The root cause is a separate question, and it needs evidence. Save logs, metrics and a memory or thread dump before you restart anything, since a restart destroys them. State a cause as something you can test: "if the pool is full, then waiting requests should rise at 10:02". Try to prove yourself wrong. Something that happened just before the failure is not always the reason for it.

After the fix, ask why the mistake was possible and why nobody noticed sooner. The answers lead to a test, an alert or a safer design. Serious failures often need several conditions at once, so do not stop at the first one, and do not end at "someone made an error".

Question: Why is a rollback not the end of the work after an outage?
Answer: It removes the symptom but does not explain the failure, so the same fault can return with the next release. You still need to find the cause with evidence, fix it, and add a test or alert that would catch it earlier.
