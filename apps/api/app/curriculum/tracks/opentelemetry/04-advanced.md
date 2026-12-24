---
title: Inside, sampling and operation
level: advanced
---

## Inside the SDK: from start_span to the network
A program ends, and its last spans are missing. Another one got slower after tracing was added. A third sends no data after it was started with several worker processes. To solve such cases you must know what happens between `start_span` and the network.

### The setup in code

Automatic instrumentation builds this for you. Written by hand it looks like this:

```python
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

provider = TracerProvider(resource=Resource.create({"service.name": "checkout"}))
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
trace.set_tracer_provider(provider)
```

The **provider** is the central object, and there is one for each signal. It holds the resource, the sampler and a list of processors. You set it once, as early as possible.

### The way of a span

1. Your code asks for a new span. The **sampler** decides whether it is recorded. If not, you get a span that ignores everything, and only its ids are passed on.
2. The span collects attributes and events in memory. The SDK limits their number, by default to 128 of each for a span.
3. At the end of the span, each **span processor** is called.
4. The **batch processor** puts the span into a queue in memory and returns at once. Your request does not wait for the network.
5. A background thread takes up to 512 spans at a time, at the latest every 5 seconds, and gives them to the **exporter**, which sends them.

The queue holds 2,048 spans by default. If it is full, because the receiver is slow or away, new spans are **dropped**. This is deliberate: a problem with monitoring must never stop the shop. You see it in a warning in the log of the program and as holes in traces.

```python
from collections import deque


def run(spans_per_tick, ticks, size=2048, batch=512):
    queue, sent, dropped = deque(), 0, 0
    for _ in range(ticks):
        for span in range(spans_per_tick):
            if len(queue) < size:
                queue.append(span)
            else:
                dropped += 1
        for _ in range(min(batch, len(queue))):
            queue.popleft()
            sent += 1
    return f"sent {sent}, waiting {len(queue)}, dropped {dropped}"


print("400 per step: ", run(400, 20))
print("1000 per step:", run(1000, 20))
```

Output:
```text
400 per step:  sent 8000, waiting 0, dropped 0
1000 per step: sent 10240, waiting 1536, dropped 8224
```

This is a simplified model. The real processor also starts early when a batch is full. Still, it shows the point: a queue covers a short peak, but not a sender that is too slow all the time. The settings are `OTEL_BSP_MAX_QUEUE_SIZE`, `OTEL_BSP_MAX_EXPORT_BATCH_SIZE` and `OTEL_BSP_SCHEDULE_DELAY`.

There is also a **simple processor** that sends each span at once and waits for the answer. It is for tests and never for production.

### The end of a program

When a process ends, the spans in its queue are lost unless somebody empties it. Call `provider.shutdown()` at the end, or make sure that the normal shutdown code runs. For a function in a serverless platform, the process may be frozen right after the answer, so call `force_flush()` before you return. A process that is killed hard, with signal 9 or for lack of memory, always loses its last batch. This is why the trace of a crash is often missing, and why you need logs too.

### Several processes

Servers such as Gunicorn or uWSGI start one process and then copy it, which is called a fork. Threads are not copied. If the batch processor was created before the fork, the children may have a queue but no thread that empties it, and nothing arrives. Create the provider after the fork, for example in the `post_fork` hook. Each worker also needs its own `service.instance.id`, or their metrics overwrite each other.

### Testing your instrumentation

Spans that matter for alerts should be tested like other code. The SDK has an exporter that keeps spans in memory:

```python
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter


def test_refused_card_marks_span():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    checkout = Checkout(tracer=provider.get_tracer("test"))

    checkout.pay(card="refused")

    span = exporter.get_finished_spans()[0]
    assert span.name == "charge card"
    assert span.status.status_code.name == "ERROR"
```

### Exercise

A nightly script runs for two seconds, creates 30 spans and never shows anything in the backend. The console exporter prints them if you add a long sleep at the end. Explain and repair.

### Solution

