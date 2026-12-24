---
title: PromQL, the query language
level: intermediate
---

## Selecting series: instants, ranges and matchers
Prometheus may hold 200,000 series. Every query begins by choosing the few that you want. If you understand what a selection returns, most error messages of PromQL explain themselves.

### An instant vector

Type the name of a metric, and you get the latest value of every series with this name:

```promql
http_requests_total
```

```text
http_requests_total{job="shop", instance="a:8000", status="200"}   1834
http_requests_total{job="shop", instance="a:8000", status="500"}     12
http_requests_total{job="shop", instance="b:8000", status="200"}   1790
```

This is an **instant vector**: a set of series, each with **one** value for one moment. The simple word is "one number per series".

### Matchers

Curly brackets filter by labels:

| Matcher | Meaning |
|---|---|
| `status="500"` | equal |
| `status!="200"` | not equal |
| `status=~"5.."` | matches the regular expression |
| `route!~"/health\|/metrics"` | does not match |

```promql
http_requests_total{job="shop", status=~"5..", route!~"/health|/metrics"}
```

A regular expression must match the **whole** value. `status=~"5"` finds nothing, and `status=~"5.*"` finds 500. Several matchers are combined with "and".

A series that does not have a label behaves as if the label were empty. So `env=""` finds all series without `env`, and `env!="prod"` also finds series that have no `env` at all.

### A range vector

Some functions need more than the latest number. A duration in square brackets returns **all samples** of a period:

```promql
http_requests_total{status="500"}[1m]
```

```text
12 @10:00:15
12 @10:00:30
14 @10:00:45
15 @10:01:00
```

This is a **range vector**: several values per series. You cannot draw it in a chart, because a chart needs one value per moment. You always give it to a function, such as `rate(...[5m])`, which turns it back into an instant vector. The message `expected type instant vector, got range vector` means that you forgot the function. The opposite message, `expected type range vector`, means that you forgot the brackets.

Durations are written as `30s`, `5m`, `1h30m`, `7d`, `2w` or `1y`.

There are two more types. A **scalar** is a plain number, such as `0.05`. A string is rarely used.

### How a graph is made

A chart from 10:00 to 11:00 does not ask for a range vector. Grafana sends the query once with a start, an end and a **step**, for example 15 seconds. Prometheus evaluates the expression for 10:00:00, 10:00:15 and so on, and connects the results. So a query always means "for one moment, what is the value?", many times.

### Which value is the latest?

The moment of the query rarely falls exactly on a scrape. Prometheus takes the newest sample that is not older than five minutes. If a target disappears from the configuration or stops answering, Prometheus marks its series as **stale** at once, so they end quickly in the chart.

This explains why an interval longer than about two minutes for scrapes is a bad idea. One missed scrape would come close to the five minutes, and the chart gets gaps.

### Looking into the past

`offset` moves the time back:

```promql
sum(rate(http_requests_total[5m]))
  / sum(rate(http_requests_total[5m] offset 1w))
```

The result compares the present traffic with the same time last week. 1 means equal, 0.5 means half. The word `offset` stands right after the selection.

`http_requests_total @ 1735034400` asks for the value at a fixed time, given in seconds since 1970. It is useful for reports about an incident.

### Exercise

Write selections for: (a) all targets of the job `node` that are down, (b) all requests with a status from 400 to 599, except 404, (c) all samples of the last ten minutes of `shop_queue_length` in production, where the label `env` is `prod`.

### Solution

```promql
up{job="node"} == 0

http_requests_total{status=~"[45]..", status!="404"}

shop_queue_length{env="prod"}[10m]
```

In (a), the comparison keeps only the series whose value is 0. In (b), one label may appear in two matchers, and both must be true. (c) is a range vector, so it can be read as a table but not drawn.

### Key points

- An instant vector has one value per series, and a range vector has all samples of a period.
- Functions such as `rate` need a range vector, and charts need an instant vector.
- Regular expressions in matchers must match the whole value.
- A graph is the same query evaluated again and again, step by step.
- `offset` compares with an earlier time.

