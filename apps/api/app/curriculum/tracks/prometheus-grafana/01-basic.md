---
title: The basics
level: basic
---

## Metrics, labels and time series
A metric is a named number that you measure again and again, such as the count of requests a server has handled. Prometheus stores each metric with labels, which are key and value pairs like `method="GET"`. Every different combination of name and labels is its own time series: a list of values with timestamps. Labels let you ask narrow questions, such as errors for one path, without inventing a new metric name for each case. The common types are the counter, which only goes up until the process restarts, the gauge, which goes up and down, and the histogram, which counts values in ranges.

```text
http_requests_total{method="GET", status="200"} 1834
http_requests_total{method="GET", status="500"} 12
queue_length 7
```

### Key points

- A gauge, because the number of waiting jobs goes up and down.

### Questions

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

### Key points

- It knows which targets should answer, so a failed scrape shows that a target is down or unreachable.

### Questions

Question: What does Prometheus learn from the fact that it pulls metrics instead of waiting to receive them?
Answer: It knows which targets should answer, so a failed scrape shows that a target is down or unreachable. The up metric becomes 0 for it, while with pushing silence could mean many things.

## Dashboards read from data sources
Grafana draws charts, but it does not usually store your metrics. You connect it to a data source, such as Prometheus, and each panel holds a query. When you open a dashboard, Grafana runs the queries and draws the results. Variables at the top, such as a list of services, let one dashboard serve many teams. Start a service dashboard with what users feel: request rate, error rate and response time. Put CPU and memory below. A common mistake is a wall of fifty panels that nobody can read during an outage.

```promql
sum by (service) (rate(http_requests_total{service="$service"}[5m]))
```

### Key points

- Grafana mostly shows what the data source returns.

### Questions

Question: A Grafana panel is empty. Why should you check the data source and its query before you blame Grafana?
Answer: Grafana mostly shows what the data source returns. If Prometheus has no data for that query, or the query filters on a wrong label, the panel is empty even though Grafana works.
