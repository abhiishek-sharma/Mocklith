---
title: Outside view, cost, code and care
level: advanced
---

## Synthetic tests, real users and objectives
All data so far comes from inside your systems. But a customer can see an error although every server is happy: the DNS entry is wrong, a certificate has expired, a script from another company blocks the page. So you also need the view from outside, and an agreement about how good is good enough.

### Synthetic tests

A **synthetic test** is a robot that uses your service on a schedule from several places.

| Type | Does | Typical use |
|---|---|---|
| HTTP test | one request, checks status, time and content | is the API there? |
| Multistep API test | several requests, values go from one to the next | log in, create, read, delete |
| Browser test | clicks through pages in a real browser | the checkout as a customer sees it |
| SSL, DNS, TCP | checks one layer | a certificate that ends in 14 days |

A good test checks the **content**, not only status 200. An error page can also be sent with 200. For internal services there are **private locations**: you run a small worker inside your network, and it fetches its tasks from Datadog, so no port must be opened.

Avoid false alarms with two settings: repeat a failed test once before it counts, and demand failure from at least two places. A test user should be marked, so that its orders are not shipped and do not appear in the sales numbers.

### Real user monitoring

**RUM** is a small script in your web page or app. It reports what happens for real visitors: load times, errors in JavaScript, clicks and slow requests.

```javascript
import { datadogRum } from "@datadog/browser-rum";

datadogRum.init({
  applicationId: "<application id>",
  clientToken: "<public client token>",
  site: "datadoghq.eu",
  service: "shop-web",
  env: "prod",
  version: "2.14.0",
  sessionSampleRate: 20,
  defaultPrivacyLevel: "mask-user-input",
  allowedTracingUrls: ["https://api.example.com"],
});
```

The client token is public, because everyone can read the page. It can only send data. `allowedTracingUrls` adds trace headers to requests to your API, so that you can go from a slow click to the trace on the server. The API must allow these headers in its CORS settings. `mask-user-input` hides what people type. Recordings of sessions are useful and also sensitive, so ask your privacy officer before you switch them on.

Synthetic tests are the same every minute, so they are good for alerts, also at night when nobody visits. Real users are different from each other, so they show what tests do not think of, such as an old phone on a slow network.

### Service level objectives

An **SLO**, service level objective, is a target for a time span: "99.9 percent of checkout requests succeed within 30 days". The rest, 0.1 percent, is the **error budget**. In Datadog you can base an SLO on

- a **metric**: good events divided by all events,
- **time slices**: the share of minutes in which a condition was true,
- **monitors**: the share of time in which certain monitors were OK.

Prefer the first one, if you have the counts. It weighs a failure at noon more than one at night, as your customers do.

```python
total, target = 12_000_000, 0.999
failed = 7_200
budget = total * (1 - target)
print(f"budget: {budget:.0f} failed requests")
print(f"used: {failed / budget:.0%}, left: {budget - failed:.0f}")

hourly_error_rate = 0.0144
burn = hourly_error_rate / (1 - target)
print(f"burn rate {burn:.1f}: the budget lasts {30 / burn:.1f} days")
```

Output:
```text
budget: 12000 failed requests
used: 60%, left: 4800
burn rate 14.4: the budget lasts 2.1 days
```

A **burn rate alert** asks how fast the budget is being used. A burn rate of 1 means that it lasts exactly 30 days. At 14.4, two percent of it are gone after a single hour, so somebody should be called. A slow burn of 2 over a day needs only a ticket. This gives fewer and better alerts than a fixed limit.

### Exercise

The login page answers with status 200 and the text "Service temporarily unavailable". The HTTP test is green, and no server reports errors. How do you change the test, and which second check do you add?

### Solution

Add a condition on the content: the page must contain the login form, for example the text `name="password"`. Then the error text makes the test fail. Add a browser test that really logs in with a test user and waits for the start page. Also tell the developers that an error page must have a status of 500 or higher, or monitors and caches treat it as success.

### Key points

- Tests from outside find problems of DNS, certificates and content that servers do not see.
- Synthetic tests are steady and good for alerts; real users show variety.
- An SLO is a target over time, and the error budget is what may fail.
- Burn rate alerts react to the speed at which the budget is used.

### Questions

