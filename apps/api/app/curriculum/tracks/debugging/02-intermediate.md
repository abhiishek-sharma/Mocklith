---
title: Going further
level: intermediate
---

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

### Key points

- Check the data after a step near the middle.

### Questions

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

### Key points

- A watchpoint, because it pauses at the moment the field changes and shows the exact line and call stack that wrote it.

### Questions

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

### Key points

- Many requests write to the logs at the same time, so their lines are mixed.

### Questions

Question: Why does a request id make production logs much more useful?
Answer: Many requests write to the logs at the same time, so their lines are mixed. A shared id lets you filter to one request and follow it in order, also across services, to the first thing that went wrong.
