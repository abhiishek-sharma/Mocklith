---
title: Rules and alerts
level: intermediate
---

## Recording rules, and testing rules with promtool
Your dashboard shows the error rate of forty services. Each time somebody opens it, Prometheus reads 50,000 series. Ten people open it during an incident, and it takes 20 seconds, exactly when you need it. A **recording rule** calculates the result regularly and saves it as a new series.

### A rule file

```yaml
# rules/shop.yml
groups:
  - name: shop-requests
    interval: 30s
    rules:
      - record: job_route:http_requests:rate5m
        expr: sum by (job, route) (rate(http_requests_total[5m]))

      - record: job_route:http_errors:rate5m
        expr: |
          sum by (job, route) (rate(http_requests_total{status=~"5.."}[5m]))

      - record: job:http_errors:ratio_rate5m
        expr: |
          sum by (job) (job_route:http_errors:rate5m)
            / sum by (job) (job_route:http_requests:rate5m)
```

```yaml
# prometheus.yml
rule_files:
  - rules/*.yml
```

- `record` is the name of the new series, and `expr` is the query.
- A **group** is evaluated together, every `interval`. If you leave it out, the global `evaluation_interval` is used.
- The rules of a group run one after the other, from top to bottom. So the third rule can use the first two. Different groups run at the same time.

### Names

By convention, the name has the form `level:metric:operations`. The level lists the labels that remain, then the metric without `_total`, then what was done. `job_route:http_requests:rate5m` means: per job and route, the rate over five minutes. Colons are reserved for recording rules, so everyone sees that the series is calculated.

### What a recording rule gives

- **Speed.** The dashboard reads 40 series instead of 50,000.
- **One definition.** The alert and the chart use the same number. Without it, one team counts 404 as an error and another does not.
- **Long periods.** A percentile over 30 days is only practical on saved values.

### Its limits

- A rule has **no history**. It starts when you add it. `promtool tsdb create-blocks-from rules` can calculate the past from raw data that still exists.
- Save sums and counts, not only ratios. You cannot add ratios later.
- A wrong expression saves wrong numbers, and correcting the rule does not correct the past.
- Each rule costs work all the time, also when nobody looks. Do not record what is fast already.
- If the evaluation of a group takes longer than its interval, evaluations are skipped. Watch `prometheus_rule_group_iterations_missed_total`.

### Checking the syntax

```bash
promtool check rules rules/*.yml
```

This belongs in the pipeline for each change. It finds broken YAML and wrong PromQL, but not a wrong idea.

### Testing with data

`promtool` can run rules against invented series:

```yaml
# tests/shop_test.yml
rule_files:
  - ../rules/shop.yml
evaluation_interval: 1m

tests:
  - interval: 1m
    input_series:
      - series: 'http_requests_total{job="shop",route="/pay",status="200"}'
        values: '0+540x20'
      - series: 'http_requests_total{job="shop",route="/pay",status="500"}'
        values: '0+60x20'
    promql_expr_test:
      - expr: job:http_errors:ratio_rate5m
        eval_time: 15m
        exp_samples:
          - labels: 'job:http_errors:ratio_rate5m{job="shop"}'
            value: 0.1
```

```bash
promtool test rules tests/shop_test.yml
```

`0+540x20` is a short form for a series: start at 0, add 540, 20 times. So each minute has 540 good and 60 bad requests, and the share of errors is 60 of 600, which is 0.1. `_` stands for a missing sample, and `_x5` for five of them.

The same file can test alerts, with a section `alert_rule_test`, which gives a time, the name of the alert and the labels that should fire. Write such a test for each important alert: once with data that must fire, once with data that must not. An alert that never fires is noticed only in the next incident.

### Exercise

You want the average duration per job over five minutes for a chart of 90 days. The raw data has `http_request_duration_seconds_sum` and `_count` with 20,000 series. Write the recording rules, and say why you do not record only the average.

### Solution

```yaml
groups:
  - name: duration
    rules:
      - record: job:http_request_duration_seconds_sum:rate5m
        expr: sum by (job) (rate(http_request_duration_seconds_sum[5m]))
      - record: job:http_request_duration_seconds_count:rate5m
        expr: sum by (job) (rate(http_request_duration_seconds_count[5m]))
```

The chart divides the first by the second. With both parts saved, you can also calculate the average over all jobs, or over a day with `avg_over_time` on each part. From saved averages, you could not do that correctly.

### Key points