Question: What is the difference between synthetic monitoring and real user monitoring?
Answer: Synthetic tests are scripted requests from known places on a schedule, so they also work without visitors and are comparable. Real user monitoring collects data from the browsers of real visitors with all their devices and networks. I use the first for alerts on availability and the second to understand experience.

Question: All servers look healthy, but customers cannot open the shop. What could it be, and how would you have noticed?
Answer: DNS, an expired certificate, the content network, a firewall or a broken script in the page. Data from inside does not show these. A synthetic browser test from several places and a certificate test would have raised an alert.

Question: What does a burn rate of 10 mean?
Answer: Errors use up the error budget ten times faster than allowed. With a target over 30 days, the whole budget would be gone in three days. I alert at once on a high burn rate over a short window and create a ticket for a low one over a long window.

Question: Is it a problem that the RUM client token is visible in the page?
Answer: No, it is made for that and can only send data. An API key or application key must never be in a page. Because anybody can send with the token, the numbers can be polluted, so I watch for unusual volume.

## Custom metrics, cardinality and percentiles
One new line of code, one metric, and at the end of the month the bill has a new and large position. Or: the 95th percentile on the dashboard says 475 ms, but customers complain about 900. Both problems come from the way metrics are stored.

### What is counted

Every metric that does not come from the system or a standard integration is a **custom metric**. What is counted is not the name, but every **unique combination of name and tag values**, including the host. The number of combinations is called **cardinality**.

```python
from itertools import product

services = ["cart", "search"]
statuses = ["ok", "failed"]
hosts = [f"host-{n}" for n in range(10)]
customers = range(500)

print("service, status, host:", len(list(product(services, statuses, hosts))))
with_customer = len(services) * len(statuses) * len(hosts) * len(customers)
print("with customer:", with_customer)
print("as a histogram:", with_customer * 5)
```

Output:
```text
service, status, host: 40
with customer: 20000
as a histogram: 100000
```

The last line shows a second multiplier: an Agent histogram makes five metrics from one by default. In reality not every combination occurs, but with many customers most of them do.

Never tag metrics with user ids, order ids, e-mail addresses, full paths or container ids. Ask of each tag: which decision will we make when we group by it? If there is no answer, leave it out. The id belongs on a span or in a log, where a single value costs little.

### Cleaning up

1. **Find it.** The metrics page shows the number of series for each metric and which are queried. Look for the largest and for those that nobody has used in a month.
2. **Limit it.** For a metric you can choose which tags stay available for queries. Datadog then stores fewer indexed series, while the sending does not change. This is called Metrics without Limits. It helps today without a release.
3. **Repair the code.** Remove the tag at the source, because everything that is sent still costs something.
4. **Prevent it.** Create a monitor on the metric that estimates your usage of custom metrics, and name an owner for each prefix.

### Why percentiles cannot be averaged

The 95th percentile is the value below which 95 percent of all measurements lie. An Agent histogram calculates it **for each host** and sends only the result. In the chart you can then only average these results, and this is wrong:

```python
busy_host = [100] * 90 + [900] * 10
quiet_host = [50] * 10


def p95(values):
    ordered = sorted(values)
    return ordered[int(0.95 * len(ordered))]


print("average of both p95:", (p95(busy_host) + p95(quiet_host)) / 2)
print("p95 of all requests:", p95(busy_host + quiet_host))
```

Output:
```text
average of both p95: 475.0
p95 of all requests: 900
```

The quiet host has ten requests and the same weight as the busy one with a hundred. No later calculation can repair this, since the single values are gone.

A **distribution** sends the values in a compact form that can be merged. Datadog joins the data of all hosts first and then calculates the percentile. Your code changes in one word, `distribution` instead of `histogram`. In the settings of the metric you switch on percentiles and choose the tags for grouping. The query is then `p95:shop.checkout.duration{env:prod} by {service}`.

| Point | Histogram | Distribution |
|---|---|---|
| Calculated | by the Agent, for each host | by Datadog, over everything |
| Percentile over many hosts | wrong | right |
| Host as a tag | yes | not added by default |
| Use for | one single process or host | durations and sizes of a service |

### Exercise

A developer plans: `statsd.histogram("api.time", seconds, tags=["path:" + request.path, "user:" + user.id])`. The API has 40 routes, 8 hosts and 30,000 users. Correct it, and estimate the number of combinations before and after.

