---
title: First steps with traces
level: basic
---

## What OpenTelemetry is and what it is not
A web shop has twelve services. A customer waits nine seconds for the checkout page. Which service was slow? Each team looks at its own log and says "not us". To answer the question, all services must record what they do in the same way, and the records of one request must be joined.

For a long time, every monitoring product had its own library for this. If a company changed the product, it had to change the code of every service. **OpenTelemetry** ends this. It is an open standard, with libraries for many languages, for producing and sending data about running programs. Such data is called **telemetry**. The project is often shortened to **OTel**.

### Three kinds of data

| Signal | What it is | Question it answers |
|---|---|---|
| Trace | the path of one request through all services, with times | where did the time go? |
| Metric | a number over time, such as requests per second | is something wrong, and since when? |
| Log | a record of one event, as text or fields | what exactly happened? |

OpenTelemetry calls them **signals**. They become much more useful when they share the same names and ids, so that you can go from a peak in a metric to a slow trace, and from the trace to its log lines. A fourth signal, profiles, which shows the functions that use the processor, is being added.

### The parts of the project

- The **API** is the small set of functions that your code calls, for example "start a span". A library can use the API without deciding anything else.
- The **SDK** is the working part behind the API. It decides what is kept, adds information about the service, groups data and sends it. If no SDK is set up, all API calls do nothing and cost almost nothing.
- **Instrumentation libraries** record the work of common frameworks and clients, such as web servers and database drivers, without changes in your code.
- **OTLP**, the OpenTelemetry Protocol, is the format in which data travels. It uses gRPC on port 4317 or HTTP on port 4318.
- The **Collector** is a separate program that receives, changes and forwards data.
- **Semantic conventions** are agreed names, such as `http.request.method`.

```text
your code -> API -> SDK -> OTLP -> Collector -> OTLP or other -> backend
             |                                                      |
      instrumentation libraries                          storage, search, charts
```

### What it is not

OpenTelemetry does not store anything and has no charts and no alerts. For this you need a **backend**: open source ones such as Jaeger for traces, Prometheus for metrics and Grafana for charts, or a commercial product. Most of them accept OTLP. So the same program can send to Jaeger on your laptop and to a paid service in production, and only a setting changes.

It is also not a monitoring strategy. You still have to decide which questions matter, who gets woken up and how long data stays.

### Why the split between API and SDK matters

Imagine a database library that wants to offer traces. If it chose an SDK with settings, it would force them on every user. So libraries depend on the API only. The application at the end chooses and configures the SDK once, at its start. Interviewers like this point, because it explains why a library with OpenTelemetry inside costs nothing if you do not use it.

### Exercise

A colleague says: "We installed OpenTelemetry, and now I look for the page with the graphs." Explain in three sentences what is missing, and name two programs that could fill the gap on a laptop.

### Solution

OpenTelemetry only produces and sends data. A backend must receive, store and show it. On a laptop you could start Jaeger to see traces, and Prometheus with Grafana for metrics.

### Key points

- OpenTelemetry standardizes how telemetry is made and sent, not how it is stored or shown.
- The three main signals are traces, metrics and logs.
- Libraries use the API, applications configure the SDK.
- OTLP is the common protocol, with port 4317 for gRPC and 4318 for HTTP.

### Questions

Question: What does OpenTelemetry do for you, and what does it leave to another product?
Answer: It gives one common way to create and send traces, metrics and logs, with libraries, a protocol and the Collector. It does not store, show or alert. For that you need a backend, which you can change without new code.

Question: What is the difference between the OpenTelemetry API and the SDK?
Answer: The API is what code calls to create telemetry, and it does nothing by itself. The SDK implements it: sampling, batching, resources and export. Libraries depend only on the API, and the application installs and configures the SDK.

Question: What happens if a library uses the API, but the application has no SDK?
Answer: The calls go to an empty implementation. No spans or metrics are produced, no error occurs and the cost is tiny. As soon as the application sets up an SDK, the same calls produce data.

Question: Why would a company prefer OpenTelemetry to the agent of a monitoring vendor?
Answer: The code and the names of the data stay the same when the vendor changes, and data can go to several tools at once. The vendor's own agent may offer extra functions or an easier start, so I would weigh these against the freedom to move.

## Your first traces with automatic instrumentation
You do not have to begin by changing code. **Automatic instrumentation** attaches itself to a program at the start and records web requests, outgoing calls and database queries. In this lesson you do this for a small Python service and look at the result in Jaeger, a free backend for traces.

### Start a backend

```bash
docker run -d --name jaeger \
  -p 127.0.0.1:16686:16686 \
  -p 127.0.0.1:4317:4317 \
  -p 127.0.0.1:4318:4318 \
  jaegertracing/jaeger:2.10.0
```

