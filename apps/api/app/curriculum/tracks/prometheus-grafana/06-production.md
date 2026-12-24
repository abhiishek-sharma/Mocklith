---
title: Prometheus in production
level: advanced
---

## Service discovery and relabeling
A fixed list of targets works for five servers. In a cloud, servers come and go every hour. **Service discovery** asks another system, such as Kubernetes or a cloud API, for the present list. **Relabeling** then decides which targets you want and which labels they get.

### Discovery

| Configuration | Source |
|---|---|
| `static_configs` | the file itself |
| `file_sd_configs` | JSON or YAML files, read again when they change |
| `http_sd_configs` | a web address that returns a list |
| `kubernetes_sd_configs` | the Kubernetes API |
| `ec2_sd_configs` and others | clouds |
| `dns_sd_configs`, `consul_sd_configs` | DNS records, Consul |

`file_sd_configs` is the simplest bridge to your own system: any script can write the file.

```yaml
# targets/web.yml
- targets: ["web1.example.com:9100", "web2.example.com:9100"]
  labels:
    datacenter: north
```

### What discovery delivers

Discovery gives each target a set of labels whose names begin with `__meta_`. For a cloud server these are its tags, its type, its zone. Labels that begin with two underscores are removed before the data is stored. So if you want to keep something, you must copy it to a normal label. The page Service discovery in Prometheus shows all of them for each target.

Three special labels control the scrape itself: `__address__` (host and port), `__metrics_path__` and `__scheme__`.

### Relabel rules

A rule takes the values of some labels, joins them with `;`, compares them with a regular expression, and does something:

```yaml
scrape_configs:
  - job_name: cloud-servers
    ec2_sd_configs:
      - region: eu-central-1
    relabel_configs:
      - source_labels: [__meta_ec2_tag_monitoring]
        regex: "on"
        action: keep
      - source_labels: [__meta_ec2_tag_role]
        target_label: role
      - source_labels: [__meta_ec2_private_ip]
        regex: (.*)
        replacement: $1:9100
        target_label: __address__
      - source_labels: [__meta_ec2_tag_Name]
        target_label: instance
```

1. Keep only servers whose tag `monitoring` is `on`. All others are dropped.
2. Copy the tag `role` to a label. The default action is `replace`, and the defaults are `regex: (.*)` and `replacement: $1`, so this is a plain copy.
3. Build the address from the private IP and the port of the node exporter.
4. Use the name of the server as `instance`, because people know it better than an IP.

| Action | Effect |
|---|---|
| `replace` | writes `replacement` into `target_label` if the expression matches |
| `keep`, `drop` | keeps or removes the whole target or sample |
| `labelmap` | copies many labels whose names match |
| `labeldrop`, `labelkeep` | removes or keeps labels by name |
| `hashmod` | spreads targets over several Prometheus servers |

Expressions must match the complete value, as in PromQL.

### Two moments

- `relabel_configs` works on **targets, before** the scrape. It decides what is scraped.
- `metric_relabel_configs` works on **samples, after** the scrape and before storing. It decides what is kept:

```yaml
metric_relabel_configs:
  - source_labels: [__name__]
    regex: go_gc_.*|http_request_size_bytes_bucket
    action: drop
  - regex: request_id
    action: labeldrop
```

The first rule throws away metrics that nobody uses. The second removes a label. Be careful: if two series differ only in the removed label, they become the same series, and the scrape reports duplicates.

Dropping after the scrape saves storage, not the work of the target or the network. It is an emergency brake. The better place for a correction is the application.

### Labels that already exist

If the target itself sends a label `job` or `instance`, Prometheus keeps its own and renames that of the target to `exported_job`. With `honor_labels: true`, the label of the target wins. This is right for the Pushgateway and for a federation, where the original labels matter, and wrong for nearly everything else.

### Exercise

Discovery finds servers with the labels `__meta_ec2_tag_role` and `__meta_ec2_tag_env`. You want only those with the role `web` or `api`, not in the environment `test`, and a label `service` with the form `prod-web`. Write the rules.

### Solution

