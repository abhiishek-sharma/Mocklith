---
title: Getting metrics in and on the screen
level: basic
---

## Exporters for machines, databases and the outside view
Linux, PostgreSQL and your router do not speak the format of Prometheus. An **exporter** is a small program that asks such a system for its numbers and offers them at `/metrics`. Somebody has already written one for almost everything.

### The node exporter

It runs on each Linux machine as a service and listens on port 9100. The most useful metrics are:

| Metric | Question |
|---|---|
| `node_cpu_seconds_total{mode="idle"}` | how busy is the processor |
| `node_memory_MemAvailable_bytes` | how much memory is really free |
| `node_filesystem_avail_bytes` | how much disk space is left |
| `node_filesystem_files_free` | how many inodes are left |
| `node_disk_io_time_seconds_total` | how busy is the disk |
| `node_network_receive_bytes_total` | how much traffic comes in |
| `node_load1` | how many processes want to run |

Processor use needs a small calculation. The counter grows by one second per second and core for time spent idle, so the busy share is one minus that:

```promql
1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m]))
```

Do not use `MemFree` for memory. Linux uses free memory for its file cache, so `MemFree` is always low. `MemAvailable` counts what programs can still get.

For Windows there is a separate exporter, and for containers, the program cAdvisor offers metrics such as `container_memory_working_set_bytes`.

### Exporters for services

An exporter for PostgreSQL, MySQL, Redis or Nginx usually runs next to that service, one exporter per instance. It needs a login. Create a user for it that may only read statistics. Each scrape runs queries on your database, so do not scrape it every second.

Many newer systems need no exporter, because they offer `/metrics` themselves: Kubernetes, etcd, RabbitMQ, Traefik, MinIO and many others. Look at the documentation of a product before you install something extra.

### The view from outside

All these numbers come from inside. But the server can be healthy while users see nothing, because the certificate expired or the name does not resolve. The **blackbox exporter** acts like a user. It sends a request to an address and reports what happened:

```yaml
scrape_configs:
  - job_name: websites
    metrics_path: /probe
    params:
      module: [http_2xx]
    static_configs:
      - targets:
          - https://shop.example.com/health
          - https://www.example.com
    relabel_configs:
      - source_labels: [__address__]
        target_label: __param_target
      - source_labels: [__param_target]
        target_label: instance
      - target_label: __address__
        replacement: blackbox:9115
```

The last part looks strange at first. The targets are the websites, but Prometheus must talk to the exporter. The three rules say: put the website into the parameter `target`, use it as the label `instance`, and connect to `blackbox:9115`. A later chapter explains relabeling fully. Until then, copy these lines.

The most important results are `probe_success` (1 or 0), `probe_duration_seconds` and `probe_ssl_earliest_cert_expiry`. With the last one, you never miss an expired certificate again:

```promql
(probe_ssl_earliest_cert_expiry - time()) / 86400 < 14
```

This shows all sites whose certificate ends in less than 14 days. 86400 is the number of seconds in a day.

Run the probe from another place than your servers, or it only proves that your server can reach itself.

### Jobs that end quickly

A backup runs for two minutes each night. There is no page to scrape afterwards. There are two ways:

- The **textfile collector** of the node exporter. The job writes a file with metrics into a folder, and the exporter offers its content. This is the simplest way for jobs that belong to one machine:

```bash
cat > /var/lib/node_exporter/backup.prom.tmp <<EOF
backup_last_success_timestamp_seconds $(date +%s)
backup_size_bytes 73400320
EOF
mv /var/lib/node_exporter/backup.prom.tmp /var/lib/node_exporter/backup.prom
```

The job writes to another name first and then renames the file, so the exporter never reads half a file.

- The **Pushgateway** receives metrics by push and keeps them until Prometheus scrapes it. It fits jobs that belong to no machine. It keeps the last value **forever**, so an old success looks fresh. Always push the time of the last success, and alert when it is too old.

Do not use the Pushgateway to turn normal services into push. You would lose `up`, and one gateway would become the weak point of everything.

### Writing a small exporter

If nothing exists, you can write one in 30 lines with a client library, which the next lesson shows. Fetch the numbers when Prometheus asks, not on a timer, and answer within some seconds. If the system behind it does not answer, report that with a metric such as `mydevice_up 0`.

### Exercise

