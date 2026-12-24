---
title: The Collector
level: intermediate
---

## The Collector: receivers, processors and exporters
Forty services send data straight to a paid backend. Now you change the backend, or the key expires, or a law says that e-mail addresses must be removed. You would have to touch forty services. The **Collector** is a separate program that stands in between. The services know only the Collector, and everything else is its business.

### A complete configuration

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:
    check_interval: 1s
    limit_mib: 800
    spike_limit_mib: 200
  batch:
    send_batch_size: 8192
    timeout: 5s

exporters:
  otlphttp:
    endpoint: https://telemetry.example.com
    headers:
      api-key: ${env:BACKEND_KEY}
  debug:
    verbosity: basic

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp]
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp, debug]
```

- A **receiver** takes data in. `otlp` listens on both ports. Others fetch data, for example `prometheus` reads metric pages, `filelog` reads log files, and `hostmetrics` measures the machine.
- A **processor** changes, groups or drops data on the way.
- An **exporter** sends data out.
- A **pipeline** joins them for one signal. A part that is defined above but not listed in any pipeline does nothing. This is a very common mistake.

Two exporters in one pipeline both get all data. That is how you move from one backend to another: send to both for two weeks, compare, and remove the old one.

The address `0.0.0.0` means "listen on all network interfaces". By default, newer versions listen only on `localhost`. Inside a container this means that nobody from outside can connect, so you must write the address.

### The order of processors

Processors run in the order in which the pipeline lists them, not in the order of their definition.

1. `memory_limiter` comes first. When memory gets short, it refuses new data, and the senders can wait and repeat.
2. Then everything that drops data, such as filters and sampling, so that later steps have less work.
3. Then changes to attributes.
4. `batch` comes last. It collects items and sends them in larger packages, which saves connections and compresses better.

### Connectors

A **connector** is the end of one pipeline and the beginning of another. The best known is `spanmetrics`. It counts spans and measures their durations, and hands the result to a metrics pipeline:

```yaml
connectors:
  spanmetrics:
    histogram:
      explicit:
        buckets: [50ms, 100ms, 250ms, 500ms, 1s, 5s]
    dimensions:
      - name: http.route

service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [spanmetrics, otlphttp]
    metrics/from-spans:
      receivers: [spanmetrics]
      exporters: [otlphttp]
```

So you get rates and durations for services that send only traces. The name `metrics/from-spans` shows a general rule: after a slash you can add any label, so that a type can be used more than once.

### Which build?

The Collector comes in several **distributions**. The core one has only a few parts. The `contrib` one has almost everything, which is comfortable for trying things out. For production you can put together your own with the **Collector Builder**, a tool that takes a list of parts and compiles a program from it. Less code means fewer security updates. If you see `unknown type: "filelog"` at the start, this part is missing in your distribution.

### Check and run

```bash
docker run --rm -v "$PWD/config.yaml:/etc/otelcol-contrib/config.yaml:ro" \
  otel/opentelemetry-collector-contrib:0.140.0 \
  validate --config=/etc/otelcol-contrib/config.yaml
```

`validate` finds unknown parts and wrong indentation before you deploy. Add it to the pipeline of the repository that holds the configuration.

### Exercise

This Collector starts without an error, but private data still reaches the backend. Why?

```yaml
processors:
  attributes/private:
    actions:
      - key: user.email
        action: delete
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp]
```

### Solution

The processor is defined, but the pipeline does not use it. Write `processors: [memory_limiter, attributes/private, batch]`. The logs pipeline needs it as well if e-mail addresses can appear there. The start gives no error, because an unused definition is allowed.

### Key points

- Receivers take data in, processors change it, exporters send it, and pipelines connect them.
- Only parts that are named in a pipeline work.
- Order: memory limiter first, batch last.
- Connectors join pipelines, for example to make metrics from spans.

### Questions

Question: Why put a Collector between your services and the backend?
Answer: Credentials, batching, retries, filtering and routing live in one place and not in every service. You can change the backend, remove a private field or send to two backends without a release of the services. It also takes work away from the application quickly.

Question: You defined a processor in the Collector, but it has no effect. Why?
Answer: A definition alone does nothing. The processor must also be listed in the service section, in every pipeline where it should work. I also check its position, because processors run in the order of that list.

Question: Why is the memory limiter the first processor?
Answer: It must be able to refuse data before other parts spend memory on it. When the limit is near, it returns an error to the receiver, which tells the sender to wait and try again. Placed later, it would protect too late.

Question: How do you change the backend without a gap?
Answer: I add the new backend as a second exporter in the same pipelines, so both receive all data. When dashboards and alerts work in the new one, I remove the old exporter. The services are not touched.

## Running the Collector: agent, gateway and Kubernetes
The configuration is one half. The other is the question where the Collector runs and how many there are. The answer decides what happens when a machine dies or the backend is away.

### Two positions

As an **agent**, a Collector runs next to the applications: one on each machine, or one in each pod as a second container, called a sidecar. As a **gateway**, a group of Collectors stands in the middle, behind a load balancer, and receives data from all.

| Point | Agent | Gateway |
|---|---|---|
| Distance | same machine, very fast | network |
| Knows | host, pod, local files | nothing about the origin |
| Good for | reading logs, machine metrics, adding host data | keys, tail sampling, routing, limits |
| Number | as many as machines | a few, scaled by load |

Large systems use both: application to agent to gateway to backend. The agent takes data quickly and adds what only it can know. The gateway holds the secret key and does the heavy work. For a small system, one layer is enough. Begin with it, and add the second when you have a reason.

### In Kubernetes

- The agent is a **DaemonSet**, which runs one copy on every node.
- The gateway is a **Deployment** with a service in front of it.
- Some data must be read exactly once for the whole cluster, for example the events of Kubernetes. Use a separate Deployment with one copy for this. If every agent read them, you would get each event many times.

An application sends to the agent on its own node. Its address comes from the pod's own information:

```yaml
env:
  - name: NODE_IP
    valueFrom:
      fieldRef:
        fieldPath: status.hostIP
  - name: OTEL_EXPORTER_OTLP_ENDPOINT
    value: http://$(NODE_IP):4318
