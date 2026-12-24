---
title: Project and interview preparation
level: advanced
---

## Project: monitor a web service from code to alert
You will build monitoring for one service, `tickets`, which sells tickets for events. At the end you have metrics in the code, rules with tests, alerts that reach a chat, and one dashboard. All of it is in one repository that starts with one command.

### The plan

```text
tickets-monitoring/
  compose.yaml
  app/app.py
  prometheus/prometheus.yml
  prometheus/rules/tickets.yml
  prometheus/tests/tickets_test.yml
  alertmanager/alertmanager.yml
  grafana/provisioning/...
  grafana/dashboards/tickets.json
```

### Step 1: write the questions first

Before any code, write down what you must be able to answer:

1. Can people buy tickets now? How many fail?
2. How long does a purchase take?
3. Is the payment provider the reason?
4. How long is the queue of emails with tickets?
5. Would we notice if everything were gone?

### Step 2: metrics in the code

| Metric | Type | Labels |
|---|---|---|
| `http_requests_total` | counter | `route`, `method`, `status` |
| `http_request_duration_seconds` | histogram | `route` |
| `payment_requests_total` | counter | `result` |
| `payment_request_duration_seconds` | histogram | none |
| `tickets_mail_queue_length` | gauge | none |
| `tickets_sold_total` | counter | `category` |

The code is the same as in the lesson on instrumentation. For learning, let the application fail sometimes on purpose, with a share of errors from an environment variable. Without errors, you cannot test alerts.

### Step 3: collection

```yaml
# prometheus/prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

rule_files: [rules/*.yml]

alerting:
  alertmanagers:
    - static_configs:
        - targets: ["alertmanager:9093"]

scrape_configs:
  - job_name: tickets
    sample_limit: 5000
    static_configs:
      - targets: ["app:8000"]
  - job_name: node
    static_configs:
      - targets: ["node:9100"]
  - job_name: outside
    metrics_path: /probe
    params: {module: [http_2xx]}
    static_configs:
      - targets: ["http://app:8000/health"]
    relabel_configs:
      - {source_labels: [__address__], target_label: __param_target}
      - {source_labels: [__param_target], target_label: instance}
      - {target_label: __address__, replacement: "blackbox:9115"}
```

Check that all targets are `UP` before you go on.

### Step 4: rules

```yaml
# prometheus/rules/tickets.yml
groups:
  - name: tickets-records
    rules:
      - record: job:http_requests:rate5m
        expr: sum by (job) (rate(http_requests_total{route!="/health"}[5m]))
      - record: job:http_errors:rate5m
        expr: |
          sum by (job) (
            rate(http_requests_total{route!="/health", status=~"5.."}[5m])
          )
      - record: job:http_errors:ratio_rate5m
        expr: job:http_errors:rate5m / job:http_requests:rate5m

  - name: tickets-alerts
    rules:
      - alert: TicketsErrorsHigh
        expr: |
          job:http_errors:ratio_rate5m{job="tickets"} > 0.05
            and on (job) job:http_requests:rate5m > 0.5
        for: 5m
        labels: {severity: page, service: tickets}
        annotations:
          summary: "{{ $value | humanizePercentage }} of requests fail"
          runbook_url: https://runbooks.example.com/tickets-errors

      - alert: TicketsUnreachable
        expr: probe_success{job="outside"} == 0 or absent(up{job="tickets"})
        for: 2m
        labels: {severity: page, service: tickets}
        annotations:
          summary: The ticket shop does not answer

      - alert: TicketsMailQueueGrows
        expr: |
          tickets_mail_queue_length > 100
            and deriv(tickets_mail_queue_length[15m]) > 0
        for: 15m
        labels: {severity: ticket, service: tickets}
        annotations:
          summary: "{{ $value }} mails wait, and the queue is growing"
```

The health checks are not counted, because they would hide errors: a thousand good checks make ten failed purchases look small. `deriv` tells a growing queue from one that is being worked off.

### Step 5: test the rules

```yaml
# prometheus/tests/tickets_test.yml
rule_files: [../rules/tickets.yml]
evaluation_interval: 1m
tests:
  - interval: 1m
    input_series:
      - series: 'http_requests_total{job="tickets",route="/buy",status="200"}'
        values: '0+90x30'
      - series: 'http_requests_total{job="tickets",route="/buy",status="500"}'
        values: '0+10x30'
    alert_rule_test:
      - eval_time: 3m
        alertname: TicketsErrorsHigh
        exp_alerts: []
      - eval_time: 20m
        alertname: TicketsErrorsHigh
        exp_alerts:
          - exp_labels: {severity: page, service: tickets, job: tickets}
            exp_annotations:
              summary: 10% of requests fail
              runbook_url: https://runbooks.example.com/tickets-errors
```

