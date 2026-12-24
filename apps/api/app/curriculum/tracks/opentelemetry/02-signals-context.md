---
title: Context, metrics, logs and names
level: intermediate
---

## Context propagation keeps the trace together
The checkout service calls the payment service. Both send spans. How does the backend know that they belong to the same request? The two programs run on different machines and share no memory. So the caller must tell the called service: this is the trace, and this is the span that called you. This is **context propagation**.

### The header

For HTTP, the information travels in a header named `traceparent`. Its format is a W3C standard, so services in different languages and even different products understand it.

```python
import re

FORMAT = re.compile(r"([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})")


def read(header):
    match = FORMAT.fullmatch(header)
    if not match:
        return "not valid: start a new trace"
    version, trace_id, parent_id, flags = match.groups()
    return {
        "trace": trace_id[-6:],
        "parent span": parent_id,
        "sampled": bool(int(flags, 16) & 1),
    }


print(read("00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01"))
print(read("00-xyz-1-01"))
```

Output:
```text
{'trace': '80319c', 'parent span': 'b7ad6b7169203331', 'sampled': True}
not valid: start a new trace
```

There are four parts: the version, the trace id, the id of the calling span and the flags. The last bit of the flags says whether the caller recorded this trace. A second header, `tracestate`, can carry extra values for single products.

Two steps are needed. The caller **injects** the current context into the outgoing request. The called service **extracts** it and starts its server span as a child. A piece of code that knows a header format is called a **propagator**. The setting `OTEL_PROPAGATORS` chooses them, and the default is `tracecontext,baggage`. If one part of your company uses the older `b3` headers, every service must be set to read both, or the traces break at that border.

### Inside one program

Within a program, the current span lies in a **context** object. In Python it follows the thread or the async task. In Go you pass `ctx` as the first argument to each function. If you start a new thread or put work into a pool, the new thread has an empty context, and its spans become separate traces. You must hand it over:

```python
from concurrent.futures import ThreadPoolExecutor

from opentelemetry import context


def with_context(function, *args):
    current = context.get_current()

    def run():
        token = context.attach(current)
        try:
            return function(*args)
        finally:
            context.detach(token)

    return run


with ThreadPoolExecutor() as pool:
    pool.submit(with_context(send_mail, "order 4711"))
```

The context is read in the old thread and attached in the new one. `detach` cleans up, because threads in a pool are used again.

### Through a message queue

A queue has no HTTP headers, but most have headers for messages. You do the two steps yourself, if no library does it:

```python
from opentelemetry import trace
from opentelemetry.propagate import extract, inject
from opentelemetry.trace import SpanKind

tracer = trace.get_tracer("shop.worker")


def publish(queue, body):
    with tracer.start_as_current_span("send orders", kind=SpanKind.PRODUCER):
        headers = {}
        inject(headers)
        queue.publish(body, headers=headers)


def handle(message):
    parent = extract(message.headers)
    with tracer.start_as_current_span(
        "process orders", context=parent, kind=SpanKind.CONSUMER
    ):
        process(message.body)
```

A worker that takes 100 messages in one batch has 100 possible parents, and a span can have only one. For this there are **links**: a span refers to other spans without being their child. Start one span for the batch, and add a link for each message.

### Baggage

**Baggage** carries your own values along with the context, for example the customer class. Every later service can read them. They are not added to spans by themselves; your code or a processor must copy them. Baggage travels in a header in plain text, also to outside services that you call. So never put private data in it.

### When the trace breaks

The sign is always the same: a trace ends at service A, and at the same moment a new one starts in service B. Print the incoming headers in B. If `traceparent` is missing, the client in A has no instrumentation, or a proxy removes unknown headers. If it is there, B does not read it.

### Exercise

Service A calls B over HTTP, and both are in one trace. B puts a message in a queue for C, and C always starts new traces. Name the cause and the change.

### Solution

The context crosses HTTP because the libraries inject and extract the header. For the queue nobody does it. In B, call `inject` with the headers of the message before publishing. In C, call `extract` and pass the result as the context of the first span. If the client library of the queue has an OpenTelemetry instrumentation, install it in both services instead.

