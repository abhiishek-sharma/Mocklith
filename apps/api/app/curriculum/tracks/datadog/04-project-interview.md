---
title: Project and interview preparation
level: advanced
---

## Project: monitor a small shop service
You connect a small web service with Datadog from the first metric to an alert that explains itself. You need Docker, Python and an account, for example a trial account. If you have none, read the steps and do the exercise on paper. The thinking is the same.

### Step 1: decide what to know

Write down four sentences before any code:

1. Customers must be able to order. **Alert** when more than 5 percent of the orders fail.
2. An order should take less than a second. **Show** the 95th percentile.
3. We want to know which payment method makes trouble. **Tag:** `payment`.
4. Each problem should lead to a trace and its logs.

Everything in the next steps serves one of these sentences. This keeps you from collecting because it is possible.

### Step 2: the service

```python
import json
import logging
import time

from datadog import initialize, statsd
from ddtrace.trace import tracer
from flask import Flask, request

initialize(statsd_host="localhost", statsd_port=8125)
app = Flask(__name__)
log = logging.getLogger("shop")


@app.post("/orders")
def order():
    method = request.json.get("payment", "card")
    known = method if method in ("card", "invoice", "voucher") else "other"
    start = time.perf_counter()
    result = "failed"
    try:
        with tracer.trace("shop.payment", resource="charge") as span:
            span.set_tag("shop.payment.method", known)
            charge(method)
        result = "ok"
        return {"status": "ok"}, 201
    except ValueError:
        log.error(json.dumps({"event": "payment failed", "payment": known}))
        return {"status": "payment failed"}, 502
    finally:
        tags = [f"payment:{known}", f"result:{result}"]
        statsd.increment("shop.orders", tags=tags)
        statsd.distribution(
            "shop.order.duration", time.perf_counter() - start, tags=tags
        )


def charge(method):
    time.sleep(0.05)
    if method == "voucher":
        raise ValueError("voucher service refused")


if __name__ == "__main__":
    app.run(port=5000)
```

Three details matter. The method comes from the request, so a stranger could send a thousand different values; the line with `known` allows only a small set as a tag. The numbers are sent in `finally`, so failures count too. And one metric with the tag `result` is better than two metrics with different names.

### Step 3: Agent and start

Start the Agent container from the second lesson. Then:

```bash
pip install flask ddtrace datadog
export DD_SERVICE=shop-api DD_ENV=dev DD_VERSION=1.0.0
export DD_LOGS_INJECTION=true
ddtrace-run python app.py
```

The DogStatsD client reads the same three variables and adds them as tags. In a second window, create traffic:

```bash
for i in $(seq 1 60); do
  for p in card card card invoice voucher; do
    curl -s -o /dev/null -X POST localhost:5000/orders \
      -H 'Content-Type: application/json' -d "{\"payment\": \"$p\"}"
  done
done
```

The logs of this program stand only in your terminal. To collect them, run the service as a container on the same host. With `DD_LOGS_CONFIG_CONTAINER_COLLECT_ALL=true` in the Agent, its output is collected.

### Step 4: dashboard and monitor

Three charts are enough:

```text
sum:shop.orders{env:dev} by {result}.as_count()
sum:shop.orders{env:dev,result:failed} by {payment}.as_count()
p95:shop.order.duration{env:dev}
```

For the third one, switch on percentiles for the metric first. The second chart shows at once that only vouchers fail. Now the monitor:

```text
sum(last_5m):
  default_zero(sum:shop.orders{env:dev,result:failed}.as_count())
  / sum:shop.orders{env:dev}.as_count() > 0.05
```

Message: "More than 5 percent of the orders fail. Open the dashboard Shop orders and look at the chart by payment method. Then open a failed trace of `POST /orders`." Set the recovery limit to 0.03.

### Step 5: play the incident

Your traffic has 20 percent vouchers, so the monitor fires. Follow your own message: dashboard, chart by payment, trace, error text "voucher service refused". Note how many clicks and minutes you needed. Then "repair" `charge`, set `DD_VERSION=1.0.1`, restart, and group the error rate by `version`. The picture of the two versions is the proof that the release helped.

### Exercise

At night, the shop has three orders in five minutes, and one fails because a customer mistyped a voucher. What does the monitor do? Improve the design in two ways.

### Solution

One of three is 33 percent, so it fires. First, add a condition on volume: a composite monitor that alerts only when the share is above 5 percent **and** there were at least 50 orders, or a longer window at night. Second, a mistyped voucher is not a failure of the shop. Give it the tag `result:rejected` and status 400, and alert only on `failed`. The second change is the better one, because it repairs the meaning of the number.

### Key points

- Write the questions first, and then choose metrics and tags.
- Limit tag values that come from users to a known list.
- One metric with a `result` tag makes shares simple.
- Play an incident to test whether your message leads to the cause.

### Questions

