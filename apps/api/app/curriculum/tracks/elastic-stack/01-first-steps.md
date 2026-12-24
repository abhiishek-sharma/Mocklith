---
title: First steps with central logs
level: basic
---

## The path of a log line
Your shop runs on twenty servers. A customer says that a payment failed at 14:05. To find the reason, you would have to log in to each server and search its files. If the payment ran in a container that has been deleted since, its log is gone as well. Central logging solves this. Every program sends its log lines to one place, and you search them all at once.

The **Elastic Stack** is a set of programs that do this job together. An older name is ELK, from the first letters of Elasticsearch, Logstash and Kibana.

### The parts

| Part | Job |
|---|---|
| Filebeat | a small program next to your application that reads log files and sends them on |
| Elastic Agent | a newer single program that collects logs, metrics and more, and can be managed from Kibana |
| Logstash | an optional program in the middle that changes, joins and routes events |
| Elasticsearch | the database that stores the events and searches them |
| Kibana | the web page where people search, draw charts and set alerts |

A program that only collects and sends is called a **shipper**. The small shippers of Elastic are called **Beats**: Filebeat reads files, Metricbeat reads numbers from systems, and there are a few others.

### One line on its way

```text
application -> /var/log/shop/api.log
                     |
                 Filebeat          reads new lines, remembers its place
                     |
            ingest pipeline        splits the line into fields
                     |
              Elasticsearch        stores and indexes the event
                     |
                  Kibana           shows it to you
```

1. The application writes a line to a file or to its standard output.
2. Filebeat notices the new line. It wraps the line in an **event**, a JSON object that also holds the time, the host name and the file name.
3. An **ingest pipeline**, a list of small steps inside Elasticsearch, can split the text into fields such as status code and duration.
4. Elasticsearch stores the event as a **document**. It also builds an index, similar to the index at the back of a book, so that it can find words without reading everything.
5. You open Kibana and ask for all lines with the order number.

In a healthy system this takes a few seconds. So the stack is good for finding out what just happened, but it is not a control system that reacts within milliseconds.

### Why a shipper and not direct writing

You could let the application write straight to Elasticsearch. Most teams avoid this. If Elasticsearch is slow or down, the application must wait, keep the lines in memory or lose them. With a file in between, the application only writes to the disk. The shipper remembers how far it has read and goes on later. A short outage of the log system then costs you nothing, as long as the files still exist.

### Do you need Logstash?

For a small or medium system, often not. Filebeat can send directly to Elasticsearch, and ingest pipelines can do the common changes. Logstash earns its place when you receive data from many kinds of sources, send it to several destinations, or need a large buffer on disk. A later lesson covers it.

### What the stack is not

It is not a replacement for metrics. To know the request rate of the last year, a small number per minute is far cheaper than a billion stored lines. It is also not an archive that you never have to think about. Logs grow every day, and someone must decide how long they stay.

> There is also OpenSearch, a separate project that started as a copy of Elasticsearch 7.10. The ideas in this course carry over, but names of features, licenses and newer functions differ. Check which of the two a company runs.

### Exercise

A small company has three servers and one application. It wants to search the logs of the last 14 days. The logs are already JSON. Name the parts that you would install, where each one runs, and one part that you would leave out.

### Solution

Run Filebeat or Elastic Agent on each of the three servers. Run Elasticsearch and Kibana on a separate machine or use a hosted service, so that a problem on an application server does not take the logs with it. Leave out Logstash. The lines are already JSON, there is one source and one destination, so it would only be one more program to look after.

### Key points

- Shipper, optional processing, Elasticsearch, Kibana: that is the order of the path.
- A shipper remembers its position in the file, so a short outage does not lose lines.
- Logstash is optional and pays off with many sources, several destinations or a need for a disk buffer.
- Logs explain single events, and metrics show numbers over time.

### Questions

Question: What does each part of the ELK Stack do?
Answer: Elasticsearch stores and searches the data. Logstash receives, changes and routes events. Kibana is the web interface for searching, dashboards and alerts. Beats or Elastic Agent were added later as light collectors on the machines, and that is why the name is now Elastic Stack.

Question: Why send logs to a central place instead of reading files on each server?
Answer: You can search all servers at once and follow one problem across them. The logs also survive when a server or a container is removed, which is often exactly when you need them.

Question: Why is it risky if an application writes its logs directly to Elasticsearch?
Answer: The application then depends on the log system. When Elasticsearch is slow or unreachable, the application has to block, use more and more memory or drop lines. Writing to a file or standard output and using a shipper separates the two.

Question: When would you add Logstash?
Answer: When events come from many different sources, go to more than one destination, need changes that ingest pipelines cannot do well, or need a large buffer on disk before Elasticsearch. For one source of clean JSON logs I would leave it out.

