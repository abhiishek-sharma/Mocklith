---
title: The basics
level: basic
---

## One standard for three signals
A trace follows one request through your services. A metric is a number over time. A log is a record of one event. Before OpenTelemetry, each monitoring product had its own library for these, so changing the product meant changing your code. OpenTelemetry gives you one set of APIs, libraries and a protocol called OTLP. Your code creates the data once, and settings decide where it goes. It does not store data or draw charts. You still need a backend for that. For many frameworks you can start with automatic instrumentation, which records web requests and database calls without code changes. Add your own business steps later.

```bash
export OTEL_SERVICE_NAME=checkout
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
```

### Key points

- It gives a common way to create and send traces, metrics and logs, so you can change the backend without new code.

### Questions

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

### Key points

- Tools group spans by name to show rates and slow cases for one kind of work.

### Questions

Question: Why should a span be named "load cart" and not "load cart 8841"?
Answer: Tools group spans by name to show rates and slow cases for one kind of work. With an id in the name, each span is its own group, so the id belongs in an attribute.
