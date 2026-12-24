---
title: Elastic Stack logging
group: devops
summary: Ship logs into Elasticsearch, search them in Kibana and keep the cluster healthy as they grow.
aliases: ELK Stack, Elastic Stack, Elasticsearch, Kibana, Logstash, Filebeat
---

# Basic

## The path of a log line
Logs on twenty servers are hard to search one by one, and a deleted container takes its logs with it. The Elastic Stack collects them in one place. A shipper such as Filebeat or Elastic Agent runs next to your application and reads its logs. Logstash or an ingest pipeline can change them on the way. Elasticsearch stores and searches them, and Kibana is the web page where you ask questions and draw charts. For small needs you can skip Logstash and send directly from the shipper to Elasticsearch. The shipper remembers how far it has read, so a short outage does not lose the lines, as long as the files still exist.

```yaml
filebeat.inputs:
  - type: filestream
    id: shop-logs
    paths:
      - /var/log/shop/*.log
output.elasticsearch:
  hosts: ["https://logs.example.com:9200"]
```

Question: Why send logs to a central place instead of reading files on each server?
Answer: You can search all servers at once and follow a problem across them. The logs also survive when a server or container is removed, which is often exactly when you need them.

## Structured logs are easier to search
A line of free text is easy for a person and hard for a machine. A structured log is an event with named fields, normally one JSON object per line. Then you can ask for all errors of one service with a slow response, and you do not depend on the exact words. Use the same field names in every service. The Elastic Common Schema gives you a ready list, such as `service.name` and `log.level`. Add a request id or trace id so that you can collect all lines of one request. Do not log passwords, tokens or full card numbers, because many people can read the log system.

```python
import json

event = {
    "log.level": "error",
    "service.name": "checkout",
    "message": "payment refused",
    "http.response.status_code": 502,
    "trace.id": "a1b2c3",
}
print(json.dumps(event))
```

Output:
```text
{"log.level": "error", "service.name": "checkout", "message": "payment refused", "http.response.status_code": 502, "trace.id": "a1b2c3"}
```

Question: What can you do with structured logs that is hard with free text lines?
Answer: You can filter, count and group by exact fields such as service, level or status code, without guessing the wording. Shared field names also let one search cover many services.

# Intermediate

## Text fields and keyword fields
A mapping says what type each field has. For words there are two main types. A `text` field is split into terms and made lower case, so you can search for a word inside a long message. A `keyword` field is stored as one exact value, so it is right for filters, sorting and counting by status, service or host. With the plain default mapping, a new string gets both: `status` as text and `status.keyword` as keyword. If you filter a text field with an exact `term` query, you often find nothing, because `ERROR` was stored as `error`. The type of an existing field cannot simply be changed. You create a new index with the right mapping and copy or re-send the data.

```json
{
  "mappings": {
    "properties": {
      "message": { "type": "text" },
      "service": { "type": "keyword" },
      "duration_ms": { "type": "long" }
    }
  }
}
```

Question: A term query for the exact value ERROR on a text field returns nothing, although such logs exist. Why?
Answer: A text field is analyzed when it is stored, so the saved term is error in lower case. A term query is not analyzed, so ERROR does not match. Use a keyword field for exact filters or a match query for text.

## Parsing logs on the way in
If you cannot change the application, you can turn its text lines into fields before they are stored. An ingest pipeline runs inside Elasticsearch and has processors: `dissect` splits lines with a fixed shape, `grok` uses patterns for lines that vary, and `date` reads the time. Always take the time from the log line. Otherwise the event gets the time of its arrival, and after a delay the order in Kibana is wrong. Plan for lines that do not match. Send them to a separate place with the error message, because a pipeline that fails without notice makes logs disappear just when something unusual happens. Test with real examples first.

```json
{
  "processors": [
    { "dissect": {
        "field": "message",
        "pattern": "%{time} %{log.level} %{service.name} %{text}" } },
    { "date": { "field": "time", "formats": ["ISO8601"] } }
  ],
  "on_failure": [
    { "set": { "field": "parse_error",
               "value": "{{ _ingest.on_failure_message }}" } }
  ]
}
```

Question: What goes wrong if the time stored for a log is the arrival time and not the time in the line?
Answer: After a delay or an outage, old events appear as new ones. The order of events is wrong, charts show false peaks, and you cannot match the logs with other systems.

# Advanced

## Shards and the life of an index
An index is split into shards, and each shard is a separate search engine with its own cost in memory and files. For logs, a new small index every day for every service soon gives thousands of shards, and the cluster gets slow or unstable even with little data. Use a data stream with a lifecycle policy instead. It starts a new backing index when the current one reaches a size or an age, moves old ones to cheaper machines and deletes them in the end. A common target is primary shards of some tens of gigabytes. Deleting a whole old index is cheap, while deleting many single documents is slow, because they are only marked and must be merged away later.

```json
{
  "policy": {
    "phases": {
      "hot": { "actions": {
        "rollover": { "max_primary_shard_size": "50gb", "max_age": "7d" } } },
      "warm": { "min_age": "7d", "actions": {
        "forcemerge": { "max_num_segments": 1 } } },
      "delete": { "min_age": "30d", "actions": { "delete": {} } }
    }
  }
}
```

Question: Why is it a problem to create one small index per service per day, even if the total data is small?
Answer: Every index has at least one shard, and each shard costs memory, files and coordination. Thousands of tiny shards load the cluster more than a few large ones with the same data.

## Too many fields and lost logs
With dynamic mapping, every new key in a JSON log becomes a field. If a program uses ids as keys, the number of fields grows without end. This is called mapping explosion. It makes the cluster state large and hits the limit on fields, and then new documents are refused. A second reason for refusal is a type conflict: one service sends `user` as text and another as an object. Refused logs are lost if nobody looks, so count rejected documents and keep them in a separate index. Use a fixed mapping, `flattened` for free-form objects, and put changing ids in values. When Elasticsearch is overloaded it answers 429. Shippers must then wait and retry, and a durable queue in front can hold a long peak.

```json
{
  "mappings": {
    "dynamic": false,
    "properties": {
      "@timestamp": { "type": "date" },
      "service": { "type": "keyword" },
      "message": { "type": "text" },
      "labels": { "type": "flattened" }
    }
  }
}
```

Question: A service logs objects that use customer ids as keys. What happens in Elasticsearch, and how do you fix it?
Answer: Each id becomes a new field, so the mapping grows until the field limit refuses documents and the cluster slows down. Put the id in a value of one fixed field, or map the object as flattened.