### Questions

Question: What is the difference between an instant vector and a range vector?
Answer: An instant vector has one sample per series for one moment and can be drawn. A range vector has all samples of a time window per series, written with square brackets. It must go through a function such as rate or max_over_time before it can be drawn.

Question: Why does `status=~"5"` not find status 500?
Answer: Regular expressions in PromQL are anchored, so they must match the complete label value. `5` matches only the value "5". `5..` matches any three characters that begin with 5.

Question: How do you compare the traffic now with the traffic a week ago?
Answer: I use the same expression twice, the second time with `offset 1w` inside the selector, and divide one by the other. A result near 1 is normal. This works well for traffic with a weekly pattern.

## Counters: rate, increase and resets
The value of a counter is a large number that climbs. "How fast?" is the question that matters. `rate` answers it, and it is by far the most used function of PromQL.

### rate

```promql
rate(http_requests_total[5m])
```

For each series, `rate` takes the samples of the last five minutes and returns the **average increase per second**. If the counter went from 1000 to 1600 in five minutes, the result is 2, because 600 divided by 300 seconds is 2.

### Resets

When a program restarts, its counter begins at 0. A simple difference would be negative. `rate` looks at each step: if a value is lower than the one before, the counter was reset, and the new value is counted as an increase from 0.

```python
def increase(samples):
    total = 0
    for before, after in zip(samples, samples[1:]):
        total += after - before if after >= before else after
    return total


steady = [100, 130, 160, 190]
restart = [100, 130, 5, 35]
print(increase(steady), increase(steady) / 45)
print(increase(restart), restart[-1] - restart[0])
```

Output:
```text
90 2.0
65 -65
```

The samples are 15 seconds apart, so four of them cover 45 seconds. With the restart, 30 + 5 + 30 = 65 events are counted. The simple difference gives a senseless -65.

### Rate first, then sum

This leads to the most important rule: **apply rate to each series, and add afterwards.**

```promql
sum(rate(http_requests_total[5m]))
```

If you add the counters first, the restart of one server is hidden. The total drops from 50,000 to 40,000, and that looks like a reset of everything. The result is a huge false peak. PromQL makes this mistake hard: `rate(sum(...)[5m])` is a syntax error. But with saved sums from recording rules it is still possible.

### The length of the window

- `rate` needs at least two samples in the window. With an interval of 15 seconds, `[15s]` gives nothing, and `[30s]` often gives nothing.
- The usual rule is a window of at least **four times** the scrape interval, so one failed scrape does no harm: `[1m]` for 15 seconds.
- A short window reacts fast and is restless. A long window is smooth and late. For alerts, use 5 minutes or more.

In Grafana, write `rate(x[$__rate_interval])`. Grafana chooses a window that is never shorter than four intervals and grows when you look at a longer period. For that, enter the scrape interval in the settings of the data source.

### increase

`increase(x[1h])` is `rate(x[1h])` times the seconds in the window. It reads better for people: "orders in the last hour".

The result is often not a whole number, for example 41.7 orders. The samples do not lie exactly at the ends of the window. Prometheus measures between the first and the last sample inside it and extends the result to the full window. With few events, this is visible. It is an estimate and not a mistake. This is another reason not to use it for invoices.

### irate

`irate` uses only the last two samples of the window. It shows short peaks in a chart at high resolution, and it jumps a lot. Do not use it for alerts: a single quiet moment would reset them.

### For gauges

`rate` on a gauge gives nonsense, because each fall looks like a reset. For gauges there are:

| Function | Result |
|---|---|
| `delta(x[1h])` | the difference between the end and the start |
| `deriv(x[1h])` | the trend per second, from a line through all points |
| `max_over_time(x[1h])` | the highest value |

And the opposite is true as well: do not use `delta` on a counter.

### Errors as a share

An absolute number of errors says little. Ten errors per second are terrible with 20 requests and nothing with 100,000. Use the share:

