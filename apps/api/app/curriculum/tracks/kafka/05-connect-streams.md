---
title: Connect and Streams
level: intermediate
---

## Move data with Kafka Connect
Each team writes its own program to copy a database table into Kafka, and another one to copy a topic into a search engine. All of them need the same things: remembering the position, retries, restarts, parallel work and monitoring. **Kafka Connect** is a server for exactly this job. You describe the copy in a config, and no code is needed.

### Parts

- A **connector** is a plugin for one kind of system. A **source** connector reads from outside and writes to Kafka. A **sink** connector reads from Kafka and writes outside.
- A **task** is a part of the work of a connector. More tasks mean more speed.
- A **worker** is a process that runs tasks. In **distributed mode**, several workers form a group. If one dies, its tasks move to the others. **Standalone mode** is one process with local files, for tests.
- A **converter** turns the data into bytes and back, for example JSON or Avro.

```text
database -> source task -> converter -> topic
topic -> converter -> sink task -> storage
```

Workers keep their configs, the status and the positions of sources in three internal, compacted topics. So a worker has no state of its own, and you can replace it at any time.

### Start a connector

You control Connect with a REST interface. This config copies a topic into a database table with a JDBC sink plugin:

```json
{
  "name": "orders-to-reports",
  "config": {
    "connector.class": "io.confluent.connect.jdbc.JdbcSinkConnector",
    "tasks.max": "3",
    "topics": "shop.orders.state",
    "connection.url": "jdbc:postgresql://db.example.com/reports",
    "insert.mode": "upsert",
    "pk.mode": "record_key",
    "pk.fields": "order_id",
    "errors.tolerance": "all",
    "errors.deadletterqueue.topic.name": "orders-to-reports.dlq",
    "errors.deadletterqueue.context.headers.enable": "true"
  }
}
```

```bash
curl -X POST -H "Content-Type: application/json" \
  --data @orders-to-reports.json http://localhost:8083/connectors
curl http://localhost:8083/connectors/orders-to-reports/status
```

`tasks.max` is an upper limit. A sink cannot use more tasks than the topics have partitions, because its tasks are members of a consumer group. `insert.mode` is `upsert`, so an event that arrives twice does not create two rows. The last three lines send records that cannot be converted to a dead letter topic. Without them, one bad record stops the task.

> A failed task does not start again by itself. Watch the status and restart it with a `POST` to `/connectors/NAME/restart?includeTasks=true`.

### Small changes on the way

A **single message transform**, or SMT, changes one record at a time: rename a field, drop a field, choose the topic from a value. For joins, sums or lookups, use a stream program.

```json
{
  "transforms": "hide",
  "transforms.hide.type": "org.apache.kafka.connect.transforms.ReplaceField$Value",
  "transforms.hide.exclude": "phone,email"
}
```

### Change data capture

How does a source connector find changed rows? A simple one runs a query every few seconds: give me rows with a newer `updated_at`. This misses deleted rows, misses changes between two queries, and loads the database.

**Change data capture**, or CDC, reads the log that the database writes for its own safety, such as the write-ahead log of PostgreSQL or the binlog of MySQL. It sees each insert, update and delete, in order, with little load. Debezium is the best known open source connector for this. An update gives an event with the row before and after:

```json
{
  "op": "u",
  "before": {"id": 17, "status": "created"},
  "after": {"id": 17, "status": "paid"},
  "source": {"table": "orders"}
}
```

`op` is `c` for create, `u` for update, `d` for delete and `r` for a row that was read in the first snapshot.

CDC has one danger. The events have the form of your tables. If other teams read them, you cannot change your tables freely any more. The outbox pattern from the last lesson works very well here: CDC reads only the outbox table, and the events have a form that you designed.

### Guarantees

A sink commits its position after writing, so a crash can repeat records. That is at least once, and an upsert or a unique key makes it safe. Some connectors offer exactly once by saving the offset with the data. For sources, distributed workers support exactly once when the connector allows it and you turn it on with `exactly.once.source.support`.

### Exercise

You must copy a table `products` from PostgreSQL to a search index. Deleted products must disappear from the search within seconds. Name the parts of the pipeline, and say how a deletion travels.

### Solution

