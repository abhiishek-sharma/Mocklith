---
title: Collecting and shaping logs
level: intermediate
---

## Filebeat and Elastic Agent
A shipper sounds like a simple program: read a file and send it. The difficult part is what happens on a bad day. The file is renamed at midnight, the network breaks for ten minutes, the machine restarts. You need to know how Filebeat behaves then, because interviewers and outages ask the same question: can logs be lost or doubled?

### A Filebeat configuration

```yaml
filebeat.inputs:
  - type: filestream
    id: shop-api
    paths:
      - /var/log/shop/*.log
    parsers:
      - ndjson:
          target: ""
          overwrite_keys: true
          expand_keys: true
          add_error_key: true
processors:
  - add_host_metadata: ~
  - drop_event:
      when.equals.url.path: /health
output.elasticsearch:
  hosts: ["https://logs.example.com:9200"]
  api_key: "${ES_API_KEY}"
```

- `filestream` is the input for files. It replaced the older `log` input. Every `filestream` needs its own `id`, and you should never change it, because the reading position is stored under it.
- The `ndjson` parser reads each line as JSON. An empty `target` puts the fields at the top of the event. `expand_keys` turns a name with a dot, such as `url.path`, into levels, so that the conditions below find it. With `add_error_key`, a line that is not valid JSON gets an error field instead of disappearing quietly.
- **Processors** are small changes on the machine itself. Here the host name is added, and health checks are thrown away before they cost network and storage.
- `${ES_API_KEY}` is read from the environment or from Filebeat's own keystore, so the secret is not in the file.

Check it with `filebeat test config` and `filebeat test output`. Then run `filebeat -e` to see its own log on the screen.

### Positions, restarts and doubles

Filebeat keeps a **registry**, a small store on disk with the reading position of every file. The position moves forward only after the output has confirmed the events. This gives **at least once** delivery:

- If Elasticsearch is down, Filebeat waits and tries again. Nothing is lost while the files exist.
- If Filebeat crashes after sending and before saving the position, it sends some lines again. So doubles are possible.
- If a file is deleted before it was read, its lines are lost. Keep rotated files long enough for your longest outage, for example a day.

In a container, put the registry on a volume. Otherwise each new container reads all files from the beginning.

### Lines that belong together

A Java stack trace has fifty lines but is one event. The `multiline` parser joins them. You describe how a **new** event starts, and everything else is attached to the line before it.

```yaml
parsers:
  - multiline:
      type: pattern
      pattern: '^\d{4}-\d{2}-\d{2}'
      negate: true
      match: after
```

In words: lines that do **not** begin with a date (`negate: true`) are added **after** the previous line. This must happen in the shipper. Later, lines of different requests are mixed and cannot be joined safely.

### Elastic Agent and Fleet

With Beats, you install one program for logs, one for metrics and so on, and each has its file on each machine. **Elastic Agent** is a single program that does all of this. In Kibana, **Fleet** manages the agents from one place.

- An **integration** is a ready package for one product, for example nginx or PostgreSQL. It brings the input settings, the parsing and the dashboards.
- A **policy** is a list of integrations with their settings. You assign machines to it.
- **Fleet Server** is the contact point for the agents. When you change a policy, the agents fetch it and apply it.

| Point | Filebeat | Elastic Agent with Fleet |
|---|---|---|
| Configuration | a file on each machine | a policy in Kibana |
| Good when | files are managed by Ansible or similar | many machines, many products |
| Extra parts | none | Fleet Server |

For new systems, Elastic Agent is the direction in which the product develops. Filebeat is still supported, and you will meet it in many companies. Without Fleet, an agent can also run standalone with a local file.

### Containers

Containers should write to standard output, not to files inside the container. The container runtime stores this output in files on the host. So one shipper on each host is enough. In Kubernetes it runs as a DaemonSet, which means one copy on every machine, and it adds the names of pod, namespace and labels to each event.

### Exercise

Elasticsearch was down from 02:00 to 08:00. The application rotates its log every hour and keeps two old files. Which lines are lost, and what do you change?

### Solution

At 08:00 only the current file and the two before it exist, so about 06:00 to 08:00 is still there. The lines from 02:00 to about 06:00 were deleted before Filebeat could send them, apart from those it had already read into memory. Keep at least 24 files. Then an outage of a night does no harm.