### Solution

```python
statsd.distribution("shop.api.duration", seconds, tags=["route:" + route_name])
```

Before: at least 30,000 users times the paths that each one visits, times the host, times five. With only ten paths each on one host, that is 1.5 million. After: 40 routes, and a small fixed factor for the parts of a distribution. The route is the pattern, such as `/users/{id}`. For a single slow user, look at the traces, which carry the user id.

### Key points

- Each combination of name and tag values is a custom metric.
- Ids belong on spans and in logs.
- A percentile per host cannot be joined with others afterwards.
- Use distributions for durations across several hosts.

### Questions

Question: One line of code creates 20,000 custom metrics. How is that possible?
Answer: Each unique combination of tag values and host is a separate series. A tag with many values, such as a customer id, multiplies all other combinations. A histogram multiplies again, because it creates several statistics for each combination.

Question: Why use a distribution and not a histogram for response times?
Answer: The histogram calculates percentiles in the Agent on each host, and those cannot be combined correctly. A distribution is merged in Datadog, so the percentile is calculated over all requests, no matter which host answered them.

Question: The number of custom metrics doubled overnight. What do you do?
Answer: I look for the metric with the greatest growth and for the tag that brings it, then for the release that added it. I limit the indexed tags of this metric at once to stop the cost and have the tag removed in the code. A monitor on the estimated usage would have told us earlier.

Question: How do you still find problems of a single customer without a customer tag on metrics?
Answer: With traces and logs. There the customer id is one more value on a record and can be searched. The metric shows that something is wrong and for which route, and the trace search shows for whom.

## Which traces are kept: ingestion and retention
Support reports: "Order 4711 failed at 10:12." You search for the trace and find nothing. That is no mistake of the tool. Between the request and the search there are two decisions, and you must know both.

### Two separate decisions

```text
request -> library: send this trace?  -> Agent -> Datadog: keep it for search?
              ingestion sampling                      retention filters
```

1. **Ingestion**: which traces are sent to Datadog at all. This is decided when the request starts, in the first service, and passed on in the headers, so that a trace is complete or completely missing.
2. **Retention**: which of the received spans are stored and can be searched for a longer time, for example 15 days. All received ones can be seen in a live view for some minutes.

Without a setting, the Agent tells the libraries which rates to use, so that a certain number of traces per second is reached. A service with little traffic is then kept almost fully, and one with much traffic only in part. In addition, the Agent keeps some traces with errors that would otherwise be lost.

### Your own rules

```bash
export DD_TRACE_SAMPLING_RULES='[
  {"service": "checkout", "resource": "GET /health", "sample_rate": 0.0},
  {"service": "checkout", "resource": "POST /orders", "sample_rate": 1.0},
  {"service": "checkout", "sample_rate": 0.1}
]'
export DD_TRACE_RATE_LIMIT=100
```

The rules are read from top to bottom, and the first one that fits counts. So put special cases first. The rate limit is an upper bound for traces per second and process, so that a peak does not flood you. The rule must be set in the service in which the trace **begins**. In a later service it has no effect, because that one follows the decision it receives.

In code you can overrule the decision for a single request, for example for one important customer:

```python
from ddtrace.constants import MANUAL_KEEP_KEY
from ddtrace.trace import tracer


def handle(request):
    span = tracer.current_span()
    if request.customer.tier == "enterprise":
        span.set_tag(MANUAL_KEEP_KEY)
```

Do it early in the request. When other services have already been called, they have received the earlier decision.

### Retention filters

A retention filter is a search with a rate, such as `status:error` with 100 percent or `service:checkout @shop.payment.method:invoice` with 50 percent. Datadog has a built-in filter that keeps a varied selection of errors, slow and normal traces. Add your own for the cases that your team searches for.

### Numbers do not suffer

The library and the Agent calculate requests, errors and durations from **all** requests, before sampling. They are stored as **trace metrics**, with names such as `trace.flask.request.hits`, `trace.flask.request.errors` and `trace.flask.request`. The service page and good monitors use these. So they are right, even if you keep 1 percent of the traces.

