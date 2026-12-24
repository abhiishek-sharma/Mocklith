---
title: First steps with metrics
level: basic
---

## What monitoring answers, and how Prometheus works
Your shop is online. A user writes that it was slow this morning. Was it? For everyone or for one person? Since when? What changed? Without records, you can only guess. **Monitoring** collects numbers about your system all the time, so that you can answer such questions and hear about problems before users write to you.

### Three kinds of signals

- **Metrics** are numbers over time: 340 requests per second, 71 percent memory. They are small, cheap to keep, and good for charts and alerts.
- **Logs** are text records of single events: "order 17 failed, card refused". They hold details and cost more.
- **Traces** follow one request through many services and show where the time went.

This course is about metrics. They tell you **that** something is wrong and **when** it started. Logs and traces then help to find out **why**.

### Two programs

**Prometheus** collects metrics, stores them, and answers questions in its own language, **PromQL**. It also checks rules and raises alerts. **Grafana** draws dashboards. It stores no metrics itself but asks Prometheus, and it can ask many other systems as well. **Alertmanager**, a third small program, sends the alerts to people.

```text
your app  /metrics  <---+
node exporter       <---+--- Prometheus ---> Alertmanager ---> chat, phone
database exporter   <---+        ^
                                 |
                              Grafana  <--- you
```

### Pull instead of push

Look at the direction of the arrows on the left. Your application does not send its numbers. It offers them on a small web page, usually at the path `/metrics`, and Prometheus fetches that page at a fixed interval, for example every 15 seconds. This is called **scraping**, and each address that it fetches is a **target**.

Pulling has good effects:

- Prometheus knows all its targets. If one does not answer, it knows that at once. With pushing, silence could mean "all is well" or "the server is dead".
- Your application does not need to know where the monitoring system is, and it does not slow down when monitoring is broken.
- You can open the page in a browser or start a second Prometheus on your laptop, without a change to the application.

It has limits too. Prometheus must be able to reach the target over the network. A job that runs for three seconds may be gone before the next scrape. For such jobs there is an extra program, which the lesson on exporters describes.

### What Prometheus is not

- It is not for exact counting, such as invoices. A scrape can be missed, and rates are estimates. Use your database for money.
- It is not for single events. "Which user got the error" is a question for logs.
- It is not made to keep years of data on one server by itself. A later chapter shows extensions for that.
- It does not repair anything. It tells you.

### Comparing the approaches

| Question | Prometheus | A classic check tool | A log system |
|---|---|---|---|
| Asks | how much, how fast, how often | does it answer, yes or no | what happened |
| Data | numbers with labels | states | text |
| Finds slow changes | well | badly | with effort |
| Cost grows with | number of time series | number of checks | amount of text |

You will often have more than one of them. The important point is to begin with the question and not with the tool.

### What is worth measuring

Beginners collect the processor load, because it is easy. Users do not feel processor load. Start with what they feel: how many requests come in, how many fail, how long they take. Then add what explains problems: memory, disk space, waiting jobs, connections to the database. If you can choose only three charts for a service, choose requests, errors and duration.

### Exercise

For each question, say whether metrics, logs or traces answer it best: (a) Did the error rate rise after the release at 14:00? (b) Why did the payment of order 5531 fail? (c) Which of the six services in the checkout makes it slow? (d) Will the disk be full before the weekend?

### Solution

(a) Metrics: a number over time, compared before and after 14:00. (b) Logs: one event with its details. (c) Traces: they split the time of one request over the services. (d) Metrics: free space over time shows the trend. In practice you begin with a metric, and the metric leads you to the right log or trace.

### Key points

- Prometheus pulls metrics from targets, stores them and checks alert rules, and Grafana draws them.
- Pulling shows at once when a target does not answer.
- Metrics tell you that and when, and logs and traces tell you why.
- Measure first what users feel: requests, errors and duration.

### Questions

Question: Why does Prometheus pull metrics instead of letting applications push them?
Answer: Prometheus then knows the list of targets, so a target that does not answer is noticed at once. Applications need no knowledge of the monitoring system and are not slowed down by it. Anyone can look at the metrics page by hand. The price is that Prometheus must reach the target, and very short jobs need another way.