```yaml
relabel_configs:
  - source_labels: [__meta_ec2_tag_role]
    regex: web|api
    action: keep
  - source_labels: [__meta_ec2_tag_env]
    regex: test
    action: drop
  - source_labels: [__meta_ec2_tag_env, __meta_ec2_tag_role]
    separator: "-"
    target_label: service
```

The rules run from top to bottom. In the last one, the two values are joined with `-` instead of `;`, and the default rule copies the result. The tool `promtool check service-discovery prometheus.yml cloud-servers` shows the result without starting a server.

### Key points

- Discovery lists the targets with `__meta_` labels, and relabeling filters and names them.
- `relabel_configs` runs before the scrape, and `metric_relabel_configs` after it.
- Labels with two underscores at the beginning are not stored.
- `keep` and `drop` use expressions that match the whole value.

### Questions

Question: What is the difference between relabel_configs and metric_relabel_configs?
Answer: The first works on targets before the scrape and decides whether and how they are scraped. The second works on every sample after the scrape, before it is stored, and is used to drop metrics or labels. The second cannot see the __meta_ labels.

Question: A new server does not appear among the targets. How do you find out why?
Answer: I open the page Service discovery. If the server is missing there, the discovery does not see it, for example because of rights or the region. If it is listed as dropped, I compare its __meta_ labels with my keep and drop rules.

Question: What does honor_labels do?
Answer: It decides who wins when a target sends labels such as job or instance itself. By default Prometheus keeps its own and renames the others to exported_job. With honor_labels: true, the labels from the target stay, which is needed for the Pushgateway and federation.

## Prometheus in Kubernetes
In Kubernetes, pods get new addresses all the time, so discovery is a must. Most teams do not write the configuration by hand, but use an operator that creates it from Kubernetes objects.

### Where the metrics come from

| Source | Gives | Example |
|---|---|---|
| your pods | metrics of the application | `http_requests_total` |
| kubelet with cAdvisor | use of resources per container | `container_memory_working_set_bytes` |
| kube-state-metrics | the state of objects | `kube_deployment_status_replicas_available` |
| node exporter | the machines | `node_memory_MemAvailable_bytes` |
| the control plane | API server, scheduler, etcd | `apiserver_request_total` |

People often confuse the second and the third. cAdvisor says how much memory a container **uses**. **kube-state-metrics** reads the Kubernetes API and says what **should** be and what **is**: wanted and available replicas, restarts, limits. It does not measure any use.

There is one more component, `metrics-server`. It holds only the present values for `kubectl top` and for the autoscaler, without history. It does not replace Prometheus.

### The Prometheus Operator

The chart `kube-prometheus-stack` installs Prometheus, Alertmanager, Grafana, the exporters, and many finished rules. Its core is the **Prometheus Operator**. It knows new kinds of objects:

| Kind | Meaning |
|---|---|
| `Prometheus`, `Alertmanager` | a server that the operator runs |
| `ServiceMonitor` | scrape the pods behind these Services |
| `PodMonitor` | scrape these pods directly |
| `PrometheusRule` | recording and alerting rules |
| `Probe` | checks with the blackbox exporter |

A team brings its own objects with its application:

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: shop
  labels:
    release: monitoring
spec:
  selector:
    matchLabels:
      app.kubernetes.io/name: shop
  endpoints:
    - port: http
      path: /metrics
      interval: 30s
```

The operator sees it, changes the configuration of Prometheus, and starts a reload.

### When the target does not appear

This is the most common question in Kubernetes monitoring. Four links must fit:

1. The `Prometheus` object selects ServiceMonitors by labels (`serviceMonitorSelector`). With the usual chart, the label `release` must have the name of the Helm release. If it is missing, nothing happens and no error appears.
2. The ServiceMonitor must be in a namespace that Prometheus looks at.
3. `selector` must match the labels of the **Service**, not those of the pods.
4. `port` is the **name** of the port in the Service, not its number.

Then look at the page Target health. If the target is there but `DOWN`, a NetworkPolicy may block the way from the namespace of Prometheus.

### Useful queries

Memory of each container as a share of its limit:

```promql
sum by (namespace, pod, container) (
  container_memory_working_set_bytes{container!=""}
)
/
sum by (namespace, pod, container) (
  kube_pod_container_resource_limits{resource="memory"}
)
```

Containers that are slowed down by their processor limit:

```promql
sum by (namespace, pod) (rate(container_cpu_cfs_throttled_periods_total[5m]))
  / sum by (namespace, pod) (rate(container_cpu_cfs_periods_total[5m]))
  > 0.25
