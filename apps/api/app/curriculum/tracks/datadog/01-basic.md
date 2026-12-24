---
title: The basics
level: basic
---

## The Agent and tags
Datadog is a hosted monitoring service. A program called the Agent runs on your hosts or in your cluster. It collects system numbers, reads logs, receives data from your applications and sends it all to Datadog. Tags are what make the data useful. A tag is a label such as `env:prod` or `team:payments`, and every query can filter and group by it. Decide on a small list of tags early and use the same spelling everywhere. If one team writes `env:prod` and another `environment:production`, no dashboard can show both properly. Applications send their own numbers to the Agent, often through its StatsD port.

```python
from datadog import initialize, statsd

initialize(statsd_host="localhost", statsd_port=8125)

statsd.increment("shop.orders.placed", tags=["env:prod", "payment:card"])
statsd.gauge("shop.queue.length", 42, tags=["env:prod"])
```

### Key points

- Queries, dashboards and alerts filter and group by tags.

### Questions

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

### Key points

- You can compare errors and response times by version.

### Questions

Question: How does the version tag help you when errors rise in production?
Answer: You can compare errors and response times by version. If only the new version is affected, the release is the likely cause and you can roll back; if all versions are affected, look elsewhere.
