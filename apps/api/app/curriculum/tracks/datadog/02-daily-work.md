---
title: Charts, logs, traces and monitors
level: intermediate
---

## Metric queries and dashboards
A chart in Datadog is a query with a picture. If you understand the query, you can explain why two charts of "the same" metric differ. This happens in the first week of nearly everybody.

### The parts of a query

```text
avg:shop.checkout.duration{env:prod,service:checkout} by {region}.rollup(max, 60)
|   |                      |                         |            |
|   metric                 filter                    grouping     over time
over hosts and other series
```

- `{...}` filters. A comma means "and". You can write `!region:us` for "not" and `service:(cart OR search)` for a list.
- `by {region}` makes one line for each region.
- `avg` at the front says how the series of a group are joined: `avg`, `sum`, `min`, `max`, `count`. This is **space aggregation**, across hosts and tags.
- `.rollup(max, 60)` says how points are joined over time, here to one point per 60 seconds with the maximum. This is **time aggregation**.

### Why the numbers change when you zoom

A chart has room for some hundred points. If you look at one hour, you see points of a few seconds each. If you look at a month, one point stands for hours. Without a rollup of your own, a gauge is averaged. So a peak of 100 percent that lasted two minutes disappears in the monthly view.

```python
minutes = [20] * 58 + [100, 100]


def rollup(values, size, method):
    parts = [values[i : i + size] for i in range(0, len(values), size)]
    return [round(method(part), 1) for part in parts]


def average(values):
    return sum(values) / len(values)


print("average per hour:", rollup(minutes, 60, average))
print("maximum per hour:", rollup(minutes, 60, max))
print("average per 10 minutes:", rollup(minutes, 10, average))
```

Output:
```text
average per hour: [22.7]
maximum per hour: [100]
average per 10 minutes: [20.0, 20.0, 20.0, 20.0, 20.0, 36.0]
```

Choose the maximum when peaks matter. And before you say "nothing happened", look at a short period.

### Counts and rates

A count can be shown as events per interval with `.as_count()`, or as events per second with `.as_rate()`. "How many orders today?" needs the count and `sum`. "How busy are we?" needs the rate. If you divide two counts to get a share, use `.as_count()` on both:

```text
sum:shop.requests.errors{env:prod}.as_count()
/ sum:shop.requests.total{env:prod}.as_count() * 100
```

If there were no errors, the first series may have no point at all, and the result has holes. `default_zero(...)` around it replaces missing points by zero.

### Useful functions

| Function | Does |
|---|---|
| `week_before(q)` | the same query one week ago, to compare |
| `top(q, 10, 'mean', 'desc')` | only the ten largest series |
| `moving_rollup(q, 300, 'avg')` | a smoother line over five minutes |
| `cumsum(q)` | running total |
| `anomalies(q, 'agile', 2)` | a band of expected values |
| `forecast(q, 'linear', 1)` | continues the line into the future |

### A dashboard that helps

Build a dashboard for a question, not for a machine. For a service, a good order is: requests, errors and duration at the top, because they show what users feel. Then the things it depends on: database, queue, outside services. Processor and memory at the bottom.

- **Template variables** for `env`, `service` and `region` turn one dashboard into twenty.
- Show releases as events over the charts. Most changes come from a change.
- Give each chart a title that is a statement or a question, and write units.
- Add a note with links to the written steps for an incident.
- Limit the number to about a dozen charts. If nobody can say what action a chart leads to, remove it.

### Exercise

Write a query that shows the share of failed requests in percent for each service in production, with zero when there are no errors. Then say why `avg` at the front would be wrong.

### Solution

```text
default_zero(sum:shop.requests.errors{env:prod} by {service}.as_count())
/ sum:shop.requests.total{env:prod} by {service}.as_count() * 100
```

`avg` would average the counts of the hosts. If one host has 1,000 requests and another 10, the average says nothing about the whole. For a share, first add all errors and all requests, and then divide.

### Key points

- `avg:` or `sum:` joins series across hosts; `rollup` joins points over time.
- Long time ranges hide peaks, because points are averaged.
- Use `sum` and `.as_count()` for shares.
- Dashboards start with what users feel and end with the machines.

### Questions

Question: A peak is visible in the view of one hour and gone in the view of one month. Why?
Answer: The longer view has the same number of points, so each stands for hours, and the values in between are averaged. The peak is still in the data. With rollup and the maximum, or a shorter range, it is visible again.

