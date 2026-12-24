---
title: Producers and consumers
level: basic
---

## Write your first producer
The console tools are for tests. Real events come from your program, through a client library. The official library is written in Java. Good clients exist for Python, Go, .NET, C, JavaScript and others, and they use the same setting names in most cases. This course shows Java for the details and Python in the project.

### A small producer

```java
import java.util.Properties;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerRecord;

public class OrderEvents {
    public static void main(String[] args) {
        Properties config = new Properties();
        config.put("bootstrap.servers", "localhost:9092");
        config.put("client.id", "order-service");
        config.put("key.serializer",
            "org.apache.kafka.common.serialization.StringSerializer");
        config.put("value.serializer",
            "org.apache.kafka.common.serialization.StringSerializer");

        try (var producer = new KafkaProducer<String, String>(config)) {
            var record = new ProducerRecord<>("orders", "order-17", "created");
            producer.send(record, (metadata, error) -> {
                if (error != null) {
                    System.err.println("not stored: " + error.getMessage());
                } else {
                    long offset = metadata.offset();
                    System.out.println(metadata.partition() + "@" + offset);
                }
            });
        }
    }
}
```

A **serializer** turns your key and value into bytes, because Kafka stores only bytes. There are ready ones for text, numbers and byte arrays. The `client.id` is a name that appears in logs, metrics and limits, so give each service its own.

### What send really does

`send` does not send. It puts the record into a buffer in memory and returns at once. A background thread takes the records, groups them into **batches** for each partition, and sends the batches to the brokers.

```text
send() -> serializer -> partitioner -> buffer -> sender thread -> broker
                                                       |
                              callback or future  <----+
```

This has consequences that beginners miss.

- When `send` returns, nothing is stored yet. Only the callback, or the returned future, tells you the result.
- If the program ends without `close()` or `flush()`, the events in the buffer are lost. The `try` block above calls `close()`, which waits for them.
- If the brokers are slow, the buffer fills up. Then `send` waits up to `max.block.ms`, 60 seconds by default, and fails with an error after that. The same wait happens when the topic does not exist.

### Three ways to handle the result

| Way | Code | Use |
|---|---|---|
| ignore it | `producer.send(record)` | only when losing events is fine |
| wait for it | `producer.send(record).get()` | simple tools; very slow in a loop |
| callback | `producer.send(record, callback)` | normal services |

Calling `.get()` after each send means one network round trip for each event, and batches of one. It can be a hundred times slower. If you must know that a group of events is stored, send them all, call `flush()`, and check the futures.

The callback runs in the background thread. Do not do slow work in it, or you stop all sending.

### One producer per program

A `KafkaProducer` is safe to use from many threads, and it works best when they share it, because then the batches are fuller. Create it once when the program starts and close it when the program stops. Creating a producer for each event is a common mistake. It opens new connections each time and never builds a batch.

### Headers and timestamps

A record can carry **headers**, which are small extra pairs of name and bytes. Use them for data about the event, such as a trace id or the name of the source system, so that a reader can see them without decoding the value.

```java
record.headers().add("trace-id", traceId.getBytes(StandardCharsets.UTF_8));
```

Each record also has a timestamp. By default it is the time when the producer created the record. With the topic setting `message.timestamp.type=LogAppendTime`, the broker writes its own time instead.

### Large events

A broker refuses batches larger than about 1 MB by default. You can raise the limits on the topic, the producer and the consumer, but large events slow down everything. The usual way is to store the file in object storage and to send its address in the event.

### Exercise

A colleague writes this code to import a file. It works but takes an hour for a million lines. Name the two mistakes and describe the fix.

```java
for (String line : lines) {
    var producer = new KafkaProducer<String, String>(config);
    producer.send(new ProducerRecord<>("imports", line)).get();
    producer.close();
}
```

### Solution

It creates a new producer for each line, with new connections and no batches. It also waits for each result with `get()`, so only one event is on its way at any time. Create one producer before the loop, call `send` with a callback that counts errors, and call `flush()` after the loop. Then check that the count of errors is zero before you report success.