```python
import random

random.seed(7)
requests = [{"failed": n % 200 == 0} for n in range(20_000)]
stored = [r for r in requests if r["failed"] or random.random() < 0.05]


def share(items):
    return sum(r["failed"] for r in items) / len(items)


print(f"from metrics, all requests: {share(requests):.1%}")
print(f"from stored traces: {share(stored):.1%}")
```

Output:
```text
from metrics, all requests: 0.5%
from stored traces: 9.1%
```

Whoever counts stored traces reports an error rate that is about eighteen times too high.

### The way back to order 4711

- Search the logs first. With the order number you find a line with the trace id.
- Open the trace by its id. If it exists, good.
- If not, look for a trace of the same resource with the same error at about the same time.
- Then decide whether this resource deserves a higher rate. For a payment call, 100 percent is often right, because there are few of them and each one matters.

### Exercise

Services: `web` calls `cart`, and `cart` calls `stock`. You want all traces that go through `POST /orders` of `web`, and none for `GET /health`. A colleague sets the sampling rules in `stock`. What happens, and where do the rules belong?

### Solution

`stock` receives its decision from `cart` in the headers and follows it, so the rules there have no effect on these traces. They would work only for traces that begin in `stock`, for example in its own scheduled jobs. The rules belong in the configuration of `web`, where the traces start.

### Key points

- Ingestion decides what is sent, retention decides what stays searchable.
- The first service decides, and the others follow.
- The first fitting sampling rule wins.
- Rates and alerts come from trace metrics, not from counting stored traces.

### Questions

Question: A customer reports a failed request, but there is no trace. Where could it have been lost?
Answer: Sampling may have decided at the start not to send it, or it was sent but no retention filter kept it. Broken instrumentation is also possible. I find the request in the logs, search for a similar failed trace and raise the rate for this resource if it matters.

Question: You set sampling rules in a service in the middle of the chain, and nothing changes. Why?
Answer: The decision is made in the service where the trace begins and is passed on in the headers. Later services follow it. I set the rules in the first service, or mark single requests there as important.

Question: Are the error rates on the service page wrong if only one percent of traces is kept?
Answer: No. They come from trace metrics, which are calculated from all requests before sampling. Only a count of stored traces would be wrong, because errors are kept more often than successful requests.

Question: How do you keep every trace of a rare but important endpoint?
Answer: I add a sampling rule with rate 1.0 for this resource in the service where requests start, above the general rule. Then I add a retention filter with 100 percent for it, so that the received spans stay searchable.

## Monitors as code, custom checks and access
After a year, a company has 300 monitors. Some were made by people who have left. Somebody changed a limit last week, and nobody knows who or why. Treat the configuration of your monitoring like your programs: in a repository, reviewed and repeatable.

### Terraform

Terraform is a tool that describes systems in files and brings the real state in line with them. There is a **provider** for Datadog:

```hcl
terraform {
  required_providers {
    datadog = { source = "DataDog/datadog" }
  }
}

variable "services" {
  default = { checkout = 0.02, search = 0.05 }
}

resource "datadog_monitor" "errors" {
  for_each = var.services
  name     = "High error rate on ${each.key}"
  type     = "query alert"
  query    = <<-EOT
    sum(last_10m):
    sum:shop.requests.errors{env:prod,service:${each.key}}.as_count() /
    sum:shop.requests.total{env:prod,service:${each.key}}.as_count()
    > ${each.value}
  EOT
  message  = "Errors on ${each.key}. Steps: see the runbook. @slack-shop-alerts"
  monitor_thresholds {
    critical          = each.value
    critical_recovery = each.value / 2
  }
  notify_no_data = false
  tags           = ["team:shop", "managed:terraform"]
}
```

One block makes a monitor for each service, each with its own limit. The value in the query and `critical` must be equal, or the API refuses it. The provider reads the API key and the application key from the environment. Use the key of a **service account** and not that of a person, or everything breaks when this person leaves.

The tag `managed:terraform` tells colleagues not to change the monitor by hand. At the next run, Terraform would undo such a change. Dashboards can be managed in the same way. Many teams design them in the web page and then export the JSON.

### A custom check

Sometimes a number is behind a small internal page, and no integration reads it. Then you write an **Agent check** in Python. The Agent runs it every 15 seconds:

