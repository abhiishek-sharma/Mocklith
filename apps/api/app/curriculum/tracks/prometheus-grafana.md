---
title: Prometheus and Grafana
group: devops
summary: Collect metrics, query them with PromQL, draw dashboards and send alerts people can act on.
aliases: Prometheus, Grafana, PromQL, Alertmanager
---

# Basic

## Metrics, labels and time series
A metric is a named number that you measure again and again, such as the count of requests a server has handled. Prometheus stores each metric with labels, which are key and value pairs like `method="GET"`. Every different combination of name and labels is its own time series: a list of values with timestamps. Labels let you ask narrow questions, such as errors for one path, without inventing a new metric name for each case. The common types are the counter, which only goes up until the process restarts, the gauge, which goes up and down, and the histogram, which counts values in ranges.

```text
http_requests_total{method="GET", status="200"} 1834
http_requests_total{method="GET", status="500"} 12
queue_length 7
```

Question: Would you use a counter or a gauge for the number of jobs waiting in a queue, and why?
Answer: A gauge, because the number of waiting jobs goes up and down. A counter only grows until a restart, so it suits totals such as jobs finished.

## Scraping targets
Prometheus normally pulls metrics. Your application exposes a plain text page, usually at `/metrics`, and Prometheus requests that page from each target at a fixed interval. This is called scraping. Software that you cannot change, such as a database or the operating system, gets a small helper program called an exporter that publishes the page for it. Pulling has a useful side effect: Prometheus knows at once when a target does not answer, and records it as `up` with the value 0. A very short job may finish before any scrape, so it needs another way to report, such as the Pushgateway.

```yaml
scrape_configs:
  - job_name: checkout
    scrape_interval: 15s
    static_configs:
      - targets: ["checkout-1:8080", "checkout-2:8080"]
```

Question: What does Prometheus learn from the fact that it pulls metrics instead of waiting to receive them?
Answer: It knows which targets should answer, so a failed scrape shows that a target is down or unreachable. The up metric becomes 0 for it, while with pushing silence could mean many things.

## Dashboards read from data sources
Grafana draws charts, but it does not usually store your metrics. You connect it to a data source, such as Prometheus, and each panel holds a query. When you open a dashboard, Grafana runs the queries and draws the results. Variables at the top, such as a list of services, let one dashboard serve many teams. Start a service dashboard with what users feel: request rate, error rate and response time. Put CPU and memory below. A common mistake is a wall of fifty panels that nobody can read during an outage.

```promql
sum by (service) (rate(http_requests_total{service="$service"}[5m]))
```

Question: A Grafana panel is empty. Why should you check the data source and its query before you blame Grafana?
Answer: Grafana mostly shows what the data source returns. If Prometheus has no data for that query, or the query filters on a wrong label, the panel is empty even though Grafana works.

# Intermediate

## Rate turns a counter into a speed
A raw counter is hard to read, because it only climbs and drops to zero when the process restarts. `rate()` looks at the samples in a time window and gives the average increase per second. It also notices resets and corrects for them. Apply `rate` to each series first and `sum` afterwards. If you sum first, a restart of one server looks like a strange drop in the total and the result is wrong. The window must hold at least two samples, so a common choice is four times the scrape interval or more. A longer window is smoother but reacts later.

```promql
sum by (service) (rate(http_requests_total[5m]))

sum(rate(http_requests_total{status=~"5.."}[5m]))
  / sum(rate(http_requests_total[5m]))
```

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

Question: What is the job of Alertmanager, given that Prometheus already decides when an alert fires?
Answer: Alertmanager handles delivery: it groups related alerts, removes duplicates, applies silences and routes each alert to the right people. Without it one failure could send hundreds of separate messages.

# Advanced

## High cardinality
Cardinality is the number of different time series. It is roughly the product of the values each label can take, so labels multiply. Prometheus keeps recent series and their index in memory, and each new series costs memory even if it receives one sample. Labels such as user id, email, full URL or request id can create millions of series and crash the server. Keep labels to small, fixed sets, for example the route pattern `/users/:id` instead of the real path. Put details about one request in logs or traces. When memory grows suddenly, look for the metric names with the most series.

```promql
topk(10, count by (__name__) ({__name__=~".+"}))
```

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

Question: You run two identical Prometheus servers. Why do people not receive every alert twice?
Answer: Both servers send the same alert to Alertmanager, which recognizes the same labels and removes the duplicate. The person gets one message, and alerting still works if one Prometheus fails.