### Key points

- `traceparent` holds version, trace id, calling span and the sampled flag.
- The caller injects, the receiver extracts.
- New threads, queues and proxies are the usual places where context gets lost.
- Links connect one span with several others, and baggage carries your own values in plain text.

### Questions

Question: A trace stops at service A, and service B shows separate traces. What do you check?
Answer: Whether the traceparent header reaches B. If it is missing, the client in A does not inject it or a proxy removes it. If it arrives, B lacks instrumentation or uses another propagator, such as b3 instead of the W3C format.

Question: How does a trace continue through a message queue?
Answer: The producer injects the context into the headers of the message, and the consumer extracts it and uses it as the parent of its span. For batches with many messages, the batch span uses links to the producer spans, because it can have only one parent.

Question: What is baggage, and what is the danger?
Answer: Baggage is a set of names and values that travels with the context to all later services, for example a tenant name. It is sent as a readable header, possibly also to outside parties, so it must not contain secrets or personal data. It also makes every request larger.

Question: Why do spans from a thread pool appear as separate traces?
Answer: The current context belongs to a thread or task. A pool thread does not have the context of the code that submitted the work, so its spans find no parent. I capture the context before submitting and attach it in the worker, or use an instrumentation that does this.

## Metrics: instruments, temporality and views
Traces are detailed and expensive. To know whether the service is healthy, you want small numbers that are always complete. These are metrics. OpenTelemetry has its own ideas about them, and some differ from Prometheus.

### Choosing an instrument

You record values through an **instrument**, and the SDK adds them up. Only the sums leave the program, by default once per minute.

| Instrument | For | Example |
|---|---|---|
| Counter | things that only add up | orders placed |
| UpDownCounter | things that rise and fall, where you know the changes | items in a queue |
| Histogram | values whose distribution matters | duration, size |
| Gauge | a value that you know now | temperature |
| Observable counter, up-down counter and gauge | values that already exist somewhere and are read when needed | memory in use |

```python
from opentelemetry import metrics

meter = metrics.get_meter("shop.checkout")
orders = meter.create_counter("shop.orders", unit="{order}")
duration = meter.create_histogram("shop.checkout.duration", unit="s")


def pool_size(options):
    yield metrics.Observation(pool.in_use, {"pool.name": "main"})


meter.create_observable_gauge("shop.db.connections", callbacks=[pool_size])


def order_placed(method, seconds):
    orders.add(1, {"shop.payment.method": method})
    duration.record(seconds, {"shop.payment.method": method})
```

Create instruments once, at the start, and not in each request. The unit is part of the definition. Durations are given in seconds, `s`. Curly brackets mark a unit that is only a word, such as `{order}`.

### Attributes multiply

Each combination of attribute values is its own **time series**. Three payment methods and ten countries give 30. Add the customer id, and you have millions. The SDK protects the program with a limit, usually 2,000 combinations for each metric. Above it, everything else is collected in one series with the attribute `otel.metric.overflow`. If you see this name, someone has put an id into a metric. On spans the same id is no problem, because a span is one record anyway.

### Temporality: total or difference

A counter can be reported in two ways. **Cumulative** sends the total since the start of the program. **Delta** sends only what was added since the last report.

```python
added = [5, 3, 0, 4]

total, cumulative = 0, []
for value in added:
    total += value
    cumulative.append(total)

print("delta:     ", added)
print("cumulative:", cumulative)
lost = 1
print("delta without report 2:", sum(v for i, v in enumerate(added) if i != lost))
print("cumulative without report 2:", cumulative[-1])
```

Output:
```text
delta:      [5, 3, 0, 4]
cumulative: [5, 8, 8, 12]
delta without report 2: 9
cumulative without report 2: 12
```

With cumulative values a lost report does no harm, because the next one contains everything. Prometheus works like this, and it is the default. Some commercial backends want delta. You switch with `OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE=delta`. If a chart shows nonsense, such as a rate that grows without end, compare what the program sends with what the backend expects.

