---
title: Going further
level: intermediate
---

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

### Key points

- After the restart it reads the same events again, so the save can happen twice.

### Questions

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

### Key points

- If the followers have fallen behind, the leader may be the only in-sync replica, so the write is confirmed with one copy.

### Questions

Question: You use acks=all, but min.insync.replicas is 1. Why can you still lose a confirmed event?
Answer: If the followers have fallen behind, the leader may be the only in-sync replica, so the write is confirmed with one copy. If that broker then dies, the event is gone. A minimum of 2 refuses such writes instead.

## Retention and compaction
Kafka does not keep data forever by default. With the `delete` policy, old parts of a partition are removed after a time or size limit, whether or not anyone read them. With the `compact` policy, Kafka keeps at least the latest value for each key and removes older ones in the background. Compaction fits topics that describe current state, such as the latest address of each customer, because a new reader can rebuild the state from the topic. An event with an empty value, called a tombstone, marks a key for deletion. The trap with time limits is a consumer that stays down longer than the retention time: it misses events for good.

```bash
kafka-configs.sh --bootstrap-server localhost:9092 --alter \
  --entity-type topics --entity-name customer-address \
  --add-config cleanup.policy=compact
```

### Key points

- When the topic holds the current state per key and a new reader must be able to rebuild all of it.

### Questions

Question: When would you choose compaction instead of deleting events after seven days?
Answer: When the topic holds the current state per key and a new reader must be able to rebuild all of it. Compaction keeps at least the latest value of each key, while a time limit would drop keys that have not changed recently.