```promql
sum(rate(http_requests_total{status=~"5.."}[5m]))
  / sum(rate(http_requests_total[5m]))
```

0.02 means that 2 percent of the requests fail. If there are no errors at all since the start, the upper part is empty, and so is the result. If there is no traffic, the result is 0 divided by 0, which is `NaN`, "not a number". Comparisons with `NaN` are false, so an alert stays silent.

### Exercise

A counter `jobs_total` is scraped every 30 seconds. Write: (a) jobs per minute over all servers, (b) the number of jobs in the last day per `queue`, (c) explain why `rate(jobs_total[30s])` shows nothing.

### Solution

```promql
sum(rate(jobs_total[2m])) * 60

sum by (queue) (increase(jobs_total[1d]))
```

(a) `rate` is per second, so multiply by 60. The window of two minutes is four times the interval. (c) A window of 30 seconds contains only one sample at that interval, and a speed needs two.

### Key points

- `rate` is the average increase per second in the window, and it corrects resets.
- First `rate`, then `sum`, never the other way round.
- The window should be at least four scrape intervals, and `$__rate_interval` does this in Grafana.
- `increase` is an estimate and can give fractions.
- Use `delta` or `deriv` for gauges.

### Questions

Question: Why do you apply rate before sum?
Answer: Rate finds a restart by seeing a single counter fall. In a sum of many counters, the fall of one is mixed with the others, so it is either hidden or looks like a reset of the total. The result is then wrong, often with a big false peak.

Question: What is the difference between rate and irate?
Answer: Rate uses all samples of the window and gives a stable average. Irate uses only the last two samples, so it follows fast changes and jumps. Rate is right for alerts and most charts, irate only for a close look at short peaks.

Question: increase(orders_total[5m]) returns 3.3. How can that be, when orders are whole numbers?
Answer: The first and last samples do not lie exactly at the edges of the window. Prometheus calculates the increase between them and extends it to the full five minutes. So the result is an estimate. For exact counts I use the database.

Question: How long should the window for rate be?
Answer: At least four times the scrape interval, so that there are enough samples even when one scrape fails. Longer windows are smoother but react later. In Grafana I use $__rate_interval, which adapts to the zoom of the chart.

## Aggregation: from many series to an answer
You have 40 servers, 30 routes and 6 status codes: thousands of series. A person wants one line, or one line per route. **Aggregation** combines many series into few.

### sum, by and without

```promql
sum(rate(http_requests_total[5m]))
sum by (route) (rate(http_requests_total[5m]))
sum without (instance, pod) (rate(http_requests_total[5m]))
```

- The first adds everything and returns one series without labels.
- `by (route)` returns one series per route. All other labels are gone.
- `without (instance, pod)` removes only these labels and keeps the rest.

`by` is good in dashboards, because you see exactly what remains. `without` is good in recording rules, because labels that somebody adds later survive.

### The operators

| Operator | Result per group |
|---|---|
| `sum`, `avg`, `min`, `max` | the usual meaning |
| `count` | the number of series |
| `count_values("version", x)` | how many series have each value |
| `topk(5, x)`, `bottomk(5, x)` | the five highest or lowest series |
| `quantile(0.9, x)` | the 90th percentile over the **series** |
| `stddev` | how far the values are spread |
| `group` | 1 for each group, for lists |

`topk` keeps the original labels, so you see which server it is. In a chart over time, the five highest can be others at each step, so more than five lines may appear. In a table with the present values, it does what you expect.

### Averages mislead

Two servers. One answers 1000 requests per second with 1 percent errors. The other has just started and answers 2 requests per second, and all fail.

```python
servers = [(1000, 10), (2, 2)]
shares = [errors / requests for requests, errors in servers]
print("average of the shares:", round(sum(shares) / len(shares), 3))

requests = sum(r for r, _ in servers)
errors = sum(e for _, e in servers)
print("share of the sums:", round(errors / requests, 3))
```

Output:
```text
average of the shares: 0.505
share of the sums: 0.012
```