A CDC source connector reads the write-ahead log of PostgreSQL and writes to a compacted topic with the product id as key. A sink connector writes to the search index, with the key as the document id. A deletion appears as an event for that key, followed by a tombstone, which is an event without a value. The sink, set to handle null values as deletes, removes the document. A source that polls with a query would miss the deletion.

### Key points

- Connect runs ready connectors with positions, retries and scaling included.
- Source connectors write to Kafka, and sink connectors read from Kafka.
- CDC reads the log of the database, so it sees deletes and all changes, with little load.
- Make sinks idempotent with upserts, and send records that cannot be converted to a dead letter topic.

### Questions

Question: Why use Kafka Connect and not a small program with a consumer?
Answer: Connect already handles positions, retries, scaling over workers, restarts, format conversion and monitoring, and ready plugins exist for many systems. A program of your own is right when you need real business logic or no good connector exists.

Question: What is the advantage of log based change data capture over a query on updated_at?
Answer: It sees every change in order, also deletes and several changes between two polls. It adds little load, because it reads the log and does not query the tables. A query misses deleted rows and depends on a correct timestamp column.

Question: You set tasks.max to 10 for a sink, but only 4 tasks do any work. Why?
Answer: The sink tasks form a consumer group, so their number is limited by the partitions. The topic probably has 4 partitions. More partitions are needed for more parallel work.

Question: What does a single message transform do, and what is it not for?
Answer: It changes one record while it passes, for example it drops or renames a field or routes by a value. It has no memory of other records, so joins, counts and windows belong in a stream program.

## Kafka Streams, streams and tables
A consumer handles one event at a time. Many questions need more: how much did each customer spend, or what is the city of the customer in this order? You need state and joins, and they must survive crashes. **Kafka Streams** is a Java library for this. It is not a cluster. Your program is a normal service, and you start as many copies as you need.

### A first topology

```java
Properties config = new Properties();
config.put(StreamsConfig.APPLICATION_ID_CONFIG, "revenue");
config.put(StreamsConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
config.put(StreamsConfig.PROCESSING_GUARANTEE_CONFIG,
    StreamsConfig.EXACTLY_ONCE_V2);

StreamsBuilder builder = new StreamsBuilder();
builder.stream("payments", Consumed.with(Serdes.String(), Serdes.Long()))
    .filter((customer, cents) -> cents > 0)
    .groupByKey()
    .reduce(Long::sum)
    .toStream()
    .to("revenue-by-customer", Produced.with(Serdes.String(), Serdes.Long()));

KafkaStreams app = new KafkaStreams(builder.build(), config);
Runtime.getRuntime().addShutdownHook(new Thread(app::close));
app.start();
```

A **Serde** is a serializer and deserializer in one object. The builder describes a graph of steps, called a **topology**. Nothing runs until `start()`. The `application.id` is also the consumer group and the prefix of the internal topics, so do not change it later.

### Stream or table

The same topic can be read in two ways.

- A **KStream** is a series of facts. Two events with the key `amy` are two facts, and both count.
- A **KTable** is the latest value for each key. The second event with the key `amy` replaces the first.

```python
events = [("amy", 30), ("ben", 10), ("amy", 50)]

as_stream = sum(value for _, value in events)
table = {}
for key, value in events:
    table[key] = value

print("sum of the stream:", as_stream)
print("table:", table, "sum:", sum(table.values()))
```

Output:
```text
sum of the stream: 90
table: {'amy': 50, 'ben': 10} sum: 60
```

If the events are payments, 90 is right. If they are account balances, 60 is right. Ask what the event means: something that happened, or the new state. A table can always be written as a stream of its changes, and a stream can always be collected into a table.

A **GlobalKTable** is a table that each instance loads completely, not only its own partitions. It fits small lookup data, such as countries.

### Joins

| Join | Result | Condition |
|---|---|---|
| KStream with KTable | each event gets the current table value | same key and same number of partitions |
| KTable with KTable | a new table, updated by both sides | same key; joins by another field also exist |
| KStream with KStream | pairs that happen close in time | needs a time window |
| KStream with GlobalKTable | each event gets a lookup | any field can be the lookup key |