```

The agent adds the names of the pod, the namespace and the deployment with the processor `k8sattributes`. It looks up the sender by its network address. For this it needs the right to read pods in the cluster, given by a service account and a role. If the attributes are missing, check this right first, and check whether another proxy hides the real address.

### The operator

The **OpenTelemetry Operator** is an extension for Kubernetes. It manages Collectors that you describe as objects, and it can put automatic instrumentation into pods without a new image:

```yaml
metadata:
  annotations:
    instrumentation.opentelemetry.io/inject-java: "true"
```

The annotation belongs to the pod template. When the pod starts, an extra container copies the Java agent into it and sets the needed variables. This is convenient for many services. It also means that a change of the operator's version changes your running programs, so test it like any other release.

### Scaling and state

Many parts of a pipeline have no memory of the past, so you can add copies freely. Some do have one:

- **Tail sampling** needs all spans of a trace in the same instance.
- **spanmetrics** adds up numbers in memory, so each instance produces its own series.
- The **prometheus receiver** in several copies with the same targets fetches each one several times.

The usual answer is two layers. The first one has the `loadbalancing` exporter, which sends all spans with the same trace id to the same instance of the second:

```yaml
exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp:
        tls:
          insecure: true
    resolver:
      dns:
        hostname: otel-sampling.telemetry.svc.cluster.local
```

`insecure: true` means a connection without TLS. This is acceptable only inside a protected network.

There is also a trap with gRPC. A gRPC client keeps one connection open for a long time. A simple load balancer divides connections, not requests, so one gateway can receive most of the load while a new copy receives nothing. Use a balancer that understands gRPC, or set a maximum age for connections in the receiver.

### Exercise

You have 30 virtual machines with services and one paid backend. The backend's key must not lie on the machines, and the logs are in files. Draw the path and name the task of each part.

### Solution

```text
service --OTLP--> agent on each machine --OTLP--> gateway (2 or 3) --> backend
log files -filelog-^
```

The agent reads the log files, adds the host name and forwards data. It has no key for the backend. The gateways hold the key, limit memory, remove private fields and send with retries. Two or three copies are needed so that one can be updated or fail.

### Key points

- An agent knows its machine, a gateway holds keys and does common work.
- In Kubernetes: a DaemonSet for agents, a Deployment for gateways, one copy for cluster data.
- Parts with memory, such as tail sampling, need routing by trace id.
- Long gRPC connections can defeat a simple load balancer.

### Questions

Question: What is the difference between running the Collector as an agent and as a gateway?
Answer: An agent runs on every machine or in every pod, reads local files and adds information about the host. A gateway is a central group that holds credentials and does common processing such as sampling and routing. Many systems use agents that forward to a gateway.

Question: How does a trace get the names of the pod and the namespace?
Answer: The k8sattributes processor finds the pod by the network address of the sender and asks the Kubernetes API for its data. It needs a service account that may read pods. It works best in the agent on the node, because there the real address is visible.

Question: You add two more gateway instances, but the load stays on one. Why?
Answer: The clients use gRPC, which keeps long connections, and the load balancer distributes only new connections. A balancer that works per request or a maximum connection age in the receiver spreads the load again.

Question: Which parts of a Collector cannot simply be scaled by adding copies?
Answer: Those that keep state: tail sampling needs the whole trace in one place, and metrics from spans are added up in memory. I put a layer in front that routes by trace id or service name. A receiver that fetches data must have its targets divided among the copies.

## Filtering, redacting and routing data
Not everything that arrives should go on. Health checks make half of the traces. A library writes complete SQL statements with customer names. The test system sends to the expensive backend. The Collector is the place to correct this for all services at once.

### OTTL, the language for changes

Many processors use a small language, **OTTL**, the OpenTelemetry Transformation Language. A statement has a function and, if needed, a condition. You use it mostly in two processors: `filter` drops data, and `transform` changes it.

```yaml
processors:
  filter/noise:
    error_mode: ignore
    traces:
      span:
        - attributes["url.path"] == "/health"
        - attributes["url.path"] == "/ready"
    logs:
      log_record:
        - severity_number > 0 and severity_number < SEVERITY_NUMBER_INFO
  transform/private:
    error_mode: ignore
    trace_statements:
      - context: span
        statements:
          - delete_key(attributes, "user.email")
          - replace_pattern(attributes["url.query"], "token=[^&]*", "token=***")
          - set(attributes["shop.tier"], "none") where attributes["shop.tier"] == nil
