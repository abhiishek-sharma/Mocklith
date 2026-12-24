---
title: In depth
level: advanced
---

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

### Key points

- The long window shows that enough budget was really spent, so a tiny spike does not page anyone.

### Questions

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

### Key points

- Clients keep retrying, so the retry traffic alone is more than the service can handle.

### Questions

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

### Key points

- The calculation assumes that the copies fail independently.

### Questions

Question: On paper, two copies at 99 percent give 99.99 percent. Why is the real number often much lower?
Answer: The calculation assumes that the copies fail independently. In practice they share things such as a release, a configuration, a network or a database, so one mistake can take both down at the same time.