A company has: ten Linux servers, a PostgreSQL database, a public website, and a nightly import on one of the servers. Say which exporter you use for each, and one thing you would watch.

### Solution

- Linux servers: the node exporter on each. Watch the free disk space.
- PostgreSQL: its exporter, with a read-only user. Watch the number of connections compared with the maximum.
- Website: the blackbox exporter from another location. Watch `probe_success` and the end of the certificate.
- Import: a file for the textfile collector with the time of the last success. Watch its age, with an alert if it is older than 26 hours. That leaves some room, because the job does not always take the same time.

### Key points

- An exporter translates the numbers of another system for Prometheus.
- Use `MemAvailable`, not `MemFree`.
- The blackbox exporter tests from outside and finds problems that inside metrics miss.
- Short jobs write a file for the textfile collector or push to the Pushgateway, always with the time of the last success.

### Questions

Question: What is an exporter?
Answer: A program that collects numbers from a system that does not offer Prometheus metrics itself, such as Linux or a database, and publishes them on a metrics page. Prometheus scrapes the exporter like any other target.

Question: When do you use the Pushgateway, and what is its danger?
Answer: For short batch jobs that end before a scrape and do not belong to one machine. It keeps the last pushed values forever, so a job that stopped running still looks fine. I push the time of the last success and alert on its age.

Question: All internal metrics are green, but users cannot open the site. How would you have noticed?
Answer: With a probe from outside, such as the blackbox exporter. It makes a real request through DNS, TLS and the load balancer. Internal metrics do not see an expired certificate or a wrong DNS entry.

## Instrumenting your own application
Exporters know nothing about your business. How many orders failed? How long does the payment provider take? Only your code knows that. Adding metrics to code is called **instrumentation**, and with a client library it is a few lines.

### Python as an example

```python
import time

from flask import Flask, g, request
from prometheus_client import Counter, Gauge, Histogram, make_wsgi_app
from werkzeug.middleware.dispatcher import DispatcherMiddleware

REQUESTS = Counter(
    "http_requests_total", "Handled requests.", ["method", "route", "status"]
)
DURATION = Histogram(
    "http_request_duration_seconds",
    "Time to answer a request.",
    ["route"],
    buckets=[0.01, 0.05, 0.1, 0.3, 0.5, 1, 2.5, 5],
)
QUEUE = Gauge("shop_queue_length", "Orders that wait for packing.")

app = Flask(__name__)
app.wsgi_app = DispatcherMiddleware(app.wsgi_app, {"/metrics": make_wsgi_app()})


@app.before_request
def start_timer():
    g.start = time.perf_counter()


@app.after_request
def record(response):
    route = request.url_rule.rule if request.url_rule else "unknown"
    REQUESTS.labels(request.method, route, response.status_code).inc()
    DURATION.labels(route).observe(time.perf_counter() - g.start)
    return response
```

The library `prometheus_client` keeps the numbers in memory and prints them at `/metrics`.

- Metrics are created **once**, at the top of the file. Creating them inside a function would fail at the second call.
- `inc()` adds 1 to a counter, `observe(x)` puts a value into a histogram, and a gauge has `set(x)`, `inc()` and `dec()`.
- `request.url_rule.rule` is the pattern `/orders/<id>`, not the real address, so the number of series stays small. Requests to unknown addresses all get `unknown`. Otherwise, a scanner that tries ten thousand addresses would create ten thousand series.

Many frameworks have a ready-made package for this part. Use it, and add your own metrics for the business.

### What to measure

For each service that answers requests, begin with three things, known by the letters **RED**: the **r**ate of requests, the **e**rrors, and the **d**uration. The two metrics above cover all of them.

For work in the background: the number of jobs done and failed, their duration, the length of the queue, and the time of the last success.

For each call to another system, measure the same three things from your side. When the checkout is slow, `payment_request_duration_seconds` tells you in seconds whether the provider is the reason.

For the business: orders, registrations, failed logins. These charts often show a problem first. If orders drop to zero while all servers are green, something is wrong.

### Labels with a fixed set

Decide the possible values before you add a label. Put a class instead of a detail: `error="timeout"` or `error="refused"` and not the text of the exception.

A series appears only when its first event happens. If no error has occurred yet, `http_requests_total{status="500"}` does not exist, and a query for it returns nothing instead of 0. For your most important label values, create the series at the start: `ORDERS.labels("failed")` without `inc()` makes it appear with 0.

### Several processes