### Key points

- `send` only puts the record in a buffer. The callback or future tells you whether it was stored.
- Always close or flush the producer before the program ends.
- Use one shared producer per program, because it is safe for threads and builds better batches.
- Keep events small. Put large files elsewhere and send their address.

### Questions

Question: Is `producer.send()` synchronous?
Answer: No. It puts the record into a buffer and returns a future. A background thread sends it in a batch. It can block for a while only when the buffer is full or the metadata of the topic is missing, up to max.block.ms.

Question: A script sends one event and ends without an error, but the event never arrives. What is the likely cause?
Answer: The program ended before the background thread sent the buffer. It must call close or flush. It should also check the callback or future, since errors are reported only there.

Question: Why is it bad to create a KafkaProducer for every message?
Answer: Each one opens connections, loads metadata and starts a thread, and no batches are ever built. The producer is safe for use by many threads, so a program needs one instance for its whole life.

Question: How do you send a 50 MB file through Kafka?
Answer: Normally you do not. Store it in object storage and send an event with its address, size and checksum. Kafka works best with small records, and raising all size limits costs memory and slows other traffic.

## Read events in a poll loop
A consumer asks the broker for new events again and again. The broker never pushes. This **pull** design lets each consumer read at its own speed, and a slow one is not flooded.

### The loop

```java
Properties config = new Properties();
config.put("bootstrap.servers", "localhost:9092");
config.put("group.id", "billing");
config.put("auto.offset.reset", "earliest");
config.put("enable.auto.commit", "false");
config.put("key.deserializer",
    "org.apache.kafka.common.serialization.StringDeserializer");
config.put("value.deserializer",
    "org.apache.kafka.common.serialization.StringDeserializer");

try (var consumer = new KafkaConsumer<String, String>(config)) {
    consumer.subscribe(List.of("orders"));
    while (true) {
        ConsumerRecords<String, String> records =
            consumer.poll(Duration.ofMillis(500));
        for (ConsumerRecord<String, String> record : records) {
            createInvoice(record.key(), record.value());
        }
        consumer.commitSync();
    }
}
```

`subscribe` names the topics. `group.id` names the team of consumers that share the work, which is the subject of the next lesson. The **deserializer** turns the bytes back into values. It must fit the serializer that the producer used.

`poll` returns the events that are ready, at most `max.poll.records`, which is 500 by default. If nothing is ready, it waits up to the given time and returns an empty list. An empty list is normal, not an error. `commitSync` saves how far you got.

### Poll does more than reading

`poll` also keeps the consumer in its group. When you take too long between two calls, Kafka believes that your program is stuck, and gives its partitions to another consumer. The limit is `max.poll.interval.ms`, five minutes by default. So the loop has a rule: finish each batch well within that time.

If one event can take minutes, read fewer events for each poll, or give the work to other threads and pause the partitions with `consumer.pause(...)` while you keep calling `poll`.

### One thread for one consumer

A `KafkaConsumer` is **not** safe for several threads. If two threads use it, it throws an exception. You have two normal designs.

- **One consumer per thread or process.** This is simple, keeps the order in each partition, and grows with the number of partitions.
- **One consumer that hands events to a pool of workers.** This is faster for slow work, but you must track which events are done before you commit, and the order is lost unless one key always goes to the same worker.

Start with the first design.

### Stopping cleanly

A consumer that simply dies is missed only after a timeout, and its partitions wait until then. A clean stop calls `close()`, which leaves the group at once. `poll` may be waiting, so another thread has to wake it up. `wakeup` is the one method that is safe to call from there.

```java
Thread main = Thread.currentThread();
Runtime.getRuntime().addShutdownHook(new Thread(() -> {
    consumer.wakeup();
    try { main.join(); } catch (InterruptedException ignored) { }
}));
try {
    while (true) {
        handle(consumer.poll(Duration.ofMillis(500)));
        consumer.commitSync();
    }
} catch (WakeupException stop) {
    // normal end
} finally {
    consumer.close();
}
```