The batch processor sends every five seconds or when 512 spans are waiting. The script ends before either happens. Call `trace.get_tracer_provider().shutdown()` in a `finally` block at the end of the script. It empties the queue and waits for the exporter. A sleep would only hide the mistake.

### Key points

- The batch processor works in the background, so requests do not wait for the network.
- A full queue drops spans and never blocks the program.
- Flush at the end of scripts and serverless functions.
- Set up the SDK after a fork, in each worker process.

### Questions

Question: What happens in your application when the telemetry backend is down?
Answer: The exporter tries again for a limited time while the queue in memory fills. When it is full, new spans are dropped and a warning is logged. Requests go on normally, because export runs in the background. A Collector nearby can hold more data and for longer.

Question: Why are the last spans of a short script missing?
Answer: The batch processor sends after some seconds or when a batch is full, and the process ended before that. The script must call shutdown or force_flush on the provider at its end.

Question: After a switch to several Gunicorn workers, traces are gone. What is the cause?
Answer: The SDK was set up in the main process before the workers were forked. The background thread of the batch processor is not copied, so nobody sends the queue. I initialize the provider in each worker after the fork.

Question: What does tracing cost in performance?
Answer: Each recorded span takes a small amount of processor time and memory, and requests do not wait for sending. The cost becomes visible with very many spans, for example one per row in a loop, or with the simple processor. I measure under load with and without tracing and reduce spans or the sampling rate if needed.

## Sampling: head and tail
A service with 5,000 requests per second and 20 spans for each produces about 8.6 billion spans a day. Nearly all of them say the same: everything was fine. **Sampling** means keeping only a part. The question is which part, and who decides.

### Head sampling: decide at the beginning

The first service decides when the request starts, before anything is known. A common setting is:

```bash
export OTEL_TRACES_SAMPLER=parentbased_traceidratio
export OTEL_TRACES_SAMPLER_ARG=0.05
```

`traceidratio` calculates the decision from the trace id, so 5 percent of the ids are kept. `parentbased` means: if there is a caller, follow its decision, which arrives in the sampled flag of `traceparent`. Only the first service rolls the dice. Without `parentbased`, services with different rates would make traces with holes.

Head sampling is cheap, because spans that are not kept are hardly created. Its weakness is that it knows nothing about the result.

```python
def kept(total, share_of_errors, head_rate):
    errors = round(total * share_of_errors)
    return errors, round(errors * head_rate)


for rate in (1.0, 0.05, 0.01):
    errors, seen = kept(100_000, 0.001, rate)
    print(f"rate {rate:>4}: {seen} of {errors} failed requests have a trace")
```

Output:
```text
rate  1.0: 100 of 100 failed requests have a trace
rate 0.05: 5 of 100 failed requests have a trace
rate 0.01: 1 of 100 failed requests have a trace
```

The customer who calls about a failed order will most likely be one of the 95.

### Tail sampling: decide at the end

All services send all spans to the Collector. It keeps each trace in memory for some seconds, and then looks at it as a whole:

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 100000
    policies:
      - name: errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: slow
        type: latency
        latency: { threshold_ms: 2000 }
      - name: some-normal
        type: probabilistic
        probabilistic: { sampling_percentage: 1 }