- A recording rule saves the result of a query as a new, small series.
- Names follow the form `level:metric:operations`.
- Rules in a group run in order, and groups run in parallel.
- Record sums and counts, and divide later.
- `promtool` checks the syntax and tests rules with invented data.

### Questions

Question: Why would you use a recording rule?
Answer: To make expensive queries fast, because the result is calculated once per interval and saved as a few series. It also gives dashboards and alerts one shared definition, and it makes long periods practical.

Question: You add a recording rule today. Can your dashboard show it for last month?
Answer: No, the rule writes data only from now on. If the raw data of last month still exists, promtool can create the past values as blocks. Otherwise the chart must use the raw query for the past.

Question: Why is it better to record the numerator and the denominator than only the ratio?
Answer: Ratios cannot be added or averaged correctly, because the number of requests behind each is lost. With both parts I can combine routes, jobs or longer periods later and divide at the end.

## Alerting rules that people can act on
An alert interrupts a person, perhaps at three in the morning. It must be true, it must be important, and there must be something to do. Most systems have too many alerts, and the result is that nobody reads them.

### The parts of a rule

```yaml
groups:
  - name: shop-alerts
    rules:
      - alert: ShopHighErrorRate
        expr: job:http_errors:ratio_rate5m{job="shop"} > 0.05
        for: 10m
        keep_firing_for: 5m
        labels:
          severity: page
          team: shop
        annotations:
          summary: "{{ $value | humanizePercentage }} of shop requests fail"
          description: "Users see errors in {{ $labels.job }} for 10 minutes."
          runbook_url: https://runbooks.example.com/shop-high-error-rate
```

- `expr` is a query. Every series in its result is one alert. If the result is empty, all is well.
- `for` says how long the condition must hold.
- `keep_firing_for` keeps the alert active for some time after the condition ends, so it does not switch on and off.
- `labels` are used for routing: who gets it and how urgently.
- `annotations` are texts for people. `{{ $value }}` is the value of the query, and `{{ $labels.x }}` a label.

### The states

1. **Inactive**: the query returns nothing for this series.
2. **Pending**: it returns something, but not yet for the time in `for`.
3. **Firing**: the time has passed. Prometheus sends the alert to Alertmanager and repeats it regularly.

If the query returns nothing for a single evaluation while pending, the clock starts again. So a restless query with a long `for` may never fire. Use a longer window in `rate` to calm it. You see the states on the Alerts page, and in the series `ALERTS{alertstate="firing"}`.

### Symptoms, not causes

An alert that wakes somebody should describe what **users** feel: errors, slow answers, orders that do not arrive. High processor use is not such a thing. A server at 95 percent that answers quickly is well used. And there are a hundred possible causes, so you would need a hundred alerts and still miss one.

| Wakes a person | Creates a ticket for tomorrow | No alert, only a chart |
|---|---|---|
| 5 percent of payments fail | the disk is full in 3 days | processor at 80 percent |
| the site does not answer from outside | the certificate ends in 14 days | one pod restarted once |
| no order for 20 minutes | one of three replicas is down | memory at 70 percent |

Ask of each alert: What would I do now? If the answer is "look and go back to sleep", remove it or make it a ticket.

### Limits that make sense

- Use a share, not a number: errors divided by requests.
- Think of low traffic. At night, one failed request of three is 33 percent. Add a minimum:

```promql
job:http_errors:ratio_rate5m{job="shop"} > 0.05
  and on (job)
sum by (job) (job_route:http_requests:rate5m) > 1
```

- For goals such as "99.9 percent of requests succeed", alerts on the speed at which the allowed errors are used up are better than fixed limits. The course on site reliability explains such burn rate alerts.

### Rules that every system needs

```yaml
- alert: TargetDown
  expr: up == 0
  for: 5m
  labels: {severity: ticket}
  annotations:
    summary: "{{ $labels.instance }} of {{ $labels.job }} does not answer"

- alert: ShopMissing
  expr: absent(up{job="shop"})
  for: 5m
  labels: {severity: page}
  annotations:
    summary: No shop instance is known to Prometheus

- alert: DiskFullSoon
  expr: |
    node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.15
      and predict_linear(node_filesystem_avail_bytes[6h], 86400) < 0
  for: 30m
  labels: {severity: ticket}
  annotations:
    summary: "Disk {{ $labels.mountpoint }} on {{ $labels.instance }} fills up"
```