Question: What is the difference between space aggregation and time aggregation?
Answer: Space aggregation joins several series at the same moment, for example the average over all hosts. Time aggregation joins points of one series in an interval, for example the maximum per minute. A query has both, and the order and method change the result.

Question: What is the difference between as_count and as_rate?
Answer: As_count gives the number of events in each interval, so its height depends on the interval. As_rate divides by the seconds and gives events per second, which stays comparable across zoom levels. For totals and shares I use counts.

Question: How would you structure a dashboard for a web service?
Answer: At the top traffic, error share and response time, because they show the effect on users. Then dependencies such as database and queue, then resources. Template variables for environment and service make it reusable, and release events explain sudden changes.

## Logs: pipelines, indexes and archives
Logs are the largest and often the most expensive data. Datadog separates three decisions that other tools mix: what is taken in, what is made searchable, and what is stored for later. If you understand this separation, you can keep everything important and still pay for a small part.

### From the line to fields

The Agent reads files or container output and adds `source`, `service` and tags. In Datadog, each log passes through **pipelines**. A pipeline has a filter, such as `source:nginx`, and a list of processors.

| Processor | Does |
|---|---|
| Grok parser | cuts text into attributes with patterns |
| Remapper | moves an attribute to a standard name |
| Status, date, service remapper | says which attribute is the level, the time or the service |
| Category processor | makes groups, such as `2xx`, `5xx` |
| Arithmetic processor | calculates a new number |

JSON logs are taken apart automatically, so write JSON if you can. For many products a ready pipeline is switched on when the first log with its `source` arrives. This is why the right `source` matters.

A frequent surprise: all logs are shown as `info`, although some are errors. The level lies in an attribute with an unknown name, such as `severity_text`. Add a status remapper for it.

### Searching

```text
service:checkout status:error @http.status_code:>=500 -@http.url_details.path:"/health"
```

- Reserved names such as `service`, `status`, `host` and `source` are written plainly, and tags such as `env:prod` as well.
- **Attributes** from the log itself begin with `@`.
- A minus sign excludes. Words without a name are searched in the message.

A **facet** is an attribute that you have registered. Then it stands in the list at the side with its values and counts. A **measure** is a facet for numbers, with which you can calculate averages. The button for **patterns** groups similar messages. In an incident it shows in seconds that 95 percent of 40,000 lines are the same three sentences.

### Take in, index, archive

```text
all logs --> pipelines --> live tail
                  |------> metrics from logs
                  |------> archive (your own storage)
                  +------> index filters --> searchable for some days
```

- An **index** holds searchable logs for a fixed number of days. It has a filter, and logs go to the first index that fits.
- An **exclusion filter** in an index keeps logs out, all or a percentage. For example: remove 95 percent of successful requests, and keep all errors.
- An **archive** writes all logs as files to your own object storage. If you need old ones, you load a part back, which is called **rehydration**.
- **Metrics from logs** count before the exclusion. So you can count all requests by status and still index only a few of the lines.

```python
logs = [{"status": 200}] * 9_500 + [{"status": 404}] * 400 + [{"status": 500}] * 100


def indexed(entries, keep_ok_percent):
    kept_ok = sum(1 for log in entries if log["status"] < 400) * keep_ok_percent // 100
    problems = sum(1 for log in entries if log["status"] >= 400)
    return kept_ok + problems


print("taken in:", len(logs))
print("searchable:", indexed(logs, 5))
failures = sum(1 for log in logs if log["status"] >= 500)
print("counted as a metric:", failures, "failures")
```

Output:
```text
taken in: 10000
searchable: 975
counted as a metric: 100 failures
```

### Keeping secrets out

The safest place is the program. The second is the Agent, before data leaves your network:

```yaml
logs:
  - type: file
    path: /var/log/shop/*.log
    service: checkout
    source: python
    log_processing_rules:
      - type: mask_sequences
        name: mask_tokens
        replace_placeholder: "token=[hidden]"
        pattern: token=[A-Za-z0-9]+
      - type: exclude_at_match
        name: no_health_checks
        pattern: GET /health
```

Another rule type, `multi_line`, joins stack traces: you give the pattern with which a new entry begins. In Datadog itself, a scanner for sensitive data can find and hide known patterns too, but then the value has already left your network.

### Exercise