For most joins, both topics must be **co-partitioned**: the same key, the same number of partitions and the same partitioner. Then the events that belong together arrive at the same instance. If the key is wrong, change it with `selectKey`. Streams then writes the data to an internal **repartition topic**, so that it is sorted by the new key. This is correct but doubles the traffic, so avoid it when a better key at the source is possible.

### How it scales and keeps its state

Streams creates one **task** for each partition of the input. Tasks are shared among the threads and instances, like partitions in a consumer group. With 6 partitions, up to 6 threads can work.

Sums and tables need memory. Each task has a **state store** on the local disk (RocksDB by default), so reading a value needs no network. Every change is also written to a compacted **changelog topic**. When an instance dies, another one reads the changelog and rebuilds the store.

For a big state, this can take many minutes. `num.standby.replicas=1` keeps a warm copy on another instance. A disk that survives restarts helps too.

### Test a topology

`TopologyTestDriver` runs a topology in a unit test, without a broker:

```java
try (var driver = new TopologyTestDriver(builder.build(), config)) {
    var input = driver.createInputTopic("payments",
        new StringSerializer(), new LongSerializer());
    var output = driver.createOutputTopic("revenue-by-customer",
        new StringDeserializer(), new LongDeserializer());
    input.pipeInput("amy", 30L);
    input.pipeInput("amy", 50L);
    assertEquals(List.of(30L, 80L), output.readValuesToList());
}
```

The output has two values, because a table sends each update. In a running program, a cache may join several updates into one, so never count on seeing each step.

### Streams or something else

Kafka Streams fits services in Java or Kotlin that read from and write to Kafka. For SQL, for very large state, or for sources outside Kafka, teams often use a processing cluster such as Apache Flink or Spark. For a simple filter without state, a plain consumer is enough.

### Exercise

You have a topic `orders` with the key order id and a topic `customers` with the key customer id. Each order must get the name of its customer. Describe the steps, and say what happens to the traffic.

### Solution

Read `customers` as a KTable. Read `orders` as a KStream and call `selectKey` to use the customer id. Streams writes the orders to a repartition topic, and then the join finds the customer in the local store. The orders travel through Kafka once more. If there are few customers, a GlobalKTable avoids the repartition topic, because every instance has all customers.

### Key points

- Kafka Streams is a library inside your service. It scales with the partitions of the input.
- A KStream is a series of facts, and a KTable is the latest value for each key.
- Joins need the same key and the same number of partitions, or a GlobalKTable.
- State lives in a local store and is saved in a changelog topic.

### Questions

Question: What is the difference between a KStream and a KTable?
Answer: A KStream treats each event as a separate fact, so two events with the same key both count. A KTable treats an event as an update, so the later one replaces the earlier one. The same topic can be read as either, depending on what its events mean.

Question: What happens to the state of a Kafka Streams instance when it dies?
Answer: Its tasks move to other instances. They rebuild the state from the changelog topic, or use a standby copy if one is configured. With large state and no standby, the rebuild can take long, and these partitions wait.

Question: Why must two topics be co-partitioned for a join?
Answer: Each task sees only one partition number of each topic. Events with the same key meet only if the key has the same partition number in both, which needs the same number of partitions and the same partitioner. Otherwise the join finds no match, or Streams must repartition.

Question: How does Kafka Streams give exactly once processing?
Answer: With processing.guarantee set to exactly_once_v2, it uses Kafka transactions. The output, the changelog updates and the input offsets are committed together. Consumers of the output need read_committed, and calls to outside systems are not covered.

## Windows and event time
"How many logins failed in the last five minutes?" An endless stream has no end at which you could count. You cut it into pieces of time, called **windows**, and compute a result for each piece.

### Which time?

- **Event time** is when something happened. It is stored in the record's timestamp or in a field.
- **Processing time** is when your program handles the event.

A phone without a network sends its events an hour later. A consumer that was down reads yesterday's events today. With processing time, these events fall into the wrong window, and a replay gives other results than the first run. So use event time for anything that must be correct. In Streams, a **timestamp extractor** can read the time from a field in the value.

### Kinds of windows

| Window | Form | Example |
|---|---|---|
| tumbling | fixed size, no overlap | sales for each hour |
| hopping | fixed size, starts more often than its size | last 10 minutes, new every minute |
| sliding | moves with each event | events at most 5 minutes apart |
| session | ends after a time without events | one visit to a web page |