```

Deployments without enough pods, and containers that restart:

```promql
kube_deployment_spec_replicas
  != kube_deployment_status_replicas_available

increase(kube_pod_container_status_restarts_total[1h]) > 3
```

`container!=""` in the first query removes the totals that cAdvisor adds for each pod. Without it, you count twice.

### Pods without a Service

Some teams use annotations such as `prometheus.io/scrape: "true"` on pods. This is only a convention: it works if the configuration of Prometheus contains relabel rules for it. The operator ignores these annotations by default. In the operator world, use a `PodMonitor`.

### Size and place

Prometheus needs a volume that survives a restart. Set a memory request that fits the number of series. Each new pod creates new series, because its name is a label. So clusters with many releases per day have many more series than you would think. Run Prometheus, if possible, on nodes that do not carry the largest applications, or it dies together with them.

### Exercise

You created the ServiceMonitor above, but Prometheus shows no target. `kubectl get service shop -o yaml` shows the label `app: shop` and a port without a name, with the number 8000. Name the two mistakes and correct the Service.

### Solution

The selector looks for `app.kubernetes.io/name: shop`, but the Service has only `app: shop`. And `port: http` is a name that no port has.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: shop
  labels:
    app.kubernetes.io/name: shop
spec:
  selector:
    app: shop
  ports:
    - name: http
      port: 8000
```

Check also whether the ServiceMonitor has the label that the Prometheus object asks for, with `kubectl get prometheus -A -o yaml | grep -A5 serviceMonitorSelector`.

### Key points

- cAdvisor measures the use of containers, and kube-state-metrics reports the state of objects.
- The operator turns ServiceMonitor and PrometheusRule objects into configuration.
- A ServiceMonitor matches labels of the Service and the name of the port.
- A ServiceMonitor without the label that Prometheus selects is ignored without an error.

### Questions

Question: What is the difference between kube-state-metrics and cAdvisor?
Answer: kube-state-metrics turns the state of Kubernetes objects into metrics, such as wanted replicas, restarts and limits. cAdvisor, inside the kubelet, measures what containers use, such as memory and CPU. For "used memory as a share of the limit", I need both.

Question: Your ServiceMonitor exists, but there is no target. What do you check?
Answer: Whether it has the label that the Prometheus object selects and is in a watched namespace, whether its selector matches the labels of the Service, whether the port name exists in the Service, and whether the Service has endpoints. If the target is there but down, I look at the path, the port and network policies.

Question: Does metrics-server replace Prometheus?
Answer: No. It keeps only the latest CPU and memory values in memory, for kubectl top and the autoscaler. It has no history, no other metrics and no alerts.

## Cardinality: finding and stopping too many series
On Tuesday, Prometheus is killed for using too much memory. It starts, reads its data for ten minutes, and is killed again. The cause is nearly always the same: somebody added a label with many values.

### Why series cost memory

Prometheus keeps the newest part of every active series in memory, together with an index from labels to series. Each active series needs some kilobytes. One million series need several gigabytes. The number of samples per series matters much less.

There are two forms of the problem:

- **High cardinality**: very many series at the same time, for example a label with the user number.
- **Churn**: series are replaced again and again. With each release, all pods get new names, so all series are new. At one moment there are few, but over a day there are many, and queries over a day must read them all.

### Finding the cause

The page **TSDB status** in Prometheus lists the metrics with the most series and the labels with the most values. It needs no query, so it works also under load. With PromQL:

```promql
prometheus_tsdb_head_series

topk(10, count by (__name__) ({__name__=~".+"}))

count(count by (route) (http_requests_total))
```

