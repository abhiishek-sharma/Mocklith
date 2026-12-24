---
title: Project and interview preparation
level: advanced
---

## Project: shop logs from file to alert
Now you build one complete path: a program writes JSON logs, Filebeat ships them, a template gives them types, a lifecycle removes them, and an alert watches the errors. You use the local stack from the second lesson. Do the steps in this order. The template must exist before the first event, or the types are guessed.

### Step 1: a program that writes logs

```python
import json

REQUESTS = [
    ("10:00:00", "/cart", 200, 35, "t-1"),
    ("10:00:02", "/pay", 502, 8200, "t-2"),
    ("10:00:03", "/health", 200, 1, "t-3"),
    ("10:00:05", "/pay", 200, 410, "t-4"),
]


def to_event(clock, path, status, ms, trace):
    return {
        "@timestamp": f"2026-03-02T{clock}Z",
        "log.level": "error" if status >= 500 else "info",
        "service.name": "checkout",
        "message": "request finished",
        "url.path": path,
        "http.response.status_code": status,
        "event.duration": ms * 1_000_000,
        "trace.id": trace,
    }


lines = [json.dumps(to_event(*request)) for request in REQUESTS]
print(len(lines), "lines")
print(lines[1][:60])
```

Output:
```text
4 lines
{"@timestamp": "2026-03-02T10:00:02Z", "log.level": "error",
```

Write these lines to `logs/api.log`, one per line. In a real program a logging library does this. For your tests, use the present time, or Kibana's default time range will not show the events.

### Step 2: types and lifecycle

Run this in Dev Tools.

```json
PUT _ilm/policy/shop-logs
{ "policy": { "phases": {
    "hot": { "actions": {
      "rollover": { "max_primary_shard_size": "40gb", "max_age": "1d" } } },
    "delete": { "min_age": "14d", "actions": { "delete": {} } }
} } }

PUT _index_template/shop
{
  "index_patterns": ["logs-shop.*-*"],
  "priority": 200,
  "data_stream": {},
  "template": {
    "settings": {
      "index.lifecycle.name": "shop-logs",
      "index.number_of_replicas": 0
    },
    "mappings": {
      "dynamic": false,
      "properties": {
        "@timestamp": { "type": "date" },
        "message": { "type": "text" },
        "log.level": { "type": "keyword" },
        "service.name": { "type": "keyword" },
        "url.path": { "type": "keyword" },
        "trace.id": { "type": "keyword" },
        "http.response.status_code": { "type": "short" },
        "event.duration": { "type": "long" }
      }
    }
  }
}
```

No replicas is right for your single node, because otherwise the status would be yellow. In production you write 1. `"dynamic": false` stops new fields from appearing by accident. The price is that you must add a new field to the template before you can search it.

### Step 3: the shipper

```yaml
filebeat.inputs:
  - type: filestream
    id: shop-api
    paths: ["/logs/*.log"]
    parsers:
      - ndjson:
          target: ""
          overwrite_keys: true
          expand_keys: true
          add_error_key: true
processors:
  - drop_event:
      when.equals.url.path: /health
output.elasticsearch:
  hosts: ["http://elasticsearch:9200"]
  index: logs-shop.api-dev
setup.template.enabled: false
setup.ilm.enabled: false
```

The last two lines switch off Filebeat's own template and lifecycle, because you made yours. Add the service to the Compose file:

```yaml
  filebeat:
    image: docker.elastic.co/beats/filebeat:9.2.0
    command: ["filebeat", "-e", "--strict.perms=false"]
    volumes:
      - ./filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - ./logs:/logs:ro
      - filebeat:/usr/share/filebeat/data
```

Add `filebeat:` to the list of volumes too. It holds the registry with the reading positions. `--strict.perms=false` allows a configuration file that belongs to another user, which is normal for a mounted file on a laptop.

> Recent versions of `filestream` recognize a file by its first 1,024 bytes. A smaller file is not read yet. If nothing arrives in your test, write some more lines.

### Step 4: check each station

