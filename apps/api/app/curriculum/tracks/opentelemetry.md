---
title: OpenTelemetry
group: devops
summary: Produce traces, metrics and logs in one open format and send them to any tool.
aliases: OTel, OpenTelemetry Collector, OTLP, distributed tracing
---

# Basic

## One standard for three signals
A trace follows one request through your services. A metric is a number over time. A log is a record of one event. Before OpenTelemetry, each monitoring product had its own library for these, so changing the product meant changing your code. OpenTelemetry gives you one set of APIs, libraries and a protocol called OTLP. Your code creates the data once, and settings decide where it goes. It does not store data or draw charts. You still need a backend for that. For many frameworks you can start with automatic instrumentation, which records web requests and database calls without code changes. Add your own business steps later.

```bash
export OTEL_SERVICE_NAME=checkout
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
```

Question: What does OpenTelemetry do for you, and what does it leave to another product?
Answer: It gives a common way to create and send traces, metrics and logs, so you can change the backend without new code. It does not store or display them, so you need a separate backend.

## Spans form a trace
A span is one timed piece of work, such as an HTTP request or a database query. It has a name, a start, an end, attributes and a status. Spans have parents, so together they form a tree: the trace of one request. Reading the tree shows where the time went, for example 40 ms in your code and 900 ms in one slow query. Name spans after the kind of work, such as `load cart`, and put details such as the cart size in attributes. If the name contains an id, every span has a different name and you cannot group them. Record errors on the span, or a failed request looks normal.

```python
from opentelemetry import trace

tracer = trace.get_tracer("checkout")


def load_cart(cart_id):
    with tracer.start_as_current_span("load cart") as span:
        span.set_attribute("cart.id", cart_id)
        items = read_items(cart_id)
        span.set_attribute("cart.items", len(items))
        return items
```

Question: Why should a span be named "load cart" and not "load cart 8841"?
Answer: Tools group spans by name to show rates and slow cases for one kind of work. With an id in the name, each span is its own group, so the id belongs in an attribute.

# Intermediate

## Context keeps the trace together
Each service only sees its own part of a request. To join the parts, the caller sends the trace id and its span id along with the request, normally in the `traceparent` HTTP header, which is a W3C standard. The next service reads it and makes its own span a child. This is called context propagation. Libraries for common HTTP clients do it for you. It breaks where no library helps: a hand-written client, a proxy that removes headers, a message queue, or a new thread that does not receive the current context. The sign is a trace that ends early and a second trace that starts from nothing at the next service.

```python
from opentelemetry import trace
from opentelemetry.propagate import inject, extract


def send(queue, body):
    headers = {}
    inject(headers)
    queue.publish(body, headers=headers)


def handle(message):
    context = extract(message.headers)
    tracer = trace.get_tracer("worker")
    with tracer.start_as_current_span("handle order", context=context):
        process(message.body)
```

Question: A trace stops at service A, and service B shows separate traces of its own. What do you check?
Answer: Whether the trace context travels between them. Look for the traceparent header in the request at B: a client may not add it, a proxy may remove it, or B may not read it.

## The Collector between your code and the backend
The Collector is a separate program that receives telemetry, changes it and sends it on. A pipeline has receivers, processors and exporters. Your services then only need to know the Collector. It holds the backend's credentials, sends data in batches, tries again after errors, removes private fields and can send the same data to two backends during a move. You can run one next to each application or on each node, and also a central group for heavier work. Set a memory limit, because when the backend is down the Collector must store data somewhere. When its queue is full it drops data, so watch the Collector's own metrics.

```yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
processors:
  memory_limiter:
    check_interval: 1s
    limit_mib: 400
  batch: {}
exporters:
  otlphttp:
    endpoint: https://telemetry.example.com
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp]
```

Question: Why put a Collector between your services and the monitoring backend instead of sending directly?
Answer: It keeps credentials, batching, retries, filtering and routing in one place, outside the application code. You can change the backend or remove a private field without redeploying every service.

# Advanced

## Head sampling and tail sampling
Keeping every trace of a busy system costs a lot, and most traces are normal. Head sampling decides at the start of a request, for example to keep 5 percent. It is cheap, and the decision travels with the context, so traces are complete. But it decides before it knows whether the request will fail, so it loses most of the rare errors. Tail sampling waits for the whole trace and then keeps the slow and failed ones. It needs a Collector that holds spans in memory for some seconds, and all spans of a trace must reach the same instance. So you need a first layer that routes by trace id. Count request and error rates with metrics, not from sampled traces.

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - name: errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: slow
        type: latency
        latency: { threshold_ms: 1000 }
      - name: some-normal
        type: probabilistic
        probabilistic: { sampling_percentage: 2 }
```

Question: Why does tail sampling need all spans of a trace to arrive at the same Collector instance?
Answer: The decision depends on the whole trace, for example whether any span failed or how long it took. If the spans are split over instances, each sees only a part and can decide wrongly, so traces are routed by trace id first.

## Attributes, conventions and cost
Semantic conventions are agreed names, such as `http.request.method` and `service.name`. When all teams use them, one dashboard works for every service and a query can cross languages. Treat attributes on metrics and on spans differently. Every new combination of metric attributes makes a new time series, so a user id on a metric is expensive. On a span it is only one more value, so detail belongs there. An exemplar joins the two: a metric keeps the trace id of an example request, and you can go from a peak on a chart to a real trace. Baggage passes your own values to other services, but they travel in headers, so never put secrets or private data there.

```python
from opentelemetry import metrics

meter = metrics.get_meter("checkout")
orders = meter.create_counter("shop.orders", unit="{order}")


def order_placed(payment_method):
    orders.add(1, {"payment.method": payment_method})
```

Question: Why is a customer id acceptable as a span attribute but a problem as a metric attribute?
Answer: A metric makes one time series for each combination of attributes, so many customers mean many series and high cost. A span is a single event anyway, so an extra value on it adds little.