The first is the number of active series, the second lists the ten largest metrics, and the third counts the values of one label. The second is expensive, because it touches everything. On a server that is nearly dead, do not run it.

To see which target delivers most, use a metric that Prometheus writes for each scrape:

```promql
topk(10, scrape_samples_scraped)
topk(10, sum by (job) (rate(scrape_series_added[1h])))
```

The second line shows churn: which jobs constantly add new series.

### Estimating before you add a label

```python
label_values = {"route": 40, "method": 4, "status": 8, "instance": 12}
buckets = 12

series = 1
for name, values in label_values.items():
    series *= values
print("counter:", series)

histogram = 40 * 4 * 12 * (buckets + 2)
print("histogram without status:", histogram)
print("with status:", histogram * 8)
```

Output:
```text
counter: 15360
histogram without status: 26880
with status: 215040
```

The product is the upper limit, because not all combinations occur. But the example shows where the danger lies: histograms multiply everything by the number of buckets, plus two for `_sum` and `_count`. So give histograms fewer labels than counters.

### Stopping it now

1. Drop the metric or the label with `metric_relabel_configs`, and reload.
2. If Prometheus cannot start because of its memory, give it more memory for the moment, or move the folder of the write-ahead log away. The second way loses the last hours.
3. Then correct the application, and remove the emergency rule.

The old series stay on disk until their time is over, but after some hours they leave the memory.

### Preventing it

Limits per job stop one team from harming all:

```yaml
scrape_configs:
  - job_name: shop
    sample_limit: 20000
    label_limit: 30
    label_value_length_limit: 200
```

If a scrape delivers more than `sample_limit` samples, the **whole scrape** counts as failed and `up` becomes 0. That is hard, but it protects the server, and an alert on `up == 0` tells the team at once.

Alerts should warn earlier: when `prometheus_tsdb_head_series` grows by 30 percent in a day, and when `scrape_samples_scraped` of a job comes near its limit. And teach the rule in code reviews: can this label have more than a hundred values?

### Where the details go

| Question | Place |
|---|---|
| Which user had the error? | log, with the user number as a field |
| Why was this one request slow? | trace |
| Which customers cause most load? | logs or an analytics database, or a metric for the top ten that the application calculates |
| How many errors per type? | metric, with a small fixed set of types |

### Exercise

`count by (__name__)` shows that `http_request_duration_seconds_bucket` has 900,000 series. There are 20 instances, 15 buckets, 5 methods. How many different values does the label `path` have, about? What is the likely mistake, and what do you do?

### Solution

20 * 15 * 5 = 1500 series per path, and 900,000 / 1500 = 600 paths, if every combination occurs. In truth not all do, so there are even more. The service probably has 30 routes, so real addresses with ids are in the label.

First stop it with a rule that drops this metric, or that replaces numbers in the path:

```yaml
metric_relabel_configs:
  - source_labels: [path]
    regex: "/orders/[0-9]+"
    replacement: /orders/:id
    target_label: path
```

This rule makes many series of one scrape equal, so Prometheus would report duplicate samples and keep only one of them. The numbers are then wrong. So as an emergency step, dropping is more honest. The real correction is in the code: use the pattern of the route.

### Key points

- Memory depends on the number of active series, not on the traffic.
- TSDB status shows the largest metrics and labels.
- Histograms multiply all labels by the number of buckets.
- `sample_limit` protects the server from one bad target.
- Users, ids and free text belong in logs and traces.

### Questions

Question: Prometheus is killed again and again because of its memory. What do you do?
Answer: I look at the TSDB status page or the head series metric to find the metric with the most series, and at which job delivers it. I drop it with metric_relabel_configs, give the server enough memory to start, and then have the label corrected in the application. Afterwards I set a sample_limit.

Question: What is churn in Prometheus, and why is it a problem?
Answer: Series are constantly replaced by new ones, for example because the pod name is a label and pods change with each release. The number at one moment is normal, but the total over a day is large. That needs memory and makes queries over long periods slow.

