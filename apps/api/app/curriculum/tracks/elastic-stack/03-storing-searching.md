---
title: Storing, asking and showing
level: intermediate
---

## Mappings and templates for log data
You search for `log.level : "ERROR"` in one stream and get results. In another stream the same search finds nothing, although you can see such lines. The difference lies in the **mapping**, the list of fields and their types. It decides which questions a field can answer.

### The types that logs need

| Type | For | Can do |
|---|---|---|
| `text` | messages | search for words inside |
| `keyword` | service, host, level, status words | exact filter, sort, count, group |
| `long`, `double`, `scaled_float` | numbers | ranges, average, percentiles |
| `date` | times | ranges, charts over time |
| `ip` | addresses | ranges such as `10.0.0.0/8` |
| `boolean` | yes and no | filter |
| `flattened` | an object with unknown keys | exact filter on the inner values |

A `text` field is **analyzed**. When it is stored, it is cut into words, and these become lower case. So `Payment REFUSED` is stored as the terms `payment` and `refused`. A `keyword` field stays one value, exactly as sent. An exact search for `ERROR` on a `text` field finds nothing, because only `error` was stored.

### Guessing and deciding

If you send a document with an unknown field, Elasticsearch guesses the type. This is **dynamic mapping**. A whole number becomes `long`, a text that looks like a date becomes `date`, other text becomes `text` with an extra `keyword` field below it, such as `status.keyword`. The first document decides. If the first value of `code` is `17` and the next one is `A17`, the second document is refused, because `A17` is not a number.

The type of an existing field cannot be changed. The way out is a new index with the right mapping. So for logs you decide the types **before** the data arrives, with a template.

### Index templates

An **index template** holds settings and mappings for all future indexes whose name fits a pattern. **Component templates** are building blocks that several index templates can share.

```json
PUT _component_template/shop-fields
{
  "template": {
    "mappings": {
      "properties": {
        "@timestamp": { "type": "date" },
        "message": { "type": "text" },
        "service.name": { "type": "keyword" },
        "log.level": { "type": "keyword" },
        "http.response.status_code": { "type": "short" },
        "event.duration": { "type": "long" },
        "labels": { "type": "flattened" }
      }
    }
  }
}

PUT _index_template/shop
{
  "index_patterns": ["logs-shop.*-*"],
  "priority": 200,
  "data_stream": {},
  "composed_of": ["shop-fields"],
  "template": {
    "settings": { "index.default_pipeline": "shop-access" }
  }
}
```

If several templates fit a name, only the one with the highest `priority` is used. They are not mixed. The built-in template for `logs-*-*` has the priority 100, so yours needs a higher number. Blocks in `composed_of` are merged in order, and the `template` part of the index template comes last and wins.

A template works only on **new** indexes. After a change, existing data keeps the old mapping. Try the result first with `POST _index_template/_simulate_index/logs-shop.api-prod`.

### Data streams

The line `"data_stream": {}` says that these names are not simple indexes. A **data stream** is one name in front of a chain of hidden **backing indexes**. New documents always go to the newest one. A search asks all of them. When the newest is large enough, a new one starts, which is called **rollover**. So you write to and read from one stable name, while old parts can be moved or deleted.

A data stream has two rules: each document needs `@timestamp`, and documents are only added. That fits logs, because nobody edits a log line. The name has three parts:

```text
logs-shop.api-prod
|    |        |
type dataset  namespace
```

The dataset describes the source, and the namespace separates environments or customers. Permissions and lifecycles can then use patterns such as `logs-shop.*-prod`.

### Exercise

The field `user` was created by dynamic mapping as `long`, because the first value was `1001`. Now a new service sends `"user": "guest"`, and its events are refused. What do you do now, and what for the future?

### Solution

Change the component template so that `user` is a `keyword`. Then start a new backing index with `POST logs-shop.api-prod/_rollover`. The new index uses the new mapping and accepts both values. Old data stays as `long` in the old indexes. If you must search both in one query with equal types, copy the old data with `_reindex`. For the future: identifiers are always `keyword`, because nobody calculates with them.

