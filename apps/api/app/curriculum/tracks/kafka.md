---
title: Apache Kafka
group: devops
summary: Move events between systems with topics, partitions, consumer groups and clear delivery guarantees.
aliases: Kafka, Kafka Streams, Kafka Connect, Confluent Kafka
---

# Basic

## Topics, partitions and offsets
Kafka stores events in named topics. A topic is split into partitions, and each partition is an append-only log: new events go to the end and keep their order. Every event in a partition gets a number called the offset. Reading an event does not remove it, so several systems can read the same topic at their own speed, and one can go back to read again. Partitions are what let a topic spread over many servers. The trap is order: Kafka keeps order inside one partition, not across the whole topic.

```bash
kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic orders --partitions 3 --replication-factor 3
kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic orders
```

Question: How is reading from a Kafka topic different from taking a message out of a classic queue?
Answer: Reading does not delete the event. Each reader only tracks its own offset, so many systems can read the same events and any of them can go back and read again until the data expires.

## Message keys decide the partition
A producer sends an event with an optional key and a value. With a key, the default partitioner hashes it, so all events with the same key land in the same partition and stay in order. Without a key, events are spread over partitions for balance. Choose the thing that needs order as the key, for example the order id or the account id. A bad key causes trouble: if half of your traffic has the same key, one partition gets half of the work while the others are idle.

```bash
kafka-console-producer.sh --bootstrap-server localhost:9092 \
  --topic orders \
  --property parse.key=true \
  --property key.separator=:
# then type:  order-17:created
#             order-17:paid
```

Question: Events for one order must be processed as created, then paid, then shipped. What do you use as the key, and why?
Answer: Use the order id. The same key always goes to the same partition, and Kafka keeps order inside a partition, so a consumer sees the events of that order in the order they were written.

## Consumer groups share the work
Consumers with the same group id form a group. Kafka gives each partition to one consumer in the group, so the members split the work without reading the same partition twice. If a member stops, its partitions move to the others. A different group gets its own full copy of the stream, which lets billing and analytics read the same topic independently. The number of partitions limits a normal group: with three partitions, a fourth consumer has nothing to do.

```bash
kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic orders --group billing
kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --describe --group billing
```

Question: A topic has 4 partitions and your group has 6 consumers. What do the extra consumers do?
Answer: Two of them stay idle, because in a normal consumer group each partition belongs to one consumer at a time. They only take over if another member stops, so more speed needs more partitions or faster processing.

# Intermediate

## When to commit the offset
A consumer commits an offset to say how far it has got. After a restart it continues from there, so the moment you commit decides what happens in a crash. Commit after the work is done, and a crash in between makes you process some events again: at least once. Commit before the work, and a crash loses events: at most once. Most systems choose at least once and make the work idempotent, which means that doing it twice has the same result as once. Automatic commits run on a timer, so check that they cannot commit events that another thread is still handling.

```java
while (running) {
    ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
    for (ConsumerRecord<String, String> record : records) {
        saveIfNew(record.key(), record.value());
    }
    consumer.commitSync();
}
```

Question: Your consumer saves to a database and then commits. What happens if it crashes between the two steps, and how do you make that safe?
Answer: After the restart it reads the same events again, so the save can happen twice. Make the save idempotent, for example with a unique event id that the database refuses to store a second time.

## Replication, acks and in-sync replicas
Each partition has one leader and some followers on other brokers. Producers write to the leader and followers copy from it. Followers that keep up are called in-sync replicas. With `acks=all`, the leader confirms a write only after all current in-sync replicas have it. `min.insync.replicas` sets how many must exist for such a write to be accepted. A usual setup is three replicas with a minimum of two: one broker can fail and writes continue. If the minimum were one, `acks=all` could mean only the leader had the data, and losing it would lose events you thought were safe.

```properties
# topic with replication factor 3
min.insync.replicas=2

# producer
acks=all
enable.idempotence=true
```

Question: You use acks=all, but min.insync.replicas is 1. Why can you still lose a confirmed event?
Answer: If the followers have fallen behind, the leader may be the only in-sync replica, so the write is confirmed with one copy. If that broker then dies, the event is gone. A minimum of 2 refuses such writes instead.