And who watches the monitoring? An alert that **always** fires, often named `Watchdog`, is sent to an outside service. If that service stops hearing it, it raises the alarm. This is called a **dead man's switch**.

### The runbook

The link in `runbook_url` leads to a page with: what this alert means, how to check whether users are affected, the first three steps, and whom to call. Five lines are enough. The person who wrote the alert knows the answers today. The person who is woken in six months does not.

### Exercise

Improve this rule and explain each change: `alert: CPU`, `expr: 1 - rate(node_cpu_seconds_total{mode="idle"}[1m]) > 0.9`, without `for`, sent to the phone of the person on call.

### Solution

The expression works per core, so one busy core fires. The window is short, and without `for` a peak of a few seconds is enough. Above all, a busy processor is no harm to users. If you keep it, make it a ticket for planning:

```yaml
- alert: CpuBusyForLong
  expr: |
    1 - avg by (instance) (
      rate(node_cpu_seconds_total{mode="idle"}[10m])
    ) > 0.9
  for: 2h
  labels: {severity: ticket}
  annotations:
    summary: "{{ $labels.instance }} has been over 90 percent busy for 2 hours"
```

The person on call is woken by an alert on slow answers instead. The processor load is then a chart that helps to find the reason.

### Key points

- Each series in the result of the query is one alert.
- `for` demands that the condition holds, and a gap starts the clock again.
- Wake people for symptoms that users feel, and make tickets for the rest.
- Missing data does not fire, so add `absent` and `up == 0`.
- Every alert needs an action and a link to a runbook.

### Questions

Question: What does the for field in an alerting rule do?
Answer: The alert is pending until the condition has been true at every evaluation for that time, and then it fires. It keeps short disturbances from waking people. If one evaluation returns nothing, the time starts again.

Question: Why should you not page someone for high CPU usage?
Answer: It is a possible cause, not a harm. A busy server can serve users well, and users can suffer while the CPU is idle. I page on errors, latency and missing traffic, and use CPU charts to find the reason or for planning.

Question: How do you make sure that you notice when Prometheus itself is down?
Answer: I use an alert that always fires and is sent to an independent service. If the signal stops, that service notifies us. A second Prometheus can also watch the first.

Question: An alert has been pending for an hour but never fires, with for: 15m. What is wrong?
Answer: The condition is probably interrupted again and again, since one evaluation without a result resets the clock. I look at the graph of the expression. A longer rate window or a smoother expression solves it.

## Alertmanager: routing, grouping and silences
A switch in the data center fails, and 80 servers disappear. Prometheus finds 80 alerts. Nobody wants 80 phone calls. **Alertmanager** takes the alerts from Prometheus and turns them into a few useful messages.

### The way of an alert

1. Prometheus sends firing alerts, and repeats them regularly.
2. Alertmanager drops those that are silenced or inhibited.
3. It **routes** each alert through a tree to a receiver.
4. It **groups** alerts that belong together into one message.
5. It sends the message, and later a second one when the problem is resolved.

### A configuration

```yaml
# alertmanager.yml
route:
  receiver: team-chat
  group_by: [alertname, job]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers: [severity="page"]
      receiver: on-call-phone
      repeat_interval: 1h
      continue: true
    - matchers: [team="database"]
      receiver: database-chat

receivers:
  - name: team-chat
    slack_configs:
      - api_url_file: /etc/alertmanager/chat-url
        channel: "#alerts"
  - name: database-chat
    slack_configs:
      - api_url_file: /etc/alertmanager/chat-url
        channel: "#database"
  - name: on-call-phone
    webhook_configs:
      - url_file: /etc/alertmanager/phone-url

inhibit_rules:
  - source_matchers: [alertname="DatacenterDown"]
    target_matchers: [severity=~"page|ticket"]
    equal: [datacenter]
```

Prometheus must know where it is:

```yaml
# prometheus.yml
alerting:
  alertmanagers:
    - static_configs:
        - targets: ["alertmanager:9093"]
```

### Routing

The tree is read from the top. An alert goes to the **first** child route that matches, and then stops, unless this route says `continue: true`. If no child matches, the receiver of the parent is used. The top route must match everything, so no alert is lost.

In the example, a page goes to the phone. Because of `continue`, it is compared with the next route as well, so a page of the database team also reaches their chat. Test the tree without sending anything:

```bash
amtool check-config alertmanager.yml
amtool config routes test --config.file=alertmanager.yml \
  severity=page team=database
```