### Key points

- `text` finds words, `keyword` finds exact values and can be grouped and sorted.
- The first document decides a guessed type, and a type cannot be changed later.
- A template applies only to new indexes; the highest priority wins alone.
- A data stream is one name in front of many backing indexes.

### Questions

Question: Why is a term query for ERROR on a text field empty, although such events exist?
Answer: The text field was analyzed when it was stored, so the stored term is error in lower case. A term query is not analyzed and looks for ERROR exactly. I use a keyword field for exact filters or a match query, which analyzes the search word in the same way.

Question: You changed an index template, but new documents still get the old type. Why?
Answer: Templates are used only at the moment when an index is created. The current backing index still has the old mapping. After a rollover, the next index takes the new template.

Question: Should an HTTP status or an order number be a number or a keyword?
Answer: It depends on the questions. For ranges such as 500 and higher, a numeric type is useful for the status. An order number is never added or averaged, so keyword is right, and it also accepts letters later.

Question: What is a data stream, and why does it fit logs?
Answer: It is one name for a chain of backing indexes with a time field. New events go to the newest index, searches cover all, and rollover starts a new one by size or age. Logs are only added and expire by age, so whole old indexes can be deleted cheaply.

## Queries, aggregations and ES|QL over logs
Discover shows single events. Many questions are about groups: which service has the most errors, and when did it start? What is the slowest path? For these you use aggregations or the newer language ES|QL. They are also what every chart in Kibana uses underneath.

### A search with a filter

```json
GET logs-shop.*/_search
{
  "size": 5,
  "sort": [{ "@timestamp": "desc" }],
  "query": {
    "bool": {
      "filter": [
        { "range": { "@timestamp": { "gte": "now-1h" } } },
        { "term": { "service.name": "checkout" } }
      ],
      "must_not": [{ "term": { "url.path": "/health" } }]
    }
  }
}
```

This is the **Query DSL**, a query written as JSON. `bool` combines conditions. For logs, put them in `filter` and not in `must`. A filter only says yes or no. It calculates no score, and its result can be cached. `now-1h` means the last hour. Always limit the time, because then Elasticsearch can skip whole indexes whose times are outside.

### Counting with aggregations

An **aggregation** sorts matching documents into groups, called **buckets**, or calculates a number from them. You can put one inside another.

```json
GET logs-shop.*/_search
{
  "size": 0,
  "query": { "range": { "http.response.status_code": { "gte": 500 } } },
  "aggs": {
    "per_service": {
      "terms": { "field": "service.name", "size": 10 },
      "aggs": {
        "over_time": {
          "date_histogram": { "field": "@timestamp", "fixed_interval": "5m" }
        }
      }
    }
  }
}
```

`size: 0` says that you want only the groups and no documents. `terms` makes one bucket for each service, and `date_histogram` divides each into steps of five minutes. This program shows the same idea on four events:

```python
from collections import Counter

events = [
    ("10:01", "checkout", 502),
    ("10:03", "checkout", 500),
    ("10:04", "search", 200),
    ("10:07", "search", 503),
]


def five_minutes(clock):
    hour, minute = clock.split(":")
    return f"{hour}:{int(minute) // 5 * 5:02d}"


buckets = Counter(
    (service, five_minutes(clock)) for clock, service, status in events if status >= 500
)
for (service, start), count in sorted(buckets.items()):
    print(service, start, count)
```

Output:
```text
checkout 10:00 2
search 10:05 1
```

> The counts of a `terms` aggregation can be slightly wrong when there are many different values. Each shard, a part of the index, returns only its own top list, and these lists are joined. The answer shows a possible error in `doc_count_error_upper_bound`.

### The same in ES|QL

**ES|QL** is a language in which steps are joined with a pipe sign, and each step works on the table from the step before. You can use it in Discover, in dashboards and in alert rules.

