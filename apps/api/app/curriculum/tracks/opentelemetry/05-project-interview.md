---
title: Project and interview preparation
level: advanced
---

## Project: trace two services from end to end
You build a small system: `web` receives a request, calls `price`, and both send traces through a Collector to Jaeger. Then you break it in three ways and find each fault. You need Docker and Python with the packages from the second lesson, plus `requests`.

### Step 1: the backend and the Collector

```yaml
# compose.yaml
services:
  jaeger:
    image: jaegertracing/jaeger:2.10.0
    ports: ["127.0.0.1:16686:16686"]
  collector:
    image: otel/opentelemetry-collector-contrib:0.140.0
    volumes:
      - ./collector.yaml:/etc/otelcol-contrib/config.yaml:ro
    ports: ["127.0.0.1:4318:4318"]
    depends_on: [jaeger]
```

```yaml
# collector.yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
processors:
  memory_limiter: { check_interval: 1s, limit_mib: 300 }
  filter/health:
    error_mode: ignore
    traces:
      span:
        - attributes["url.path"] == "/health"
        - attributes["http.target"] == "/health"
  batch: { timeout: 1s }
exporters:
  otlp:
    endpoint: jaeger:4317
    tls: { insecure: true }
  debug: { verbosity: basic }
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, filter/health, batch]
      exporters: [otlp, debug]
```

Only the Collector is reachable for your programs. Jaeger's own ports stay inside. The filter has two conditions, because older instrumentation still writes `http.target` instead of `url.path`. Test which of them your version sends.

### Step 2: two services

```python
# price.py
import time

from flask import Flask
from opentelemetry import trace

app = Flask(__name__)
tracer = trace.get_tracer("shop.price")


@app.get("/price/<product>")
def price(product):
    with tracer.start_as_current_span("calculate discount") as span:
        time.sleep(0.03)
        span.set_attribute("shop.discount.percent", 10)
    return {"product": product, "price": 90}


app.run(port=5001)
```

```python
# web.py
import requests
from flask import Flask
from opentelemetry import trace

app = Flask(__name__)


@app.get("/cart")
def cart():
    products = ["tea", "cup", "pot"]
    trace.get_current_span().set_attribute("shop.cart.items", len(products))
    prices = [
        requests.get(f"http://localhost:5001/price/{name}", timeout=2).json()["price"]
        for name in products
    ]
    return {"total": sum(prices)}


@app.get("/health")
def health():
    return "ok"


app.run(port=5000)
```

### Step 3: start and look

```bash
docker compose up -d
opentelemetry-bootstrap -a install
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_METRICS_EXPORTER=none OTEL_LOGS_EXPORTER=none
OTEL_SERVICE_NAME=price opentelemetry-instrument python price.py &
OTEL_SERVICE_NAME=web opentelemetry-instrument python web.py &
curl localhost:5000/cart
curl localhost:5000/health
```

In Jaeger, open the newest trace of `web`. You should see this shape:

```text
web    GET /cart
web      GET                          client
price      GET /price/<product>       server
price        calculate discount       your own span
web      GET                          client
price      GET /price/<product>
price        calculate discount
web      GET                          client
price      GET /price/<product>
price        calculate discount
```

Ten spans from two programs are in one tree. The three calls stand like a staircase, so you see the N+1 problem of this design at once. The health check has no trace, because the Collector dropped it.

### Step 4: improve and compare

Give `price` a second address that takes several products in one request, and call it once. Look at the new trace. The duration should fall from about 100 ms to about 40 ms. This before-and-after picture is good material for an interview.

### Step 5: break it

1. Stop the Collector and call `/cart`. The shop still answers. The programs print export errors. After a restart of the Collector, new traces arrive, and most old ones are lost, because the SDK tries for a short time only.
2. Change the protocol to `grpc` and keep port 4318. Read the error message well, so that you recognize it later.
3. Start `price.py` with plain `python`. Its spans are gone, and the trace shows only the client side. This is the picture of a service without instrumentation.