## Retention and compaction
Kafka does not keep data forever by default. With the `delete` policy, old parts of a partition are removed after a time or size limit, whether or not anyone read them. With the `compact` policy, Kafka keeps at least the latest value for each key and removes older ones in the background. Compaction fits topics that describe current state, such as the latest address of each customer, because a new reader can rebuild the state from the topic. An event with an empty value, called a tombstone, marks a key for deletion. The trap with time limits is a consumer that stays down longer than the retention time: it misses events for good.

```bash
kafka-configs.sh --bootstrap-server localhost:9092 --alter \
  --entity-type topics --entity-name customer-address \
  --add-config cleanup.policy=compact
```

Question: When would you choose compaction instead of deleting events after seven days?
Answer: When the topic holds the current state per key and a new reader must be able to rebuild all of it. Compaction keeps at least the latest value of each key, while a time limit would drop keys that have not changed recently.

# Advanced

## Rebalances and slow consumers
A rebalance happens when a group shares out its partitions again, because a member joined, left or was judged dead. In the older eager style every consumer stops during it; cooperative assignment moves only the partitions that must move. Heartbeats show that the process is alive, but there is a second check: if the time between two `poll` calls passes `max.poll.interval.ms`, the member is removed. So one slow batch can cause a rebalance, another consumer repeats the same slow batch, and the group never moves forward. Fetch fewer records per poll, make the work faster, or raise the limit on purpose. Static membership avoids rebalances during quick restarts.

```properties
max.poll.records=100
max.poll.interval.ms=300000
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
group.instance.id=billing-1
```

Question: A group keeps rebalancing and processes the same events again and again, but no process crashes. What is a likely cause?
Answer: Handling one batch takes longer than max.poll.interval.ms, so the consumer is removed before it commits, and the next member repeats the batch. Poll fewer records, speed up the work or raise the limit.

## Where exactly once stops
An idempotent producer attaches a producer id and sequence numbers, so a broker drops duplicates caused by the producer's own retries. Transactions go further: a producer can write to several partitions and commit the input offsets as one unit, and readers with `isolation.level=read_committed` see all of it or nothing. This gives exactly once processing from Kafka to Kafka. It does not cover an email, a payment call or a normal database write, because those are outside the transaction. There you still need an idempotent action, or you store the offset in the same database transaction as the result. Transactions also add some delay, since readers wait for the commit.

```java
producer.beginTransaction();
producer.send(new ProducerRecord<>("invoices", orderId, invoice));
producer.sendOffsetsToTransaction(offsets, consumer.groupMetadata());
producer.commitTransaction();
```

Question: Your consumer charges a card through an outside API for each event. Why do Kafka transactions not protect you from charging twice?
Answer: The API call is not part of the Kafka transaction, so if the consumer crashes after the call, the event is read and charged again. Send an idempotency key based on the event id, so the outside service can refuse the repeat.

## Lag, hot partitions and partition count
Lag is how many events a group still has to read in each partition. Lag that grows everywhere means that consumers are too slow. Lag in one partition points to a hot key or one stuck consumer, and more consumers will not help. Adding partitions later has a cost: the default choice depends on the key's hash and the partition count, so many keys move to another partition and their old and new events are no longer in one ordered log. Plan some room from the start, but do not create thousands without need, because each partition costs files, memory and recovery time. The program shows keys moving, with a simple hash in place of Kafka's own.

```python
import zlib


def partition(key, count):
    return zlib.crc32(key.encode()) % count


for key in ["order-1", "order-2", "order-3", "order-4"]:
    print(key, "3 partitions:", partition(key, 3), "| 4 partitions:", partition(key, 4))
```

Output:
```text
order-1 3 partitions: 1 | 4 partitions: 3
order-2 3 partitions: 0 | 4 partitions: 1
order-3 3 partitions: 2 | 4 partitions: 3
order-4 3 partitions: 2 | 4 partitions: 0
```

Question: Why can adding partitions to a busy topic break the order of events for one key?
Answer: The partition depends on the key's hash and the number of partitions, so after the change the key may go to a new partition. Its older events are still in the old one, and Kafka gives no order across partitions.