Question: Why do you send metrics in a finally block?
Answer: Because the block runs in every case, also when an exception occurs. If the call stood only at the end of the successful path, failures and their durations would be missing, and the numbers would look too good.

Question: Why is one metric with a result tag better than shop.orders.ok and shop.orders.failed?
Answer: The total is one query without a filter, the share is one division, and a third result needs no new metric or dashboard. With separate names, each new case must be added to every query by hand.

Question: How do you test an alert before you rely on it?
Answer: I create the bad situation in a test environment and check that the monitor fires in the expected time, that the message reaches the right people and leads to the cause, and that it recovers. I also test the case without any data.

## Quick review and tricky questions
Interviews about Datadog are mostly interviews about monitoring with Datadog's words. Someone who can explain **why** a percentile per host is wrong is worth more than someone who knows every menu.

### Numbers and names

| Topic | Remember |
|---|---|
| Ports of the Agent | 8125 UDP for metrics, 8126 TCP for traces |
| Interval | checks every 15 seconds, DogStatsD sums up 10 seconds |
| Reserved tags | `env`, `service`, `version` |
| Configuration | `datadog.yaml`, `conf.d/NAME.d/conf.yaml`, `DD_` variables |
| First command | `datadog-agent status` |
| Keys | API key sends, application key reads and changes |

### Tricky cases

**"The average response time is fine, but customers complain."** The average hides the slow ones. Look at the 95th and 99th percentile, from a distribution, grouped by route and region.

**"We count users with a gauge."** Then two processes overwrite each other. Use a set for different values per interval, or let each process report with its own tag and add them up.

**"The sum of a chart is different in another time range."** Rollup. Points are joined, for gauges by average. For totals use a count with `.as_count()` and the sum.

**"Can I change the tags of old data?"** No. Metrics keep the tags they were sent with. New tags apply from now on. This is why the names must be agreed early.

**"Why is there no log for this trace?"** The line may lack the trace id, may be excluded from the index, or the service writes under another name.

**"Is anomaly detection better than thresholds?"** Only for values with a clear daily or weekly rhythm. It needs history, and a slow worsening can become the new normal.

**"What costs the most?"** It depends on the use, but the usual levers are the same: number of hosts and containers, indexed log lines, custom metrics, and spans that are taken in and kept. Name the lever and how you would reduce it: exclusion filters, fewer tags, sampling.

### Compare it fairly

"Datadog or Prometheus with Grafana?" Datadog: everything in one place, no storage to operate, many integrations, quick start. Against it: costs grow with data, your data lies with a provider, and it is work to leave. Prometheus and Grafana: free software, full control, a common standard in Kubernetes. Against it: you run storage, high availability and updates, and you need further tools for logs and traces. Then add what decides: size of the team, rules about data, budget. A mixed way is possible too: programs that send with OpenTelemetry can change the backend later.

### Tell your own story

Prepare one incident in five sentences: what users noticed, which signal showed it, how you went from metric to trace to log, what the cause was, and what you changed so that it does not happen again. Interviewers remember stories better than features.

### Exercise

Explain to an interviewer in three or four sentences what happens between the line `statsd.increment("shop.orders")` and a point in a chart.

### Solution

The client writes a short text packet and sends it by UDP to the Agent on port 8125 without waiting. The Agent adds all increments with the same name and tags for ten seconds, and adds tags of the host. It sends the sum with an API key by HTTPS to Datadog. There, the query filters and groups by tags, joins the series across hosts and joins points over time for the width of the chart.

### Key points

- Explain with the path of the data, and the details follow.
- Averages hide slow requests, and rollups hide short peaks.
- Tags of stored metrics cannot be changed later.
- Compare tools by operation, cost, data rules and team size.

### Questions

Question: What is the difference between a metric, a trace and a log in Datadog, and how do you connect them?
Answer: A metric is a number over time, a trace is the path of one request, a log is a record of one event. They are connected by the common tags env, service and version, and by the trace id in the logs. So I go from a peak in a metric to a slow trace and from there to its log lines.

Question: Why is an average of percentiles wrong?
Answer: A percentile is a position in a sorted list of values. If each host sends only its percentile, the number and the values behind it are lost, so a host with ten requests counts as much as one with a million. The right way is to merge the data first and then calculate, which distributions do.

Question: A dashboard shows zero errors, but errors happened. What could be the reasons?
Answer: The metric may be sent only on success, or the code catches the exception. A filter can use a wrong tag value, or the rollup averages a small count away. I send one failure on purpose and follow it from the program to the chart.

Question: How would you reduce the cost of Datadog without going blind?
Answer: I find the largest positions first. Then I exclude successful requests from log indexes and count them as a metric, remove tags with many values from custom metrics, and lower trace sampling for noisy endpoints while errors stay complete. After each step I check that dashboards and monitors still work.

## Longer scenarios with full answers
Work through these cases aloud. First say what you would look at, then what each result would mean. At the end say how you would prevent it.

### Scenario 1: slow since the release

