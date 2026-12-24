---
title: First steps with Kafka
level: basic
---

## Why an event log helps
An online shop starts with one program and one database. Then billing, stock, email and reports all want to know about each new order. The order service calls all four over the network. If email is slow, orders are slow. If reports are down, orders fail or the report misses data. Each new team asks for one more call inside the order code.

Kafka turns this around. The order service writes one fact, "order 17 was created", into a shared log. Every other system reads that log when it is ready. The writer does not know who reads, and a reader that is down for an hour continues later from where it stopped.

### Events, topics and brokers

An **event** says that something happened. Kafka also calls it a **record** or a **message**. It has a key, a value, a timestamp and optional headers. To Kafka the key and the value are only bytes. Your programs decide what they mean.

Events are kept in named **topics**, such as `orders` or `payments`. A topic is a log: a file-like list where new events are only added at the end. Nothing in the middle is changed.

A Kafka server is called a **broker**. Several brokers form a **cluster**, which spreads the topics over the machines and keeps copies. A program that writes is a **producer**. A program that reads is a **consumer**.

```text
order service --\                       /--> billing
                 >--> [ topic orders ] ----> stock
web shop -------/                       \--> reports
```

### How it differs from a queue

In a classic message queue, the server hands a message to one worker and deletes it after the worker confirms it. In Kafka, reading deletes nothing. Events stay for a time that you set, for example seven days. Each reader only remembers a position in the log.

| Question | Classic queue | Kafka |
|---|---|---|
| What happens after reading? | the message is removed | the event stays until it expires |
| Can several systems read all messages? | each needs its own queue | yes, each keeps its own position |
| Can you read old data again? | usually not | yes, move the position back |
| Order | often lost with several workers | kept inside one partition |
| Work per message, such as delay or priority | often built in | you build it yourself |

This gives Kafka its main strengths. A new system can start today and read last week's events. A consumer with a bug can be fixed and then read the same data again. The disk writes are only appends, so one broker can handle a very large number of small events.

### A tiny log in code

The idea is small enough to write down. This program is not Kafka, but it shows the model: the log never changes, and each reader has its own position.

```python
class Log:
    def __init__(self):
        self.events = []

    def append(self, event):
        self.events.append(event)
        return len(self.events) - 1

    def read(self, position, limit=10):
        return self.events[position:position + limit]


orders = Log()
for text in ["order 17 created", "order 18 created", "order 17 paid"]:
    print("stored at", orders.append(text))

positions = {"billing": 0, "reports": 2}
for reader, position in positions.items():
    print(reader, "reads", orders.read(position))
```

Output:
```text
stored at 0
stored at 1
stored at 2
billing reads ['order 17 created', 'order 18 created', 'order 17 paid']
reports reads ['order 17 paid']
```

Everything else in this course answers the hard questions about this small picture. How does the log grow beyond one machine? What if a machine dies? What if a reader dies in the middle of its work?

### What people use it for

- **Messaging between services**: one service publishes, many react.
- **Data pipelines**: changes from databases flow into search engines, warehouses and caches.
- **Activity and metrics**: clicks, logs and sensor values arrive in large numbers.
- **Stream processing**: a program reads events, computes a result, and writes new events, all the time.

### When not to use it

Kafka is a cluster that somebody must run, secure and watch. If one program needs a background job, a table in your database or a small queue is less work. Kafka is also a poor fit when a caller needs an answer right now, when messages are very large files, or when each message needs its own delay or priority. And it is not a database for questions like "show me order 17". You read a log from a position, you do not search in it.

### Exercise

A company has these needs. For each, decide whether Kafka fits, and say why in one sentence. (a) A web page asks for the current price of a product. (b) Five teams need every change of a customer's address. (c) One small web app sends 50 welcome emails a day.

### Solution

(a) No. The page needs an answer at once, so a normal request to a service or a database is right. (b) Yes. One writer publishes each change, and five readers follow the same log without knowing each other. (c) No. A table with the emails to send, or a simple job queue, does the work without a cluster to run.

### Key points

- Kafka stores events in topics. A topic is a log where new events are only added at the end.
- Reading does not delete an event. Each reader keeps its own position.
- Producers and consumers do not know each other, so one can fail or change without the other.
- Kafka fits many readers, high volume and replay. It does not fit direct questions that need an instant answer.

### Questions

Question: How is reading from a Kafka topic different from taking a message out of a classic queue?
Answer: Reading does not delete the event. Each reader only tracks its own position, so many systems can read the same events, and any of them can go back and read again until the data expires.

Question: What problem does Kafka solve when one service has to inform five others?
Answer: The service writes one event instead of making five calls. It does not wait for the readers and does not fail when one of them is down. New readers can be added without changing the writer, and each one catches up at its own speed.

Question: When would you advise a team not to use Kafka?
Answer: When the load is small and one program only needs background jobs, when callers need an immediate answer, or when messages need individual delays and priorities. Then a cluster adds work without giving a benefit, and a database table, a request or a simple queue is better.

## Start a broker and send events
You need one broker to learn with. Since version 4, Kafka needs no other server beside it. Older guides start a second system called ZooKeeper first. That is no longer needed.