Port 16686 is the web page. The other two receive OTLP. Jaeger keeps the traces in memory here, so they are gone after a restart. That is fine for learning.

### A small service

```python
import time

from flask import Flask

app = Flask(__name__)


@app.get("/cart")
def cart():
    time.sleep(0.04)
    return {"items": 3}


if __name__ == "__main__":
    app.run(port=5000)
```

There is no word about OpenTelemetry in this code. Now install the tools and start the service through a wrapper:

```bash
pip install flask opentelemetry-distro opentelemetry-exporter-otlp
opentelemetry-bootstrap -a install

export OTEL_SERVICE_NAME=shop-web
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_METRICS_EXPORTER=none
opentelemetry-instrument python app.py
```

- `opentelemetry-bootstrap` looks at your installed packages and adds the matching instrumentation, here the one for Flask.
- `opentelemetry-instrument` starts Python, puts the recording code around the known libraries, and then runs your program.
- `OTEL_METRICS_EXPORTER=none` turns metrics off, because Jaeger stores only traces.

Call `curl localhost:5000/cart` a few times. Open `http://localhost:16686`, choose the service `shop-web` and press the search button. You see a trace for each request, with its duration of a little over 40 milliseconds.

> Do not start Flask with `debug=True` here. Its automatic reload starts a second process, and the instrumentation can get lost in it.

### The settings that every language knows

All OpenTelemetry SDKs read the same environment variables. This is a great help, because operators can change settings without touching code.

| Variable | Meaning |
|---|---|
| `OTEL_SERVICE_NAME` | the name of this service, the most important setting |
| `OTEL_RESOURCE_ATTRIBUTES` | more facts, such as `deployment.environment.name=prod` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | where to send data |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | `grpc` or `http/protobuf` |
| `OTEL_EXPORTER_OTLP_HEADERS` | headers, for example a key for a backend |
| `OTEL_TRACES_EXPORTER` | `otlp`, `console` or `none` |
| `OTEL_TRACES_SAMPLER` | which traces are kept |
| `OTEL_SDK_DISABLED` | `true` turns everything off |

If you forget the service name, your traces appear as `unknown_service`. If nothing arrives, set `OTEL_TRACES_EXPORTER=console`. Then spans are printed on the screen, and you know whether the problem is in the program or on the way.

### Protocol and port belong together

`grpc` needs port 4317, and `http/protobuf` needs port 4318. Mixing them is the most common mistake at the start. The program then reports strange connection errors, although the backend is running.

### Other languages

| Language | How automatic instrumentation starts |
|---|---|
| Java | an agent file: `java -javaagent:opentelemetry-javaagent.jar -jar app.jar` |
| Node.js | a module loaded first with `node --require` or `--import` |
| .NET | an installed profiler that is switched on with environment variables |
| Go | a compiled program cannot be changed at the start so easily, so you mostly add small wrappers in the code |

### When automatic is not enough

It sees the technical edges: a request came in, a query went out. It does not know your business steps, such as "calculate discount". So begin with automatic instrumentation, look at the traces, and add your own spans where a long time is unexplained. The next lessons show how.

### Exercise

Your service runs in a container, and Jaeger runs on the host. You set the endpoint to `http://localhost:4318`, and nothing arrives. Why, and what do you write instead?

### Solution

Inside a container, `localhost` is the container itself, and no Jaeger runs there. Put both into one Docker network and use the name of the Jaeger container: `http://jaeger:4318`. To check the program alone, set `OTEL_TRACES_EXPORTER=console` first.

### Key points

- Automatic instrumentation records requests, outgoing calls and queries without code changes.
- The same `OTEL_` variables work in all languages.
- Port 4317 is gRPC and port 4318 is HTTP.
- The console exporter shows whether the program produces data at all.

### Questions

Question: What does automatic instrumentation give you, and what is missing?
Answer: It records the edges of a service: incoming requests, outgoing HTTP calls, database queries and messages, with times and errors. It does not know business steps or values such as the size of a cart. These you add with your own spans and attributes.

Question: No traces arrive in the backend. What are your first three checks?
Answer: I use the console exporter to see whether spans are produced at all. Then I check that the protocol and port fit, 4317 for gRPC and 4318 for HTTP. Then I check that the address is reachable from where the program runs, because localhost inside a container is the container itself.

Question: Why is OTEL_SERVICE_NAME so important?
Answer: Backends group everything by service. Without the name, data from all programs appears as unknown_service and cannot be told apart. It should be the same for all instances of a service and should not contain a host name or version.

## Spans and traces: reading the tree
A trace looks complicated at first: a page of colored bars. After this lesson you can read it like a schedule. The skill matters, because in an interview you may get such a picture with the question "what is slow here, and why?".

### A span is one piece of work

A **span** records one operation. It has:

- a **name**, such as `GET /cart`,
- a start time and an end time,
- a **span id**, 8 bytes, and a **trace id**, 16 bytes,
- the id of its **parent**, unless it is the first,
- **attributes**, which are named values,
- a **status**, and maybe **events** and **links**, which come later.

All spans with the same trace id form a **trace**. The first one, without a parent, is the **root span**. The parents make a tree. There is no single object "trace" that somebody sends. Each service sends its own spans, and the backend puts them together by the trace id.

### Drawing the waterfall

A backend draws one bar for each span. The left edge is the start and the length is the duration. Children stand below their parent. This program does the same with text:

```python
SPANS = [
    ("a", None, "GET /checkout", 0, 1000),
    ("b", "a", "load cart", 20, 100),
    ("c", "a", "POST /payments", 130, 950),
    ("d", "c", "check card", 150, 190),
    ("e", "c", "SELECT orders", 200, 930),
]


def draw(parent=None, depth=0):
    for span_id, above, name, start, end in SPANS:
        if above != parent:
            continue
        left, length = start // 50, max(1, (end - start) // 50)
        label = "  " * depth + name
        print(f"{label:<20}{' ' * left}{'=' * length} {end - start} ms")
        draw(span_id, depth + 1)


draw()
```

Output:
```text
GET /checkout       ==================== 1000 ms
  load cart         = 80 ms
  POST /payments      ================ 820 ms
    check card         = 40 ms
    SELECT orders       ============== 730 ms
```

Read it from top to bottom. The whole request took 1000 ms. The payment call took 820 of them. Inside it, one database query took 730. So the query is the place to work on. Making "load cart" twice as fast would save 40 ms, which nobody would notice.

### Total time and own time

The duration of a span includes its children. The **self time** is what is left when you subtract them. `POST /payments` lasts 820 ms, but its children explain 770, so only 50 ms are its own. If a span has a long self time, its code does something that no span shows: a calculation, a lock, a wait. Then you add spans inside.

### Patterns that you should know

| Picture | Meaning |
|---|---|
| many short equal bars like a staircase | one query per item in a loop, the N+1 problem |
| bars one after the other that do not need each other | could run at the same time |
| a gap between two bars | time that nobody recorded, or waiting for a free thread |
| a long client bar and a short server bar | time lost in the network, a queue or a connection setup |
| the same call three times | repeats after a failure |

The **critical path** is the chain of spans that decides the total time. If two calls run at the same time and take 300 ms and 100 ms, only the longer one is on it. Improving the shorter one changes nothing.

> Times come from the clocks of different machines. If a clock is wrong by 30 ms, a child can seem to begin before its parent. Trust the durations, which are measured on one machine, more than small differences between machines.

### What a trace does not show

It shows one request. Whether this request is typical, you learn from metrics or from comparing many traces. So look at several slow ones and at a normal one before you draw a conclusion.

### Exercise

A trace has a root span of 600 ms. Below it, there are 25 spans named `SELECT price`, each 20 ms long, one after the other. What is the problem, how large is the possible gain, and what do you change?

### Solution

The code asks for the price of each product in its own query. 25 x 20 ms are 500 ms, so the queries make up most of the request. One query with a list of ids, or a join, replaces them. If it takes 30 ms, the request needs about 130 ms instead of 600.

### Key points

- A trace is all spans with one trace id, joined by parent ids into a tree.
- The duration includes the children; the self time is what remains.
- Work on the critical path, because other improvements do not shorten the request.
- Learn the patterns: staircase, gap, repeats, long client with short server.

### Questions

Question: What is the difference between a trace and a span?
Answer: A span is one timed operation in one service, with a name, attributes and a parent. A trace is the tree of all spans that share one trace id, so it shows a whole request across services. The backend builds the trace from spans that arrive separately.

Question: A client span takes 800 ms, and the server span below it takes 50 ms. Where did the time go?
Answer: Between the two programs: DNS, opening a connection, TLS, the network, a proxy, or a queue in front of the server because all its workers were busy. I would look at connection reuse and at the load of the server, not at its code.

Question: How do you recognize an N+1 query problem in a trace?
Answer: Under one request span there are many short database spans with the same name, one after another, and their number grows with the number of items. The cure is one query for all items or loading in groups.

Question: Two parallel calls take 300 ms and 100 ms. What is gained by making the second one faster?
Answer: Nothing for the total time, because the request waits for the longer one. Only the longer call is on the critical path. It can still make sense to reduce the load, but not for the response time.

## Your own spans: names, attributes and errors
The automatic instrumentation shows that `POST /checkout` took two seconds, but only 300 ms of that are explained by queries. The rest happens in your code. Now you add spans where they help, and you learn how to describe them well.

### Creating a span