A Python web server often runs several worker processes, each with its own memory. A scrape reaches one of them at random, and the counters jump up and down. The Python library has a mode for several processes that shares the numbers through files, and it is turned on with the variable `PROMETHEUS_MULTIPROC_DIR`. Programs in Go or Java run in one process and do not have this problem.

### Protecting the page

The page tells an attacker a lot: versions, routes, numbers of orders. Do not publish it. Offer it on a second port that only the internal network can reach, or block the path in the proxy.

### What it costs

An increment costs far less than a microsecond in compiled languages and little more in Python. So count generously, but be careful with labels. The cost is in the number of series, not in the number of events. One million requests per second still make one counter.

### The other way: OpenTelemetry

**OpenTelemetry** is a standard with libraries for metrics, logs and traces that is not tied to one product. Prometheus can receive metrics from it directly, if you start it with `--web.enable-otlp-receiver`. If your company already uses OpenTelemetry for traces, use it for metrics as well. If you only need metrics, the client library of Prometheus is simpler. The names differ: dots become underscores, and a unit is added, so `http.server.request.duration` appears by default as `http_server_request_duration_seconds`.

### Exercise

A function `charge(order)` calls a payment provider. It returns normally, raises `CardRefused`, or raises `TimeoutError`. Write the metrics and the code around the call, so that you can see the number per result and the duration.

### Solution

```python
from prometheus_client import Counter, Histogram

PAYMENTS = Counter("payment_requests_total", "Calls to the provider.", ["result"])
PAYMENT_TIME = Histogram(
    "payment_request_duration_seconds", "Time of a call to the provider."
)
for result in ("ok", "refused", "timeout"):
    PAYMENTS.labels(result)


def charge_and_measure(order):
    with PAYMENT_TIME.time():
        try:
            receipt = charge(order)
        except CardRefused:
            PAYMENTS.labels("refused").inc()
            raise
        except TimeoutError:
            PAYMENTS.labels("timeout").inc()
            raise
    PAYMENTS.labels("ok").inc()
    return receipt
```

`time()` measures the block, also when it raises. The loop creates all three series with 0. A refused card is a normal result and no fault of the system, so it has its own label value. An alert should look at `timeout` only.

### Key points

- Create metrics once at the start, then call `inc`, `observe` or `set`.
- Use the route pattern as a label, never the real address.
- Begin with rate, errors and duration for the service and for each call to another system.
- A series does not exist before its first use, so create important ones with 0.
- Do not make the metrics page public.

### Questions

Question: What do you measure first in a web service?
Answer: The rate of requests, the errors and the duration, per route. A counter with the labels method, route and status covers the first two, and a histogram the third. Then I add the same for calls to databases and other services, and some numbers of the business.

Question: Why should a label contain the route pattern and not the path of the request?
Answer: Paths contain ids, so each id would create new series, and the number has no limit. The pattern, such as /orders/:id, has a small fixed set of values. Details about a single request belong in logs or traces.

Question: Your error query returns nothing instead of zero. Why?
Answer: A series with labels exists only after its first event. If no error has happened since the start, there is no such series. I can create it at the start of the program, or write the query so that it handles the missing part, for example with `or vector(0)`.

Question: Counter values of a Python service jump up and down between scrapes. What is the cause?
Answer: The server runs several worker processes, each with its own counters, and every scrape reaches another one. The library has a multiprocess mode that combines them. Otherwise each process needs its own port as a separate target.

## A first Grafana dashboard
Prometheus has a simple graph page. For daily work, you want several charts on one screen, with clear titles and units, that open in a second. **Grafana** gives you that.

### Connecting the data source

Open `http://localhost:3000`. A new installation has the user `admin` with the password `admin` and asks you to change it. Then:

1. Go to Connections, Data sources, and add **Prometheus**.
2. Enter the address `http://prometheus:9090`.
3. Press **Save & test**.

A **data source** is a system that Grafana can ask. The address is opened by the **Grafana server**, not by your browser. With the Compose file from the earlier lesson, both run in one network, so the name `prometheus` is right and `localhost` is wrong. This is the most common mistake on the first day.

### Three words

- A **dashboard** is a page with charts.
- A **panel** is one chart, with one or more queries, a type and settings.
- The **time range** at the top right applies to all panels, for example the last hour.

### Building three panels

Create a dashboard, add a visualization, and choose the data source. Switch the query editor from Builder to Code to type PromQL.

