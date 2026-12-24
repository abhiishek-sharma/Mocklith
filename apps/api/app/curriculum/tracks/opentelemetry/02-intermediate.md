---
title: Going further
level: intermediate
---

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

### Key points

- Whether the trace context travels between them.

### Questions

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

### Key points

- It keeps credentials, batching, retries, filtering and routing in one place, outside the application code.

### Questions

Question: Why put a Collector between your services and the monitoring backend instead of sending directly?
Answer: It keeps credentials, batching, retries, filtering and routing in one place, outside the application code. You can change the backend or remove a private field without redeploying every service.