```

A trace is kept if one of the policies says yes. So you store all failures, all slow requests and a small part of the normal ones, which you need for comparison.

The price:

- **Memory.** Every span waits until the decision. In our example, 100,000 spans arrive per second, and with ten seconds of waiting a million spans are in memory at any time.
- **Routing.** All spans of a trace must reach the same Collector instance. You need the layer with the `loadbalancing` exporter from the lesson about running the Collector.
- **Late spans.** What arrives after the decision follows the earlier decision only if it is remembered. Long jobs of several minutes cannot be judged after ten seconds.
- **Network.** All data travels to the Collector, even if most is thrown away there.

Many teams combine both: a head rate that limits the volume to what the Collector can handle, then tail policies.

### Numbers after sampling

If you count stored traces, the result is wrong. With tail sampling, errors are kept fully and normal requests only at 1 percent, so the share of errors looks enormous. Take rates, error shares and durations from metrics that count every request. The `spanmetrics` connector must therefore stand **before** sampling. Even then, it only sees what head sampling let through.

### How to choose

| Situation | Choice |
|---|---|
| small system, some hundred requests per second | keep everything |
| large and simple, cost matters most | head sampling with a parent-based rate |
| rare errors must be found | tail sampling |
| one important customer or path | a rule for it at the head or tail with a high rate |

> Tell the support team about the rate. "There is no trace for this request" means "not kept" and not "the request never arrived". Logs with the trace id fill this gap.

### Exercise

Service A uses `parentbased_traceidratio` with 0.1. Service B, called by A, uses `always_on`. Service C, called by B, uses `traceidratio` with 0.1 without `parentbased`. Which traces are complete?

### Solution

A decides for 10 percent. B ignores A's decision and records everything, so for 90 percent of the requests you see traces that begin with B, without their root. C calculates from the trace id itself. With the same rate and the same calculation, its decision usually agrees with A's, but this breaks as soon as somebody changes one rate. Use `parentbased` in all three.

### Key points

- Head sampling is cheap and does not know the result; tail sampling knows it and needs memory and routing.
- `parentbased` keeps traces complete, because all services follow the first decision.
- Never calculate rates or error shares from sampled traces.
- Keep a small part of the normal traces for comparison.

### Questions

Question: What is the difference between head and tail sampling?
Answer: Head sampling decides when the request starts, usually by a fixed rate, and passes the decision on with the context. It is cheap but misses most rare errors. Tail sampling waits until the trace is complete and then keeps failed and slow ones, which needs a Collector with much memory.

Question: Why must all spans of a trace reach the same Collector for tail sampling?
Answer: The decision depends on the whole trace, for example whether any span failed or how long it took. If the spans are spread over instances, each one judges only a part and they decide differently. A first layer routes by trace id to solve this.

Question: The share of errors in your traces is 40 percent, but customers are happy. Why?
Answer: The stored traces are not representative. Tail sampling keeps all errors and only a small part of the successful requests, so errors look frequent. The true share comes from metrics that count every request before sampling.

Question: What does parentbased mean in a sampler?
Answer: If a request arrives with a trace context, the sampler follows the decision in its sampled flag. Only a request without a parent is decided by the inner rule, such as a ratio. This keeps traces complete across services.

## When data is missing: reliability and troubleshooting
"The dashboard has a hole between 14:00 and 14:20." Was the shop down or only the telemetry? If you cannot answer this, nobody trusts the data. This lesson shows how to make the path robust and how to search along it.

### Where data can wait

| Place | Holds data for | Lost when |
|---|---|---|
| Queue in the SDK | some seconds | the program ends or the queue is full |
| Queue of the exporter in the Collector | minutes, in memory | the Collector restarts or the queue is full |
| Queue on disk | as long as the disk has space | the disk is lost |
| Kafka between two layers | hours or days | the retention ends |

The exporter of the Collector has a queue and repeats failed sends. You can store the queue on disk:

```yaml
extensions:
  file_storage:
    directory: /var/lib/otelcol/queue

exporters:
  otlphttp:
    endpoint: https://telemetry.example.com
    sending_queue:
      queue_size: 5000
      storage: file_storage
    retry_on_failure:
      initial_interval: 5s
      max_elapsed_time: 30m

service:
  extensions: [file_storage]