A service writes 200 million lines a day. 98 percent are successful requests. Support needs all errors of the last 15 days, the law asks for all lines for a year, and a chart should show requests per minute by status. Describe the setup.

### Solution

Send everything through a pipeline that reads status and path. Create a metric from logs that counts by status class, which gives the chart. Set an archive to your own storage with a rule for one year there. Create an index with 15 days and an exclusion filter that removes most of the successful requests, for example 99 percent. Support finds all errors, and the archive has the rest.

### Key points

- Taking in, indexing and archiving are three separate decisions.
- Exclusion filters save the most; metrics from logs still count everything.
- Attributes are searched with `@`, reserved names and tags without.
- The right `source` brings the right parsing.

### Questions

Question: How can you reduce log costs without losing important information?
Answer: I keep all errors in the index and exclude most of the successful and debug lines there. Metrics from logs count everything before that, and an archive in our own storage keeps all lines cheaply. Then I look at the patterns with the most volume and ask the teams whether they need them.

Question: A log arrived in Datadog, but you cannot find it by search. What are possible reasons?
Answer: An exclusion filter or a sampling rule kept it out of the index, or the daily limit of the index was reached. It may also have a wrong time or service because of the parsing. In the live view I can see whether it arrives at all, and it may still be in the archive.

Question: All logs of a service have the status info, even errors. How do you repair this?
Answer: The pipeline does not know which attribute holds the level. I open one log, find the attribute and add a status remapper for it to the pipeline. For plain text, I first cut out the level with a grok parser. The change works only for new logs.

Question: Why mask a token in the Agent and not in a Datadog pipeline?
Answer: In the Agent the value is removed before it leaves our network. In a pipeline it has already been sent and may already be in an archive or in the live view. Best of all is that the program never writes it.

## Tracing with APM
The metric says that the checkout is slow, but not why. A trace of one slow request shows it. In Datadog, this part is called **APM**, application performance monitoring. If you have never seen a trace: it is a tree of **spans**, and each span is one timed operation, such as a web request or a database query, with a parent that caused it.

### Switching it on

For Python you install the library and start the program through it:

```bash
pip install ddtrace
export DD_SERVICE=checkout DD_ENV=prod DD_VERSION=2.14.0
export DD_LOGS_INJECTION=true
export DD_AGENT_HOST=localhost
ddtrace-run python app.py
```

`ddtrace-run` puts recording code around known libraries: web frameworks, database drivers, HTTP clients. The spans go to the Agent on port 8126. Java uses an agent file with `-javaagent:dd-java-agent.jar`, and Node.js loads `dd-trace/init` before everything else. The Agent installer can also do this for you on a whole machine, which is called single step instrumentation.

### Words that Datadog uses

| Word | Example |
|---|---|
| Service | `checkout`, `orders-db` |
| Operation | the kind of work, `flask.request` |
| Resource | the concrete target, `GET /cart` or a SQL statement without its values |
| Span type | web, database, cache |

For each service there is a page with requests, errors, latency and the list of resources. Sort this list by **total time**, not by average. A page with 20 ms that is called a million times costs more than a report with 5 seconds that is called twice a day.

### Your own spans and tags

```python
from ddtrace.trace import tracer


@tracer.wrap(name="shop.discount", resource="calculate discount")
def discount(cart):
    span = tracer.current_span()
    span.set_tag("shop.cart.items", len(cart.items))
    return rules.apply(cart)


def pay(order):
    with tracer.trace("shop.payment", resource="charge card") as span:
        span.set_tag("shop.payment.method", order.method)
        try:
            provider.charge(order)
        except provider.Refused:
            span.error = 1
            raise
```

An exception that leaves the block marks the span as failed by itself. If you catch it and return an answer, you must set the mark yourself. The resource name must not contain ids. Otherwise the list on the service page has a million rows with one request each.

### Reading a slow request

1. Open the service page, and choose the time when the latency was high.
2. Open a few of the slowest traces, and also a normal one.
3. Look for the longest bar without children, or for many equal short bars. Many equal database spans mean one query for each item in a loop.
4. Compare tags: do all slow ones come from one version, one region or one customer class?
5. Switch to the tab with logs. If the trace id is written into the logs, you see the lines of exactly this request.

### Trace id in the logs