1. `docker compose logs filebeat` shows whether the file was opened and whether the connection works.
2. `GET _data_stream/logs-shop.api-dev` shows the stream, its template and its lifecycle policy.
3. `GET logs-shop.api-dev/_count` must show three documents for each group of four lines, because the health check is dropped.
4. `GET logs-shop.api-dev/_mapping` must show the types from your template. If you see `text` with `.keyword` below it, the template did not fit.

### Step 5: view and alert

Create a data view `logs-shop.*`. Search with `http.response.status_code >= 500`, and follow the `trace.id`. Build a dashboard with the number of requests, the share of errors and the 95th percentile of `event.duration`. Then create a rule of the type Elasticsearch query: more than 5 errors in 10 minutes, checked each minute. As a first action choose the server log, which needs no outside service. Kibana needs a fixed encryption key for rules, so set `XPACK_ENCRYPTEDSAVEDOBJECTS_ENCRYPTIONKEY` to a random text of at least 32 characters in its environment.

### Exercise

Break your project on purpose. Stop Elasticsearch for two minutes, write 20 lines, start it again. Then write a line with the status `"broken"`. Predict what happens in both cases before you try.

### Solution

After the stop, Filebeat logs connection errors and keeps trying. When Elasticsearch is back, all 20 lines arrive. Because the time comes from the line, they appear at the right place in the chart. The line with `"broken"` is refused, since the field is a `short`. You find a message with status 400 in Filebeat's log, or the event in the failure store if your version uses one. The other lines go on normally.

### Key points

- Template and lifecycle first, then the first event.
- Check every station: shipper, data stream, count, mapping, Kibana.
- `dynamic: false` protects the index, and new fields must be added on purpose.
- Test the failure cases yourself before production does it for you.

### Questions

Question: Why do you create the index template before you start the shipper?
Answer: Templates act only when an index is created. If the first event comes earlier, Elasticsearch makes the index with guessed types and other settings. Correcting this needs a rollover or a copy of the data.

Question: What does dynamic false do with a field that is not in the mapping?
Answer: The document is accepted and the field stays in the stored original, so you see it when you open the event. It is not indexed, so you cannot search, sort or group by it. Dynamic strict would refuse the document.

Question: How do you prove that your logging setup survives an outage?
Answer: I stop Elasticsearch for some minutes, go on writing numbered lines, start it again and compare the count with the source. I also restart the shipper during this test, to check that its registry is on a lasting volume.

## Quick review and tricky questions
Interviews about the Elastic Stack rarely ask for exact commands. They test whether you understand the path of an event, the way fields are stored, and what happens under load. Go through this list and answer aloud before you read on.

### Explain it in two sentences

- **ELK:** shippers collect, Logstash or ingest pipelines transform, Elasticsearch stores and searches, Kibana shows. Logstash is optional.
- **Inverted index:** Elasticsearch keeps a sorted list of terms, and for each term the documents that contain it. So it looks up a word instead of reading all texts.
- **Near real time:** a new document becomes searchable after the next refresh, by default within about one second for an index that is being searched.
- **Data stream:** one name for a chain of indexes for data with a time, where documents are only added.
- **ILM:** rules that roll over, move and delete indexes by size and age.

### Small numbers people ask for

| Fact | Value |
|---|---|
| Port for clients, port between nodes | 9200, 9300 |
| Kibana, Beats input of Logstash | 5601, 5044 |
| Good size of a primary shard | 10 to 50 GB |
| Heap | at most half of the memory, below about 31 GB |
| Default limit of fields per index | 1,000 |
| Disk watermarks | 85, 90 and 95 percent |
| Smallest group for a safe master election | 3 nodes |

### Tricky cases

**"Can you change the number of primary shards?"** Not in an existing index, because the place of a document is calculated from its id and the number of shards. With a data stream you change the template, and the next rollover uses the new number. For one existing index there are the shrink, split and reindex functions, which all make a new index.

**"I deleted half of the documents, and the disk is still full."** Deleting only marks documents. The space comes back when segments are merged. For logs you delete whole backing indexes.

**"I search for `error-42` in a message and also get `error 17`."** The standard analyzer cuts at the hyphen, so your search means `error` or `42`. Use quotes for a phrase, or store the code in its own `keyword` field.

**"A keyword field has a long text, and the search does not find it."** Dynamic mapping creates the `.keyword` part with `ignore_above: 256`. Longer values are not indexed there, although you see them in the document.