After 3 minutes, the alert is still pending, so nothing is expected. After 20 minutes, it fires.

### Step 6: Alertmanager and dashboard

Route `severity: page` to one receiver and the rest to another. For the project, a small program that prints the received JSON is enough as a receiver.

The dashboard has five rows: requests, errors and duration; the payment provider; the mail queue and sold tickets; the machine; versions and restarts. Provision it from the file. Add a link to it in the annotations of the alerts.

### Step 7: break it

Monitoring that was never tested does not work. Do these one after the other and write down how long it takes until you know:

1. Set the share of errors to 20 percent.
2. Stop the application.
3. Stop the program that sends emails.
4. Stop Prometheus. What tells you now?

The last one shows why you need something outside.

### Exercise

In the experiment, the share of errors is 20 percent from 12:00:00. The alert message arrives at 12:06:40. Explain where the time goes, and what you could change if two minutes were the goal.

### Solution

The rate over five minutes contains only a small part of bad requests at first. With 20 percent errors, the share over the window passes 5 percent after about a quarter of the window, so about 75 seconds. Then `for: 5m` begins, and at the end `group_wait` adds up to 30 seconds, plus some seconds for scrape and evaluation. Together that is a bit under seven minutes.

For two minutes, use a second rule for very bad cases: more than 50 percent errors over one or two minutes, with `for: 1m`, and a short `group_wait` on the route for pages. Do not just shorten the first rule, because it would then fire for small disturbances.

### Key points

- Begin with the questions, then choose metrics, rules and panels.
- Leave health checks out of the error share.
- Test rules with invented data, and test the whole chain by breaking the service.
- The time to an alert is the sum of the window, `for`, and the waiting in Alertmanager.

### Questions

Question: Why do you leave health checks out of the error rate?
Answer: They are frequent and nearly always succeed. They make the total larger and the share of errors smaller, so real failures of users are hidden. They also say little about the parts of the application that users need.

Question: How do you test an alert end to end?
Answer: I test the rule with promtool and invented series. Then, in a test environment, I cause the real fault, for example a high error share or a stopped service, and check that the message arrives with the right text and links. I also measure how long it takes.

Question: What adds up to the delay between a fault and the message?
Answer: The scrape interval, the time until the rate window shows the change, the evaluation interval, the for duration, and group_wait in Alertmanager. If that is too long, I add a faster rule for severe cases instead of shortening everything.

## Quick review and tricky questions
Interviews for operations roles nearly always contain some PromQL and a question about alerts. This lesson repeats the core and shows the questions behind which something is hidden.

### The core

1. Prometheus pulls `/metrics` from targets and records `up` for each.
2. A series is a name plus labels. Labels multiply.
3. Counters with `rate`, gauges directly, durations as histograms.
4. First `rate`, then `sum`. First add buckets, then the percentile.
5. A comparison filters, and an empty result does not fire.
6. Prometheus decides that an alert fires, and Alertmanager decides who hears it.
7. Data: WAL and head, then blocks of two hours, then compaction.
8. High availability means two equal servers. Long storage needs another system.

### Which query is right?

"Show the requests per second for the whole service."

```promql
sum(http_requests_total)
rate(sum(http_requests_total)[5m])
sum(rate(http_requests_total[5m]))
```

The first is a total since the start of each process. The second is not valid, because a range can only be taken from a selector or a subquery. The third is right.

"Show the p99 of the service with ten instances."

```promql
avg(histogram_quantile(0.99, rate(request_seconds_bucket[5m])))
histogram_quantile(0.99, sum(rate(request_seconds_bucket[5m])))
histogram_quantile(0.99, sum by (le) (rate(request_seconds_bucket[5m])))
```

The first averages percentiles, which has no meaning. The second has lost `le` and returns nothing. The third is right.

"Alert when a service is gone."

```promql
sum(rate(http_requests_total{job="shop"}[5m])) == 0
absent(up{job="shop"}) or sum(up{job="shop"}) == 0
```

If all targets are gone, the first returns nothing and does not fire. The second covers both cases: no targets known, and all targets down.

### Write it from memory

Practice until these come without help:

| Task | Query |
|---|---|
| Error share per service | `sum by (job) (rate(x{status=~"5.."}[5m])) / sum by (job) (rate(x[5m]))` |
| p95 per route | `histogram_quantile(0.95, sum by (le, route) (rate(x_bucket[5m])))` |
| Average duration | `sum(rate(x_sum[5m])) / sum(rate(x_count[5m]))` |
| Busy processor per machine | `1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m]))` |
| Disk full in a day | `predict_linear(node_filesystem_avail_bytes[6h], 86400) < 0` |
| Availability of a target | `avg_over_time(up[30d])` |
| Compared with last week | `sum(rate(x[5m])) / sum(rate(x[5m] offset 1w))` |
| Largest metrics | `topk(10, count by (__name__) ({__name__=~".+"}))` |

### Facts that surprise people

- `increase` can give a fraction.
- `rate` needs two samples, so the window must be longer than the interval.
- Regular expressions match the whole value.
- `for` starts again after a single evaluation without a result.
- `up == 1` says that the metrics page answers, not that users are served.
- The Pushgateway never forgets a value.
- A histogram gives an estimate, and it cannot see above its last bucket.
- `avg by` combines series, and `avg_over_time` combines moments.
- Deleting data does not free space at once.
- Failed requests are often fast and make the duration look good.

### Prometheus and other systems

| Compared with | Difference |
|---|---|
| Classic check tools | states of single checks, against numbers with labels and calculations |
| A hosted monitoring service | less to operate and more features, against full control and no cost per host |
| InfluxDB and similar | push and general time series, against pull, alerts and a strong query language for monitoring |
| OpenTelemetry | a standard for creating and moving signals, not a storage. Prometheus can receive it |
| Loki, Elasticsearch | logs, against numbers |

### Exercise

`orders_total` has the labels `instance`, `country` and `status` (`ok` or `failed`). Write: (a) the share of failed orders per country, (b) the three countries with the most orders in the last hour, (c) an alert when a country with at least 0.1 orders per second has more than 10 percent failures.

### Solution

```promql
sum by (country) (rate(orders_total{status="failed"}[5m]))
  / sum by (country) (rate(orders_total[5m]))

topk(3, sum by (country) (increase(orders_total[1h])))

(
  sum by (country) (rate(orders_total{status="failed"}[5m]))
    / sum by (country) (rate(orders_total[5m]))
) > 0.1
and
sum by (country) (rate(orders_total[5m])) >= 0.1
```

Both sides of `and` have only the label `country`, so they match without `on`. In (a), a country without any failed order since the start is missing in the result. Say this in the interview, because it shows practice.

### Key points

- Say the query from the inside to the outside: select, rate, sum, compare.
- For each query, name what happens when data is missing.
- Know why averages of ratios and percentiles are wrong, with an example.
- Compare systems by their purpose, not by "better" or "worse".

### Questions

Question: What does up == 1 not tell you?
Answer: It only says that Prometheus could fetch the metrics page. The application may still return errors to users, be unreachable from the internet, or have lost its database. For the view of users I need error rates and a probe from outside.

Question: Why is Prometheus not a good place for logs or single events?
Answer: It stores numbers per series at intervals. Each event with its own details would need its own label values and thus its own series, which costs a lot of memory. Logs and traces keep details of single events, and metrics show the total.

Question: How would you explain rate to a new colleague?
Answer: A counter is like the total distance on a car's display, and rate is the speed. It takes the values of the last minutes, calculates the average increase per second, and handles restarts, when the counter begins at zero again. We calculate it per series and then add.

Question: Which three alerts would you create first for a new web service?
Answer: A high share of failed requests with a minimum of traffic, slow answers measured by the share within the promised time, and a probe from outside that fails, including the case that no target exists. All three describe what users feel. Causes such as disk space become tickets.

## Longer scenarios with answers
In the last part of an interview, you talk through a situation. Think aloud, begin with the users, and say what you would look at and why.

### Scenario: checkout is slow, but only for some

"Users complain that the checkout is slow. The average duration on the dashboard is normal."

"An average hides a slow part, so I look at the spread first: p50, p95 and p99, or a heatmap of the buckets. If p50 is normal and p99 is high, a small group suffers. Then I split by the labels that I have: route, instance, version, region. If one instance leaves the bundle, I compare it with the others, perhaps take it out of the load balancer, and look for the reason later. If all instances are equal, I look at calls to other systems, for example the duration of the payment provider. If metrics do not show the group, I open traces of slow requests, through exemplars if they exist, and look for what they have in common, such as a certain customer with a very large basket. At the end, I would add the p95 and the share within the promised time to the dashboard, and base an alert on it."