```text
on-call-phone,database-chat
```

### Grouping and the three times

`group_by` lists the labels that make a group. With `[alertname, job]`, 80 `TargetDown` alerts of one job become one message with 80 entries.

| Setting | Meaning | Default |
|---|---|---|
| `group_wait` | wait after the first alert of a new group, so others can join | 30s |
| `group_interval` | wait before a message about **new** alerts in a known group | 5m |
| `repeat_interval` | send again if nothing changed | 4h |

The usual question: the alert fires, but the message comes late. Add the times: the scrape, the window of `rate`, the evaluation, `for`, then `group_wait`. With `for: 10m`, eleven minutes are normal.

### Inhibition and silences

- An **inhibition** is a rule: while one alert fires, others are held back. If the whole data center is down, the messages of its servers add nothing. `equal` limits this to alerts with the same value in the label.
- A **silence** is made by a person for a limited time, for example during maintenance. It matches labels, just like a route:

```bash
amtool silence add alertname=TargetDown instance=~"db1.*" \
  --duration=2h --comment="Disk replacement" --author=asha
```

A silence stops messages, not alerts. They are still visible in Prometheus. Always give a comment and a short duration. A silence of 30 days is an alert that should be deleted or repaired.

For regular times, such as no tickets at night, use `time_intervals` with `mute_time_intervals` on a route.

### Two Prometheus servers, one message

For safety, people run two equal Prometheus servers. Both send the same alerts. Alertmanager recognizes equal alerts by their labels and sends one message. Several Alertmanagers can form a cluster, in which they tell each other what was sent already. Prometheus must then send to **all** of them, not to a load balancer in front.

For this, both Prometheus servers must send identical labels. If they have a different external label, such as `replica`, remove it with `alert_relabel_configs`.

### Alerts in Grafana

Grafana has its own alerting. It evaluates rules against any data source, also logs and databases, and it contains its own routing with **contact points** and **notification policies**, which correspond to receivers and routes.

| Rules in Prometheus | Rules in Grafana |
|---|---|
| in files, tested with promtool | in the interface, or as files and with Terraform |
| only Prometheus data | many data sources, also combined |
| work when Grafana is down | need Grafana to run |

Both are good. Choose one as the standard for a team. Two places for alerts mean that nobody knows them all.

### Exercise

Tickets of all teams should go to the chat `#tickets`, once a day at most. Pages of the team `payments` should go to their own phone receiver `payments-phone`, and all other pages to `on-call-phone`. Write the routes.

### Solution

```yaml
route:
  receiver: tickets-chat
  group_by: [alertname, team]
  repeat_interval: 24h
  routes:
    - matchers: [severity="page"]
      receiver: on-call-phone
      repeat_interval: 1h
      routes:
        - matchers: [team="payments"]
          receiver: payments-phone
```

The inner route is a child of the route for pages. An alert of `payments` goes to the child, which inherits the repeat time. Everything that is no page falls back to the top receiver, also an alert without a `severity`, so nothing disappears.

### Key points

- Prometheus decides what fires, and Alertmanager decides who hears of it and when.
- The first matching route wins, unless it has `continue: true`.
- Grouping turns many alerts into one message.
- Inhibition is a permanent rule, and a silence is a temporary decision of a person.
- Two equal Prometheus servers lead to one message, because equal alerts are recognized.

### Questions

Question: What is the difference between a silence and an inhibition?
Answer: A silence is created by a person for a limited time and stops notifications that match labels, for example during maintenance. An inhibition is a rule in the configuration: while a source alert fires, matching target alerts are held back, for example single servers when the data center is down.

Question: How does Alertmanager prevent a flood of messages?
Answer: It groups alerts by labels into one notification, waits a short time so that related alerts can join, repeats unchanged groups only after repeat_interval, and drops duplicates from several Prometheus servers. Inhibition rules hold back alerts that follow from a bigger problem.

Question: An alert fires in Prometheus, but nobody got a message. Where do you look?
Answer: First whether Alertmanager shows it. If not, the connection or the configuration in Prometheus is wrong. If it does, I check silences and inhibitions, test the route with amtool, and read the log of Alertmanager for errors of the receiver.

Question: Would you define alerts in Prometheus or in Grafana?
Answer: Rules in Prometheus are files that can be tested and work without Grafana, so I use them for metrics of services. Grafana alerting is useful when a rule needs other sources such as logs or a database. In a team I choose one main place, so that all alerts can be found.