### Histograms

A histogram counts values in ranges, called buckets. From them, the backend estimates percentiles. The default limits were made for milliseconds: 5, 10, 25 and so on up to 10,000. If you record **seconds**, nearly everything falls into the first bucket, and the percentile is useless. Give your own limits when you create the histogram, or with a **view**.

A view changes how an instrument is summed up, without touching the code that records:

```python
from opentelemetry.sdk.metrics.view import ExplicitBucketHistogramAggregation, View

seconds = View(
    instrument_name="shop.checkout.duration",
    aggregation=ExplicitBucketHistogramAggregation([0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]),
    attribute_keys={"shop.payment.method"},
)
```

`attribute_keys` keeps only the listed attributes. So a view is also the tool to remove a harmful attribute of a library that you cannot change. There are also **exponential histograms**, which choose their limits by themselves. Use them if your backend supports them.

### From the number to an example

An **exemplar** is a sample value in a metric together with the trace id of the request that produced it. In a chart you see a dot, click on it and arrive at a real slow trace. The SDK can add exemplars when a value is recorded inside a sampled span.

### Exercise

You want to know: (a) how many e-mails were sent, (b) how many are waiting in a list in memory, (c) how long sending takes. Choose instruments, names, units and useful attributes.

### Solution

(a) A counter `shop.mail.sent`, unit `{mail}`, with the attributes `shop.mail.type` and `error.type` for failures. (b) An observable gauge or up-down counter `shop.mail.waiting`, unit `{mail}`, that reads the length of the list. (c) A histogram `shop.mail.duration`, unit `s`, with limits for seconds. The address of the receiver is never an attribute: it has too many values, and it is private.

### Key points

- Counters add, up-down counters rise and fall, histograms show distributions, gauges show a value now.
- Every combination of attribute values is a time series; ids belong on spans.
- Cumulative survives lost reports, delta must match the backend.
- Views change buckets and remove attributes without changing the recording code.

### Questions

Question: Why is a customer id fine as a span attribute but a problem as a metric attribute?
Answer: A metric keeps one time series for each combination of attribute values, so many customers create many series, which cost memory and money. A span is a single record anyway, and one more value on it adds little.

Question: What is the difference between cumulative and delta temporality?
Answer: Cumulative reports the total since the start, so a lost report does no lasting harm, and this is what Prometheus expects. Delta reports only the change since the last report, which needs no memory in the backend but loses data with a lost report. The two sides must agree.

Question: Your 95th percentile is always exactly the same strange value. What could be wrong?
Answer: Probably the bucket limits do not fit the unit. If durations in seconds go into limits made for milliseconds, almost all values land in the first bucket, and the estimate depends only on its edges. I set limits around the durations I expect or use an exponential histogram.

Question: When do you use an observable instrument?
Answer: When the value already exists and only has to be read, such as memory use or the size of a connection pool. The SDK calls my function once per export. For events, such as an order, I use a normal counter at the place where it happens.

## Logs that belong to a trace
Your company has written logs for years, with good libraries. OpenTelemetry does not ask you to throw them away. Its aim for logs is different: take the lines that you already write, give them the same names and ids as traces, and send them the same way.

### The bridge

For traces and metrics you call the OpenTelemetry API. For logs you normally keep your logging library, such as `logging` in Python or Logback in Java. A small piece called a **bridge** or appender takes each log entry and turns it into an OpenTelemetry **log record**.

A log record has:

| Field | Content |
|---|---|
| Timestamp | when it happened |
| Severity number and text | 1 to 24, for example 9 for INFO and 17 for ERROR |
| Body | the message |
| Attributes | named values |
| Trace id and span id | the current span, filled in automatically |
| Resource | which service and which machine |

The numbers for severity exist because languages use different words. `WARN` and `WARNING` both become 13, so a search for "13 and higher" works for all of them.

### Correlation: the real gain

If a log line is written while a span is active, the bridge adds the ids of the trace and the span. From a slow trace you can open exactly its log lines, and from an error line you can open its trace. This connection is called **correlation**.