```python
from opentelemetry import trace
from opentelemetry.trace import SpanKind, Status, StatusCode

tracer = trace.get_tracer("shop.checkout")


def reserve_stock(order):
    with tracer.start_as_current_span("reserve stock") as span:
        span.set_attribute("shop.order.items", len(order.items))
        for item in order.items:
            if not warehouse.reserve(item):
                span.add_event("item missing", {"shop.product.id": item.id})
        return order


def charge(order):
    with tracer.start_as_current_span("charge card", kind=SpanKind.CLIENT) as span:
        try:
            return payments.charge(order.total)
        except payments.Refused as error:
            span.set_status(Status(StatusCode.ERROR, "card refused"))
            span.set_attribute("error.type", type(error).__name__)
            raise
```

- `get_tracer` takes the name of your module or library. It says who made the span.
- `start_as_current_span` starts a span, makes it the **current** one and ends it when the block ends. Everything that starts inside becomes its child, without passing anything by hand.
- An **attribute** describes the whole span. An **event** has its own time and marks a moment inside the span.

A span that is never ended is never sent. The `with` form prevents this mistake. In languages without it, end the span in a `finally` block or with `defer`.

### Good names

A name should stand for a class of work and not for a single case. `GET /users/{id}` is good, and `GET /users/8841` is bad. Backends group by name, and with ids each group has one member. Put the id in an attribute. Use words that your team uses: `reserve stock` and not `StockSvcImplV2.doReserve`.

### Status and exceptions

A span has one of three states: **Unset** is the default and means that nothing special was reported. **Error** means that the operation failed. **Ok** is set only when you want to say explicitly that all is well, and most code never sets it. In Python, an exception that leaves the `with` block is recorded and sets the status to Error by itself. If you catch an exception and return an answer, the span looks fine unless you set the status.

What counts as an error? For a server, a status of 500 or higher is an error. A 404 is not, because the client asked for something that does not exist, and the server did its work. On the client side, 400 and higher count as errors.

### Kinds of spans

| Kind | Meaning |
|---|---|
| `SERVER` | handles a request from outside |
| `CLIENT` | calls another service or a database and waits |
| `PRODUCER` | puts a message into a queue |
| `CONSUMER` | processes a message |
| `INTERNAL` | work inside the program, the default |

Backends use the kind to draw a map of services and to count requests. If you write a client by hand and leave the kind as `INTERNAL`, the map misses this connection.

### How many spans?

Make a span for a step that can be slow or can fail and that you would name in a description of the request. Do not make one for every function. A loop over 10,000 rows with a span for each makes the trace unreadable and expensive. Make one span for the loop and store the number of rows as an attribute.

To add a value to the span that already exists, no new span is needed:

```python
from opentelemetry import trace


def cart(request):
    span = trace.get_current_span()
    span.set_attribute("shop.cart.items", 3)
    span.set_attribute("shop.customer.tier", "gold")
```

This is often the best improvement of all: a few business values on the automatic request span. Then you can ask "are only gold customers slow?".

> Attributes are stored and seen by many people. No passwords, tokens, card numbers or complete request bodies.

### Exercise

Improve this code. It has four problems.

```python
span = tracer.start_span("process order " + order_id)
for row in rows:
    with tracer.start_as_current_span("row"):
        save(row)
span.end()
```

### Solution

```python
with tracer.start_as_current_span("process order") as span:
    span.set_attribute("shop.order.id", order_id)
    span.set_attribute("shop.order.rows", len(rows))
    for row in rows:
        save(row)
```

The id moved from the name to an attribute. `start_span` alone does not make the span current, so the inner spans were not its children. If `save` failed, `end` was never called. And a span for each row is replaced by one number.

### Key points

- A name stands for a kind of work, and ids go into attributes.
- An exception that you catch does not mark the span as failed; set the status yourself.
- The kind tells the backend who calls whom.
- Adding attributes to the current span is often better than a new span.

### Questions

Question: Why should a span be named "load cart" and not "load cart 8841"?
Answer: Backends group spans by name to show rates, errors and durations for one kind of work. With an id in the name every span is its own group. The id belongs in an attribute, where it can still be searched.

Question: What is the difference between a span attribute and a span event?
Answer: An attribute is a value that describes the whole span, for example the number of items. An event is a named moment with its own time inside the span, for example that a retry began. If the time does not matter, use an attribute.

Question: A request failed, but its span looks successful. Why?
Answer: The code caught the exception and returned an error answer without telling the span. The status stayed Unset. I set the status to Error in the handler, and for the server span I make sure that a response with 500 or more is returned, which the instrumentation marks itself.

Question: Is a 404 an error for the server span?
Answer: By the conventions no. The server worked correctly and the client asked for something missing, so the status stays Unset. For the client span, a 4xx answer counts as an error, because the call did not give what it wanted.