### Exercise

Add a rule to the Collector so that only traces with an error or a duration above 80 ms are stored. Then make `price` answer with status 500 for the product `cup`, and predict what you see.

### Solution

```yaml
processors:
  tail_sampling:
    decision_wait: 5s
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 80 } }
```

Put it after the filter and before `batch`. A cart request with `cup` is now kept because of the error, about five seconds after it ended. After your improvement in step 4, normal requests are faster than 80 ms and have no trace at all. One Collector instance is enough here, so no routing by trace id is needed.

### Key points

- The services know only the Collector, and the Collector knows the backend.
- One request through two programs gives one tree, because the HTTP client passes the context on.
- The application keeps working when the telemetry path is broken.
- Compare traces before and after a change to prove an improvement.

### Questions

Question: How would you show in a trace that a design with one call per product is slow?
Answer: The trace has one client span per product, one after the other, and each contains a server span and network time. Together they explain almost the whole duration. After a change to one call for all products, the staircase is gone, and I can compare both durations.

Question: One service in the middle has no instrumentation. What does the trace look like?
Answer: The caller's client span is there, but no server span below it. If that service calls others and does not pass the header on, those start new traces. If it forwards the header unchanged, their spans attach directly to the first caller.

Question: Why does the shop go on working when the Collector is stopped?
Answer: The SDK sends in the background from a queue in memory. If sending fails, it retries for a short time and then drops data and logs an error. No request waits for the export, apart from the small cost of the spans.

## Quick review and tricky questions
Questions about OpenTelemetry test three things: do you know what each part does, do you understand how context travels, and can you think about cost? Use this lesson as the last repetition on the evening before.

### One sentence for each term

| Term | Say this |
|---|---|
| API and SDK | libraries call the API; the application sets up the SDK that does the work |
| OTLP | the protocol for all signals, gRPC on 4317, HTTP on 4318 |
| Span | one timed operation with name, parent, attributes and status |
| Context propagation | passing trace id and span id to the next service |
| Resource | attributes of the source, such as service and version |
| Collector | receives, processes and forwards telemetry |
| Semantic conventions | agreed names for attributes and metrics |
| Exemplar | an example trace id attached to a metric value |
| Baggage | your own values that travel with the context |

### Tricky cases

**"Is OpenTelemetry a replacement for Prometheus or Jaeger?"** No. It produces and transports data, and these two store and query it. They work together. Prometheus can receive OTLP directly, or the Collector can offer the metrics in Prometheus format.

**"Is the trace id created by the backend?"** No, by the first service, as a random number. No central place is asked. This is why any service can start a trace at once.

**"The child span is longer than its parent. A bug?"** Not necessarily. If the parent starts work in the background and does not wait, the child may end later. If the machines differ, it can be the clocks.

**"All spans show `OK`, but customers see errors."** The errors are caught and turned into friendly pages with status 200. Then no tool can see them. Set the status on the span, and count the business failure in a metric.

**"Should I trace every function?"** No. Every span costs, and a trace with 5,000 spans explains less than one with 30. For the time inside a single process, use a profiler.

**"What is the difference between `Unset` and `Ok`?"** `Unset` says that nobody reported a problem. `Ok` says that somebody decided it was a success, and later settings do not overwrite it.

**"Can head and tail sampling be combined?"** Yes, but tail sampling sees only what head sampling kept. With 10 percent at the head, 90 percent of the errors are gone before the Collector can decide.

### Compare without preference

You may be asked: "OpenTelemetry or the agent of a vendor?" For the vendor's agent: one package, quick start, features that fit their product, one contact for support. For OpenTelemetry: the data and the code belong to you, all languages use the same names, you can send to several places. Against it: you put together more parts yourself, and not every area is equally finished in each language. Then decide for the case at hand. For three services and no time, the agent is reasonable. For sixty services and a contract that ends next year, the standard pays off.

### What it takes to introduce it

