---
title: In depth
level: advanced
---

## Rebalances and slow consumers
A rebalance happens when a group shares out its partitions again, because a member joined, left or was judged dead. In the older eager style every consumer stops during it; cooperative assignment moves only the partitions that must move. Heartbeats show that the process is alive, but there is a second check: if the time between two `poll` calls passes `max.poll.interval.ms`, the member is removed. So one slow batch can cause a rebalance, another consumer repeats the same slow batch, and the group never moves forward. Fetch fewer records per poll, make the work faster, or raise the limit on purpose. Static membership avoids rebalances during quick restarts.

```properties
max.poll.records=100
max.poll.interval.ms=300000
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
group.instance.id=billing-1
```

### Key points

- Handling one batch takes longer than max.poll.interval.ms, so the consumer is removed before it commits, and the next member repeats the batch.

### Questions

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

### Key points

- The API call is not part of the Kafka transaction, so if the consumer crashes after the call, the event is read and charged again.

### Questions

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

### Key points

- The partition depends on the key's hash and the number of partitions, so after the change the key may go to a new partition.

### Questions

Question: Why can adding partitions to a busy topic break the order of events for one key?
Answer: The partition depends on the key's hash and the number of partitions, so after the change the key may go to a new partition. Its older events are still in the old one, and Kafka gives no order across partitions.