The hook runs when the process gets a stop signal, for example from a container platform. It wakes the loop and waits until the main thread is finished.

### A record that cannot be decoded

If the bytes do not fit the deserializer, `poll` throws an exception. The position does not move, so the next `poll` meets the same record and fails again. The consumer is stuck on one bad event. Such an event is called a **poison pill**. A robust way is to read raw bytes and decode them in your own code inside `try`, so that you can put the bad event aside and go on. A later lesson shows this in full.

### Exercise

A consumer handles each event by calling a slow web service that needs 2 seconds. It uses the defaults: 500 records for each poll and a limit of five minutes. What happens, and what is the simplest fix?

### Solution

A full batch needs 500 times 2 seconds, about 17 minutes. That is more than five minutes, so the consumer is removed from the group before it commits. Another consumer gets the partition, reads the same events and has the same problem. The simplest fix is `max.poll.records=50`, which makes a batch last under two minutes. More partitions and more consumers then raise the total speed.

### Key points

- Consumers pull. `poll` returns ready events and also shows that the consumer is alive.
- Finish each batch within `max.poll.interval.ms`, or the partitions go to another consumer.
- A consumer belongs to one thread. Only `wakeup` may be called from another.
- Call `close()` on shutdown, so that the group shares out the partitions at once.

### Questions

Question: Why do Kafka consumers pull instead of having the broker push?
Answer: Each consumer can read at its own speed and take large batches when it is behind. The broker does not need to track or slow down single consumers, and a slow reader is not flooded. Waiting inside the fetch request avoids a busy loop when no data is there.

Question: Can two threads share one KafkaConsumer?
Answer: No, it is not safe for threads and throws an exception. Run one consumer for each thread, or let one thread poll and hand the records to workers, with careful tracking of what is finished before you commit.

Question: What is the difference between a normal end of a consumer and a crash, as seen by the group?
Answer: With close, the consumer says that it leaves, and its partitions are given to others at once. After a crash, the group notices only when heartbeats stop for the session timeout, so the partitions wait that long.

## Share work in a consumer group
One consumer cannot keep up with a busy topic, so you start a second copy of the program. Now you need a rule for who reads what, or every invoice is created twice. A **consumer group** is that rule.

Consumers with the same `group.id` are members of one group. Kafka gives each partition to exactly one member. The members read different partitions, so the work is shared and nothing is read twice at the same time.

### How partitions are shared

```python
def assign(partitions, members):
    shares = {member: [] for member in sorted(members)}
    for index, partition in enumerate(partitions):
        owner = sorted(members)[index % len(members)]
        shares[owner].append(partition)
    return shares


partitions = [0, 1, 2, 3]
for members in (["a"], ["a", "b"], ["a", "b", "c"], ["a", "b", "c", "d", "e"]):
    print(assign(partitions, members))
```

Output:
```text
{'a': [0, 1, 2, 3]}
{'a': [0, 2], 'b': [1, 3]}
{'a': [0, 3], 'b': [1], 'c': [2]}
{'a': [0], 'b': [1], 'c': [2], 'd': [3], 'e': []}
```

This simple version shows the main fact in its last line. With four partitions and five members, one member gets nothing. **The number of partitions is the upper limit for the number of working consumers in a group.** An idle member is not useless, because it takes over when another one stops.

### Groups are independent

Different groups do not influence each other. Each group reads the whole topic and has its own positions.

```text
topic orders:  p0   p1   p2   p3
group billing: A    A    B    B      two members, two partitions each
group reports: C    C    C    C      one member reads everything
```

So the name of the group decides between the two classic patterns. Members with the **same** group id share the events, like workers at one queue. Programs with **different** group ids each get all events, like subscribers to a newspaper.

A common mistake follows from this. Two different services use the same group id by accident, perhaps after somebody copied a config file. Each service then sees only a part of the events, and no error appears.

### Rebalances