### Key points

- The registry stores positions, and they move only after the output confirms.
- Delivery is at least once: doubles are possible, and loss happens when files disappear before they are read.
- Join multiline events in the shipper.
- Elastic Agent is one program with central policies through Fleet; Filebeat is configured per machine.

### Questions

Question: Can Filebeat lose or duplicate events?
Answer: It delivers at least once. It repeats events that were not confirmed, so a crash or a timeout can create duplicates. It loses lines if files are rotated away or deleted before they were read, or if the registry is lost and somebody skips the old files.

Question: What is the difference between Filebeat and Elastic Agent?
Answer: Filebeat ships logs only and is configured with a file on each machine. Elastic Agent is one program for logs, metrics and other data, and with Fleet it takes its configuration from a central policy in Kibana. Integrations add parsing and dashboards.

Question: Stack traces arrive in Kibana as fifty separate events. How do you fix it?
Answer: Best is JSON logging, where the trace is one field. If I cannot change the application, I use the multiline parser in the shipper with a pattern for the start of an event, so all other lines are attached to the previous one.

Question: How do you collect logs in Kubernetes?
Answer: The applications write to standard output, and the runtime stores that on the node. A DaemonSet runs one Filebeat or Elastic Agent on every node, reads these files and adds metadata such as pod, namespace and labels.

## Ingest pipelines: turning text into fields
Your web server writes plain text, and you cannot change it. But you want to filter by status and draw the response time. The text must become fields before it is stored. An **ingest pipeline** does this inside Elasticsearch. It is a named list of **processors**, and each event passes through them in order.

### Two ways to cut a line

`dissect` splits a line at fixed separators. It is fast and easy to read, and right when every line has the same shape. `grok` uses named patterns that are based on regular expressions. It is right when parts are optional or vary.

```json
PUT _ingest/pipeline/shop-access
{
  "processors": [
    { "grok": {
        "field": "message",
        "patterns": [
          "^%{IP:ip} %{NOTSPACE:time} %{WORD:method} %{NOTSPACE:path} %{INT:status:int}"
        ] } },
    { "date": { "field": "time", "formats": ["ISO8601"] } },
    { "remove": { "field": "time" } }
  ],
  "on_failure": [
    { "set": { "field": "event.kind", "value": "pipeline_error" } },
    { "set": { "field": "error.message",
        "value": "{{{ _ingest.on_failure_message }}}" } }
  ]
}
```

`%{IP:ip}` means: a text with the shape of an IP address stands here, store it in `ip`. `:int` at the end stores a number and not a text. The `date` processor reads the time and writes it to `@timestamp`, and `remove` deletes the helper field. In a real pipeline you would use the ECS names, such as `client.ip`. The list `on_failure` runs when a processor fails. Here it marks the event and keeps the original message, so the event is stored and somebody can find it.

This is what grok does, written with Python's regular expressions:

```python
import re

PATTERNS = {"IP": r"\d+\.\d+\.\d+\.\d+", "WORD": r"\w+", "PATH": r"/\S*", "INT": r"\d+"}


def grok(pattern, line):
    regex = re.sub(
        r"%\{(\w+):(\w+)\}",
        lambda part: f"(?P<{part[2]}>{PATTERNS[part[1]]})",
        pattern,
    )
    found = re.match(regex, line)
    return found.groupdict() if found else {"tag": "parse failure"}


shape = "%{IP:client} %{WORD:method} %{PATH:path} %{INT:status}"
print(grok(shape, "192.0.2.7 GET /cart 200"))
print(grok(shape, "upstream timed out"))
```

Output:
```text
{'client': '192.0.2.7', 'method': 'GET', 'path': '/cart', 'status': '200'}
{'tag': 'parse failure'}
```

### Useful processors

| Processor | Use |
|---|---|
| `dissect`, `grok` | cut text into fields |
| `json` | parse a field that contains JSON text |
| `date` | read a time and store it in `@timestamp` |
| `set`, `rename`, `remove` | change fields |
| `convert` | change the type, for example text to integer |
| `geoip` | find country and city of an address |
| `user_agent` | find browser and system |
| `drop` | throw the event away |
| `script` | small program in the language Painless |
| `reroute` | send the event to another data stream |