50 percent or 1.2 percent? Users see 1.2 percent. So **never average ratios**. Add the upper and the lower part separately, then divide:

```promql
sum by (route) (rate(http_requests_total{status=~"5.."}[5m]))
  / sum by (route) (rate(http_requests_total[5m]))
```

The same rule holds for average durations. Divide the sum of all durations by the number of requests:

```promql
sum(rate(http_request_duration_seconds_sum[5m]))
  / sum(rate(http_request_duration_seconds_count[5m]))
```

### Finding the bad one

An average over 40 servers hides one bad server. When you search for a cause, look at the spread:

```promql
max by (instance) (node_load1)
topk(3, sum by (instance) (rate(http_requests_total{status=~"5.."}[5m])))
max(node_memory_MemAvailable_bytes) / min(node_memory_MemAvailable_bytes)
```

A good pair in a dashboard is the total for the service, and next to it a chart with one thin line per instance. If one line leaves the bundle, you have found your server.

### Counting things

```promql
count(up{job="shop"} == 1)
count by (version) (shop_build_info)
count(count by (instance) (node_cpu_seconds_total))
```

The first counts healthy instances. The second shows how many servers run each version, which is nice to watch during a release. The third is a pattern with two steps: the inner `count by` makes one series per value of a label, and the outer one counts them. Here it counts servers. With `count by (instance, cpu)` inside, it counts all processor cores.

### Changing labels

Sometimes the text in a label is not quite what you need. `label_replace` builds a new label from an old one with a regular expression:

```promql
label_replace(up, "host", "$1", "instance", "(.*):.*")
```

This adds `host="web1"` when `instance` is `web1:9100`. The arguments are: vector, new label, new value, old label, expression.

### Exercise

For `http_requests_total` with the labels `job`, `instance`, `route` and `status`, write: (a) the share of requests with an error per job, (b) the three routes with the most traffic, (c) the number of instances per job that had at least one error in the last five minutes.

### Solution

```promql
sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
  / sum by (job) (rate(http_requests_total[5m]))

topk(3, sum by (route) (rate(http_requests_total[5m])))

count by (job) (
  sum by (job, instance) (rate(http_requests_total{status=~"5.."}[5m])) > 0
)
```

In (c), the inner part makes one series per instance, the comparison keeps those above 0, and the outer part counts what is left.

### Key points

- `by` names the labels that stay, `without` names those that go.
- Never average ratios or percentiles. Add the parts, then divide.
- A total shows whether users have a problem, and a view per instance shows where.
- `count by (label) (x)` inside another `count` counts the values of a label.

### Questions

Question: What is the difference between by and without?
Answer: `by` keeps only the named labels, `without` removes only the named labels and keeps all others. In recording rules, `without` is often better, because labels that are added later are not lost.

Question: How do you calculate the average request duration of a service correctly?
Answer: I divide the summed rate of the _sum series by the summed rate of the _count series over all instances. Averaging the averages of the instances would give a small server the same weight as a big one.

Question: A dashboard shows an average load of 40 percent over 20 servers, but users complain. What do you look at?
Answer: The average can hide one overloaded server. I look at the maximum and at one line per instance, or use topk. Then I check the errors and the duration, because these are what users feel.

## Histograms and percentiles
"Our average answer takes 90 milliseconds." This sentence can be true while every twentieth user waits three seconds. A **percentile** is more honest. The 95th percentile, p95, is the duration within which 95 percent of the requests finished.

### The query

```promql
histogram_quantile(
  0.95,
  sum by (le) (rate(http_request_duration_seconds_bucket[5m]))
)
```

Read it from the inside:

1. `rate(..._bucket[5m])`: how fast each bucket grows. This limits the view to the last five minutes. Without `rate`, you would get the percentile since the start of the program.
2. `sum by (le)`: add the buckets of all servers. The label `le` **must** stay, because it holds the limits.
3. `histogram_quantile(0.95, ...)`: estimate the percentile.

For one line per route, write `sum by (le, route)`.

### How the estimate works