```

In `filter`, each line is a condition, and data is dropped if **one** of them is true. The part `severity_number > 0` protects logs without a level, whose number is 0. `error_mode: ignore` says that a failing statement is logged and the data goes on. The other choice, `propagate`, gives the error back, and a mistake in one condition can stop the whole flow.

> If you drop a span in the middle of a trace, its children lose their parent. The backend then shows a broken tree. Dropping is safe for spans without children, such as a health check, or for whole traces, which is the task of sampling.

### Hiding private data

For known fields, delete the key or replace the value. For values that must stay comparable, use a hash: `set(attributes["user.id"], SHA256(attributes["user.id"]))`. Then you can still see that two requests came from the same user. A plain hash of a short or known value can be guessed by trying all values, so treat it as reduced risk and not as anonymous.

For unknown fields, the opposite approach is safer: allow a list and remove the rest. The processor `redaction` does this with `allowed_keys`, and it can also mask values that look like card numbers.

```python
import re

ALLOWED = {"http.route", "http.response.status_code", "shop.note"}
CARD = re.compile(r"\b\d(?:[ -]?\d){12,15}\b")


def redact(attributes):
    kept = {}
    for name, value in attributes.items():
        if name in ALLOWED:
            kept[name] = CARD.sub("****", value) if isinstance(value, str) else value
    return kept


print(
    redact(
        {
            "http.route": "/pay",
            "http.response.status_code": 200,
            "user.email": "ana@example.com",
            "shop.note": "paid with 0000 1111 2222 3333 today",
        }
    )
)
```

Output:
```text
{'http.route': '/pay', 'http.response.status_code': 200, 'shop.note': 'paid with **** today'}
```

The first choice is still to never collect the value. The Collector is the second wall and not the only one.

### Reducing metrics

A metric with a harmful attribute can be repaired on the way. Removing the attribute alone is not enough, because then several series have the same name and the same labels. They must be added together. The `metricstransform` processor and the aggregation functions of `transform` do this. A view in the SDK is better, since the data is never created.

### Routing

The `routing` connector looks at a condition and chooses a pipeline:

```yaml
connectors:
  routing:
    default_pipelines: [traces/standard]
    table:
      - context: resource
        condition: attributes["deployment.environment.name"] == "test"
        pipelines: [traces/cheap]
```

So test data goes to a cheap store, and data of one department goes to its own account. The pipeline that receives from OTLP lists `routing` as its exporter, and the two others list it as their receiver.

### Work safely

A mistake here affects everybody. Keep the configuration in Git, run `validate`, and try a new rule in a second pipeline with the `debug` exporter first. With `verbosity: detailed`, it prints every item, so use it only for a few test requests. Compare the number of spans before and after the change. If a filter was meant to remove 10 percent and removed 60, you want to know at once.

### Exercise

Write a filter that drops debug logs, but keeps all logs of the service `payment`. Then say what is wrong with a plan to drop all database spans that are shorter than 1 ms.

### Solution

```yaml
filter/debug:
  error_mode: ignore
  logs:
    log_record:
      - >-
        severity_number > 0 and severity_number < SEVERITY_NUMBER_INFO
        and resource.attributes["service.name"] != "payment"
```

Database spans have no children, so dropping them does not break the tree. But you lose the sign of an N+1 problem: 300 queries of 0.5 ms each would become an unexplained gap. Better keep them in the traces that you store and store fewer traces.

### Key points

- `filter` drops when one condition is true, and `transform` changes data with OTTL.
- Use `error_mode: ignore`, so that one bad statement does not stop the flow.
- An allow list protects better than a list of known private fields.
- Never drop spans that have children.

### Questions

Question: How would you remove e-mail addresses from the telemetry of all services today?
Answer: I add a transform or attributes processor to the traces and logs pipelines of the gateway that deletes the field or replaces the pattern, and check it with test data. Then I ask the teams to stop collecting it, because the Collector is only the second protection. Data already stored must be handled in the backend.

Question: What happens to a trace if you drop a span from its middle?
Answer: Its children refer to a parent that does not exist in the backend. The tree is broken, and tools may show missing spans or several roots. Only spans without children can be dropped safely; for whole traces I use sampling.

Question: Is a hashed user id anonymous?
Answer: Not really. If the possible values are known or few, somebody can hash all of them and compare. A secret key in the hash makes this harder. It reduces the risk and keeps requests comparable, but privacy rules usually still apply.