Question: What happens when a target exceeds its sample_limit?
Answer: The complete scrape is treated as failed. No samples of it are stored, and up is 0. So the server is protected, and the team notices it through the alert for failed targets.

## Inside the storage: samples, blocks and the write-ahead log
How can one server store a hundred thousand numbers per second? And what happens to the newest ones when the power fails? The storage of Prometheus is called **TSDB**, time series database. Knowing it helps you to choose sizes and to understand strange effects.

### The way of a sample

1. A scrape delivers samples.
2. Each is written to the **write-ahead log** (WAL) on disk, a file that only grows at its end.
3. At the same time, it goes into the **head block** in memory, into the **chunk** of its series. A chunk holds up to about 120 samples.
4. Every two hours, the oldest two hours of the head are written to disk as a **block**.
5. Later, small blocks are joined into larger ones. This is **compaction**.
6. Blocks that are older than the retention are deleted as a whole.

If Prometheus crashes, it reads the WAL at the next start and builds the head again. That is why a restart of a large server can take minutes, and queries do not work during that time.

### On disk

```text
data/
  01JF3K.../            a block, for a fixed period
    chunks/000001       the compressed samples
    index               from labels to series
    meta.json           period and statistics
    tombstones          marks for deleted data
  chunks_head/          full chunks of the head
  wal/00000123          the write-ahead log
```

A block never changes. So deleting single series only writes marks into `tombstones`, and the space is free after the next compaction. For the same reason, it is easy to copy blocks to other storage, and the systems of the next lesson do that.

### Why it is so small

Two neighbors in a series are similar. The times are 15 seconds apart, again and again, so Prometheus stores only the difference of the differences, which is mostly 0. Of the values, it stores only the bits that changed:

```python
times = [1000, 1015, 1030, 1045, 1061, 1076]
deltas = [b - a for a, b in zip(times, times[1:])]
second = [b - a for a, b in zip(deltas, deltas[1:])]
print(deltas)
print(second)
```

Output:
```text
[15, 15, 15, 16, 15]
[0, 0, 1, -1]
```

A zero needs a single bit. In practice, a sample of 16 bytes shrinks to about 1 to 2 bytes. So the disk is seldom the problem:

```python
series, interval, days, bytes_per_sample = 500_000, 15, 30, 1.5
samples_per_second = series / interval
size = samples_per_second * 86_400 * days * bytes_per_sample
print(round(samples_per_second), "samples per second")
print(round(size / 1024**3), "GiB")
```

Output:
```text
33333 samples per second
121 GiB
```

Half a million series for 30 days need about 120 GiB, plus some room for the compaction.

### The index

How does Prometheus find `{job="shop", status="500"}` among half a million series? For each pair of label and value, the index has a sorted list of series numbers, a **posting list**. The query reads both lists and keeps the numbers that are in both. So a matcher with `=` is very fast. A regular expression such as `=~".*error.*"` must first be compared with all values of the label. `!=` alone selects nearly everything. Begin each query with an exact `job` or name.

### Settings

| Option | Meaning |
|---|---|
| `--storage.tsdb.path` | the folder, on a local disk |
| `--storage.tsdb.retention.time=30d` | delete blocks older than this |
| `--storage.tsdb.retention.size=200GB` | delete the oldest blocks above this size |

If both limits are set, the first one that is reached counts. The documentation warns against network file systems such as NFS, because they can damage the data. Use a local disk or a block device of the cloud.

### Samples that are too old

Prometheus normally accepts samples only in the order of time, near the present. A sample with an old time is refused with "out of order" or "out of bounds". The setting `out_of_order_time_window` allows some delay, which is needed for data that arrives by push.

### Backup

Do not copy the folder of a running server. With the option `--web.enable-admin-api`, a call to `/api/v1/admin/tsdb/snapshot` creates a consistent copy out of hard links in seconds. For most teams, metrics are not worth a full backup. They need the rules and dashboards in Git, and a second server.

### Exercise

You plan: 200 servers with 1500 series each and 50 applications with 4000 series each, an interval of 30 seconds, and data for 60 days. Calculate the active series and the disk with 1.5 bytes per sample.