Prometheus does not know the single durations, only the counts per bucket. It finds the bucket in which the 95th percentile falls, and assumes that the values inside are spread evenly:

```python
def histogram_quantile(q, buckets):
    total = buckets[-1][1]
    rank = q * total
    low, below = 0.0, 0
    for limit, count in buckets:
        if count >= rank:
            if limit == float("inf"):
                return low
            return low + (limit - low) * (rank - below) / (count - below)
        low, below = limit, count


buckets = [(0.1, 900), (0.5, 980), (1.0, 995), (float("inf"), 1000)]
for q in (0.5, 0.95, 0.99, 0.999):
    print(q, round(histogram_quantile(q, buckets), 3))
```

Output:
```text
0.5 0.056
0.95 0.35
0.99 0.833
0.999 1.0
```

Request number 950 of 1000 is in the bucket from 0.1 to 0.5, which holds 80 requests. It is the 50th of them, so the estimate is 0.1 + 0.4 * 50 / 80 = 0.35. In truth it could be anything between 0.1 and 0.5.

The last line shows another limit. The value lies in the bucket `+Inf`, whose end is unknown. Prometheus then returns the highest known limit, 1.0. If your p99 is a flat line at the value of your last bucket, the real value is higher, and you need larger buckets.

### Better than a percentile: the share within a limit

If the goal is "at least 95 percent within 0.5 seconds", ask exactly that:

```promql
sum(rate(http_request_duration_seconds_bucket{le="0.5"}[5m]))
  / sum(rate(http_request_duration_seconds_count[5m]))
```

This is exact, not an estimate, as long as a bucket has this limit. It is the best form for alerts and goals. A small trap: since version 3 of Prometheus, whole numbers are stored with a decimal point, so the label is `le="1.0"` and not `le="1"`.

### Mistakes that are made again and again

- **Averaging percentiles.** `avg(p95 per server)` has no meaning. Add the buckets first.
- **Forgetting le.** `sum by (route)` without `le` gives an empty result.
- **Too little data.** The p99 of 20 requests is just the slowest one. With little traffic, use a longer window or a lower percentile.
- **Failed requests.** Errors are often very fast. During an outage, the duration looks better than ever. Look at successful and failed requests separately.

### Native histograms

Choosing buckets is hard, and many buckets cost many series. A **native histogram** solves both. The program stores buckets with exponentially growing limits, and Prometheus keeps the whole histogram in one series. The query gets shorter, without `_bucket` and without `le`:

```promql
histogram_quantile(0.95, sum(rate(http_request_duration_seconds[5m])))
histogram_fraction(0, 0.5, sum(rate(http_request_duration_seconds[5m])))
```

The second line gives the share of requests between 0 and 0.5 seconds. The client library must produce native histograms, and in current versions of Prometheus you turn on the collection with `scrape_native_histograms: true`. Both forms can be collected at the same time for the change. Most existing dashboards still use the classic form, so you need to know both.

### Showing the spread

In Grafana, a **heatmap** of the buckets shows more than any percentile. Each column is a moment, and the color shows how many requests fell into each bucket. Two separate bands, one at 50 milliseconds and one at 2 seconds, mean two kinds of requests, perhaps with and without a cache. A percentile would never show you that. Use the query `sum by (le) (rate(..._bucket[$__rate_interval]))` with the format Heatmap.

### Exercise

The buckets of the last minutes are: 0.2 with 400, 0.4 with 700, 0.8 with 790, `+Inf` with 800. (a) What share of requests took at most 0.4 seconds? (b) Estimate p90 by hand. (c) Is p99 trustworthy?

### Solution

(a) 700 / 800 = 87.5 percent. (b) The rank is 0.9 * 800 = 720. It lies in the bucket from 0.4 to 0.8, which holds 90 requests. 0.4 + 0.4 * (720 - 700) / 90 = 0.489 seconds. (c) The rank of p99 is 792, which is in the bucket `+Inf`. Prometheus returns 0.8, but the real value is higher and unknown. A bucket at 1.6 and one at 3.2 would help.