*"Since 15:00 the checkout is slower. There was a release at 14:55. Can you confirm that it was the release?"*

Open the service page and group the 95th percentile by `version`. During a gradual release, both versions run at the same time, and this is the best proof: same traffic, same database, only the code differs. If the new version is slower and the old one is not, roll back first and search afterwards. If both are slower, the release is innocent, or it changed something shared, such as a database table. Then compare a trace from 14:30 with one from 15:30 for the same resource. A new or longer span shows the place.

For the future: a monitor that compares versions, and a rollout that starts with 5 percent of the traffic.

### Scenario 2: the alert at three

*"The monitor 'high CPU on db-1' wakes us every night at three."*

Look at what happens at three: probably a backup or a report. Ask whether users notice anything: response times and errors at this time. If not, the monitor watches the wrong thing. Replace it by one for the effect: slow queries or failed requests. The load of the database becomes a chart, or an alert for a much longer time. A weekly downtime for three o'clock would silence the symptom, and would also hide a real problem in that hour.

If users do notice it, move the job, run it on a replica or make it lighter.

### Scenario 3: logs ate the budget

*"We used the log budget of the month in ten days."*

Find out who: group the volume by `service`, then by `status`, then use patterns. Typically, one service writes at debug level or logs every request twice. Today: an exclusion filter for this pattern, and a daily limit on the index as a protection. Be careful with such a limit, because when it is reached, errors are missing as well. Better, give errors their own index without a limit. This week: change the log level in the service. Then: a chart of the volume for each team, and a monitor for a sudden jump.

Check before you exclude that no monitor or metric depends on these lines in the index. Metrics from logs are safe, because they count before the exclusion.

### Scenario 4: Kubernetes pods are restarting

*"The service has errors every few minutes. Pods restart."*

First the reason of the restarts: `kubectl describe pod` or the events in Datadog. With `OOMKilled`, look at the memory in relation to the limit. Does it climb steadily, which is a leak, or does it jump at certain requests? With failed liveness probes, the service was too slow to answer, perhaps because of throttling. Then a restart makes it worse, since the remaining pods get more load. Look at throttling and response time together. To help at once, raise the limit or add copies. The lasting repair is in the code or in a probe that is less strict. Finally, check whether traces of the affected time show which request uses so much memory.

### Scenario 5: plan the introduction

*"We have 60 services on Kubernetes and in virtual machines. Introduce Datadog. What is your plan?"*

1. **Goals:** three user journeys and their objectives. Who reacts to alerts?
2. **Names:** a list of tags, with `env`, `service`, `version` and `team` as a must. Version from the pipeline.
3. **Base:** the operator in the clusters, a role in the configuration management for machines, integrations for databases and queues.
4. **Two pilot services** from logs and traces to an SLO. Learn from them and write a template.
5. **Templates:** a Terraform module with dashboard and three monitors for each service, so that a new service gets everything with ten lines.
6. **Cost:** a budget and a chart for each team, exclusion filters from the first day, rules for metric tags.
7. **Security:** single sign-on, roles, masking of private data in the Agent, a private location for internal tests.
8. **After three months:** delete monitors that nobody reacted to, and switch off the old tools. Running two systems for years is the most expensive result.

### Exercise

*"Monitor M is OK, but customers reported an outage of 25 minutes. The service was completely down."* The monitor calculates the share of failed requests from metrics that the service sends itself. Explain, and give two improvements.

### Solution

A service that is down sends no metrics, not even failures. The share has no data, and the monitor was set to treat this as OK. Improvement one: measure at a place that survives, such as the load balancer, which counts failed requests to a dead service. Improvement two: a synthetic test from outside. In addition, set the monitor to notify when the **total** number of requests is missing or falls far below the usual value.

### Key points

- Compare by version to judge a release, and roll back before you search.
- Replace alerts on causes by alerts on effects.
- Find the largest source of cost before you cut.
- A dead service reports nothing, so also measure from outside.

### Questions

Question: How do you prove that a release caused a slowdown?
Answer: I compare latency and errors by the version tag for the time when both versions ran. If only the new one is slower under the same load, the release is the cause. Without overlap I compare traces of the same resource before and after and exclude other changes such as traffic or the database.

Question: A noisy monitor fires every night during the backup. Why is a downtime not the best answer?
Answer: It hides the hour completely, so a real failure at that time goes unnoticed. I first ask whether users are affected. If not, I alert on response time or errors instead of the load. If they are, I move or lighten the backup.

Question: What is the risk of a daily limit on a log index?
Answer: When the limit is reached, all further logs of that day are not indexed, among them the errors of an incident. I use it only as a last protection, keep errors in a separate index, and set an alert before the limit is reached.

Question: How do you make sure that 60 services get the same basic monitoring?
Answer: With a template: a Terraform module that creates a dashboard and a few monitors from the service name and its limits, and a shared deployment template that sets the tags. A new service then needs only a few lines, and an improvement of the module reaches all of them.
