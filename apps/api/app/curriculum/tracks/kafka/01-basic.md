---
title: The basics
level: basic
---

## Topics, partitions and offsets
Kafka stores events in named topics. A topic is split into partitions, and each partition is an append-only log: new events go to the end and keep their order. Every event in a partition gets a number called the offset. Reading an event does not remove it, so several systems can read the same topic at their own speed, and one can go back to read again. Partitions are what let a topic spread over many servers. The trap is order: Kafka keeps order inside one partition, not across the whole topic.

```bash
kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic orders --partitions 3 --replication-factor 3
kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic orders
```

### Key points

- Reading does not delete the event.

### Questions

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

### Key points

- Use the order id.

### Questions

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

### Key points

- Two of them stay idle, because in a normal consumer group each partition belongs to one consumer at a time.

### Questions

Question: A topic has 4 partitions and your group has 6 consumers. What do the extra consumers do?
Answer: Two of them stay idle, because in a normal consumer group each partition belongs to one consumer at a time. They only take over if another member stops, so more speed needs more partitions or faster processing.