Question: What is the difference between metrics, logs and traces?
Answer: Metrics are numbers over time and are cheap, so they fit alerts and trends. Logs are records of single events with details. Traces show the path of one request through several services with the time of each step.

Question: Would you use Prometheus to count invoices for billing? Why or why not?
Answer: No. Scrapes can be missed, counters restart, and rates are estimates, so the numbers are close but not exact. Billing needs exact records from a database. Prometheus is right for seeing trends and problems.

Question: What are the roles of Prometheus, Grafana and Alertmanager?
Answer: Prometheus collects and stores the metrics, answers queries and decides when an alert fires. Grafana shows dashboards by querying Prometheus and other sources. Alertmanager receives the alerts, groups them, and sends them to the right people.

## Installing Prometheus and scraping a first target
The quickest way to learn Prometheus is to run it on your laptop and let it watch the laptop itself. You need Docker for this lesson. Without Docker, you can download the single program file for your system, and the configuration is the same.

### The files

Make a folder with two files. The first starts three programs:

```yaml
# compose.yaml
services:
  prometheus:
    image: prom/prometheus:v3.5.0
    ports: ["127.0.0.1:9090:9090"]
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - promdata:/prometheus

  node:
    image: prom/node-exporter:v1.9.1

  grafana:
    image: grafana/grafana:12.1.0
    ports: ["127.0.0.1:3000:3000"]

volumes:
  promdata:
```

The **node exporter** reads numbers of a machine, such as memory and disk, and offers them for Prometheus. In a container, it sees only a part of the real machine, which is enough for learning.

The second file is the configuration of Prometheus:

```yaml
# prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]

  - job_name: node
    static_configs:
      - targets: ["node:9100"]
        labels:
          env: dev
```

- `scrape_interval` says how often targets are fetched. If you leave it out, it is one minute.
- `evaluation_interval` says how often rules are checked. You have none yet.
- A **job** is a group of targets with the same purpose. Each single target is an **instance**.
- `static_configs` is a fixed list. Give the host and port, without `http://` and without a path. The path is `/metrics`, and `metrics_path` changes it.
- `labels` adds your own labels to everything that comes from these targets.

Prometheus also scrapes itself. That is normal, because it offers its own metrics.

### Starting and looking

```bash
docker compose up -d
docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml
```

`promtool` comes with Prometheus and checks files. Then open `http://localhost:9090` and go to the page **Target health** in the Status menu. Both targets should be `UP`. If one is `DOWN`, the page shows the error of the last scrape:

| Error | Meaning |
|---|---|
| `connection refused` | nothing listens on this port, or only on localhost of another machine |
| `no such host` | the name is wrong or not known in this network |
| `context deadline exceeded` | the target answered too slowly, or a firewall drops the packets |
| `server returned HTTP status 404` | wrong path |
| `server returned HTTP status 401` | the target wants a login |

> Inside a container, `localhost` is the container itself. If your application runs on the laptop, Prometheus in the container must use `host.docker.internal:8080` on Docker Desktop, not `localhost:8080`.

### The first queries

Go to the query page, type `up` and press Execute:

```text
up{instance="localhost:9090", job="prometheus"}   1
up{env="dev", instance="node:9100", job="node"}   1
```

`up` is made by Prometheus itself for each target: 1 if the last scrape worked, 0 if not. The labels `job` and `instance` are added to every metric of a target. Stop the exporter with `docker compose stop node`, wait 15 seconds, and run the query again. The value is now 0. Start it again afterwards.

Try some more, and switch between the views Table and Graph:

- `node_memory_MemAvailable_bytes` is a value that goes up and down.
- `node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes` is a share between 0 and 1.
- `prometheus_http_requests_total` is a list of counters, one per path and status.

### Changing the configuration

After a change in `prometheus.yml`, Prometheus must read it again. A restart works. Without a restart, send the signal HUP to the process:

```bash
docker compose kill -s SIGHUP prometheus
```

If you start Prometheus with the option `--web.enable-lifecycle`, a `POST` request to `/-/reload` does the same. If the new file has an error, Prometheus keeps the old configuration and writes the error into its log. So look at the log, or at the metric `prometheus_config_last_reload_successful`, which should be 1.

