---
title: Going further
level: intermediate
---

## Monitors people trust
A monitor runs a query on a schedule and notifies people when it crosses a limit. Good monitors use the share of failing requests, not the plain count, because 50 errors mean something different at noon and at night. Look at a window long enough that one bad minute does not page anyone. Group by a tag to get a separate alert for each service from one monitor. Decide what missing data means: for a job that must report every hour, silence is the problem, but for rare errors silence is good news. Set a recovery limit a little lower than the alert limit, or the monitor switches on and off again and again.

```text
sum(last_10m):
  sum:shop.requests.errors{env:prod} by {service}.as_count()
  / sum:shop.requests.total{env:prod} by {service}.as_count()
  > 0.05
```

### Key points

- It should alert when data must always arrive, such as from a scheduled job or a heartbeat, because silence means failure.

### Questions

Question: When should a monitor alert on missing data, and when should it not?
Answer: It should alert when data must always arrive, such as from a scheduled job or a heartbeat, because silence means failure. For numbers that exist only when errors happen, no data is normal and should stay quiet.

## Custom metrics and tag combinations
A metric that you send yourself is a custom metric, and the count that matters is not the number of names. Each unique combination of metric name and tag values is a separate series. Ten services, five regions and 200 customers can make 10,000 series from one line of code. That raises cost and makes queries slower. Do not tag metrics with user ids, request ids or full URLs. Put those on traces and logs instead. Before you add a tag, ask which question it will answer. If the data is already sent, you can limit which tags stay available for queries, but it is better to fix the code.

```python
services, regions, customers = 10, 5, 200
print("without customer tag:", services * regions)
print("with customer tag:", services * regions * customers)
```

Output:
```text
without customer tag: 50
with customer tag: 10000
```

### Key points

- Each unique combination of tag values is its own series.

### Questions

Question: One line of code sends one metric, but it counts as thousands of custom metrics. How is that possible?
Answer: Each unique combination of tag values is its own series. A tag with many values, such as a customer id, multiplies all other combinations, so it belongs in logs or traces instead.