`DD_LOGS_INJECTION=true` adds the ids to the entries of the standard logging library. Your log format must also print them. With JSON logging they appear as attributes. In a plain text format, you add the fields yourself:

```python
FORMAT = (
    "%(asctime)s %(levelname)s [dd.trace_id=%(dd.trace_id)s "
    "dd.span_id=%(dd.span_id)s] %(message)s"
)
```

If the link between a trace and its logs is empty, check three things: do the lines contain the id, does the pipeline read it as the trace id, and do `service` and `env` agree?

### Across services

The libraries send ids along in HTTP headers, so the trace goes on in the next service. They understand Datadog's own headers and the W3C header `traceparent`. So services with OpenTelemetry and services with the Datadog library can be in one trace. The Agent can also receive data in the OpenTelemetry protocol. A trace breaks at the same places as everywhere: message queues without header support, own clients and proxies that remove headers.

### Exercise

On the service page, resource A has 40 requests per second with an average of 25 ms, and resource B has 0.1 requests per second with 6 seconds. Which one do you work on first? What else do you want to know?

### Solution

A uses 40 x 0.025 = 1 second of work per second, B 0.1 x 6 = 0.6 seconds. By total time, A is larger. But B makes a user wait six seconds. If B is a page for customers, it may matter more. If it is a nightly export, leave it. So ask who is waiting, and look at the 95th percentile of A too, because its average can hide slow cases.

### Key points

- The library records known frameworks, and the Agent receives spans on port 8126.
- Operation is the kind of work, resource is the concrete target without ids.
- Sort resources by total time to find what is worth improving.
- Trace ids in the logs connect both, if service and env are equal.

### Questions

Question: What is the difference between a service, an operation and a resource in Datadog?
Answer: The service is the program, such as checkout. The operation is the kind of work, such as a Flask request or a database query. The resource is the specific endpoint or statement, such as GET /cart. Pages and metrics are grouped by these three.

Question: Users report slow pages. How do you use APM to find the cause?
Answer: I open the service page for that time, sort resources by latency or total time, and open several slow traces. I look for the longest span without children and for repeated spans. Then I compare tags such as version or region between slow and fast traces, and read the logs of one slow trace.

Question: Traces and logs are both there, but they are not connected. What do you check?
Answer: Whether each log line contains the trace id, which needs log injection and a format that prints it. Then whether the log pipeline maps it to the trace id field. Service and env must also be the same in both.

Question: Why must a resource name not contain an order number?
Answer: Statistics are kept for each resource. With the number inside, every request is its own resource, so no useful average exists and the list becomes unusable. The number belongs in a tag of the span, where it can be searched.

## Monitors that people trust
A **monitor** runs a query on a schedule and tells somebody when a condition is met. It is easy to create a hundred of them. After a month, nobody reads the messages. The skill is to have few, and each must mean "do something now".

### A monitor in parts

```text
sum(last_10m):
  sum:shop.requests.errors{env:prod} by {service}.as_count()
  / sum:shop.requests.total{env:prod} by {service}.as_count()
  > 0.05
```

- `last_10m` is the **window**. A single bad minute does not call anybody.
- `by {service}` makes a **multi alert**: one monitor, and a separate alert for each service.
- `> 0.05` is the limit for the alert. In addition there can be a **warning** at 0.02.
- A share is better than a count. 50 errors mean little at noon and a lot at night.

### Do not flap

If a value swings around the limit, the monitor switches between alert and OK again and again. This is called **flapping**. A **recovery threshold** helps: alert above 5 percent, recover only below 3 percent.

```python
values = [3, 6, 4, 6, 4, 6, 2, 2]


def changes(alert, recover):
    state, log = "OK", []
    for minute, value in enumerate(values):
        if state == "OK" and value > alert:
            state = "ALERT"
        elif state == "ALERT" and value <= recover:
            state = "OK"
        else:
            continue
        log.append(f"{minute}:{state}")
    return log


print("recover at 5:", changes(5, 5))
print("recover at 3:", changes(5, 3))
```

Output:
```text
recover at 5: ['1:ALERT', '2:OK', '3:ALERT', '4:OK', '5:ALERT', '6:OK']
recover at 3: ['1:ALERT', '6:OK']
```

### Missing data

What should happen when no data arrives? Decide for each monitor:

- A heartbeat, a backup job, a server that must always report: silence **is** the problem, so notify.
- A count of errors: no errors means no data, and this is good. Treat it as zero or OK.