### Always use the time from the line

Without a `date` processor, the event has the time when the shipper read it. In normal operation this is nearly the same. After an outage of an hour, all lines arrive at once, and Kibana shows a peak that never happened. The order is wrong too, and nothing fits to other systems. Also check the time zone. A line without a zone is read as UTC, unless you name the zone in the `timezone` option.

### Testing without storing

Never develop a pipeline on live data. Send examples to `_simulate`:

```json
POST _ingest/pipeline/shop-access/_simulate
{
  "docs": [
    { "_source": { "message": "192.0.2.7 2026-03-02T10:15:00Z GET /cart 200" } },
    { "_source": { "message": "upstream timed out" } }
  ]
}
```

The answer shows the resulting document for each example. With `?verbose`, you see the state after each processor. Collect ten to twenty real lines, with the strange ones among them, and run them after each change. Kibana has the same function under Ingest Pipelines, and a Grok Debugger in Dev Tools.

### Connecting a pipeline

Set `index.default_pipeline` in the index template, and every event for this index passes through it. A request can also name one with `?pipeline=shop-access`. A second setting, `index.final_pipeline`, always runs last, for example to remove private data.

> Slow grok patterns cost processor time on the Elasticsearch nodes. A pattern that starts with `%{GREEDYDATA}` tries many combinations when a line does not fit. Begin the pattern with `^` and describe the line from the left.

### Exercise

The lines look like `2026-03-02T10:15:00Z ERROR payment card refused`. Every line has the same shape, and the text at the end can have spaces. Write the two processors for time, level, service and message.

### Solution

```json
{
  "processors": [
    { "dissect": {
        "field": "message",
        "pattern": "%{tmp_time} %{log.level} %{service.name} %{message}" } },
    { "date": { "field": "tmp_time", "formats": ["ISO8601"] } }
  ]
}
```

The shape is fixed, so `dissect` is enough and faster than `grok`. The last key takes the whole rest of the line. `date` writes to `@timestamp` by default.

### Key points

- `dissect` for fixed shapes, `grok` for lines that vary.
- Use the time in the line, with the right zone.
- Mark failed events with `on_failure`, so that they stay visible.
- Test with `_simulate` and real, strange examples.

### Questions

Question: When do you use dissect and when grok?
Answer: Dissect splits at fixed separators, needs no regular expressions and is faster, so I use it when all lines have the same shape. Grok is for lines with optional or varying parts. Both can be combined: dissect for the fixed head, grok for the rest.

Question: What goes wrong if the stored time is the arrival time?
Answer: After a delay or an outage, old events appear as new ones. The order is wrong, charts show peaks that never happened, alerts can fire falsely, and the logs cannot be compared with other systems.

Question: A processor fails for some events. What happens by default, and what do you do instead?
Answer: By default the pipeline stops and the document is refused, so it can be lost. I add on_failure to mark the event and keep the original text, or send it to a separate stream, and I watch the number of such events.

Question: How do you test a change to a pipeline?
Answer: With the simulate call and a saved set of real log lines, including broken ones. It returns the resulting documents without storing them, and the verbose form shows the result after each processor.

## Logstash: filters, queues and routes
Ingest pipelines cover the common changes. Some needs go beyond them: reading from Kafka, asking a database for the customer name, sending errors to one place and everything to another. For this there is **Logstash**, a separate server program between the sources and the destinations.

### Three stages

```ruby
input {
  beats { port => 5044 }
}
filter {
  if [service][name] == "web" {
    dissect {
      mapping => { "message" => "%{client_ip} %{method} %{path} %{status}" }
    }
    mutate { convert => { "status" => "integer" } }
  }
  date { match => ["log_time", "ISO8601"] }
}
output {
  if "_dissectfailure" in [tags] {
    file { path => "/var/log/logstash/failed.json" }
  } else {
    elasticsearch {
      hosts => ["https://logs.example.com:9200"]
      data_stream => true
      api_key => "${ES_API_KEY}"
    }
  }
}
```

- **Inputs** receive events: `beats`, `kafka`, `http`, `syslog`, `jdbc` for databases and many more.
- **Filters** change them in order. The names are familiar: `grok`, `dissect`, `date`, `mutate`, `geoip`.
- **Outputs** send them away. Several outputs are allowed, and every event goes to all of them unless you write an `if`.