When a member joins, leaves or dies, the partitions must be shared out again. This is called a **rebalance**. A broker that acts as the **group coordinator** manages it. Members send small heartbeat messages to the coordinator. When they stop for longer than `session.timeout.ms`, the member counts as dead.

During a rebalance, some or all members pause for a moment. A group that rebalances all the time gets little work done. The usual reasons are batches that take too long and programs that restart again and again. A later lesson shows the details.

### Look at a group

```bash
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --describe --group billing
```

The result has a line for each partition. These are the important columns:

```text
GROUP    TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG  CONSUMER-ID
billing  orders  0          120             120             0    billing-1-...
billing  orders  1          95              140             45   billing-1-...
billing  orders  2          101             101             0    billing-2-...
```

The **log end offset** is where the next new event will go. The **current offset** is where the group will continue. The difference is the **lag**, the number of events that still wait. Lag is the most important number for a consumer, and you will meet it again in the lesson on monitoring.

### Reading without a group

A consumer can also choose partitions itself with `assign` in place of `subscribe`. Then there is no sharing and no rebalance. This is useful for tools that read one exact partition, but normal services should use groups.

Version 4 also brought **share groups**. In them, several consumers can read from the same partition, and each record is confirmed one by one, much like a classic queue. They are ready for production since version 4.2. Use them when order does not matter and the number of partitions would limit you.

### Exercise

A topic has 6 partitions. The group `stock` has 2 members, and the group `audit` has 8. How many partitions does each member of `stock` read? How many members of `audit` are idle? One member of `stock` crashes. What changes for `audit`?

### Solution

Each member of `stock` reads 3 partitions. In `audit`, 6 members read one partition each, and 2 are idle. The crash changes nothing for `audit`, because groups are independent. In `stock`, the remaining member gets all 6 partitions after the session timeout.

### Key points

- Members with the same group id share the partitions. Each partition has one reader in the group at a time.
- Different group ids each receive all events.
- More members than partitions means that some are idle.
- Lag is the log end offset minus the committed offset of the group.

### Questions

Question: A topic has 4 partitions and your group has 6 consumers. What do the extra consumers do?
Answer: Two of them stay idle, because in a normal consumer group each partition belongs to one consumer at a time. They only take over if another member stops, so more speed needs more partitions or faster processing.

Question: How do you make every instance of a service receive every event, for example to clear a local cache?
Answer: Give each instance its own group id, so that each one reads the whole topic. An alternative is to assign all partitions by hand without a group. Such groups are usually started at the end of the log.

Question: Two services each see only about half of the events in a topic. What happened?
Answer: They probably use the same group id. Kafka then treats them as one group and gives each a part of the partitions. Each service needs its own group id.

Question: When would a share group fit better than a consumer group?
Answer: When each record is an independent job, order does not matter, and you want more consumers than partitions or a confirmation for each record. A consumer group is right when the order per key matters or when you process in batches with one position.

## Commit offsets and start again
A consumer crashes in the middle of its work. When it starts again, where should it continue? The group needs a saved position. Saving it is called **committing the offset**.

### What a commit is

A commit says: for this group and this partition, continue at offset N. N is the offset of the **next** event to read, not of the last one handled. After the event at offset 41, you commit 42.

Kafka stores these positions in an internal topic named `__consumer_offsets`. So they survive a crash of the consumer, and another member can continue at the same point.

### The moment of the commit decides

```python
events = ["e0", "e1", "e2", "e3"]


def run(committed, commit_first, crash_at):
    done = []
    for offset in range(committed, len(events)):
        if commit_first:
            committed = offset + 1
        if offset == crash_at and commit_first:
            return done, committed
        done.append(events[offset])
        if offset == crash_at:
            return done, committed
        committed = offset + 1
    return done, committed


for commit_first in (True, False):
    first, saved = run(0, commit_first, crash_at=2)
    second, _ = run(saved, commit_first, crash_at=None)
    label = "commit first:" if commit_first else "work first:  "
    print(label, first, "then", second)
```