### Solution

```python
series = 200 * 1500 + 50 * 4000
size = series / 30 * 86_400 * 60 * 1.5
print(series, round(size / 1024**3))
```

Output:
```text
500000 121
```

500,000 series and about 121 GiB. The interval is twice as long as in the example above, and the period twice as long, so the size is the same. Plan 20 percent more for the WAL and the compaction, and several gigabytes of memory for the series.

### Key points

- New samples go to the WAL on disk and to the head in memory, and every two hours a block is written.
- After a crash, the head is rebuilt from the WAL.
- Blocks never change and are deleted as a whole.
- A sample needs about 1 to 2 bytes on disk.
- Exact matchers use the index well, and wide regular expressions do not.

### Questions

Question: What is the write-ahead log for?
Answer: New samples live in memory until a block is written. Each is also appended to the log on disk first, so a crash does not lose them. At the start, Prometheus reads the log and rebuilds its memory, which can take minutes on a large server.

Question: How do you estimate the disk space for Prometheus?
Answer: Active series divided by the scrape interval gives samples per second. Multiply by the retention in seconds and by one to two bytes per sample, and add some room for compaction and the log. Memory depends on the active series instead.

Question: Why does deleted data not free disk space at once?
Answer: Blocks are immutable. A delete writes tombstones, which hide the samples from queries. The space is freed when the block is rewritten in a compaction or removed by the retention.

## High availability and long-term storage
One Prometheus server is a single program with a local disk. If it fails, you are blind. If you want to see last year, its disk is too small. And if you have ten clusters, you have ten servers. Three needs, and they have different answers.

### Two equal servers

Prometheus has no cluster mode. For availability, you simply run **two servers with the same configuration**. Both scrape everything, both check the rules, and both send alerts. Alertmanager removes the duplicates. If one fails, alerts still work.

The two never have exactly the same data, because they scrape at slightly different moments. And the one that restarted has a gap. A load balancer in front would show changing charts. So send Grafana to one of them, or use a system that merges both.

### Splitting the work

If one server is too small, split by function first: one Prometheus per cluster, per team or per purpose. Each has its own alerts close to the source. This is simple and robust. An alert should always be evaluated near the data, so it works also when the connection to the center is broken.

**Federation** lets one Prometheus read selected series from others through their path `/federate`. It is meant for a few sums, such as the values of recording rules, and not for copying everything.

### Remote write

With `remote_write`, Prometheus sends every sample to another system as well:

```yaml
global:
  external_labels:
    cluster: north
    replica: a

remote_write:
  - url: https://metrics.example.com/api/v1/push
    authorization:
      credentials_file: /etc/prometheus/push-token
    write_relabel_configs:
      - source_labels: [__name__]
        regex: job.*:.*|up|kube_.*
        action: keep
```

`external_labels` are added to everything that leaves the server, so the center can tell the clusters apart. Prometheus reads the samples for sending from its WAL. If the center does not answer, they wait there, for about two hours at most, and are then lost for the center. Watch `prometheus_remote_storage_samples_pending` and the failed counts.

If a server should only collect and send, start it in **agent mode** with `--agent`. It then has no queries, no rules, and needs much less memory. The collector **Grafana Alloy** and the OpenTelemetry Collector can do this job too.

### Systems for long-term storage

| System | Idea |
|---|---|
| **Thanos** | a helper next to each Prometheus copies its blocks to object storage, and a query part merges everything |
| **Grafana Mimir**, **Cortex** | a central, distributed system that receives remote write and stores in object storage |
| **VictoriaMetrics** | its own storage, as one program or as a cluster |
| managed services of clouds | the same without operating it |

All of them understand PromQL, so Grafana and your queries stay the same.

Thanos has several parts. The **sidecar** uploads finished blocks and answers queries for new data. The **store gateway** reads old blocks from object storage. The **querier** asks all of them and removes duplicates with the label `replica`. The **compactor** joins blocks and creates **downsampled** data: one point per 5 minutes, and later one per hour. So a chart over a year does not read billions of samples.