## Running the stack on your machine
You learn this stack fastest when you can break it without harm. In this lesson you start Elasticsearch and Kibana on your own computer, store a few events by hand and search them. You need Docker with Compose and about 4 GB of free memory.

### The Compose file

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:9.2.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - ES_JAVA_OPTS=-Xms1g -Xmx1g
    ports: ["127.0.0.1:9200:9200"]
    volumes: ["esdata:/usr/share/elasticsearch/data"]
  kibana:
    image: docker.elastic.co/kibana/kibana:9.2.0
    environment:
      - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
    ports: ["127.0.0.1:5601:5601"]
    depends_on: [elasticsearch]
volumes:
  esdata:
```

- `discovery.type=single-node` tells Elasticsearch not to look for other nodes. A **node** is one running Elasticsearch process, and nodes that work together form a **cluster**.
- `xpack.security.enabled=false` turns off passwords and encryption. This is acceptable only on your own machine.
- `ES_JAVA_OPTS` sets the memory of the Java process, called the **heap**, to 1 GB.
- `127.0.0.1:` in front of the port means that other computers cannot connect.
- Kibana and Elasticsearch have the same version. Always keep them equal.

> Never copy the security line to a server. Open Elasticsearch servers on the internet are found and emptied by automatic programs within a short time. Since version 8, passwords and encryption are on by default, and they should stay on.

Start it with `docker compose up -d`. After a minute, check it:

```bash
curl -s localhost:9200/_cluster/health?pretty
```

The answer contains `"status" : "green"` or `"yellow"`. If the container stops right after the start on Linux, read its log. A common message says that `vm.max_map_count` is too low. It is a limit of the Linux kernel, and `sudo sysctl -w vm.max_map_count=262144` raises it.

### Storing the first events

Elasticsearch speaks HTTP and JSON. You could use `curl` for everything, but Kibana has a better place: open `http://localhost:5601`, and choose **Dev Tools** in the menu. There you write only the method, the path and the body.

```json
POST logs-shop.api-default/_bulk
{ "create": {} }
{ "@timestamp": "2026-03-02T10:00:00Z", "log.level": "info", "message": "order placed" }
{ "create": {} }
{ "@timestamp": "2026-03-02T10:00:05Z", "log.level":"error", "message":"payment refused" }
```

The `_bulk` call stores several documents in one request. Each document has two lines: what to do, and the document itself. The last line must end with a line break. The name `logs-shop.api-default` is not random. It follows the pattern type, dataset, namespace. Elasticsearch has a built-in template for names of the form `logs-*-*`, so it creates the storage with good settings for logs.

### Asking for them back

```json
GET logs-shop.api-default/_search
{
  "query": { "match": { "message": "payment" } }
}
```

The answer has a part named `hits`. It contains the number of matching documents and the documents. The original JSON of each stands under `_source`.

### Three addresses to remember

| Request | Shows |
|---|---|
| `GET _cluster/health` | whether the cluster is healthy |
| `GET _cat/indices?v` | all indexes with size and number of documents |
| `GET logs-shop.api-default/_mapping` | the fields and their types |

`_cat` answers are small text tables for people. `?v` adds the line with the column names. Clients in programs should use the JSON calls.

### Exercise

Add a third event with level `warn` and the message `payment slow` one minute later. Then write a search that finds both payment events and shows the newest first.

### Solution

```json
POST logs-shop.api-default/_doc
{ "@timestamp": "2026-03-02T10:01:05Z", "log.level": "warn", "message": "payment slow" }

GET logs-shop.api-default/_search
{
  "query": { "match": { "message": "payment" } },
  "sort": [ { "@timestamp": "desc" } ]
}
```

`_doc` stores a single document. `match` looks for the word inside the message, so it finds "payment refused" and "payment slow". Without `sort`, the results come ordered by how well they match, which is rarely what you want for logs.

### Key points

- A node is one process, and a cluster is a group of nodes.
- Security is on by default since version 8; turn it off only on your own machine.
- Elasticsearch is used over HTTP with JSON, and Dev Tools in Kibana is the best place to try requests.
- `_bulk` stores many documents in one request, and shippers use it all the time.

### Questions

Question: Elasticsearch in Docker stops at once on a Linux machine and mentions vm.max_map_count. What is this?
Answer: It is a kernel limit for the number of memory areas that a process may map. Elasticsearch maps its index files into memory and needs a high value, so it refuses to start. You raise it with sysctl on the host, not inside the container.

Question: Why do you use the bulk API for logs?
Answer: Each HTTP request has a fixed cost, so one request per log line would waste most of the time. Bulk sends hundreds or thousands of events in one request. The answer reports the result for each event, so a client must check it for single failures.