Output:
```text
commit first: ['e0', 'e1'] then ['e3']
work first:   ['e0', 'e1', 'e2'] then ['e2', 'e3']
```

The program crashes at event 2, in between its two steps. If you commit first, `e2` is lost. If you do the work first, `e2` is done twice. These two results have names: **at most once** and **at least once**. Most systems choose the second and make sure that a repeated event does no harm. The lesson on delivery guarantees explains how.

### Automatic commits

By default, `enable.auto.commit` is `true`. Every five seconds, `poll` commits the position of the events that it returned **before**. If your loop finishes all events before it calls `poll` again, this works and gives at least once. It breaks when you hand the events to other threads. Then `poll` may commit events that are still in work, and a crash loses them.

Many teams turn it off and commit in their code, because then the moment is clear to every reader.

### Commit in code

| Method | Behavior |
|---|---|
| `commitSync()` | waits for the answer and tries again on short problems |
| `commitAsync()` | continues at once, does not retry |
| `commitSync(offsets)` | saves exact positions for single partitions |

A common mix: `commitAsync()` in the loop, because a failed commit is repaired by the next one, and `commitSync()` once before closing. Do not commit after every single event. A commit is a request to the broker, so one for each batch is enough.

```java
Map<TopicPartition, OffsetAndMetadata> done = Map.of(
    new TopicPartition(record.topic(), record.partition()),
    new OffsetAndMetadata(record.offset() + 1));
consumer.commitSync(done);
```

### Where a new group starts

A new group has no saved position. Then `auto.offset.reset` decides:

- `latest`, the default: start at the end and read only new events.
- `earliest`: start with the oldest event that still exists.
- `none`: throw an error, so that a person decides.

This setting is used **only** when there is no valid saved offset. If you change it for a group that already has positions, nothing happens. The default has a trap. A new service that starts with `latest` misses all events that were written before its first start.

Saved positions also expire. When a group has no members for longer than `offsets.retention.minutes`, seven days by default, its offsets are removed. A service that was off for two weeks starts like a new group.

### Move the position on purpose

To process old events again, stop all members of the group and reset the offsets:

```bash
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group billing --topic orders \
  --reset-offsets --to-datetime 2026-05-01T00:00:00.000 --dry-run
```

`--dry-run` only shows the plan. Use `--execute` to do it. Other targets are `--to-earliest`, `--to-latest`, `--to-offset` and `--shift-by -100`. The tool refuses while the group is active. In code, `consumer.seek(partition, offset)` moves the position of a running consumer.

### Exercise

A consumer with auto commit takes events from `poll` and puts them in a queue for ten worker threads. After a crash, some events were never handled. Explain why, and give one fix.

### Solution

`poll` returned the events, and the loop called `poll` again right after putting them in the queue. The next automatic commit saved a position after those events, although the workers had not finished. The crash lost the queue. Turn off automatic commits, and commit a position only when all events before it are finished by the workers.

### Key points

- The committed offset is the next event to read.
- Work first and commit after gives at least once. Commit first gives at most once.
- `auto.offset.reset` is used only when the group has no valid saved offset.
- Reset offsets with the group tool while the group is stopped, and look at the dry run first.

### Questions

Question: Your consumer saves to a database and then commits. What happens if it crashes between the two steps, and how do you make that safe?
Answer: After the restart it reads the same events again, so the save can happen twice. Make the save idempotent, for example with a unique event id that the database refuses to store a second time.

Question: You set auto.offset.reset to earliest and restart a group, but it does not read old events. Why?
Answer: The group already has committed offsets, and the setting is used only when none exist or when they are out of range. Reset the offsets with the consumer groups tool, or use a new group id.

Question: When can automatic commits lose events?
Answer: When poll is called again before the earlier events are fully handled, for example because they were given to other threads. The commit then covers unfinished events, and after a crash they are skipped.

Question: Where are consumer offsets stored?
Answer: In an internal, compacted topic named __consumer_offsets on the brokers. The key is the group, topic and partition, so the newest position for each one is kept.
