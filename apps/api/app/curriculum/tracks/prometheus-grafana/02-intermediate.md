---
title: Going further
level: intermediate
---

## Rate turns a counter into a speed
A raw counter is hard to read, because it only climbs and drops to zero when the process restarts. `rate()` looks at the samples in a time window and gives the average increase per second. It also notices resets and corrects for them. Apply `rate` to each series first and `sum` afterwards. If you sum first, a restart of one server looks like a strange drop in the total and the result is wrong. The window must hold at least two samples, so a common choice is four times the scrape interval or more. A longer window is smoother but reacts later.

```promql
sum by (service) (rate(http_requests_total[5m]))

sum(rate(http_requests_total{status=~"5.."}[5m]))
  / sum(rate(http_requests_total[5m]))
```

### Key points

- Rate detects a reset by seeing a single counter fall.

### Questions

Question: Why must you take the rate of each counter before you sum them, and not the other way round?
Answer: Rate detects a reset by seeing a single counter fall. After summing, the restart of one server is hidden inside the total, so resets cannot be corrected properly and the result is wrong.

## Percentiles from histograms
An average hides slow requests. If most calls take 50 ms and a few take 5 seconds, the average looks fine while some users suffer. A percentile answers a better question: 95 percent of requests were faster than what? A classic Prometheus histogram counts requests in buckets, each with an upper limit in the `le` label. `histogram_quantile` estimates a percentile from those counts. You can add buckets from many servers together before the estimate, but you must keep the `le` label. The result is only as exact as the buckets, so place limits near the response time you care about.

```promql
histogram_quantile(
  0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket[5m]))
)
```

### Key points

- Percentiles cannot be averaged, because each server has a different number and spread of requests.

### Questions

Question: Each of ten servers reports its own 95th percentile. Why is the average of those ten numbers not the 95th percentile for all users?
Answer: Percentiles cannot be averaged, because each server has a different number and spread of requests. Add the histogram buckets of all servers first, then compute one percentile from the combined counts.

## Alert rules and Alertmanager
Two parts share the work of alerting. Prometheus evaluates alert rules, which are queries with a condition. The `for` field says how long the condition must hold before the alert fires, so one bad scrape does not wake anybody. Prometheus then sends the alert to Alertmanager, which groups related alerts, removes duplicates, routes them to the right team and respects silences during planned work. A good rule describes a problem that needs a person now and links to instructions. A trap is an alert on a metric that has disappeared: with no data the expression returns nothing, so it never fires.

```yaml
groups:
  - name: checkout
    rules:
      - alert: CheckoutErrorsHigh
        expr: job:checkout_errors:ratio5m > 0.05
        for: 10m
        labels:
          severity: page
        annotations:
          summary: More than 5 percent of checkouts fail
```

### Key points

- Alertmanager handles delivery: it groups related alerts, removes duplicates, applies silences and routes each alert to the right people.

### Questions

Question: What is the job of Alertmanager, given that Prometheus already decides when an alert fires?
Answer: Alertmanager handles delivery: it groups related alerts, removes duplicates, applies silences and routes each alert to the right people. Without it one failure could send hundreds of separate messages.