If data arrives late, for example from a cloud provider, set an **evaluation delay**. Otherwise the monitor always looks at incomplete minutes and gives false alarms.

### Kinds of monitors

| Kind | For |
|---|---|
| Metric with a threshold | most cases |
| Change | a jump compared with some minutes ago |
| Anomaly | values with a daily rhythm |
| Outlier | one host that differs from its group |
| Forecast | a disk that will be full in three days |
| Log, trace | number of matching logs or spans |
| Composite | two monitors joined: errors high **and** traffic normal |

Start with thresholds. Anomaly detection needs some weeks of history, and nobody can explain its limits at night. Use it only where a fixed number does not work.

### The message

The person who is woken up reads the message first. It should say what, where, how bad and what to do:

```text
{{#is_alert}}
Checkout errors for {{service.name}}: {{value}} (limit {{threshold}}).
Customers cannot finish orders.
Steps: https://wiki.example.com/runbooks/checkout-errors
@pagerduty-shop
{{/is_alert}}
{{#is_warning}} Watch {{service.name}} today. @slack-shop-alerts {{/is_warning}}
{{#is_recovery}} {{service.name}} is fine again. @slack-shop-alerts {{/is_recovery}}
```

Words in double curly brackets are filled in. The part `is_alert` is sent only for alerts. A name with `@` chooses the receiver. So a warning goes to a chat channel, and only a real alert calls a person.

### Quiet on purpose

A **downtime** silences monitors during planned work, for a scope such as `env:staging`, once or every week. Always give it an end. Silencing a whole monitor "for now" is how real alarms are lost.

Once a month, list the monitors that fired most. For each one, ask: did anybody do something? If not, change the limit, turn it into a chart or delete it.

### Exercise

A monitor alerts when the processor load of any host is above 80 percent for one minute. It fires 30 times a week, and nobody reacts. Suggest something better.

### Solution

High load alone harms nobody. Alert on what users feel: the share of failed requests and the 95th percentile of the response time, over ten minutes. Keep the processor as a chart on the dashboard for the search. If a machine at its limit is really a risk, alert at 95 percent for 30 minutes and only as a message for working hours.

### Key points

- Alert on shares and on what users feel, over a window of several minutes.
- A recovery threshold prevents flapping.
- Decide for each monitor what missing data means.
- The message says what, where, how bad and what to do.

### Questions

Question: When should a monitor alert on missing data, and when not?
Answer: It should when data must always arrive, for example from a heartbeat or a nightly backup, because silence means failure. For metrics that exist only when errors happen, no data is normal, and I treat it as zero.

Question: What is flapping, and how do you stop it?
Answer: The value moves around the limit, and the monitor sends alert and recovery again and again. I set a recovery threshold below the alert threshold and use a longer window. Then the monitor returns to OK only when the value is clearly better.

Question: Why use one monitor grouped by service instead of 20 monitors?
Answer: It has one query, one message and one place for changes, and it covers a new service automatically. Each service still has its own alert state. Separate monitors make sense only if services need really different limits or receivers.

Question: The team ignores alerts because there are too many. What do you do?
Answer: I list the monitors by how often they fired and ask for each one which action followed. Those without action become charts or are deleted. The rest get better windows and limits, and only alerts that need a person at once may call somebody.

## Containers and Kubernetes
Containers live for minutes or days, and their addresses change. You cannot write a configuration file for each of them. The Agent must notice by itself what runs on a node and how to watch it. This is called **Autodiscovery**.

### The parts in a cluster

| Part | Runs as | Job |
|---|---|---|
| Node Agent | DaemonSet, one on each node | metrics, logs and traces of this node |
| Cluster Agent | Deployment, one or two copies | asks the Kubernetes API once for all, hands out cluster checks |
| Admission Controller | part of the Cluster Agent | changes new pods, for example adds settings |

Without the Cluster Agent, every node Agent would ask the Kubernetes API for the same information. In a cluster with 500 nodes this alone can overload the API server.

You install all of this with the Datadog Operator or with a Helm chart. With the operator, one object describes everything:

```yaml
apiVersion: datadoghq.com/v2alpha1
kind: DatadogAgent
metadata:
  name: datadog
spec:
  global:
    clusterName: shop-prod
    site: datadoghq.eu
    credentials:
      apiSecret:
        secretName: datadog-keys
        keyName: api-key
  features:
    logCollection:
      enabled: true
      containerCollectAll: true
    apm:
      enabled: true
```