Interviewers like a plan with a beginning. (1) Choose one user journey, such as the checkout, and not the whole company. (2) Run a Collector and a backend. (3) Add automatic instrumentation to the services on this path, with name, version and environment. (4) Repair broken context. (5) Add five business attributes. (6) Put the trace id into the logs. (7) Use it in the next incident, and show the result to other teams. After that, talk about sampling and cost.

### Exercise

Answer in at most four sentences: "What happens, from start to end, when a user calls `/cart` on an instrumented service that calls a second one?"

### Solution

The first service finds no `traceparent` header, so the SDK creates a new trace id, asks the sampler and starts a server span. Before the call to the second service, the client library starts a client span and writes trace id, span id and sampled flag into the header. The second service reads the header and starts its server span as a child with the same trace id. Both programs put finished spans into a queue and send them in batches through the Collector to the backend, which joins them by the trace id.

### Key points

- OpenTelemetry makes and moves data, other tools store and show it.
- Trace ids are random numbers made by the first service.
- Caught errors are invisible until you set the status.
- Begin an introduction with one user journey, not with all services.

### Questions

Question: Can you use OpenTelemetry with Prometheus?
Answer: Yes. Programs record metrics with the OpenTelemetry SDK, and Prometheus gets them either by its OTLP endpoint or by reading an exporter page of the Collector. In the other direction, the Collector can read existing Prometheus pages. Attention is needed for names, units and temporality, because Prometheus wants cumulative values.

Question: How can a child span end after its parent?
Answer: The parent may have started asynchronous work and returned without waiting, which is normal, for example for sending a mail. If both run on different machines, a clock difference can cause the same picture. I check whether the work is meant to be asynchronous.

Question: How would you introduce tracing in a company with 60 services?
Answer: I begin with one important user journey, set up a Collector and a backend, and use automatic instrumentation in the services on that path. When the traces are complete and have proved useful in a real problem, I offer a shared configuration package to the other teams. Rules for names and sampling come early, because changing them later is expensive.

Question: Why is a profiler sometimes better than more spans?
Answer: A span costs time and storage and must be written by hand, so it suits steps of a request. If one process uses much processor time in many small functions, a profiler samples the call stacks and shows the expensive functions without changes to the code.

## Longer scenarios with full answers
In these questions there is no single correct sentence. The interviewer watches in which order you search, what you measure, and whether you think of cost and people. Answer each one for yourself first.

### Scenario 1: the unexplained second

*"A trace of the search page shows 1.4 s. All child spans together explain 400 ms. What do you do?"*

A full second is self time of the parent span. First look at **where** the gap lies. At the beginning, before the first child, it suggests waiting for a free worker, a lock or a connection from a pool. In the middle, it is probably a calculation or a call without instrumentation, for example a client library that you wrote yourself. At the end, it is often the building of the answer, such as turning a large object into JSON.

Then compare. Do fast traces have the same gap? Does it grow with the size of the result? Is the processor busy on this machine at this time? Add two or three spans or events around the suspected step, or run a profiler on one instance. When the cause is found, keep the one span that explains it, and remove the others.

### Scenario 2: the bill doubled

*"Our telemetry costs doubled in a month, although traffic is the same."*

Find out which signal grew: spans, metric series or log volume. Then find out which service. The Collector can count items by `service.name`, and most backends show the volume. Typical findings:

- A release set the sampler to `always_on`, or removed the variable.
- A new metric has a user id or a full path as an attribute. Look for series with `otel.metric.overflow`.
- Debug logs are on.
- An update of the instrumentation adds a span for every Redis command.

Stop the growth at the Collector today, with a filter or lower sampling for this one service. Then correct the source. For the future: a budget for each team, a weekly list of the largest sources, and a check of names in code review. Do not cut everything by half, because then you also lose the data that you need.

### Scenario 3: half of the traces are broken

*"Since last week many traces begin in the middle, without the web service."*