With the sidecar, Prometheus stays the main system, and data that is not uploaded yet lives only on its disk. With remote write, the center has everything after seconds, but it is a large system that must be operated.

### Do you need it?

Ask first how far back you really look. For alerts and incidents, two weeks are enough. For planning, a few recording rules with a second small Prometheus that keeps them for two years may do. A distributed storage system is a product with its own incidents. Take it when you have several clusters, a need for a common view, or legal reasons.

### Exercise

A company has three clusters. Each must be able to alert on its own. The management wants one dashboard with the availability of all services for the last 12 months. Describe a small solution.

### Solution

1. In each cluster, two Prometheus servers with 15 days of data, equal rules, and an Alertmanager.
2. A recording rule in each cluster writes the good and the total requests per service, for example every minute. That is a few hundred series.
3. `remote_write` sends only these series to one central system that keeps 13 months, with `cluster` and `replica` as external labels.
4. Grafana uses the central system for the yearly dashboard and the server of each cluster for daily work.

The center must combine the two replicas of each cluster, or everything is counted twice. Thanos, Mimir and VictoriaMetrics can do that. If the center fails, all alerts still work.

### Key points

- High availability means two independent, equal servers, with Alertmanager removing duplicates.
- Evaluate alerts close to the source.
- `remote_write` copies samples to a central system, and `external_labels` say where they come from.
- Thanos, Mimir and VictoriaMetrics give a common view and long storage with PromQL.
- Downsampling makes charts over months possible.

### Questions

Question: How do you make Prometheus highly available?
Answer: I run two identical servers that scrape the same targets and evaluate the same rules. Both send alerts to all Alertmanagers, which remove duplicates. There is no built-in replication, so small differences are normal, and a system such as Thanos can merge them for queries.

Question: What is the difference between Thanos with a sidecar and remote write to Mimir?
Answer: With the sidecar, Prometheus writes its blocks locally, and the finished blocks are uploaded to object storage, so new data is still read from Prometheus. With remote write, every sample is sent to a central cluster within seconds. The first is a smaller change, the second gives a central system that must be operated.

Question: What happens to remote_write when the central system is down for an hour?
Answer: The samples stay in the write-ahead log, and Prometheus sends them when the system is back. If it is down for longer than the log reaches, about two hours, the older samples are lost for the center. The local data and the alerts are not affected.

Question: Why not use federation to collect all metrics of all clusters in one server?
Answer: One server would have to hold the series of all clusters and would be too big. Each federation scrape would be huge, slow, and with one common interval. Federation is made for a small number of aggregated series.

## Security, care and troubleshooting
Monitoring sees everything, and it is needed most when everything else fails. So it needs protection and regular care itself.

### Security

- **No login by default.** Prometheus, Alertmanager and exporters answer everyone who can reach them. Keep them in the internal network. For more protection, a **web configuration file** adds TLS and passwords:

```yaml
# web.yml, used with --web.config.file=web.yml
tls_server_config:
  cert_file: /etc/prometheus/server.crt
  key_file: /etc/prometheus/server.key
basic_auth_users:
  grafana: "$2y$10$EXAMPLE-BCRYPT-HASH"
```

- For login with company accounts, put a proxy in front.
- Leave `--web.enable-admin-api` and `--web.enable-lifecycle` off, unless you need them. The first can delete data.
- Label values and metric names can contain private data. Do not write names or emails into metrics.
- Secrets in the configuration belong in files (`password_file`, `credentials_file`), not in the text.
- Grafana: change the admin password, turn off anonymous access if you do not need it, and update quickly. It is a web application with logins to all your data sources.

### Who is allowed to do what

Prometheus has no users and rights. Everyone with access sees all data. If teams must be separated, use a server per team, or a system with **tenants**, such as Mimir, where each request belongs to one tenant.

### Metrics about Prometheus