```sql
FROM logs-shop.*
| WHERE @timestamp > NOW() - 1 hour AND http.response.status_code >= 500
| STATS errors = COUNT(*), slowest = MAX(event.duration) BY service.name
| EVAL slowest_ms = slowest / 1000000
| SORT errors DESC
| LIMIT 10
```

| Command | Does |
|---|---|
| `FROM` | chooses the data |
| `WHERE` | keeps rows |
| `EVAL` | calculates a new column |
| `STATS ... BY` | groups and counts |
| `SORT`, `LIMIT` | orders and shortens |
| `KEEP`, `DROP` | chooses columns |
| `DISSECT`, `GROK` | cuts text into columns while you ask |

`GROK` in a query is valuable during an incident. You can take a number out of a message although nobody made a field for it. For a dashboard that runs all day, make a real field instead, because parsing at every query is slow.

Groups over time use the function `BUCKET`:

```sql
FROM logs-shop.*
| WHERE log.level == "error"
| STATS errors = COUNT(*) BY minute = BUCKET(@timestamp, 5 minutes)
| SORT minute
```

If you write no `LIMIT`, ES|QL adds a default limit of 1,000 rows. Keep this in mind before you say "there are exactly 1,000 cases".

### Exercise

Write an ES|QL query that shows, for the last day, the five paths with the highest average duration in milliseconds, but only paths with at least 100 requests.

### Solution

```sql
FROM logs-shop.*
| WHERE @timestamp > NOW() - 1 day
| STATS requests = COUNT(*), avg_ns = AVG(event.duration) BY url.path
| WHERE requests >= 100
| EVAL avg_ms = ROUND(avg_ns / 1000000)
| SORT avg_ms DESC
| LIMIT 5
| KEEP url.path, requests, avg_ms
```

The second `WHERE` comes after `STATS`, so it filters groups and not events. Without it, a path that was called once and was slow would lead the list.

### Key points

- Use `filter` for logs: no score, and results can be cached.
- Always limit the time range, so old indexes are skipped.
- `terms` groups by value, `date_histogram` groups by time, and they can be nested.
- ES|QL works step by step, and a `WHERE` after `STATS` filters groups.

### Questions

Question: What is the difference between must and filter in a bool query?
Answer: Both require a match. Must also calculates how well a document matches, which influences the order. Filter only decides yes or no, so it is cheaper and can be cached. Log searches are sorted by time, so they normally use filter.

Question: How do you find out when errors started and which service they come from?
Answer: I filter by status 500 and higher in a time range, group with a terms aggregation by service name, and put a date histogram inside. The first bucket with a clear rise shows the start for each service. In ES|QL it is one STATS by service and BUCKET of the time.

Question: Can the counts of a terms aggregation be wrong?
Answer: Yes, slightly, if a field has many different values over several shards. Each shard sends only its top values, so a value that is just below the top on one shard is missed there. A larger shard_size lowers the error, and the response shows an upper bound for it.

Question: What is ES|QL good for compared to KQL?
Answer: KQL only filters. ES|QL can filter, calculate columns, group, sort and even cut text while asking, in a sequence of steps. I use KQL to find events quickly and ES|QL when the question starts with how many, how long or which most.

## Dashboards and alerts in Kibana
A good search helps the person who types it. A dashboard shows the state to everybody, and an alert tells you before a customer does. Both are easy to create and easy to make useless.

### Building a chart with Lens

**Lens** is the chart editor of Kibana. You pull fields onto a work area, and it suggests a chart. For an error rate over time, you put `@timestamp` on the horizontal axis and a **formula** on the vertical one:

```text
count(kql='http.response.status_code >= 500') / count()
```

The formula divides the number of failed requests by all requests. Show it as a percentage. A plain count of errors would rise with every busy evening, although nothing is wrong. The share stays flat when all is well.

For response times, use percentiles instead of the average: `percentile(event.duration, percentile=95)`. It says that 95 percent of the requests were faster than this value. An average hides that one customer in twenty waits ten seconds.

### A dashboard for one question