### Start one broker

The fastest way is the official container image. This starts one broker that your machine reaches on port 9092.

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:latest
docker exec -it kafka bash
cd /opt/kafka/bin
```

The second command opens a shell inside the container, and the third goes to the folder with the command line tools. For real use, name an exact version of the image in place of `latest`.

Without containers, install Java 17 or newer, unpack the Kafka download and run:

```bash
CLUSTER_ID="$(bin/kafka-storage.sh random-uuid)"
bin/kafka-storage.sh format --standalone -t "$CLUSTER_ID" \
  -c config/server.properties
bin/kafka-server-start.sh config/server.properties
```

`format` prepares the data folder and writes the cluster id into it. A broker refuses to start on a folder that was not formatted. This protects you from starting with the wrong disk.

### Create a topic

```bash
kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic orders --partitions 3 --replication-factor 1
kafka-topics.sh --bootstrap-server localhost:9092 --list
```

Every tool needs `--bootstrap-server`. This is the address of any broker. The tool asks it for a description of the whole cluster and then talks to the right brokers directly. In production you list two or three addresses, so that the start works when one broker is down.

The next lesson explains `--partitions`. The replication factor is the number of copies. With one broker, only 1 is possible. If you ask for 3, the command fails with the message that the replication factor is larger than the number of available brokers.

> By default a broker creates a missing topic when a program first uses it. A typing error in a name then gives you a new, empty topic and no error. In production, set `auto.create.topics.enable=false`.

### Write and read events

The console producer sends each line that you type as one event. Stop it with Ctrl+C.

```bash
kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders
```

In a second shell, read them:

```bash
kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic orders --from-beginning
```

Without `--from-beginning`, the console consumer shows only events that arrive after it started. This surprises almost every beginner: the topic has data, and the consumer prints nothing. Type a new line in the producer, and it appears.

To send keys too, tell the producer how to split a line. To see keys and positions, tell the consumer what to print:

```bash
kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders \
  --reader-property parse.key=true --reader-property key.separator=:

kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders \
  --from-beginning --formatter-property print.key=true \
  --formatter-property print.partition=true --formatter-property print.offset=true
```

Now `order-17:created` is an event with the key `order-17` and the value `created`. In versions before 4.2, both options are written `--property`.

### When a client connects and then hangs

A client first reaches the bootstrap address and receives a list of brokers. It then connects to the addresses **in that list**. These come from the broker setting `advertised.listeners`. If the broker announces `localhost:9092`, a program in another container tries to reach itself, and fails.

```properties
listeners=PLAINTEXT://0.0.0.0:9092
advertised.listeners=PLAINTEXT://kafka.internal.example.com:9092
```

`listeners` says where the broker waits for connections. `advertised.listeners` says which address clients must use. If the first contact works and then everything times out, look here first. A broker can have several listeners, for example one for the inner network and one for outside, each with its own advertised address.

### The tools you will use most

| Tool | Use |
|---|---|
| `kafka-topics.sh` | create, list, describe, change and delete topics |
| `kafka-console-producer.sh` | send test events by hand |
| `kafka-console-consumer.sh` | look at events |
| `kafka-consumer-groups.sh` | see and reset the positions of readers |
| `kafka-configs.sh` | read and change settings |
| `kafka-acls.sh` | manage who may do what |

### Exercise

Create a topic `visits` with 2 partitions. Send three events with the keys `amy`, `ben` and `amy`. Then read them from the start with the partition printed. Which two events are in the same partition for sure?

### Solution

```bash
kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic visits --partitions 2 --replication-factor 1
printf 'amy:home\nben:home\namy:cart\n' | kafka-console-producer.sh \
  --bootstrap-server localhost:9092 --topic visits \
  --reader-property parse.key=true --reader-property key.separator=:
kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic visits \
  --from-beginning --formatter-property print.key=true \
  --formatter-property print.partition=true
```

The two events of `amy` share a partition, because the partition is chosen from the key. `ben` may be in the same one or in the other.

### Key points

- A client needs only one reachable broker to start. It then learns the addresses of all of them.
- The console consumer shows only new events unless you add `--from-beginning`.
- Clients connect to the address in `advertised.listeners`, so a wrong value there breaks clients on other machines.
- Turn off automatic topic creation in production.

### Questions

Question: What is the bootstrap server, and why do you list more than one?
Answer: It is the first broker that a client contacts to learn about the whole cluster. After that, the client talks directly to the brokers that it needs. Listing several addresses means that a client can still start when one of them is down.

Question: A program in a container reaches Kafka on the first call, and then every request times out. What do you check?
Answer: The advertised listeners. The broker sends its advertised address to the client, and if that is localhost or a name that the container cannot resolve, all later connections fail. Advertise an address that this client can reach.

Question: You start a console consumer on a topic with data and see nothing. Why?
Answer: By default it starts at the end and shows only new events. Add `--from-beginning`, or send a new event to check that the connection works.

## Partitions, offsets and keys
One log on one machine has a limit: one disk, one network card, and one reader that can follow it in order. Kafka removes this limit by splitting each topic into **partitions**. Each partition is a separate log. Different partitions can live on different brokers, and different consumers can read them at the same time.

### Offsets

Each event in a partition gets a number, the **offset**. It starts at 0 and grows by one for each event. An event is identified by three things: topic, partition and offset. Offset 5 in partition 0 has nothing to do with offset 5 in partition 1.

```text
partition 0:  0  1  2  3  4  5
partition 1:  0  1  2
partition 2:  0  1  2  3
                          ^ new events are added on the right