### Scenario: 300 alerts a day

"A team gets 300 alerts per day and ignores them. You have a month."

"First I collect facts: which alerts fired in the last month, how often, and what somebody did. The series `ALERTS` gives the numbers. Usually ten rules cause most of the noise. For each I ask whether users were affected and whether an action followed. Without an action, the rule is deleted or becomes a chart. If the action can wait, it becomes a ticket. If the rule is right but nervous, I use a longer window, a share instead of a number, and a sensible `for`. Then I add the few alerts that are missing: errors, duration and the view from outside. I group by service and add inhibition for large failures. Every page gets a runbook. After that, there is a fixed meeting every week, ten minutes, in which each page of the week is discussed. The goal is that a page is rare and real."

### Scenario: monitoring for a new platform

"Design monitoring for 5 Kubernetes clusters with 200 services."

"I ask about the number of teams, how long data must be kept, and who operates it. In each cluster, I run two Prometheus servers through the operator, with 15 days of data and local alerts. Teams bring ServiceMonitor and PrometheusRule objects with their applications. A template gives each service a standard dashboard and three standard alerts, so nobody starts at zero. The clusters send their series, or only recorded ones, with a cluster label to a central system on object storage for the common view and the long term. Alertmanager runs as a cluster of three, routes by the label `team`, and an outside service watches a constant alert. I set limits per job to protect against high cardinality, and I put all configuration in Git. For the costs, the number of active series is the important number, so I show it per team."

### Scenario: Prometheus died in an incident

"During an outage of a data center, monitoring was gone as well. What do you change?"

"The monitoring shared the fate of what it watches. I would place at least one server outside of that data center, with probes from the view of users. The two equal servers go to different zones. The way to people, that is chat and phone, must not depend on our own network. A constant alert goes to an independent service that notices silence. I also check the order of recovery: Prometheus must be able to start without our internal login, DNS or image registry. And then we practice: we switch monitoring off during a planned exercise and see how long it takes until somebody notices."

### Scenario: numbers do not agree

"The business says 10,412 orders yesterday, Grafana says 10,388. Which is right?"

"The database is right. `increase` is an estimate from samples: it extends the values to the edges of the period, and orders that were counted between the last scrape and a restart of a process are lost. Also the day may begin at another time zone. A difference of 0.2 percent is normal. I would explain that Prometheus is for trends and alerts, and that reports for the business come from the database. If the difference were 20 percent, I would look for a missing instance, a path in the code that does not count, or a filter in the query."

### Exercise

Answer aloud in three minutes: "Our service had an outage of 40 minutes. The alert came after 25 minutes. How do you find out why, and what do you change?" Then compare.

### Solution

Draw a line of time. When did the first request fail? The raw data shows it. When did the expression pass its limit? Run it in the graph for that period. When did the state become pending, then firing? `ALERTS` shows both. When did Alertmanager send, and when did a person read it?

Typical findings: the limit was too high for a partial failure, the share was thinned out by health checks or by a cache that still answered, a restless expression reset `for` several times, or the message went to a chat that nobody reads at night.

The change fits the finding: another definition of a good request, a second rule for fast and severe cases, another route. Then play the data of the outage as a test in `promtool`, so the new rule proves that it would have fired after, for example, four minutes. This test stays in the repository.

### Key points

- Begin with the effect on users, then narrow down by labels, then use traces and logs.
- Reduce alerts by asking which action followed.
- Monitoring must not fail together with what it watches.
- Prometheus gives good estimates, and exact numbers come from the database.
- Use old incidents as tests for new rules.

### Questions

Question: The average latency is normal, but users complain. How do you go on?
Answer: I look at percentiles or a heatmap, because an average hides a small slow group. Then I split by route, instance, version and region to find that group. If the labels do not show it, I look at traces of slow requests and search for what they have in common.

Question: How do you reduce alert noise in a team?
Answer: I count which alerts fired and what action followed. Alerts without an action are removed, those that can wait become tickets, and nervous rules get longer windows and better conditions. Then I keep it that way with a short weekly review of every page.

Question: What should be independent of your own infrastructure in monitoring?
Answer: At least one probe from outside, the way in which people are called, and a service that notices when the constant alert stops. Otherwise a large outage takes the monitoring with it, and silence looks like health.