### Key points

- Rate the buckets, add them with `le`, then estimate the percentile.
- The result is an estimate inside one bucket, so put limits near your goals.
- For a goal, calculate the share within the limit instead of a percentile.
- Percentiles of single servers cannot be averaged.
- Native histograms need no chosen buckets and only one series.

### Questions

Question: How does histogram_quantile calculate a percentile?
Answer: It computes the rank, finds the first bucket whose cumulative count reaches it, and interpolates linearly between the bucket's limits. So it is an estimate whose error can be as large as the bucket. If the rank is in the +Inf bucket, it returns the highest finite limit.

Question: Your p99 is a perfectly flat line at 10 seconds. What does that mean?
Answer: 10 is probably the highest bucket limit, and the 99th percentile lies above it. Prometheus cannot know more and returns that limit. I add larger buckets, or use native histograms, and look for the reason of the slow requests.

Question: Why can you not average the p95 values of ten servers?
Answer: A percentile has lost the information about how many requests there were and how they are spread. A server with ten requests would count as much as one with ten thousand. I add the buckets of all servers and compute one percentile from the sum.

Question: During an outage, the average duration went down. How is that possible?
Answer: Failed requests often return at once, for example when a connection is refused. They pull the average and the percentiles down. So I look at the duration of successful requests separately and always next to the error rate.

## Combining metrics: operators and matching
The numbers that matter often come from two metrics: used memory and total memory, errors and requests, a value and the name of the team that owns it. PromQL combines them, if you understand how it finds the partners.

### Arithmetic between series

```promql
node_filesystem_avail_bytes / node_filesystem_size_bytes
```

For each series on the left, Prometheus looks for the series on the right with **exactly the same labels**, not counting the name. Partners are divided, and everything without a partner disappears without a message. The result has the labels but no metric name.

This works here because both metrics come from the same exporter with the same labels. When the labels differ, you must say which ones count.

### on and ignoring

```promql
sum by (instance) (rate(http_requests_total{status=~"5.."}[5m]))
  / on (instance)
sum by (instance) (rate(http_requests_total[5m]))
```

`on (instance)` compares only this label. `ignoring (status)` compares all labels except this one. When both sides were aggregated in the same way, as here, you need neither of them.

### One partner for many

Suppose `shop_build_info{instance="a:8000", version="2.4.0"}` has the value 1, and you want the version next to the memory of each instance. One info series belongs to several memory series, so the partners are "many to one":

```promql
container_memory_working_set_bytes
  * on (instance) group_left (version)
shop_build_info
```

- `group_left` says that the **left** side has many series per partner.
- `(version)` copies this label from the right side to the result.
- Multiplying by an info metric changes nothing, because its value is 1. It is only a way to join.

`group_right` is the same for the other direction. The error `many-to-many matching not allowed` means that several series on the "one" side have the same labels. Then the chosen labels are not enough to find a unique partner. Add a label to `on`, or aggregate this side first.

### Comparisons filter

```promql
node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.1
```

A comparison does not return true or false. It returns the series for which it is true, **with their values**, and drops the others. This is exactly what an alert needs. With the word `bool`, you get 1 or 0 for every series: `x > bool 100`.

### and, or, unless

These work on sets of series and also look for partners with the same labels:

| Operator | Keeps |
|---|---|
| `a and b` | series of a that have a partner in b |
| `a or b` | all of a, and those of b without a partner in a |
| `a unless b` | series of a that have no partner in b |

```promql
(node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.1)
  and
(predict_linear(node_filesystem_avail_bytes[6h], 24 * 3600) < 0)
```

This finds disks that are nearly full **and** will be full within a day at the present speed. It is a much better alert than either part alone.

`unless` finds what is missing. This lists servers that have the node exporter but no application:

```promql
up{job="node"} unless on (host) up{job="shop"}
```

It assumes a label `host` on both, because `instance` contains different ports.