### Where the data lives

Prometheus stores data in its folder, here the volume `promdata`. By default it keeps 15 days. The option `--storage.tsdb.retention.time=30d` changes that.

### Exercise

Your application runs on two servers, `app1.example.com` and `app2.example.com`, on port 8000, with its metrics at the path `/internal/metrics`. Write the job. It should be fetched every 30 seconds and carry the label `team: shop`.

### Solution

```yaml
scrape_configs:
  - job_name: shop
    scrape_interval: 30s
    metrics_path: /internal/metrics
    static_configs:
      - targets:
          - app1.example.com:8000
          - app2.example.com:8000
        labels:
          team: shop
```

An interval on a job beats the global one. Both servers are instances of one job, because they do the same work, so a query for `job="shop"` finds both.

### Key points

- A job is a group of equal targets, and an instance is one of them.
- The page Target health shows why a scrape fails.
- `up` is 1 or 0 for every target, and Prometheus creates it by itself.
- A broken configuration is not loaded, and the old one stays active.

### Questions

Question: What does the metric up tell you, and where does it come from?
Answer: Prometheus writes it after each scrape of a target: 1 if the scrape worked and 0 if it failed. It says whether the metrics page could be fetched. It does not prove that the application works well for users.

Question: A target is DOWN with "connection refused", but you can open the page on the server itself. What do you check?
Answer: The application may listen only on 127.0.0.1, so it is not reachable from outside. I check the address it listens on, the port in the configuration, and firewalls. If Prometheus runs in a container, localhost in its configuration means the container.

Question: You changed prometheus.yml, but nothing is different. What are possible reasons?
Answer: Prometheus reads the file only at the start or after a reload. Or the reload failed because of an error in the file, and the old configuration is still active. I check the log and `prometheus_config_last_reload_successful`, and run `promtool check config`.

## Metrics, labels and time series
Open the metrics page of any target in a browser, and you see plain text. To ask good questions later, you need to know exactly what these lines mean.

### The text format

```text
# HELP shop_orders_total Orders that were received.
# TYPE shop_orders_total counter
shop_orders_total{method="card",country="IN"} 1834
shop_orders_total{method="card",country="DE"} 412
shop_orders_total{method="cash",country="IN"} 97
# HELP shop_queue_length Orders that wait for packing.
# TYPE shop_queue_length gauge
shop_queue_length 7
```

- `HELP` describes the metric for people, and `TYPE` names its type.
- Each other line is one value: the name, the **labels** in curly brackets, and the present number.
- There is no time in the line. Prometheus uses the time of the scrape.

### A time series

A **label** is a pair of a name and a value, such as `country="IN"`. The metric name together with all its labels identifies one **time series**: a list of numbers with their times. The page above has four series. After three scrapes, Prometheus has stored:

```text
shop_orders_total{method="card",country="IN"}
    10:00:00  1834
    10:00:15  1836
    10:00:30  1841
```

One number with its time is a **sample**. If any label value is different, it is another series. `country="IN"` and `country="in"` are two different series.

Inside, the name is a label too, called `__name__`. So `shop_queue_length` and `{__name__="shop_queue_length"}` mean the same.

### Why labels are useful

Without labels, you would need the names `shop_orders_card_india`, `shop_orders_card_germany` and so on, and one query per name. With labels, you have one metric and can ask in many ways:

- all orders: add all series
- orders per country: add, but keep `country`
- only cash: filter with `method="cash"`

Prometheus adds two labels to each series when it scrapes: `job` and `instance`. They come from the configuration, so the application must not set them.

### Labels multiply

The number of series is the product of the values that appear together:

```python
methods, countries, servers = 3, 40, 10
print("orders:", methods * countries * servers)

users = 50_000
print("with a user label:", methods * countries * servers * users)
```

Output:
```text
orders: 1200
with a user label: 60000000
```

The number of series is called **cardinality**. Prometheus holds all active series in memory, so 60 million would bring it down. This gives the most important rule for labels: use only values from a **small and fixed set**. Method, status, region and version are fine. User numbers, email addresses, order numbers, full web addresses and error texts are not. They belong in logs.