Question: What is wrong with opening port 9200 to the internet for a quick test?
Answer: Whoever reaches an unprotected port can read, change and delete all data. Such servers are found by scanners quickly. I would bind the port to the local machine or a private network and keep authentication and TLS on.

## Structured logs and common field names
Look at this line: `Payment for order 4711 failed after 8.2 s with 502`. A person understands it at once. For a machine it is only a list of words. To answer "how many payments took longer than five seconds?", a program would have to pick the number out of the sentence, and the sentence changes with the next release.

A **structured log** writes the same event as named fields, normally as one JSON object per line. Then every field can be filtered, counted and drawn.

### From sentence to event

```python
import json


def log_event(level, message, **fields):
    event = {"log.level": level, "service.name": "checkout", "message": message}
    event.update(fields)
    print(json.dumps(event))


log_event(
    "error",
    "payment failed",
    **{"http.response.status_code": 502, "event.duration": 8200000000},
)
log_event("info", "order placed", **{"order.id": "4711"})
```

Output:
```text
{"log.level": "error", "service.name": "checkout", "message": "payment failed", "http.response.status_code": 502, "event.duration": 8200000000}
{"log.level": "info", "service.name": "checkout", "message": "order placed", "order.id": "4711"}
```

The message stays short and always the same, and the changing values are in fields. So you can group by message and count how often each one happens. In a real program you do not write this function yourself. Every common logging library has a JSON format, and Elastic offers small libraries that produce the right names.

### One event, one line

Shippers read files line by line. If a JSON object is printed over several lines, each line arrives as a broken event. So write compact JSON without line breaks. A stack trace, the list of calls that led to an error, belongs in one field, where its line breaks are stored as `\n`.

### The same names everywhere

Three teams write `status`, `statusCode` and `http_status` for the same thing. Now one search needs three conditions, and a dashboard works for one team only. The **Elastic Common Schema**, short **ECS**, is a public list of names and types that avoids this.

| Field | Meaning |
|---|---|
| `@timestamp` | when the event happened |
| `message` | the text for people |
| `log.level` | `debug`, `info`, `warn`, `error` |
| `service.name` | the program that wrote the event |
| `host.name` | the machine |
| `http.response.status_code` | the HTTP status as a number |
| `url.path` | the path of the request |
| `event.duration` | how long it took, in nanoseconds |
| `trace.id` | the id that all events of one request share |
| `error.stack_trace` | the stack trace |

A dot in a name means a level. `log.level` can be sent as `{"log": {"level": "error"}}` or as a key with a dot. Elasticsearch treats both as the same field. For your own business data, use a name of your own as the first level, such as `shop.order.id`, so that it never collides with a name of the schema.

### One id for the whole request

A single click in a shop can touch five services. If the first service creates an id and passes it on with every call, and each service writes it into `trace.id`, one search returns the whole story. Tracing tools create such an id automatically. Without them, generate a random one at the entrance and pass it in an HTTP header.

### What must never be in a log

Many people can read logs, and logs are copied and kept. Do not write passwords, tokens, session cookies or card numbers. Be careful with whole request bodies and with e-mail addresses. Privacy laws treat them as personal data, and a user may ask you to delete them. The best place to remove such values is the program itself, before they leave the machine.

### Exercise

Turn this line into a structured event with names from the table: `2026-03-02T10:15:00Z WARN search GET /products took 1200 ms, status 200`. Mind the unit of the duration.

### Solution

```json
{
  "@timestamp": "2026-03-02T10:15:00Z",
  "log.level": "warn",
  "service.name": "search",
  "message": "slow request",
  "url.path": "/products",
  "http.request.method": "GET",
  "http.response.status_code": 200,
  "event.duration": 1200000000
}
```

1200 ms are 1,200,000,000 nanoseconds, because one millisecond has a million. In the file this object must stand on one line.

### Key points

- One JSON object per line, a short constant message and changing values in fields.
- ECS gives shared names and types, so one search and one dashboard work for all services.
- A shared `trace.id` connects the events of one request.
- Secrets and personal data are removed in the program, not later.

### Questions

Question: What can you do with structured logs that is hard with free text?
Answer: You can filter, count and group by exact fields such as service, status or duration, without guessing the wording. The queries keep working when somebody changes the text of the message. Shared names also let one search cover many services.

Question: What is the Elastic Common Schema?
Answer: It is a published list of field names and types for events, for example service.name, log.level and http.response.status_code. If all sources use it, searches, dashboards and alerts work across them, and the ready-made ones from Elastic fit your data.

Question: Why should the message be constant and not contain the order number?
Answer: A constant message can be grouped and counted, so you see that "payment failed" happened 300 times. With the number inside, every message is different. The number goes into its own field, where it can still be searched.