```

After `max_elapsed_time`, 5 minutes by default, the exporter gives up and drops the batch. If your backend can be away for longer, raise it. The queue must then be large enough too. In Kubernetes the directory needs a lasting volume, or the queue disappears with the pod.

The exporter does not repeat everything. A temporary error, such as status 429 or 503, is repeated. A permanent error, such as 400 or 401, is dropped at once, because the same request would fail again. So a wrong key loses data immediately. Set an alert for it.

### Watching the watcher

The Collector reports metrics about itself, by default on port 8888 in the format of Prometheus.

| Metric | Tells you |
|---|---|
| `otelcol_receiver_accepted_spans` | how much came in |
| `otelcol_receiver_refused_spans` | the memory limiter pushed back |
| `otelcol_exporter_sent_spans` | how much went out |
| `otelcol_exporter_send_failed_spans` | sending failed for good |
| `otelcol_exporter_queue_size` | how full the queue is |
| `otelcol_exporter_enqueue_failed_spans` | the queue was full, data was dropped |

Similar names exist for metric points and log records. Depending on the version and the way of reading, a name can end in `_total`. The most useful alert compares what came in with what went out, together with the queue: if it is more than 80 percent full, you have time to act.

### Searching step by step

Go from the source to the backend, and stop at the first place where the data is missing.

1. **Does the program create spans?** Use `OTEL_TRACES_EXPORTER=console`, or `OTEL_LOG_LEVEL=debug` where the language supports it.
2. **Is the span sampled?** Look at the last part of `traceparent`: `01` is recorded, `00` is not.
3. **Does it reach the Collector?** `accepted_spans` must rise. If not: address, port, protocol, firewall, or a Collector that listens only on `localhost`.
4. **Does it leave the Collector?** Add the `debug` exporter to the pipeline. If the item appears there, processors are innocent.
5. **Does the backend take it?** Read the Collector's log for 401, 413 or 429. 413 means that a request is too large, so limit the batch with `send_batch_max_size`.
6. **Do you look correctly?** Time range, service name, environment. A wrong clock on a machine puts spans into the past or future.

A test tool helps to separate the parts. `telemetrygen` creates artificial traces and sends them to the Collector. If those arrive, the Collector and the backend are fine, and the program is the problem.

### Security of the path

- Do not expose OTLP ports to the internet without authentication. Anybody could fill your storage. The receiver supports TLS, and extensions check tokens.
- If browsers send telemetry, their key is public. Use a separate receiver with strict limits, allowed origins and its own small quota.
- Telemetry contains internal addresses, queries and sometimes personal data. Treat access to it like access to logs.
- Keep the backend's key in a secret and read it with `${env:NAME}`.
- Update the Collector regularly, and use a distribution with only the parts that you need.

### Exercise

The Collector shows: accepted 10,000 spans per second, sent 6,000, the queue is full, `enqueue_failed` rises. The backend answers in 900 ms and gives no errors. What is happening, and which two changes do you try?

### Solution

Sending is too slow for the volume. The exporter has a number of parallel senders, `num_consumers`, 10 by default. Each request takes 0.9 seconds, so the throughput is limited to about 11 requests per second. Larger batches put more spans into each request, and more consumers send more requests at the same time. If the backend itself is the limit, reduce the volume with sampling and filters. A larger queue alone would only delay the loss.

### Key points

- Temporary errors are repeated, permanent errors are dropped at once.
- A queue on disk survives a restart of the Collector.
- Alert on a queue that fills and on failed sends, not only on missing charts.
- Search from source to backend, and use console output, the debug exporter and test data.

### Questions

Question: How do you know whether your Collector loses data?
Answer: It has its own metrics. I compare accepted with sent items and watch refused, send_failed and enqueue_failed counters and the size of the queue. I collect these in a separate system, so that they are visible when the main path is broken.

Question: The backend was unavailable for 20 minutes. What happened to the data?
Answer: The exporter queued it and tried again. By default it gives up on a batch after five minutes, and the queue in memory has a limited size, so older data was probably lost. With a longer retry time and a large enough queue on disk, it would have arrived late but complete.

Question: Spans reach the Collector, but not the backend. What do you do?
Answer: I add the debug exporter to the pipeline to see whether processors drop them. If they appear there, I read the Collector's log for export errors: 401 means a wrong key, 413 too large requests, 429 too much volume. Then I check the time and the service name in the backend.

Question: Is it a problem to open the OTLP port to the internet for mobile apps?
Answer: Yes, if it is the normal internal receiver, because anybody could send unlimited or false data. I would use a separate endpoint with TLS, a token, limits on size and rate, and I would treat everything that arrives there as untrusted.