The start of a tumbling window is easy to compute: round the time down to a multiple of the size. This program counts events in windows of 60 seconds:

```python
def windowed_counts(events, size, grace):
    counts, closed, stream_time, late = {}, {}, 0, []
    for time, key in events:
        stream_time = max(stream_time, time)
        start = time - time % size
        if start + size + grace <= stream_time:
            late.append((time, key))
            continue
        counts[(start, key)] = counts.get((start, key), 0) + 1
    return counts, late


events = [
    (5, "amy"), (50, "amy"), (70, "amy"), (55, "amy"), (140, "ben"), (58, "amy")]
counts, late = windowed_counts(events, size=60, grace=30)
for (start, key), count in sorted(counts.items()):
    print(f"[{start}, {start + 60}) {key}: {count}")
print("too late:", late)
```

Output:
```text
[0, 60) amy: 3
[60, 120) amy: 1
[120, 180) ben: 1
too late: [(58, 'amy')]
```

### Late events and grace

Look at the events with the times 55 and 58. Both arrive after an event of a later window. The first is still counted, and the second is dropped. The rule is the **grace period**: how long a window still accepts late events after its end.

The clock here is not the clock on the wall. It is the **stream time**, the highest event time seen so far. When the event with time 140 arrives, the window from 0 to 60 is closed, because 60 plus 30 is less than 140. An event with a wrong time far in the future can therefore close all windows. Check the timestamps of your input.

A long grace period gives complete results but needs more storage, and the final result comes later. There is no perfect value. Measure how late your events really are.

### The same in Kafka Streams

```java
builder.stream("failed-logins", Consumed.with(Serdes.String(), Serdes.String()))
    .groupByKey()
    .windowedBy(TimeWindows.ofSizeAndGrace(
        Duration.ofMinutes(5), Duration.ofMinutes(1)))
    .count()
    .suppress(Suppressed.untilWindowCloses(Suppressed.BufferConfig.unbounded()))
    .toStream()
    .filter((window, count) -> count >= 10)
    .map((window, count) -> KeyValue.pair(window.key(), "blocked: " + count))
    .to("login-alerts", Produced.with(Serdes.String(), Serdes.String()));
```

Normally a windowed count sends an update for each new event: 1, 2, 3. For an alert or an email, you want one final number. `suppress` holds the updates back until the window is closed. The price is a delay, and with no new events the stream time stands still, so the last window does not close.

### Joining two streams

A join of two streams also needs a window, because Kafka cannot keep all events forever and wait for a partner. "Join an ad view with a click by the same user within 30 minutes" stores both sides for that time. A left join gives you the views without a click after the window ends.

### Exercise

A shop wants the revenue for each hour of the day on which the sale happened. Tills in some stores send their data up to two hours late. Which time, which window and which grace period do you choose? When is the final value for 9:00 to 10:00 ready?

### Solution

Use event time with a tumbling window of one hour and a grace period of two hours. The final value for 9:00 to 10:00 is ready when the stream time reaches 12:00. If people want an earlier number, show the updates before that time and mark them as preliminary.

### Key points

- Use event time, so that late data and replays land in the right window.
- Tumbling windows do not overlap, hopping windows do, and session windows end after a pause.
- The grace period sets how long late events are accepted. It is measured by the event times seen so far.
- By default a window sends updates. `suppress` waits for the final result.

### Questions

Question: Why is processing time dangerous for a report on hourly sales?
Answer: Events that arrive late, after an outage or in a replay, are counted in the hour in which they are handled, not in which they happened. The same data gives different results in a second run. Event time puts them in the right hour.

Question: What is the difference between tumbling, hopping and session windows?
Answer: Tumbling windows have a fixed size and do not overlap, so each event is in one window. Hopping windows have a fixed size and start more often, so an event is in several. Session windows have no fixed size and end after a time without events for that key.

Question: What does the grace period do, and what is its price?
Answer: It keeps a window open for late events after its end. A longer period gives more complete results, but it needs more state, and final results come later. Events after the period are dropped, so count them.

Question: A windowed result with suppress never appears for the last window in a test. Why?
Answer: Windows close by stream time, which moves only when new events with later timestamps arrive. Without another event, the window stays open. In the test, send one more event with a time after the window end plus the grace period.