Put panels that answer one question on one page, for example "is the shop healthy?".

1. At the top: number of requests, share of errors, 95th percentile of the duration. Three numbers, visible in one look.
2. Below: the same three over time.
3. Then: errors by service and by path, so that you can see where.
4. At the bottom: the latest error events as a table.

**Controls** are drop-down lists on the dashboard, for example for service and environment. With them, one dashboard serves twenty services. Clicking a bar adds a filter to all panels. So you go from "errors are up" to "only checkout, only one host" without typing.

Dashboards, data views and saved searches are **saved objects**. You can export them as a file, put the file under version control and import it elsewhere. **Spaces** separate the objects of different teams inside one Kibana.

### Rules that watch for you

A **rule** in Kibana runs a query on a schedule and compares the result with a condition. When the condition is true, it starts **actions** through a **connector**, for example e-mail, a chat message or a webhook to a paging service. Which connectors you have depends on your license.

| Part | Example |
|---|---|
| Query | status 500 and higher, service checkout |
| Condition | more than 50 in the last 10 minutes |
| Grouping | one alert for each `service.name` |
| Schedule | check every minute |
| Action | message to the team when it starts and when it recovers |

An ES|QL rule can use a share, not only a count:

```sql
FROM logs-shop.*
| STATS total = COUNT(*),
        failed = COUNT(*) WHERE http.response.status_code >= 500
  BY service.name
| EVAL share = failed * 100.0 / total
| WHERE total > 200 AND share > 5
```

The rule adds the time range itself and fires for each row that the query returns. The condition `total > 200` prevents an alert at night when two of three requests fail.

### What goes wrong with alerts

- **Late data.** If events need two minutes to arrive, a rule for "the last minute" always looks at incomplete data. Make the window clearly longer than the delay.
- **Silence.** If the shipper dies, there are no errors any more, and the rule is content. Add a second rule: "fewer than 10 events from this service in 15 minutes".
- **Too many messages.** If a rule fires every day and nobody acts, delete it or change it. People stop reading a noisy channel, and then they miss the real one.
- **No instructions.** The message should say what happened, where, and link to the dashboard and to written steps.

> If you already have metrics from Prometheus or a similar system, use them for the basic alarms on rate, errors and duration. They are cheaper and faster. Alert on logs for things that exist only in logs, such as "certificate check failed" or "payment provider refused the login".

### Exercise

A nightly job writes one line, `backup finished`, at about 03:00. Design an alert that tells you when the backup did not run. State the query, the condition and the schedule.

### Solution

Query: `message : "backup finished"` for the service `backup`. Condition: the number of matching events in the last 26 hours is **below 1**. Schedule: once an hour. The two extra hours leave room for a slow night. An alert on the message `backup failed` would not be enough, because a job that never started writes nothing at all.

### Key points

- Show shares and percentiles, not plain counts and averages.
- One dashboard answers one question, with the summary at the top and details below.
- Make the window of a rule longer than the delay of the data.
- Watch for missing data too, since silence can mean that the shipper is dead.

### Questions

Question: Why is an alert on "more than 100 errors in 5 minutes" often a poor choice?
Answer: The number depends on the traffic. In a busy hour 100 errors can be 0.1 percent, and at night 20 errors can be a full outage. The share of failed requests, together with a minimum number of requests, describes the problem much better.

Question: No alert fired, but the service was down for an hour. How is this possible?
Answer: A service that is down writes no log lines, so there are no errors to count. The same happens if the shipper stops. I would add a rule for missing events and a check from outside that calls the service.

Question: When do you alert on logs and when on metrics?
Answer: Request rate, error share and duration come from metrics, because they are small, fast and complete. Logs are right when the condition exists only in an event, for example a refused login at a partner or a failed backup, or when no metrics exist yet.

Question: How do you keep dashboards under version control?
Answer: Dashboards are saved objects that can be exported as NDJSON files through the interface or the API. I store the export in Git and import it into other environments or spaces in a pipeline, so changes are reviewed and can be undone.