A nested field is written with square brackets, so `service.name` becomes `[service][name]`. If a filter cannot read a line, Logstash does not stop. It adds a tag such as `_grokparsefailure` or `_dissectfailure`. If you never look at these tags, you do not notice that half of your lines have no fields.

Test the file before you use it:

```bash
bin/logstash -f shop.conf --config.test_and_exit
```

### Workers and batches

One event does not travel alone. **Workers**, one per processor core by default, take batches of 125 events from the queue and run them through filters and outputs. Larger batches are more efficient for Elasticsearch and need more memory. If the processors are busy, the filters are the limit, often grok. If they are idle and events are waiting, the output is the limit, and more workers may help, because they spend their time waiting for answers.

> With several workers, events can overtake each other. A few functions, such as the `aggregate` filter, need one worker to be correct.

### Queues

Between input and filter there is a queue. By default it lies in memory and is small. If Logstash crashes, its content is lost. There are two improvements.

| Queue | Setting | Protects against |
|---|---|---|
| Persistent queue | `queue.type: persisted` | loss at a crash or restart, short peaks |
| Dead letter queue | `dead_letter_queue.enable: true` | loss of events that Elasticsearch refuses as invalid |

The **persistent queue** is written to disk. Set `queue.max_bytes` to the size that covers your longest expected outage. When it is full, Logstash stops accepting data, and the shippers wait. This is called **back pressure**: the slowdown travels back to the source, and the source is the log file, which can wait.

The **dead letter queue** keeps events that Elasticsearch refused for good, for example because a text arrived in a number field. A second pipeline can read them, repair them and send them again. Without it, Logstash logs a warning and drops such events.

### Kafka in between

Large systems put a message broker such as Kafka between the shippers and Logstash. It can hold days of data, absorb peaks and serve other consumers of the same events. The cost is one more system to run. Start without it. Add it when an outage of the log system would be longer than your files or disk queues can cover, or when several systems need the same stream.

### Several pipelines

In `pipelines.yml` you can define several pipelines in one process, each with its own queue and its own workers. Then a slow destination for one does not hold up the others. In a single file with several outputs, one blocked output stops all.

### Exercise

You have two needs: (a) nginx logs should get the fields status and duration, and (b) events should be read from Kafka, get the customer class from a database, and errors should also go to a second system. Which tool do you take for each, and why?

### Solution

For (a) take an ingest pipeline or the ready nginx integration. Nothing else has to be installed. For (b) take Logstash. It has a Kafka input, it can ask a database with its JDBC filters, and it can route events to two outputs. Use two pipelines, so that a failure of the second system does not stop the first.

### Key points

- Input, filter, output, with `if` for routing.
- Failed parsing adds a tag, so count events with tags such as `_grokparsefailure`.
- The persistent queue protects events against a crash, the dead letter queue keeps events that were refused.
- Back pressure sends the slowdown to the source instead of losing data.

### Questions

Question: Logstash or ingest pipeline: how do you decide?
Answer: An ingest pipeline runs inside Elasticsearch and needs no extra server, so it is my first choice for parsing. Logstash is right for sources like Kafka, for enrichment from other systems, for several destinations and for a buffer on disk. The price is one more system to operate.

Question: What does a persistent queue do, and what does it not do?
Answer: It stores events on disk between input and filters, so a crash or a short outage of the output does not lose them. It does not help if the disk of that machine is destroyed, and it does not handle events that Elasticsearch refuses as invalid. For those there is the dead letter queue.

Question: Elasticsearch gets slow. What happens step by step to a chain of Filebeat, Logstash and Elasticsearch?
Answer: The outputs of Logstash wait and repeat, its queue fills, and then it accepts no more events. Filebeat notices this and stops reading ahead. The lines wait in the log files, and when Elasticsearch recovers, everything is sent. Loss happens only if files are deleted before that.

Question: Half of the events have no status field. Where do you look?
Answer: I search for the failure tags such as _grokparsefailure and look at the original messages of these events. Usually the log format changed or has a second form. I add a pattern for it, test it with real lines, and set an alert on the number of tagged events.