`or vector(0)` gives 0 when the left side is empty. It works only for results without labels. With `sum by (route)`, the zero would be an extra series without a route.

### The order of operators

`^` binds strongest, then `*`, `/` and `%`, then `+` and `-`, then comparisons, then `and` and `unless`, and last `or`. Use brackets anyway, because the next reader does not know this list.

### When the result is empty

An empty result of a combined query nearly always means that no partners were found:

1. Run the left and the right side separately. Does each return something?
2. Compare the labels. Typical differences are `pod` against `pod_name`, or an `instance` with another port.
3. Reduce both sides with `sum by (...)` to the labels that they share, then combine.

### Exercise

`queue_length{queue="mail"}` and `queue_limit{queue="mail", owner="ops"}` exist for several queues. Write a query that returns the used share for each queue above 80 percent, with the label `owner`.

### Solution

```promql
(
  queue_length
    / on (queue) group_left (owner)
  queue_limit
) > 0.8
```

Without `on (queue)`, no partners are found, because only the right side has `owner`. There is one partner on each side here, but `group_left` is still needed to bring `owner` into the result.

### Key points

- Series are combined only if their labels match, and those without a partner disappear.
- `on` and `ignoring` choose the labels to compare, and `group_left` allows many to one and copies labels.
- Comparisons return the series that pass, with their value.
- `and`, `or` and `unless` work on sets of series.
- For an empty result, run both sides alone and compare their labels.

### Questions

Question: What does group_left do?
Answer: It allows several series on the left side to match one series on the right side. In brackets I can name labels that are copied from the right side. The typical use is a join with an info metric, to add the version or the owner to a result.

Question: You divide two metrics, both have data, and the result is empty. Why?
Answer: The label sets do not match, so no pairs are found. I look at the labels of both sides, then use on with the common labels or aggregate both sides to the same labels.

Question: What does a comparison such as `x > 10` return in PromQL?
Answer: It acts as a filter: only the series whose value is above 10 remain, with their original value. With `bool`, it returns 1 or 0 for each series instead.

Question: How do you find instances that have no backup metric?
Answer: I take a metric that every instance has, such as up, and use `unless on (instance)` with the backup metric. The result contains the instances without a partner. This finds missing things, which a normal comparison cannot.

## Functions over time: trends and missing data
Is this value unusual? Will the disk be full tonight? Did the data stop coming? These questions look at the course of one series over time, and PromQL has functions for them.

### Over a window

The `_over_time` functions take a range vector and return one number per series:

| Function | Result |
|---|---|
| `avg_over_time(x[1h])` | the average in the window |
| `max_over_time(x[1h])`, `min_over_time` | the highest, the lowest |
| `sum_over_time(x[1h])` | the sum of the samples |
| `count_over_time(x[1h])` | how many samples there are |
| `quantile_over_time(0.95, x[1h])` | a percentile over **time** |
| `last_over_time(x[1h])` | the newest sample in the window |
| `changes(x[1h])` | how often the value changed |
| `resets(x[1h])` | how often a counter restarted |

The most useful trick is the availability of a target. `up` is 1 or 0, so its average is the share of successful scrapes:

```promql
avg_over_time(up{job="shop"}[30d])
```

Note the difference: `avg by (...)` combines **different series** at one moment, and `avg_over_time` combines **different moments** of one series.

`changes(process_start_time_seconds[1h]) > 3` finds programs that restart again and again.

### Subqueries

What was the highest request rate of the last day? `max_over_time` needs a range vector, but `rate(...)` returns an instant vector. A **subquery** evaluates an expression again and again and builds a range vector from it:

```promql
max_over_time(
  sum(rate(http_requests_total[5m]))[1d:1m]
)
```

`[1d:1m]` means: for the last day, one value per minute. That is 1440 evaluations of the inner query for one point. In a chart, this is repeated for each step. So subqueries can be very slow. If you need one regularly, save the inner part with a recording rule.

### Trends

```promql
predict_linear(node_filesystem_avail_bytes{mountpoint="/"}[6h], 86400) < 0
```