The key comes from a Kubernetes secret, never from this file.

### Autodiscovery with annotations

You write the check next to the thing that is checked, as an annotation of the pod:

```yaml
metadata:
  labels:
    tags.datadoghq.com/env: prod
    tags.datadoghq.com/service: orders-db
    tags.datadoghq.com/version: "17.2"
  annotations:
    ad.datadoghq.com/postgres.checks: |
      {
        "postgres": {
          "instances": [{
            "host": "%%host%%",
            "port": "5432",
            "username": "datadog",
            "password": "%%env_PG_PASSWORD%%"
          }]
        }
      }
    ad.datadoghq.com/postgres.logs: |
      [{ "source": "postgresql", "service": "orders-db" }]
```

- The word after the slash, `postgres`, is the **name of the container** in the pod. A wrong name here is the most common mistake: nothing happens and no error is shown.
- `%%host%%` is replaced by the address of the pod. `%%env_...%%` reads a variable of the Agent container.
- The three labels set the unified tags for metrics, logs and traces of the pod.

For many products the Agent recognizes the image and needs no annotation at all. For everything that offers a Prometheus page, the `openmetrics` check reads it.

### How your application finds the Agent

Your program runs in a pod, and the Agent runs in another pod on the same node. `localhost` does not lead there. The usual way is the address of the node:

```yaml
env:
  - name: DD_AGENT_HOST
    valueFrom:
      fieldRef:
        fieldPath: status.hostIP
```

The other way is a socket file on the node that is mounted into both pods. The Admission Controller can add either of them to your pods automatically, if a pod has the label `admission.datadoghq.com/enabled: "true"`.

### What to watch in a cluster

- Pods that restart again and again (`kubernetes.containers.restarts`), and the reason, such as `OOMKilled`, which means killed for too much memory.
- Deployments with fewer available copies than desired.
- Memory in use compared with the **limit**, not with the memory of the node.
- Processor time that was refused because of the limit, called throttling. A service can be slow while the node is nearly idle.
- Pending pods: the cluster has no room, or a condition cannot be met.

### Tags and their cost

The Agent adds tags such as `kube_deployment`, `kube_namespace` and `pod_name`. The name of a pod changes at each release. For your own metrics this can multiply the number of series. The setting `DD_DOGSTATSD_TAG_CARDINALITY` decides how detailed the added tags are: `low` for deployment level, `orchestrator` with pod names, `high` with containers. Stay with `low` unless you need more.

### Exercise

A colleague added `ad.datadoghq.com/nginx.checks` to a pod. The pod is called `web`, and its container is called `proxy`. No nginx metrics arrive. Find the mistake and name the command that shows it.

### Solution

The annotation needs the name of the container, so it must be `ad.datadoghq.com/proxy.checks`. In the Agent pod on the same node, run `agent configcheck`. It lists the configurations that were found and reports annotations that fit no container. Afterwards `agent status` shows the nginx check.

### Key points

- One node Agent for each node, and a Cluster Agent that talks to the Kubernetes API.
- Annotations contain the check, addressed by the container name.
- Applications reach the Agent through the node address or a socket, not `localhost`.
- Compare memory with the limit of the container, and watch for throttling.

### Questions

Question: What is the Cluster Agent for?
Answer: It talks to the Kubernetes API for the whole cluster, so not every node Agent has to do it, which protects the API server. It also collects data about the cluster, hands out checks that must run only once, and contains the Admission Controller. It can provide Datadog metrics for scaling too.

Question: How does Autodiscovery work?
Answer: The Agent watches the containers on its node. When one starts, it looks for a fitting configuration in pod annotations or in templates by image name, fills in placeholders such as %%host%% and starts the check. When the container ends, the check ends too.

Question: Traces from a pod do not arrive, although the Agent runs on the node. What is a likely cause?
Answer: The library sends to localhost, which is the application's own pod. DD_AGENT_HOST must be set to the address of the node through the downward API, or a socket must be mounted. The Agent must also accept traffic from outside its own pod.

Question: A container is slow, but its node has much free processor time. What do you look at?
Answer: The processor limit of the container. If it uses up its share within a period, it is throttled until the next one, even if the node is idle. I look at the throttling metric and raise or remove the limit, or reduce the work.