**"Ten million results, and page 1,001 gives an error."** Elasticsearch allows `from` plus `size` only up to 10,000 by default, because every shard must collect all earlier hits. Use `search_after` with a point in time to read further. Usually, the better answer is a narrower search.

**"Is Elasticsearch a good main database for orders?"** No. It has no transactions over several documents, a new document appears only after a refresh, and changing the structure means copying. Keep orders in a relational database, and copy to Elasticsearch what needs to be searched.

### How to describe your own setup

Have one minute ready: how many hosts and GB per day, how logs get from the program to the cluster, how long you keep them, who may read them, and one problem that you solved. Give numbers. "We had 6,000 shards after a year of daily indexes, and searches took 20 seconds. We changed to rollover at 40 GB, and after the old data had expired there were 300 shards" says more than a list of tools.

### Exercise

An interviewer says: "Our logs cost too much. Name five things to check, in order." Prepare your answer.

### Solution

1. **What do we send?** Drop debug lines and health checks at the shipper. Often a few messages make most of the volume.
2. **How long do we keep it?** Separate streams with different ages: 7 days for debug, 30 for errors, longer only where a law says so.
3. **How many copies?** Old data can live with fewer replicas if a snapshot exists.
4. **Where does it lie?** Move data older than some days to warm nodes or searchable snapshots.
5. **How is it stored?** Remove fields that nobody searches, use fixed mappings, and turn repeated questions into metrics.

The order matters: data that you never send costs nothing at any later step.

### Key points

- Primary shards are fixed for an index, and rollover brings a new number.
- `.keyword` parts from dynamic mapping ignore values over 256 characters.
- Elasticsearch searches a copy of your data and does not replace a transactional database.
- Describe your own system with numbers and one solved problem.

### Questions

Question: Why is Elasticsearch called near real time?
Answer: A written document first lies in a memory buffer and becomes searchable only with the next refresh, normally about one second later. It is already safe before that, because it is also in the transaction log. For logs you can use a longer refresh interval to save work.

Question: How does Elasticsearch decide which shard a document goes to?
Answer: It calculates a hash of the routing value, by default the document id, and takes the remainder by the number of primary shards. This is why the number of primaries cannot simply be changed: existing documents would be looked for in the wrong shard.

Question: What happens to a write if the primary's node dies right after the confirmation?
Answer: The primary confirms only after its in-sync replicas have the operation too. So one of these replicas becomes the new primary and has the document. Without a replica, the data is unavailable until the node returns, and lost if its disk is broken.

Question: Would you use the Elastic Stack for metrics as well?
Answer: It can store them, and time series data streams make this efficient, which is convenient if you want one tool. If the team already uses Prometheus with Grafana, I keep metrics there and link the two by common names such as service and trace id.

## Longer scenarios with full answers
In a scenario question the interviewer wants to hear how you think. Say what you check first, what each result would tell you, and how you would prevent a repetition. Cover the answers and try each case yourself.

### Scenario 1: the morning without logs

*"At nine o'clock nobody can see logs since four. The cluster is yellow, and disks are at 95 percent."*

The flood-stage watermark was reached, and indexes were set to read-only. Shippers are waiting. First check that the log files on the hosts are not being rotated away, since they are now your only copy. Then make room: list the backing indexes by size and age, delete the oldest according to the retention rule, and tell the owner what you delete. When the usage falls, the block is lifted, and the shippers send the five missing hours. Expect a peak of writes, and maybe 429 answers for a while.

Then ask why. Was there more volume? Compare the size per day and per service. Did the lifecycle stop? `_ilm/explain` shows a step with an error. Prevention: an alert at 75 percent disk use, one for lifecycle errors, and a limit for how much a single service may send.

### Scenario 2: one service floods the system

*"A release switched on debug logging. Volume is ten times higher, and all other teams see their logs with 40 minutes delay."*

Stop the flood where it is cheapest: at the source. Set the log level back, or add a `drop_event` rule for debug lines in the shipper policy for this service. The delay will then shrink by itself. If the backlog is not worth anything, it can be deleted at the source.

