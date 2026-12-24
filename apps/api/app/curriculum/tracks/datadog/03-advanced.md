---
title: In depth
level: advanced
---

## Which traces are kept
There are two separate decisions about traces. First, sampling decides which traces are sent to Datadog at all. The library makes this choice when the request starts, and passes it on to the next services so that a trace is complete. Second, retention filters decide which received spans are stored and searchable for longer. If you only remember one of these, you will look in the wrong place for a missing trace. Request counts, errors and latency for a service are calculated as trace metrics before the sampling, so they stay correct when you keep only a few traces. Keep errors and important customers at a higher rate, and use the metrics, not a count of stored traces, for alerts.

```bash
export DD_TRACE_SAMPLING_RULES='[
  {"service": "checkout", "resource": "GET /health", "sample_rate": 0.0},
  {"service": "checkout", "sample_rate": 0.1}
]'
```

### Key points

- Sampling may have decided at the start not to send it, or it was sent but no retention filter kept it.

### Questions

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

### Key points

- A histogram gives a percentile for each host, and those cannot be combined correctly.

### Questions

Question: Why use a distribution metric instead of an Agent histogram for response times across many hosts?
Answer: A histogram gives a percentile for each host, and those cannot be combined correctly. A distribution can be merged centrally, so you get one true percentile for all requests.
