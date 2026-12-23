---
title: Datadog
group: devops
summary: Collect metrics, logs and traces with shared tags, and build monitors that people trust.
aliases: Datadog APM, Datadog Agent, DogStatsD
---

# Basic

## The Agent and tags
Datadog is a hosted monitoring service. A program called the Agent runs on your hosts or in your cluster. It collects system numbers, reads logs, receives data from your applications and sends it all to Datadog. Tags are what make the data useful. A tag is a label such as `env:prod` or `team:payments`, and every query can filter and group by it. Decide on a small list of tags early and use the same spelling everywhere. If one team writes `env:prod` and another `environment:production`, no dashboard can show both properly. Applications send their own numbers to the Agent, often through its StatsD port.

```python
from datadog import initialize, statsd

initialize(statsd_host="localhost", statsd_port=8125)

statsd.increment("shop.orders.placed", tags=["env:prod", "payment:card"])
statsd.gauge("shop.queue.length", 42, tags=["env:prod"])
```

Question: Why should all teams agree on the same tag names before they send data?
Answer: Queries, dashboards and alerts filter and group by tags. If the same idea has several spellings, one query misses part of the data, and teams cannot compare or join their services.

## Joining metrics, logs and traces
A metric tells you that something is wrong, a trace shows where, and a log often shows why. You save time when you can move from one to the other without searching again. Datadog does this with three reserved tags on all data: `env`, `service` and `version`. Set them once through environment variables, and the tracing library uses them too. When trace ids are also written into your logs, you can open a slow request and see its log lines. The `version` tag is easy to forget, but it answers the first question after a problem: did this start with the last release?

```yaml
env:
  - name: DD_ENV
    value: prod
  - name: DD_SERVICE
    value: checkout
  - name: DD_VERSION
    value: "2.14.0"
  - name: DD_LOGS_INJECTION
    value: "true"
```

Question: How does the version tag help you when errors rise in production?
Answer: You can compare errors and response times by version. If only the new version is affected, the release is the likely cause and you can roll back; if all versions are affected, look elsewhere.

# Intermediate

## Monitors people trust
A monitor runs a query on a schedule and notifies people when it crosses a limit. Good monitors use the share of failing requests, not the plain count, because 50 errors mean something different at noon and at night. Look at a window long enough that one bad minute does not page anyone. Group by a tag to get a separate alert for each service from one monitor. Decide what missing data means: for a job that must report every hour, silence is the problem, but for rare errors silence is good news. Set a recovery limit a little lower than the alert limit, or the monitor switches on and off again and again.

```text
sum(last_10m):
  sum:shop.requests.errors{env:prod} by {service}.as_count()
  / sum:shop.requests.total{env:prod} by {service}.as_count()
  > 0.05
```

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

Question: One line of code sends one metric, but it counts as thousands of custom metrics. How is that possible?
Answer: Each unique combination of tag values is its own series. A tag with many values, such as a customer id, multiplies all other combinations, so it belongs in logs or traces instead.

# Advanced

## Which traces are kept
There are two separate decisions about traces. First, sampling decides which traces are sent to Datadog at all. The library makes this choice when the request starts, and passes it on to the next services so that a trace is complete. Second, retention filters decide which received spans are stored and searchable for longer. If you only remember one of these, you will look in the wrong place for a missing trace. Request counts, errors and latency for a service are calculated as trace metrics before the sampling, so they stay correct when you keep only a few traces. Keep errors and important customers at a higher rate, and use the metrics, not a count of stored traces, for alerts.

```bash
export DD_TRACE_SAMPLING_RULES='[
  {"service": "checkout", "resource": "GET /health", "sample_rate": 0.0},
  {"service": "checkout", "sample_rate": 0.1}
]'
```

Question: A customer reports a failed request, but you cannot find its trace. What are the two places where it could have been dropped?
Answer: Sampling may have decided at the start not to send it, or it was sent but no retention filter kept it. Logs may still help, and you can raise the rate or add a filter for errors for the next time.

## Percentiles that can be combined
A histogram metric sent through the Agent is summarized on each host. You get a 95th percentile per host, and averaging those numbers does not give the 95th percentile for all users. A distribution metric sends the data in a form that Datadog can merge, so it can calculate one percentile across all hosts for the tags you choose. Use distributions for response times. Time hides detail as well: when you view a month, many points are joined into one, usually by average, so a short peak can disappear. Choose the maximum as the rollup when peaks matter, and look at a short period before you say that nothing happened.

```python
from statistics import mean

busy_host = [100] * 90 + [900] * 10
quiet_host = [50] * 10


def p95(values):
    ordered = sorted(values)
    return ordered[int(0.95 * len(ordered))]


print("average of host p95:", mean([p95(busy_host), p95(quiet_host)]))
print("p95 of all requests:", p95(busy_host + quiet_host))
```

Output:
```text
average of host p95: 475
p95 of all requests: 900
```

Question: Why use a distribution metric instead of an Agent histogram for response times across many hosts?
Answer: A histogram gives a percentile for each host, and those cannot be combined correctly. A distribution can be merged centrally, so you get one true percentile for all requests.