```

Two consequences matter.

- **Order exists only inside a partition.** Kafka promises that events in one partition are read in the order in which they were written. Between partitions there is no order at all.
- **Offsets are not a count.** Old events expire, so a partition may begin at offset 5000. Some numbers can be missing, because cleaning and transactions leave gaps.

`kafka-topics.sh --describe --topic orders` shows each partition with the broker that leads it. You can add partitions later, but you can never reduce the number.

### How an event finds its partition

The producer decides, not the broker. There are three cases.

1. Your code names a partition. This is rare.
2. The event has a key. The producer computes a hash of the key bytes and takes the remainder after division by the number of partitions. The same key always lands in the same partition, as long as the number of partitions stays the same.
3. The event has no key. The producer sends to one partition until a batch is full, and then moves to another. Over time the load is balanced, and the batches stay large. This is called the **sticky** way.

The hash of the Java client is named murmur2. This is the real calculation:

```python
def murmur2(data):
    m, mask = 0x5BD1E995, 0xFFFFFFFF
    h = (0x9747B28C ^ len(data)) & mask
    whole = len(data) // 4 * 4
    for i in range(0, whole, 4):
        k = int.from_bytes(data[i:i + 4], "little") * m & mask
        k = (k ^ k >> 24) * m & mask
        h = h * m & mask ^ k
    if data[whole:]:
        h = (h ^ int.from_bytes(data[whole:], "little")) * m & mask
    h = (h ^ h >> 13) * m & mask
    return h ^ h >> 15


def partition(key, count):
    return (murmur2(key.encode()) & 0x7FFFFFFF) % count


for number in range(1, 6):
    key = f"order-{number}"
    print(key, "of 3:", partition(key, 3), " of 4:", partition(key, 4))
```

Output:
```text
order-1 of 3: 1  of 4: 2
order-2 of 3: 0  of 4: 3
order-3 of 3: 0  of 4: 3
order-4 of 3: 2  of 4: 2
order-5 of 3: 2  of 4: 2
```

You do not need to remember the function. Look at the two columns. With 3 partitions, `order-1` goes to partition 1. With 4 partitions, it goes to partition 2. So **adding a partition moves keys**. The old events of `order-1` stay in partition 1, the new ones go to partition 2, and two consumers may now handle them in the wrong order. Therefore plan some spare partitions at the start for topics with keys.

> Clients in other languages may use a different hash by default. If a Java and a Python program write the same keys to one topic, check that both use the same partitioner, or the same key can end up in two partitions.

### Choosing the key

Ask: which events must stay in order with each other? Take the id of that thing.

| Topic | Good key | Why |
|---|---|---|
| order events | order id | created, paid, shipped must stay in order |
| bank transfers | account id | balance changes of one account must stay in order |
| clicks for a count per page | no key | order does not matter, balance does |

A key with few values is a bad key. With `country` as the key, one large country gets most of the traffic. Its partition is full and the others are idle. This is a **hot partition**, and more consumers do not help.

### Exercise

A game writes score events to a topic with 6 partitions. A leaderboard needs all scores of one player in order. The events contain `player_id`, `game_id` and `server_region`. Three regions exist. Which key do you choose, and what goes wrong with the other two?

### Solution

Choose `player_id`. It keeps the events of one player in one partition, and it has many values, so the load is balanced. With `game_id`, two games of one player can go to different partitions and lose their order. With `server_region`, only three different hash values exist, so at most three of the six partitions are used.

### Key points

- A topic is split into partitions. Each one is its own log with its own offsets.
- Order is kept inside a partition, never across the topic.
- The same key goes to the same partition until the number of partitions changes.
- Choose as the key the id of the thing whose events must stay in order, with many different values.

### Questions

Question: Events for one order must be processed as created, then paid, then shipped. What do you use as the key, and why?
Answer: The order id. The same key always goes to the same partition, and Kafka keeps order inside a partition, so a consumer sees the events of that order in the order in which they were written.

Question: Why can adding partitions to a busy topic break the order of events for one key?
Answer: The partition is the hash of the key modulo the number of partitions, so after the change a key may go to a new partition. Its older events are still in the old one, and Kafka gives no order across partitions.

Question: Can you get a total order over a whole topic?
Answer: Only with a single partition, and then one consumer per group must do all the work. In most systems a total order is not needed. It is enough that the events of one entity are in order, and a key gives you that.

Question: What happens to events without a key?
Answer: The producer fills a batch for one partition and then switches to another, so the load is spread evenly over time with good batches. There is no promise about the order between those events, because they are in different partitions.