You can have it without sending logs through OpenTelemetry at all. It is enough that the trace id stands in your normal log lines:

```python
import json
import logging

from opentelemetry import trace


class JsonWithTrace(logging.Formatter):
    def format(self, record):
        event = {"level": record.levelname, "message": record.getMessage()}
        context = trace.get_current_span().get_span_context()
        if context.is_valid:
            event["trace_id"] = trace.format_trace_id(context.trace_id)
            event["span_id"] = trace.format_span_id(context.span_id)
        return json.dumps(event)
```

`format_trace_id` is important. In Python, the id is a large number. The backend shows it as 32 hexadecimal digits, and only this form can be found by a search. Many teams have lost hours because the log had the decimal number.

### Two ways to transport logs

**Way 1: file or standard output.** The program writes lines as before. The Collector on the same machine reads them with its `filelog` receiver, parses them and sends them on.

- Works with every program, also old and foreign ones.
- `kubectl logs` keeps working.
- The text must be parsed.

**Way 2: directly by OTLP.** The bridge sends records from the program.

- No parsing, all types are kept.
- If the program crashes, the last records in its memory can be lost.
- You see nothing on the console, unless you also write there.

For containers, many teams choose way 1 with JSON lines, because it survives crashes and is easy to debug. Way 2 is right where no files are possible or wanted.

### Logs or span events?

If something happens inside a request and matters only there, an attribute on the span is often enough. If it must be kept even when the trace is not sampled, write a log. Remember that most systems keep only a part of their traces, but all error logs. The project is moving toward one common way for named events, based on log records, so for new code a log with a clear event name is a safe choice.

### Exercise

You search for the trace id `0af7651916cd43dd8448eb211c80319c` in your logs and find nothing. The log contains `trace_id: 14567824389276382711`. Name two problems.

### Solution

First, the id is written as a decimal number, but you search for the hexadecimal form. Use the format function of the library. Second, a trace id has 128 bits, so its decimal form would normally have about 38 digits. This number is too short and has only 64 bits, so a different tool or an old format cut the id. Both sides must use the full 32 hexadecimal digits.

### Key points

- Keep your logging library; a bridge turns its entries into log records.
- The trace id in each line is the most valuable part.
- Write the id as 32 hexadecimal digits.
- Reading files survives crashes, sending by OTLP avoids parsing.

### Questions

Question: Do you have to replace your logging library to use OpenTelemetry logs?
Answer: No. OpenTelemetry offers bridges or appenders for common libraries, which convert each entry into a log record and add the ids of the current span. The code that writes logs stays the same.

Question: How do you jump from a slow trace to its log lines?
Answer: Every log line must hold the trace id of the active span in the same hexadecimal form as in the trace backend. Then one search by id returns the lines, and many backends offer it as a button. The bridge or a formatter adds the id.

Question: Would you send logs directly by OTLP or read them from files?
Answer: For containers I usually write JSON to standard output and let the Collector read the files on the node. It works for every program and does not lose the last lines at a crash. Direct sending keeps types without parsing and fits where no files exist.

## Resources and semantic conventions
Two teams measure the same thing. One calls it `status`, the other `http_code`. A common dashboard is impossible, and nobody can say which services are affected by an outage in one zone. Names are the cheapest part of telemetry and the hardest to change later. OpenTelemetry gives you a dictionary for them.

### Resource: who is speaking

A **resource** is a set of attributes that describes the source of the data. It is attached once and applies to all spans, metrics and logs from this program.

| Attribute | Example |
|---|---|
| `service.name` | `checkout` |
| `service.namespace` | `shop` |
| `service.version` | `2.14.0` |
| `service.instance.id` | a unique value for this running copy |
| `deployment.environment.name` | `prod` |
| `host.name`, `container.id` | the machine and the container |
| `k8s.pod.name`, `k8s.namespace.name` | the place in Kubernetes |
| `cloud.region` | the region of the provider |

You set the first ones yourself:

```bash
export OTEL_SERVICE_NAME=checkout
export OTEL_RESOURCE_ATTRIBUTES="service.version=2.14.0,\
deployment.environment.name=prod,service.namespace=shop"
```

Host, container and cloud can be found automatically by **resource detectors** in the SDK, or be added by the Collector. The version is the attribute that people forget and miss most. With it you can answer the first question of every incident: did this begin with the new release?

### Semantic conventions: what happened

For operations, the **semantic conventions** define names and allowed values. Some important ones:

| Area | Names |
|---|---|
| HTTP | `http.request.method`, `http.response.status_code`, `http.route`, `url.path` |
| Server address | `server.address`, `server.port` |
| Databases | `db.system.name`, `db.operation.name`, `db.query.text` |
| Messages | `messaging.system`, `messaging.destination.name` |
| Errors | `error.type`, `exception.message`, `exception.stacktrace` |

Look at `http.route` and `url.path`. The route is the pattern, `/users/{id}`, and the path is the real one, `/users/8841`. For metrics you use the route, because it has few values.

Standard metrics have fixed names too. `http.server.request.duration` is a histogram in seconds. With its attributes for route, method and status, this single metric gives you the rate, the share of errors and the duration for every web service in every language.

### Stable and still changing

Each part of the conventions has a level of stability. HTTP names are stable. Others are still in development and may change. The change of the HTTP names once broke many dashboards: the older `http.method` became `http.request.method`, and `http.status_code` became `http.response.status_code`. During such a change, instrumentation can write both sets for some time, controlled by the variable `OTEL_SEMCONV_STABILITY_OPT_IN`. So after each update of instrumentation packages, check your dashboards and alerts, and read the change notes first.

### Your own names

For business values there is no standard. Make a short written list.

- Begin with your own prefix, such as `shop.`, so that nothing collides with future standards.
- Use lower case, dots between levels, and underscores inside a word group: `shop.order.item_count`.
- Write singular names, and put the unit in the definition and not in the name.
- State for each attribute whether it may be used on metrics.

```yaml
# telemetry-names.yaml, reviewed like code
- name: shop.payment.method
  values: [card, invoice, voucher]
  metrics: true
- name: shop.order.id
  example: "4711"
  metrics: false
```

Keep the names as constants in a small shared package. Then a typing mistake is an error in the build and not an empty chart.

### Exercise

Correct these attributes for an HTTP server span: `method=GET`, `path=/users/8841`, `code=200`, `env=production`, `ver=2.1`. Say which ones belong to the resource.

### Solution

`http.request.method=GET`, `url.path=/users/8841`, `http.route=/users/{id}` as the pattern, and `http.response.status_code=200` belong on the span. `deployment.environment.name=production` and `service.version=2.1` belong to the resource, because they are the same for everything that this program sends.

### Key points

- The resource describes the source once: service, version, environment, place.
- Semantic conventions give shared names, so one dashboard fits all services.
- Use `http.route` for metrics, not the real path.
- Your own names get a prefix, a written list and constants in code.

### Questions

Question: What is the difference between a resource attribute and a span attribute?
Answer: A resource attribute describes the source, such as service name, version and host, and is the same for all data of the program. A span attribute describes one operation, such as the status code of a request. Repeating the resource on each span would only waste space.

Question: Why should you use semantic conventions instead of your own names?
Answer: Data from all languages and libraries then has the same names. Dashboards, alerts and backend features such as service maps work without translation, and new people find what they expect. Your own names are only for things that the standard does not cover.

Question: After an update of the instrumentation, an HTTP dashboard is empty. What is a likely reason?
Answer: The names may have changed, for example from http.status_code to http.response.status_code. I look at a fresh span to see the current names and adapt the queries. For a smooth change, the instrumentation can write old and new names together for a while.

Question: Why use http.route and not url.path on a metric?
Answer: The path contains ids and has unlimited values, so each one would create a time series. The route is the pattern and has as many values as the program has endpoints. That keeps the metric small and also groups the data in a useful way.