Something changed at the border between two parts. Ask what was released last week. Look at one broken trace and find the first service in it. Then print the headers that arrive there. Suppose a new proxy was put in front and lets only known headers through: `traceparent` is gone. Allow it. Or suppose the web service was moved to another monitoring library that sends `b3` headers: set the propagators of the receiving services to read both formats.

If the header arrives with the flag `00`, propagation works, but the first service did not record its part. Then compare the samplers. Measure the repair with a number: the share of traces whose root is the web service.

### Scenario 4: telemetry harms the shop

*"After we switched on tracing, the 99th percentile rose by 30 percent."*

First switch back for a part of the instances, so that customers are not affected, and compare both groups. Look at how many spans a request makes. If there are hundreds, find the instrumentation that produces them and turn it off. Check whether somebody used the simple processor, which waits for the network at every span. Check whether large values are stored as attributes, such as whole request bodies. Check memory and garbage collection. With the batch processor and 10 to 50 spans per request, the effect should be small. If one very hot service is still too slow, use a lower sampling rate there.

### Scenario 5: design it

*"Forty services in Kubernetes, three languages, 4,000 requests per second. Design the tracing."*

Say your assumptions: 15 spans per request are 60,000 spans per second. Then the layers:

1. **Services:** automatic instrumentation, the operator for Java, a small shared package for the other languages. Name, version and environment come from the deployment template.
2. **Agents:** a DaemonSet receives data, adds pod and namespace and forwards at once.
3. **Metrics:** request rate, errors and duration come from the SDK for every request, so they do not depend on sampling.
4. **Sampling:** a layer that routes by trace id, then a group with tail sampling: all errors, everything above two seconds, one percent of the rest.
5. **Storage:** 14 days for traces, longer for metrics.
6. **Operation:** alerts on queue size and dropped data, the configuration in Git with `validate`, a test environment for new versions.
7. **Rules:** a list of attribute names, a list of fields that must never leave a service.

Calculate the memory for step 4: 60,000 spans per second x 10 seconds x roughly 2 KB are about 1.2 GB, so plan several instances with reserve. Say at the end what you would leave out in the first month: tail sampling. Start with a simple head rate until the volume makes the extra layer necessary.

### Exercise

*"A customer gives you the order number of a failed order from yesterday. You have traces with 5 percent sampling and logs."* Describe your search.

### Solution

Search the logs for the order number, because logs are complete. One of the lines holds the trace id. Search all logs for this id to see the story across services. Then try the id in the trace backend. With 5 percent sampling, there is probably no trace, and that is no sign of an error. If the logs do not explain the failure, look for a stored trace of the same route with the same error type from the same time, since the cause is usually the same. As a lasting improvement, propose to keep all failed requests with tail sampling.

### Key points

- The place of a gap in a trace is the first clue to its cause.
- Reduce cost at the largest source, not everywhere equally.
- Broken traces point to the border where headers get lost or samplers differ.
- A design contains a calculation and says what to leave out at first.

### Questions

Question: A trace has a gap of one second before the first child span. What are likely causes?
Answer: The request was waiting: for a free worker or thread, a lock, or a connection from a pool. A calculation without a span is also possible. I compare with fast traces, look at pool and worker metrics at that time, and add an event before and after the suspected step.

Question: Telemetry costs doubled. How do you proceed?
Answer: I find the signal and the service that grew, with counts per service in the Collector or the backend. Then I look for changes in sampling, new attributes with many values, debug logs or a new instrumentation. I limit that one source in the Collector at once and repair it in the code.

Question: How do you calculate the memory for tail sampling?
Answer: Spans per second times the waiting time times the average size of a span. With 60,000 spans per second, ten seconds and about 2 KB, that is 1.2 GB plus reserve for peaks and overhead. I divide it over several instances with routing by trace id and measure it in a test.

Question: What would you leave out in the first month of a tracing project?
Answer: Tail sampling, a second Collector layer and manual spans in every service. Complete traces for one important journey with automatic instrumentation and a simple sampling rate bring most of the value. The rest follows when volume or open questions demand it.