Question: How do you follow one customer request through five services in the logs?
Answer: The first service creates or receives a trace id, passes it along in a header with each call, and every service writes it into the same field, trace.id. One search for the id then returns all events in order of time.

## Searching in Kibana with Discover and KQL
The events are stored, and now somebody reports an error. Your work begins in **Discover**, the page of Kibana for looking at single events. A good search there takes one minute. A bad one shows you ten thousand lines.

### Telling Kibana where to look

Kibana needs to know which data belong together. A **data view** is a saved pattern of names, such as `logs-shop.*`, plus the name of the time field, normally `@timestamp`. You create it once in the settings, and after that Discover offers it. When you search and see nothing, check two things first: is the right data view chosen, and does the time range in the upper right corner contain your event? The default range is only the last 15 minutes. This is the most common reason for an empty page.

### The query language KQL

The search field understands **KQL**, the Kibana Query Language. The form is `field : value`.

| You want | KQL |
|---|---|
| one exact field | `service.name : "checkout"` |
| several values | `log.level : (error or warn)` |
| numbers | `http.response.status_code >= 500` |
| both conditions | `service.name : "checkout" and log.level : "error"` |
| not | `not url.path : "/health"` |
| the field exists | `trace.id : *` |
| beginning of a value | `host.name : web-*` |
| a phrase in the text | `message : "connection reset"` |
| any of the words | `message : connection reset` |

Look at the last two rows. With quotes, the words must stand next to each other. Without quotes, one of the words is enough. People often forget the quotes and wonder about thousands of results.

`and` binds more tightly than `or`. So `a : 1 or b : 2 and c : 3` means `a : 1 or (b : 2 and c : 3)`. Write brackets when you mix them.

KQL is only for filtering. It cannot sort, count or change data. For regular expressions you can switch the field to the older Lucene syntax, and for counting and calculating there is ES|QL, which has its own lesson.

### A method that works

1. Set the time range. Choose a few minutes around the reported time, not the last seven days.
2. Filter by service and level.
3. Look at the bar chart above the list. It shows the number of hits over time. A sudden high bar often tells you when the problem began.
4. Open one event. Next to each field is a button that adds this value as a filter or excludes it.
5. Remove noise step by step. If 90 percent of the hits are one harmless message, exclude it.
6. Take the `trace.id` of a failed request, remove all other filters and search for this id. Now you see the whole request.

In the list on the left, click a field to see its most frequent values in the current result. Suppose 80 percent of all errors come from one host. Then you have learned more in two seconds than by reading a hundred lines.

### Make the table readable

By default, each row shows the whole document. Add the columns that matter, for example `service.name`, `log.level` and `message`. Save the search with a clear name, and share the link with your team. Choose an absolute time in the link, such as 14:00 to 14:20. "Last 15 minutes" shows something else when your colleague opens it an hour later.

### Leading wildcards are slow

`message : *timeout*` works on a small system. A star at the front means that Elasticsearch cannot use its sorted list of terms and must look at every one of them. For whole words you do not need the star, because `message` is split into words anyway: `message : timeout` finds "timeout" in the middle of a sentence. It does not find "timeouts" or "connecttimeout", since these are different words.

### Exercise

Write one KQL line for: all events of the services `checkout` and `payment` with a status of 500 or higher, except for the path `/health`, that have a trace id.

### Solution

```text
service.name : (checkout or payment) and http.response.status_code >= 500
  and not url.path : "/health" and trace.id : *
```

In the search field you write it on one line. The list in brackets saves you from repeating `service.name`.

### Key points

- Empty result: check the time range and the data view first.
- Quotes search a phrase; without them, any one of the words matches.
- Start broad, exclude noise, then take a `trace.id` and look at the whole request.
- A star at the beginning of a word is slow, and usually not needed for whole words.

### Questions

Question: A colleague sends you a Kibana link, and you see other events than they did. Why?
Answer: The link probably contains a relative time range such as the last 15 minutes, which means a different period now. An absolute range from one clock time to another always shows the same events. It could also be a different data view or missing rights.

Question: How would you search for the cause of a failed payment at 14:05?
Answer: I set the time to some minutes around 14:05, filter by the payment service and by errors, and look for the customer's order id. From one matching event I take the trace id and search only for that, which shows the events of all services in this request in order.

Question: What is the difference between message : "read timeout" and message : read timeout?
Answer: With quotes it is a phrase search, so both words must appear next to each other in this order. Without quotes, a document matches if it contains either word, which returns many more and less useful results.

Question: What can KQL not do?
Answer: It only filters documents. It cannot aggregate, sort or calculate new values. For that you use Lens charts, the Elasticsearch query language with aggregations, or ES|QL.