`predict_linear` draws a straight line through the points of the last six hours and says where it will be in 86400 seconds, which is one day. Below 0 means full. It works for things that grow evenly, such as disks. It fails for things that rise and fall with the day. The window should be long enough to smooth out short jumps such as a log rotation.

### Is it unusual?

A fixed limit does not fit a value that changes with the hour. Compare with the same time in earlier weeks:

```promql
sum(rate(orders_total[10m]))
  < 0.5 * sum(rate(orders_total[10m] offset 1w))
```

"Less than half of the orders of last week at this time" is a strong sign for a problem that no server metric shows. Holidays will also trigger it. So such a rule should inform people, not wake them.

### Missing data

A query about something that does not exist returns nothing, and an alert on nothing never fires. If the shop is gone, `errors > 0.05` is silent. Two functions help:

```promql
absent(up{job="shop"})
absent_over_time(backup_last_success_timestamp_seconds[1h])
```

`absent` returns 1 if the selection is **empty**, and nothing otherwise. It cannot tell you which one of ten instances is missing, because it only sees that the whole selection is empty. For that, compare with a list, as with `unless` in the last lesson.

`or` fills gaps: `sum(rate(errors_total[5m])) or vector(0)`.

### Time

`time()` is the time of the evaluation in seconds since 1970. `timestamp(x)` is the time of the sample. `hour()`, `day_of_week()` and others work with UTC, not with your local time:

```promql
time() - backup_last_success_timestamp_seconds > 26 * 3600

job_queue_length > 100 and on () (hour() >= 7 < 17)
```

`on ()` with empty brackets says that no labels are compared, so the right side acts like a switch for the whole left side. `day_of_week()` gives 0 for Sunday.

### Limits

`clamp_min(x, 1)` raises small values to 1, which avoids a division by almost nothing. `clamp_max` is the opposite. `sort_desc(x)` orders the lines in a table.

### Exercise

Write queries for: (a) the share of the last 7 days in which `probe_success{instance="https://shop.example.com"}` was 1, in percent, (b) all services whose memory grew without a fall and will pass 2 GiB within four hours, for the gauge `process_resident_memory_bytes`, (c) a warning if the job `import` reports nothing at all.

### Solution

```promql
100 * avg_over_time(
  probe_success{instance="https://shop.example.com"}[7d]
)

predict_linear(process_resident_memory_bytes[1h], 4 * 3600) > 2 * 1024 ^ 3
  and resets(process_resident_memory_bytes[1h]) == 0

absent(up{job="import"})
```

In (b), `resets` counts falls, also in a gauge. If there was none, the memory only grew. A program that frees memory from time to time is not reported.

### Key points

- `avg by` combines series, and `avg_over_time` combines moments of one series.
- Subqueries such as `[1d:1m]` are flexible but expensive.
- `predict_linear` fits even growth, such as disks.
- Queries about missing series return nothing, so use `absent` or `unless`.
- Hours and days in PromQL are in UTC.

### Questions

Question: How do you calculate the availability of a service over 30 days in Prometheus?
Answer: With `avg_over_time(up[30d])` or better with a probe from outside, because each sample is 1 or 0. The average is the share of successful checks. For a service with traffic, the share of good requests is more honest than checks.

Question: An alert on a high error rate did not fire although the service was completely gone. Why?
Answer: With no targets there are no series, so the query returns nothing, and an empty result does not fire. I add a separate alert with `absent(up{job="shop"})` or on `up == 0`, and a probe from outside.

Question: What is a subquery, and what is its danger?
Answer: It evaluates an expression at regular steps over a past window and gives the results to a function such as max_over_time. A day with a step of one minute means 1440 evaluations for each point of the chart, so it can be slow. A recording rule for the inner expression is cheaper.

Question: When is predict_linear a bad choice?
Answer: When the value does not grow evenly, for example memory that follows the traffic of the day. The straight line then predicts nonsense at the morning rise. It fits disks and other values that grow steadily, with a window of several hours.
