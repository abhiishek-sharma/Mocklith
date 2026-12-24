---
title: In depth
level: advanced
---

## High cardinality
Cardinality is the number of different time series. It is roughly the product of the values each label can take, so labels multiply. Prometheus keeps recent series and their index in memory, and each new series costs memory even if it receives one sample. Labels such as user id, email, full URL or request id can create millions of series and crash the server. Keep labels to small, fixed sets, for example the route pattern `/users/:id` instead of the real path. Put details about one request in logs or traces. When memory grows suddenly, look for the metric names with the most series.

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

### Key points

- Each user multiplies the existing series, so memory use and query time grow with the number of users and Prometheus may crash.

### Questions

Question: A developer adds a user_id label to a request counter. What happens, and where should that information go instead?
Answer: Each user multiplies the existing series, so memory use and query time grow with the number of users and Prometheus may crash. Keep labels to small fixed sets and put the user id in logs or traces.

## Recording rules for expensive queries
Some queries read thousands of series and get slow, especially when a dashboard repeats them for many viewers. A recording rule runs the query on a schedule and saves the answer as a new, small time series. Dashboards and alerts then read that series. It also gives a team one shared definition of a number such as error ratio, so an alert and a chart cannot disagree. A rule has no history from before you created it. Be careful with what you save: store sums and counts, or a ratio at the level you need, because you cannot add up saved ratios later.

```yaml
groups:
  - name: checkout_records
    interval: 30s
    rules:
      - record: job:http_requests:rate5m
        expr: sum by (job) (rate(http_requests_total[5m]))
```

### Key points

- One shared definition.

### Questions

Question: Besides speed, what does a recording rule give you when an alert and a dashboard use the same number?
Answer: One shared definition. Both read the same saved series, so they cannot show different values because someone wrote the query in a slightly different way.

## Beyond one Prometheus server
A single Prometheus stores data on its local disk and is not a cluster. For high availability, people run two identical servers that scrape the same targets. Both send alerts, and Alertmanager removes the duplicates. The two copies differ slightly because they scrape at different moments. For long history or a view over many clusters, Prometheus can send samples through remote write to a system built for that, such as Thanos, Mimir or VictoriaMetrics. Keep the local server and its alerts close to the services, so that alerting still works when the network to the central store fails. Also watch the monitoring from outside: an alert that always fires can prove that the path to the pager works.

```yaml
remote_write:
  - url: https://metrics.example.com/api/v1/push
    queue_config:
      max_samples_per_send: 2000
```

### Key points

- Both servers send the same alert to Alertmanager, which recognizes the same labels and removes the duplicate.

### Questions

Question: You run two identical Prometheus servers. Why do people not receive every alert twice?
Answer: Both servers send the same alert to Alertmanager, which recognizes the same labels and removes the duplicate. The person gets one message, and alerting still works if one Prometheus fails.