```python
# /etc/datadog-agent/checks.d/shop_queue.py
from datadog_checks.base import AgentCheck


class ShopQueueCheck(AgentCheck):
    def check(self, instance):
        url = instance["url"]
        tags = ["queue:" + instance["name"]]
        try:
            answer = self.http.get(url, timeout=5)
            answer.raise_for_status()
            waiting = answer.json()["waiting"]
        except Exception as error:
            self.service_check("shop.queue.up", self.CRITICAL, tags, message=str(error))
            raise
        self.gauge("shop.queue.waiting", waiting, tags=tags)
        self.service_check("shop.queue.up", self.OK, tags)
```

```yaml
# /etc/datadog-agent/conf.d/shop_queue.d/conf.yaml
init_config:
instances:
  - name: mail
    url: http://localhost:8099/queue
    min_collection_interval: 30
```

The file of the check and the folder of the configuration must have the same name. Test it with `datadog-agent check shop_queue`. A check should be quick, always have a time limit, and only read.

Choose between the ways to send a number: DogStatsD if it arises in your own code, a check if it must be asked for, and the API if no Agent is near, for example in a serverless function or a script on a laptop.

### Access

- **Roles** define what people may do. Most need to read and to build dashboards. Few should change monitors, and very few should see billing, keys and user management.
- Use single sign-on, so that access ends when somebody leaves.
- Restrict logs with personal data by query to certain roles.
- Give application keys only the **scopes** that they need, such as reading dashboards.
- The **audit trail** shows who changed a monitor, created a key or exported logs.

> If a key was published by accident, create a new one, switch the users of the old one, and then delete the old one. Search the audit trail for use in the meantime. Removing it from the Git history alone does not help.

### Exercise

A monitor made by Terraform was changed by hand at night during an incident: the limit went from 2 to 10 percent, so that it would be quiet. What happens at the next Terraform run, and how should this case be handled?

### Solution

Terraform sees the difference and sets the limit back to 2 percent. This is good, because the emergency change would otherwise stay forever. For the night, a downtime with an end was the right tool, since it silences without changing the rule. If 2 percent is really too strict, change the number in the repository, with a review and a reason.

### Key points

- Monitors and dashboards in a repository can be reviewed, repeated and restored.
- Automation uses the key of a service account with few scopes.
- A custom check fetches a number that no program sends.
- For a quiet night use a downtime, not a changed limit.

### Questions

Question: Why manage monitors with Terraform?
Answer: Each change is reviewed and has a reason and an author, the same monitor can be created for many services, and a deleted one can be restored. Changes by hand become visible as a difference. The price is that small experiments take longer, so I try things in the web page first.

Question: When do you write a custom Agent check instead of using DogStatsD?
Answer: When the number is not produced in code that I control but must be asked for, for example from a status page or a database. The Agent then fetches it at an interval. If my own program knows the number, sending it with DogStatsD is simpler.

Question: An employee leaves, and an hour later the deployment of dashboards fails. What went wrong?
Answer: The automation used an application key of this person, and the key became invalid with the account. Automations need a service account with its own key and only the rights they need.

Question: What do you do when an API key was committed to a public repository?
Answer: I create a new key, put it into the secret store for all senders, and delete the old one. Then I check for foreign data or unusual volume. Deleting the commit is not enough, because the key may already have been copied.

## Troubleshooting the Agent and missing data
The chart ends at 11:40. Is the service dead, the Agent dead, or the query wrong? With an order of steps you answer this in five minutes.

### First: is it the data or the view?

1. Is the time range right, and is a template variable set to an old service?
2. Does `system.uptime` or `datadog.agent.running` still arrive from this host? If yes, the Agent works, and the problem is in one source. If no, the machine or the Agent is gone.
3. Are other hosts affected too? If all are silent, look at the network, the key and the status page of Datadog.

### Second: ask the Agent

```bash
sudo datadog-agent status
sudo datadog-agent diagnose
sudo tail -n 50 /var/log/datadog/agent.log
```

Read `status` in this order:

| Part | Look for |
|---|---|
| Forwarder | "API key valid", dropped or retried transactions |
| Collector | errors under the name of the check |
| Logs Agent | files with their status, number of lines sent |
| APM Agent | received traces, refused ones, and why |
| DogStatsD | number of packets, unparsed packets |
| Aggregator | number of series, to find an overload |