**Panel 1: memory in use**, of the type Time series:

```promql
1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes
```

In the options on the right, set the title to "Memory in use", the unit to **Percent (0.0-1.0)**, the minimum to 0 and the maximum to 1. In the field Legend, write `{{instance}}`. Otherwise the legend shows the complete list of labels.

**Panel 2: requests per second**, also a time series:

```promql
sum by (handler) (rate(prometheus_http_requests_total[$__rate_interval]))
```

Set the unit to **requests/sec**. `$__rate_interval` is a variable that Grafana fills in with a fitting period. The function `rate` is explained in the next chapter.

**Panel 3: targets that are down**, of the type Stat:

```promql
count(up == 0) or vector(0)
```

Set thresholds: green for 0, and red from 1. Without the end `or vector(0)`, the panel would say "No data" when all is well, because an empty result is not zero.

Save the dashboard with a clear name. By default nothing is saved by itself, and a closed tab loses your changes.

### Choosing the type of panel

| Type | Good for |
|---|---|
| Time series | anything over time, the normal choice |
| Stat | one present number that everyone must see |
| Gauge | a number with a known maximum, such as disk space |
| Bar gauge | comparing one number over several servers |
| Table | details with several columns |
| Heatmap | histograms, the spread of durations |
| Logs | lines from a log system |

A gauge looks nice and shows little. It takes the space of a chart and has no history. When you doubt, use a time series.

### Settings that make a chart readable

- Give a **unit** always. `0.084` can be seconds or a share, and `84 ms` is clear.
- Begin the axis at 0 for amounts. If the axis starts at 95, a small movement looks like a disaster.
- Use thresholds only where a limit has a meaning.
- Few lines per chart. With 60 lines, nobody sees anything. Show the sum, or the five highest.
- Write a short description in the panel: what it shows, and what a bad value means.

### Ready-made dashboards

For common exporters, thousands of dashboards exist that you can import by number or as a JSON file. Try one for the node exporter: it shows in a minute what this exporter offers. But treat them as a collection of examples. Most have 50 panels, and during an outage you need five. Take the good panels and build your own.

### When a panel is empty

1. Is the time range right? Perhaps the data is older or newer.
2. Run the same query in the Explore page of Grafana, which is made for trying queries.
3. Remove parts of the query until something appears. Usually a label value is spelled differently.
4. Use the **Query inspector** in the panel. It shows the request and the answer of Prometheus.
5. Check in Prometheus whether the target is `UP`.

Grafana shows what the data source returns. An empty panel is almost always a question about the data.

### Exercise

Build a panel that shows the free disk space per server in percent, as a bar gauge, with a warning color below 20 and red below 10. Give the query and the settings. The metrics are `node_filesystem_avail_bytes` and `node_filesystem_size_bytes`, with the label `mountpoint`.

### Solution

```promql
node_filesystem_avail_bytes{mountpoint="/"}
  / node_filesystem_size_bytes{mountpoint="/"}
```

Type: bar gauge. Unit: Percent (0.0-1.0), minimum 0, maximum 1. Legend: `{{instance}}`. Thresholds: base color red, yellow from 0.1, green from 0.2. The filter for `/` avoids many lines for small special file systems. Under "Calculation", choose the last value, because you want the present state.

### Key points

- Grafana stores no metrics, it asks data sources, and the Grafana server opens the connection.
- Always set a title, a unit and a short legend.
- Time series is the normal panel, and Stat is for one number that matters now.
- For an empty panel, check the time range, then the query in Explore, then the target.

### Questions

Question: Does Grafana store the metrics that it shows?
Answer: No. It sends the query of each panel to a data source, such as Prometheus, when the dashboard is opened or refreshed. Grafana stores only its own things, such as dashboards, users and alert rules. If the data source has no data, the panel is empty.

Question: Grafana runs in a container, and the data source http://localhost:9090 does not work. Why?
Answer: The Grafana server makes the request, and inside its container localhost is the container itself. I use the name of the Prometheus container in the shared network, such as http://prometheus:9090.

Question: A Stat panel for the number of failed targets shows "No data" when everything is fine. How do you fix it?
Answer: The query count(up == 0) returns an empty result when nothing matches, and empty is not zero. Adding `or vector(0)` returns 0 in that case. Alternatively, the panel can be told to show a text or 0 for no value.