### Names

Good names follow some habits, and people can then guess them:

| Rule | Example |
|---|---|
| begin with the application or area | `shop_`, `http_`, `node_` |
| use base units, and name them | `_seconds`, `_bytes`, not milliseconds or megabytes |
| counters end with `_total` | `shop_orders_total` |
| ratios go from 0 to 1 | `disk_used_ratio` |
| one metric has one meaning and one unit | the sum over all labels makes sense |

The last rule is a good test. If `pool_connections{state="max"}` and `pool_connections{state="used"}` are one metric, the sum of both means nothing. Make two metrics.

Classic names use letters, digits, `_` and, for recording rules, `:`. Current versions of Prometheus also accept other characters, such as dots, which then need quotes in queries: `{"http.server.duration"}`. Stay with the classic form unless data comes from a system with dots.

### Two servers, one question

If ten servers run the same application, each has its own page with its own numbers. A counter on server 1 knows nothing about server 2. To get the total, you add in the query. So never look at one instance and think that it is the whole service.

### Exercise

A developer suggests: `request_time_ms{url="/orders/8812?sort=date", user="asha@example.com", status="200"}`. Name everything that you would change, and write a better version.

### Solution

- The unit should be seconds, and the name should say so.
- The name needs a prefix, such as `http_request_duration_seconds`.
- `url` contains order numbers and parameters, so it has no fixed set of values. Use the pattern of the route.
- `user` is private data and has a huge number of values. Remove it.

```text
http_request_duration_seconds{route="/orders/:id",method="GET",status="200"}
```

How to store a duration, not as one number but as a histogram, is the subject of the next lesson.

### Key points

- A name with a set of labels identifies one time series, and a new label value makes a new series.
- The number of series is the product of the label values.
- Labels take values from small, fixed sets, never users, addresses or numbers of orders.
- Use base units, and end counters with `_total`.

### Questions

Question: What identifies a time series in Prometheus?
Answer: The metric name and the complete set of labels with their values. If one label value differs, it is another series. The labels job and instance are added at the scrape.

Question: What is cardinality, and why does it matter?
Answer: It is the number of different time series. It grows as the product of the label values, and each active series needs memory and an entry in the index. A label with many values, such as a user number, can create millions of series and bring Prometheus down.

Question: When should something be a label, and when a separate metric?
Answer: If adding up or averaging over the values makes sense, such as requests per status, it is a label. If the values mean different things, such as the maximum and the used size of a pool, they are separate metrics.

## Counters, gauges, histograms and summaries
Every metric has a type. The type decides which questions you can ask, and choosing the wrong one is a mistake that cannot be repaired later in a query.

### Counter

A **counter** only goes up. It starts at 0 when the program starts and counts events: requests, errors, bytes sent.

```text
http_requests_total{status="200"} 18422
http_requests_total{status="500"} 31
```

The number itself says little: 18422 requests since when? What you want is the speed: how many per second now? The function `rate` gives that, and a later chapter explains it. When the program restarts, the counter begins at 0 again. PromQL recognizes this and corrects it.

### Gauge

A **gauge** goes up and down. It shows a present state: memory in use, waiting jobs, temperature, open connections.

```text
shop_queue_length 7
process_resident_memory_bytes 1.42336e+08
```

You can use a gauge directly in a chart. Prometheus sees only the value at the moment of the scrape. A short peak between two scrapes is invisible. If peaks matter, count events with a counter as well, or let the program record the maximum.

A special gauge stores a time, for example of the last successful backup: `backup_last_success_timestamp_seconds`. In a query, `time() - backup_last_success_timestamp_seconds` is its age. This is better than storing the age itself, because it goes on growing when the backup program is dead.

### Histogram

How long do requests take? One number is not enough, because the average hides the slow ones. A **histogram** counts events in **buckets**:

```text
http_request_duration_seconds_bucket{le="0.1"} 900
http_request_duration_seconds_bucket{le="0.5"} 980
http_request_duration_seconds_bucket{le="1"} 995
http_request_duration_seconds_bucket{le="+Inf"} 1000
http_request_duration_seconds_sum 87.4
http_request_duration_seconds_count 1000
```