| Query | A bad sign |
|---|---|
| `prometheus_tsdb_head_series` | grows quickly |
| `rate(prometheus_tsdb_head_samples_appended_total[5m])` | drops suddenly |
| `prometheus_config_last_reload_successful` | 0 |
| `rate(prometheus_rule_evaluation_failures_total[5m])` | above 0 |
| `prometheus_rule_group_last_duration_seconds` | near the interval of the group |
| `rate(prometheus_notifications_dropped_total[5m])` | above 0: alerts are lost |
| `scrape_duration_seconds` | near the timeout |

### Step by step through a missing chart

"The dashboard shows nothing for the shop since 10:20."

1. **The target.** Is it on Target health? Is it `UP`? Read the error.
2. **The page.** Fetch it from the machine of Prometheus: `curl http://app1:8000/metrics | grep http_requests`. Is the metric there? Has its name or label changed with a release?
3. **The query.** Try the bare name in Prometheus. If there is data, add the matchers one by one until the result is empty.
4. **Relabeling.** Is the metric dropped by a rule?
5. **Grafana.** Is the time range right? Does the variable have a value? What does the query inspector say?

### Common messages

| Message | Reason |
|---|---|
| `query processing would load too many samples into memory` | the query is too large: shorter period, more matchers, recording rule |
| `query timed out in expression evaluation` | the same |
| `found duplicate series for the match group` | use `on` with more labels or aggregate first |
| `sample limit exceeded` | the target delivers too much |
| `duplicate sample for timestamp` | two series became equal after relabeling, or the target sends one twice |
| `Error on ingesting out-of-order samples` | two sources write the same series |
| `no space left on device` | retention is too large for the disk |

### Slow queries

Prometheus can write every query with its duration to a file, with `query_log_file` in the global section. In the query page, look at the number of series and samples below the result. A query over 50,000 series and 30 days needs a recording rule, not a faster server. Also look for alerts that nobody needs, because each is evaluated every 15 or 30 seconds all day.

### Updates

Minor versions are normally safe. Before a new major version, read the migration guide, run `promtool check config` and `promtool check rules` of the **new** version against your files, and update one of your two servers first. Compare its charts for some days, then update the other. The change from version 2 to 3 altered details that can break queries. One example is the label values of `le`. Another is the start of a range: a sample exactly at the older end no longer belongs to the window.

### A regular check

Once in three months, look at: alerts that fired most often, alerts that never fired, dashboards that nobody opens, the ten largest metrics, silences without an end. Delete more than you add.

### Exercise

After a release, the alert for errors of the shop is silent, although users report errors. The metric was `http_requests_total{status="500"}`. The new page shows `http_requests_total{status_code="500"}`. What went wrong in the process, and how do you prevent it?

### Solution

The label was renamed in the code, so the query of the alert finds no series. An empty result means no alert. The rule and the application are a contract, and nobody tested it. Possible protections:

- An alert `absent(http_requests_total{job="shop", status=~".+"})` tells you that the expected series is missing.
- A test in the application checks that the metrics page contains the names and labels that the rules use.
- The names of metrics are treated like an API: during a change, both labels are offered for some time.

### Key points

- Prometheus has no login by default, so protect it with the network, TLS and passwords or a proxy.
- Watch the metrics of Prometheus itself, above all failed rules and dropped notifications.
- For missing data go in order: target, metrics page, query, relabeling, Grafana.
- A renamed label silences alerts without an error.
- Clean up alerts, dashboards and metrics regularly.

### Questions

Question: How do you secure Prometheus?
Answer: I keep it and the exporters in an internal network, turn on TLS and authentication with the web configuration file or a proxy, and leave the admin and lifecycle APIs off. Secrets are read from files. Since there are no user rights inside, I separate teams with separate servers or a system with tenants.

Question: A chart is empty since this morning. Describe your steps.
Answer: I check the target page for errors, then fetch the metrics page and look for the metric and its labels. Then I run the query in parts to see which matcher removes the data, and check relabel rules. At the end, I look at the time range and variables in Grafana. A renamed metric after a release is a frequent reason.

Question: A query fails with "too many samples". What are your options?
Answer: It reads more than the server allows, to protect its memory. I shorten the period, add exact matchers, or make a recording rule for the aggregated value and query that. Raising the limit is the last choice, because one query can then bring down the server.