`diagnose` tests the connection to all addresses. The Agent needs outgoing HTTPS. If your company uses a proxy, it stands in `datadog.yaml`. Do not switch off the certificate check for a proxy that opens TLS. Add its certificate authority to the system.

### Typical cases

**The clock is wrong.** Metrics with a time too far in the past or future are refused, and traces look torn. `status` shows the clock difference. Repair the time service of the machine.

**Log lines are missing, but only some.** The user `dd-agent` has no right to read the new file after rotation. Or a line in the index is excluded. Or the line is longer than the limit of the Agent and was cut into parts.

**Metrics have holes under load.** DogStatsD packets arrive faster than they are read, and UDP drops them. Use the socket, larger buffers, and combine calls in the client. On Linux, the counter for receive errors of UDP shows the losses.

**The Agent uses much memory.** Usually too many different tag combinations are being summed up. Look at the metrics with the most contexts: `datadog-agent dogstatsd-stats` lists them if the statistics are switched on.

**A host appears twice.** Its name was found in different ways, for example as a cloud id and as a host name. Set `hostname` or correct the detection. In containers without access to the host, the Agent may not find a name at all and will stop with a message about it.

**The chart shows data, but the monitor says "No Data".** Compare the queries. Often the monitor has another tag, or its window is shorter than the delay of the data.

### Send a test value

As with every pipeline, a known value helps:

```bash
echo -n "test.path:1|c|#who:me" | nc -4u -w1 127.0.0.1 8125
sudo datadog-agent status | grep -A 6 "DogStatsD"
```

If the counter of the packets rises and `test.path` appears in the metrics page after a minute, the way is fine. Then look at the program: its address, its port, and whether the client was initialized before the call.

### When it is not you

If everything points to the Agent itself, make a **flare**. `datadog-agent flare` collects logs and settings, removes known secrets and sends them to support. Look through the content before you agree, because passwords in unusual places may not be recognized.

> Monitor the monitoring. A monitor of the type host or service check with `datadog.agent.up` tells you when an Agent is silent. Without it, a dead Agent looks like a quiet night.

### Updates

Update the Agent regularly, first on test machines, then on a small part of production, then everywhere. Keep the major version in the image tag and the exact version in production, so that you know what runs. Read the notes for the integrations that you use, since names of metrics can change.

### Exercise

`status` says: API key valid, check `postgres` OK, Logs Agent: `/var/log/shop/api.log` with "permission denied". DogStatsD: 0 packets. The application runs in a container on the same machine. Name the two problems and the repairs.

### Solution

First, the user `dd-agent` cannot read the log file. Add it to the group that owns the logs, or set an access rule for the folder, so that new files after rotation are included. Then restart the Agent. Second, no metrics arrive, because the program in the container sends to its own `localhost`. Give it the address of the host in `DD_AGENT_HOST`, and allow traffic from other machines and containers in the Agent with `dogstatsd_non_local_traffic: true`. Limit this port to the internal network with a firewall.

### Key points

- First decide whether the view, one source, one host or everything is affected.
- `datadog-agent status` read from the forwarder to the single check shows most causes.
- Wrong rights, wrong address, wrong clock and wrong key are the usual reasons.
- A monitor must watch the Agents themselves.

### Questions

Question: All metrics of one host stop. How do you proceed?
Answer: I check whether the host itself is reachable and whether other hosts are affected. On the host I look at the state of the Agent service, its status output and its log: key, connection, memory, errors. If the Agent was killed for lack of memory, I look for a metric with too many tag combinations.

Question: Metrics have holes during peaks. What can be the cause?
Answer: DogStatsD receives UDP packets, and under load the system drops them when the buffer is full. I check the packet counters, combine metrics into larger packets, use a Unix socket and raise the buffer. Fewer calls in hot code also help.

Question: Why does the Agent refuse metrics when the clock of the machine is wrong?
Answer: Each point has a time stamp, and Datadog accepts only times near the present. If the clock is far off, points are dropped or appear at the wrong place. The repair is a working time service, not a change in Datadog.

Question: How do you notice that an Agent has died?
Answer: With a monitor on the Agent's own service check, grouped by host, that alerts after some minutes without a sign. Without it, missing data can look like a quiet system, and other monitors may stay OK.