`le` means "less than or equal". 900 requests took at most 0.1 seconds, 980 at most 0.5 seconds. Each bucket contains all smaller ones, so the numbers never go down. `+Inf` contains everything. `_sum` is the total of all durations and `_count` the number of requests. All of these are counters.

```python
buckets = [(0.1, 900), (0.5, 980), (1.0, 995), (float("inf"), 1000)]
total = buckets[-1][1]
before = 0
for limit, count in buckets:
    print(f"up to {limit}s: {count - before} requests, {count / total:.1%} so far")
    before = count
print("average:", 87.4 / total)
```

Output:
```text
up to 0.1s: 900 requests, 90.0% so far
up to 0.5s: 80 requests, 98.0% so far
up to 1.0s: 15 requests, 99.5% so far
up to infs: 5 requests, 100.0% so far
average: 0.0874
```

The average of 87 milliseconds looks fine. The buckets show that 5 requests took more than a second.

You choose the limits in the code. Put one at the value that you promise. If the goal is "95 percent within 300 milliseconds", you need a bucket at 0.3. Each bucket is one more series, so 10 to 15 are common.

A newer kind, the **native histogram**, needs no chosen limits. It stores many fine buckets in one single series. The lesson on percentiles returns to it.

### Summary

A **summary** lets the program calculate percentiles itself:

```text
http_request_duration_seconds{quantile="0.95"} 0.42
```

It looks simple, but it has a hard limit: you cannot combine the values of several servers. The average of ten 95th percentiles is not the 95th percentile of all requests. With a histogram, you add the buckets first and calculate afterwards. So choose histograms unless you have a special reason.

### Choosing

| Question | Type |
|---|---|
| How many so far, how many per second? | counter |
| How much right now? | gauge |
| How are values spread, how slow are the slowest 5 percent? | histogram |
| When did it last work? | gauge with a time |
| Which version runs? | gauge with the value 1 and the version as a label |

The last row is called an **info metric**: `shop_build_info{version="2.4.0"} 1`. A number can not hold a text, so the text is in a label.

### A common mistake

Do not use a gauge for things that you count. A gauge "requests in the last minute" loses everything between scrapes, and you can never ask for the last hour. A counter keeps it all: any period can be calculated from it later. If a scrape is missed, a counter loses nothing, because the next value contains the missed part.

### Exercise

Choose the type and a name: (a) emails sent, (b) free places in a thread pool, (c) size of uploaded files, (d) time of the last import.

### Solution

(a) A counter, `mail_sent_total`, perhaps with a label for success or failure. (b) A gauge, `worker_threads_idle`. (c) A histogram, `upload_size_bytes`, with buckets such as 100 kB, 1 MB, 10 MB, because the spread is interesting. (d) A gauge with a time, `import_last_success_timestamp_seconds`, set only when an import succeeds.

### Key points

- Counters go up and are read with `rate`, gauges show the present state.
- Histograms count values in buckets, and each bucket includes the smaller ones.
- Percentiles from summaries cannot be combined over servers, those from histograms can.
- Store the time of the last success, not its age.

### Questions

Question: Counter or gauge for the number of waiting jobs, and for the number of finished jobs?
Answer: Waiting jobs go up and down, so they are a gauge. Finished jobs only grow, so they are a counter, and its rate shows the speed of the work.

Question: What does le="0.5" in a histogram mean?
Answer: The bucket counts all observations that were less than or equal to 0.5. Buckets are cumulative, so it also contains everything from the smaller buckets. The count between two limits is the difference of two buckets.

Question: Why are histograms usually better than summaries?
Answer: Buckets are counters, so I can add them over all servers and then calculate any percentile, also for a new question later. A summary has fixed percentiles per server that cannot be combined. The price of a histogram is that its exactness depends on the bucket limits.

Question: Why is a counter better than a gauge that holds "requests in the last minute"?
Answer: A counter loses nothing between scrapes, because each value contains all events so far. From it I can calculate the rate for any period. The gauge fixes the period and misses data when a scrape fails.