The deeper problem is that one team can hurt all. Give each large service its own data stream, so it can have its own retention. Use separate Logstash pipelines or Kafka topics, so that one queue cannot block the others. Watch the volume per service and send a message to the owning team when it doubles.

### Scenario 3: search takes a minute

*"Our main dashboard needs 60 seconds and often ends in a timeout."*

Ask for its time range, the number of panels and the refresh interval. Use the inspect function of a panel to see the query and its time. Common causes and cures:

- The range is 90 days for a question about today: set a shorter default.
- The data view is `logs-*`, so every stream of the company is asked: use a narrow pattern.
- Leading wildcards or a script calculate values at every query: make real fields.
- Each index is tiny, so a query asks thousands of shards: change to rollover by size.
- The question is about long trends: calculate hourly totals with a **transform**, a job that writes summaries into a small index, or use metrics.

Measure after each step, and keep what helped.

### Scenario 4: personal data in the logs

*"The data protection officer found e-mail addresses in the logs of the last months."*

First stop more from coming in: remove the field in an ingest pipeline today, for example as `final_pipeline`, and correct the program in the next release. Second, limit who can read the affected streams. Third, clean the past. Find the documents and use `_update_by_query` to remove the field, or delete the backing indexes earlier than planned if nobody needs them. Snapshots contain the data as well, so they need the same decision. Write down what was found, who could see it and what was done. The officer decides whether it must be reported.

### Scenario 5: design it

*"Design central logging for 200 servers and a Kubernetes cluster, 300 GB a day, 30 days."*

- **Questions first:** who reads the logs, which law applies, how much delay and loss is acceptable?
- **Collecting:** Elastic Agent with Fleet on servers and as a DaemonSet. Applications write JSON with common field names.
- **Buffer:** the files on the hosts cover an outage of a day. Kafka only if other systems need the same stream.
- **Storage:** 300 GB x 30 days x 2 copies are 18 TB, with reserve about 22 TB. Three days on hot nodes, the rest on warm ones. Three master-eligible nodes in three zones. Rollover at 40 GB gives about 225 primary shards.
- **Access:** single sign-on, roles by team, API keys with write rights only.
- **Operation:** a separate small monitoring cluster, so that you can see the state when the main one is ill. Alerts on disk, refused events and missing sources. Snapshots, and a restore test twice a year.
- **Alternative:** a hosted service, if nobody on the team can own the operation.

### Exercise

*"After an upgrade of one service, its events are in Kibana, but the filter `log.level : error` finds none of them."* Write down three possible causes and how you tell them apart.

### Solution

Open one event of the new version as JSON. (1) The field has another name now, for example `level` or `severity`: you see it at once. (2) The value is different, such as `ERROR` or `err`: `keyword` compares exactly, so it does not match. (3) The field is right in the document but not searchable, because the mapping has `dynamic: false` or the parser put it into another object: `_mapping` shows it. In all three cases the lasting solution is an agreed schema and a small test in the service that checks its log format.

### Key points

- First secure the remaining copy of the data, then make room, then search for the cause.
- Limit a flood at its source, and separate teams so that one cannot block all.
- Slow dashboards mostly have a wide range, a wide pattern or too many shards.
- A design answer starts with questions and contains a calculation.

### Questions

Question: Shippers have been blocked for five hours. What is the greatest risk, and what do you do first?
Answer: The log files on the hosts may be rotated away before they are sent, so I check rotation and lengthen it if needed. Then I free space in the cluster so that the shippers can continue. The order matters, because the hosts hold the only copy.

Question: How do you prevent one team from using up the capacity of the whole log platform?
Answer: Each large service gets its own data stream with its own retention, and separate queues or pipelines so that a backlog stays with its owner. I show the volume per team, warn when it jumps, and agree on limits at which the shipper drops debug lines.

Question: Why should the monitoring of the log cluster not live in the same cluster?
Answer: When the cluster has a problem, you need its metrics and logs most, and exactly then they are not available. A small separate cluster or another monitoring system keeps showing the state.

Question: You must remove personal data from three months of logs. What do people often forget?
Answer: They forget the copies: snapshots, dead letter queues, exported files and the original files on the hosts. They also forget to stop new data first. I remove the field at the entrance, clean or delete the indexes, treat the copies the same way and document it.
