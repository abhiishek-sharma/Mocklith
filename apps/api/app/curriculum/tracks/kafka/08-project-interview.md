---
title: Project and interview preparation
level: advanced
---

## Project: a payment service that never charges twice
You will build a small but honest service. It reads new orders, takes the payment once for each order, and publishes the result. It uses Python, one Kafka topic for input, one for output, one for dead letters, and a database. The parts that matter can be tested without a broker.

### The plan

```text
shop.orders.events --> payment service --> shop.payments.events
                         |        |
                      database    +------> payments.dlq
```

1. The key of all topics is the order id, so the events of an order stay in order.
2. The service handles an order in one database transaction: it stores the event id, the payment and an outbox row.
3. It commits the Kafka offset only after the database transaction.
4. A separate loop sends the outbox rows to Kafka.

### Step 1: topics

```bash
for topic in shop.orders.events shop.payments.events payments.dlq; do
  kafka-topics.sh --bootstrap-server localhost:9092 --create --if-not-exists \
    --topic "$topic" --partitions 6 --replication-factor 1
done
```

On a real cluster, use a replication factor of 3 and `--config min.insync.replicas=2`.

### Step 2: the business logic, without Kafka

Keep the logic apart from the transport. This function takes bytes and a database, and says what happened.

```python
import json
import sqlite3

SCHEMA = """
CREATE TABLE handled (event_id TEXT PRIMARY KEY);
CREATE TABLE payments (order_id TEXT PRIMARY KEY, cents INTEGER);
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY, key TEXT, value TEXT, sent INTEGER DEFAULT 0);
"""


class BadEvent(Exception):
    pass


def handle(db, raw):
    try:
        event = json.loads(raw)
        event_id, order = event["event_id"], event["order_id"]
        cents = event["cents"]
    except (ValueError, KeyError, TypeError) as error:
        raise BadEvent(repr(error)) from error
    try:
        with db:
            db.execute("INSERT INTO handled VALUES (?)", (event_id,))
            db.execute("INSERT INTO payments VALUES (?, ?)", (order, cents))
            paid = json.dumps({"type": "PaymentTaken", "order_id": order})
            db.execute(
                "INSERT INTO outbox (key, value) VALUES (?, ?)", (order, paid))
        return "paid"
    except sqlite3.IntegrityError:
        return "skipped"


if __name__ == "__main__":
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    good = b'{"event_id": "e1", "order_id": "o-1", "cents": 900}'
    again = b'{"event_id": "e2", "order_id": "o-1", "cents": 900}'
    print(handle(db, good), handle(db, good), handle(db, again))
    print(db.execute("SELECT count(*) FROM outbox").fetchone()[0], "event to send")
```

Output:
```text
paid skipped skipped
1 event to send
```

Two keys protect you here. The key on `event_id` stops an event that is delivered twice. The key on `order_id` stops a second event for the same order, which the shop may have sent by mistake. The outbox row belongs to the same transaction, so a payment always has its event.

### Step 3: the consumer loop

```python
from confluent_kafka import Consumer, Producer

consumer = Consumer({
    "bootstrap.servers": "localhost:9092",
    "group.id": "payments",
    "auto.offset.reset": "earliest",
    "enable.auto.commit": False,
})
producer = Producer({"bootstrap.servers": "localhost:9092", "acks": "all",
                     "enable.idempotence": True})
consumer.subscribe(["shop.orders.events"])

while running:
    message = consumer.poll(1.0)
    if message is None:
        continue
    if message.error():
        raise RuntimeError(message.error())
    try:
        handle(db, message.value())
    except BadEvent as reason:
        producer.produce(
            "payments.dlq", key=message.key(), value=message.value(),
            headers={"reason": str(reason), "offset": str(message.offset())})
        if producer.flush(10) > 0:
            raise RuntimeError("dead letter not stored")
    consumer.commit(message=message, asynchronous=False)
```

`subscribe` joins the group, and `poll(1.0)` waits up to one second. The client `confluent-kafka` returns one message from `poll`, though it fetches many in the background. `message.error()` reports problems such as a missing topic, and an exception ends the program so that the platform can restart it. `flush` returns the number of messages that are still waiting. If the dead letter is not stored, the program stops **without** a commit, so the event is read again. To save time, you can commit after every hundred messages, because a repeat does no harm.

> This Python client chooses partitions with another hash than the Java client. If Java programs write to the same topics, add `"partitioner": "murmur2_random"` to the producer, so that one key always has one partition.

### Step 4: send the outbox

```python
def send_outbox(db, producer):
    failed = []

    def report(error, message):
        if error is not None:
            failed.append(error)

    rows = db.execute(
        "SELECT id, key, value FROM outbox WHERE sent = 0"
        " ORDER BY id LIMIT 100").fetchall()
    for _, key, value in rows:
        producer.produce(
            "shop.payments.events", key=key, value=value, on_delivery=report)
    if rows and producer.flush(30) == 0 and not failed:
        with db:
            db.executemany("UPDATE outbox SET sent = 1 WHERE id = ?",
                           [(row[0],) for row in rows])
```

Rows are marked only after Kafka has confirmed all of them. A crash before the mark means that they are sent again, so the readers of this topic must also be idempotent.

### Step 5: try to break it

- Stop the service with a hard kill in the middle of a batch, start it, and count the payments.
- Send a broken line with the console producer, and find it in `payments.dlq`.
- Start a second instance, and look at the partitions with `kafka-consumer-groups.sh --describe`.
- Reset the group to the earliest offset, and check that no payment is added.

The last test is the best one. If you can replay the whole topic without a change in the result, the service is correct.

For real card payments, replace the insert with a call to the payment provider and pass the order id as the idempotency key.

### Exercise

Write a test for `handle` with pytest that shows that a broken event raises `BadEvent` and leaves all tables empty.

### Solution

```python
import pytest

from payments import SCHEMA, BadEvent, handle


@pytest.mark.parametrize("raw", [b"not json", b'{"event_id": "e1"}', b"[1, 2]"])
def test_broken_event_changes_nothing(raw):
    db = sqlite3.connect(":memory:")
    db.executescript(SCHEMA)
    with pytest.raises(BadEvent):
        handle(db, raw)
    for table in ("handled", "payments", "outbox"):
        assert db.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,)
```

Add `import sqlite3` at the top. The three cases are text that is not JSON, a missing field and a value of the wrong type. Because the logic does not know Kafka, the test needs no broker and runs in milliseconds.

### Key points

- Keep the business logic free of Kafka, so that you can test it without a broker.
- Unique keys for the event and for the order make repeats harmless.
- Write the result and the outgoing event in one database transaction.
- A service is ready when you can replay the topic and nothing changes.

### Questions

Question: In this design, where can an event be handled twice, and why is it safe?
Answer: After a crash between the database commit and the offset commit, the event is read again. The insert of the event id fails, so nothing changes, and the offset is committed. An outbox row can also be sent twice, so readers must ignore repeated events.

Question: Why does the service write to an outbox and not directly to Kafka?
Answer: The database and Kafka cannot share one transaction. With a direct send, a crash could leave a payment without its event. The outbox row is saved together with the payment and is sent later, at least once.

Question: How do you test a Kafka consumer?
Answer: Put the logic in a function that knows nothing about Kafka and test it with many cases. Then run a few integration tests against a real broker in a container, for the settings, serializers and commits. Finally, test a crash and a replay.

## Interview questions with a twist
Interviewers rarely ask for a list of settings. They take a rule that you know and change one thing. This lesson collects the turns that catch people, with the reasoning. Say the reasoning aloud. It counts more than the final word.

### Order

"Is Kafka ordered?" The weak answer is yes. The strong answer is: inside one partition, for events of one producer that are sent in order, with idempotence on. Then name what breaks it: a key that is missing, more partitions added later, retry topics, and a pool of threads in the consumer.

A twist: a service with three web servers sends two updates of the same customer from two different servers. Both use the same key. Is the order right? The partition keeps the order in which the events **arrive**, but the two servers may send them in the wrong order. Put a version number from the database into the event, and let the consumer ignore an older version.

```python
state = {}


def apply(event):
    known = state.get(event["id"], {"version": 0})
    if event["version"] > known["version"]:
        state[event["id"]] = event


for event in [
    {"id": "c1", "version": 2, "city": "Bergen"},
    {"id": "c1", "version": 1, "city": "Oslo"},
]:
    apply(event)
print(state["c1"]["city"])
```

Output:
```text
Bergen
```

### Losing events

"Can Kafka lose a message?" Walk along the path and name each place:

1. The producer ends without a flush, or ignores the error in the callback.
2. `acks` is 0 or 1, and the leader dies.
3. `acks=all` with a minimum of 1, and only the leader is in sync.
4. An unclean leader election is allowed.
5. The consumer commits before it has finished the work.
6. The consumer is down for longer than the retention time.
7. A new group starts at `latest` and never sees the older events.

An answer in this form shows that you know the whole chain.

### Exactly once

If somebody says "just turn on exactly once", ask where the result goes. Inside Kafka, transactions do it. For a database, use an idempotent write or save the offset with the result. For an email or a payment, use an idempotency key. The network cannot promise that a message is **delivered** once, but you can make sure that it has an **effect** once.

### Numbers that people mix up

| Pair | Difference |
|---|---|
| replication factor and partitions | copies for safety, pieces for speed |
| offset and lag | a position, and the distance to the end |
| log end offset and high watermark | what the leader has, and what all in-sync replicas have |
| session timeout and poll interval | is the process alive, and does it make progress |
| `acks=all` and `min.insync.replicas` | wait for all that are in sync, and how many must be in sync |
| compaction and retention | keep the newest for each key, and remove by age or size |

### Kafka compared

- **A classic broker such as RabbitMQ**: single messages with routing, priorities and delays. Messages disappear after confirmation. Good for tasks. Kafka is better for replay, many readers and high volume.
- **A cloud queue**: nothing to run, simple workers, usually no replay and limited order.
- **A database table as a queue**: excellent for small loads, because it shares a transaction with your data.

Say when you would **not** use Kafka. It is a sign of experience.

### Short questions with short answers

- Can the number of partitions go down? No. Make a new topic and copy the events.
- Who decides the partition? The producer.
- Can a consumer read from a follower? Yes, if racks are set up for it. Normally it reads from the leader.
- Where are the offsets? In the topic `__consumer_offsets`.
- What removes an event? Retention or compaction, never reading.
- Is ZooKeeper needed? Not since version 4. KRaft replaced it.
- How do consumers find the coordinator? They ask any broker. It is the leader of the partition of `__consumer_offsets` that belongs to the group id.

### Exercise

An interviewer says: "We use `acks=all`, three replicas and idempotence, and we still find the same order twice in the topic." Give two explanations and one fix for both.

### Solution

First, the application called `send` twice, for example because a web request was repeated or because it sent again after a timeout. Second, the program restarted and sent the data again, so it had a new producer id. In both cases, idempotence cannot see that the events are the same. The fix is an event id that is created once with the order, and consumers that ignore an id they have already handled.

### Key points

- Answer order questions with "inside a partition", and name what breaks it.
- For lost events, walk from producer to broker to consumer, and name each risk.
- "Exactly once" is about the effect. Ask where the result is stored.
- Say when Kafka is the wrong tool.

### Questions

Question: Is Kafka push or pull, and what is the benefit?
Answer: Consumers pull. Each one reads at its own speed and can take big batches when it is behind, and the broker does not need to track or protect slow readers. The fetch request can wait for data on the broker, so there is no busy loop.

Question: Two servers send updates of one customer with the same key. Can the consumer see them in the wrong order?
Answer: Yes. The partition keeps the order of arrival, and the two servers are not coordinated. A version number or a timestamp from the source database in each event lets the consumer ignore an older update.

Question: How can the same offset setup give duplicates and also lose events?
Answer: It depends on the moment of the commit. A commit after the work leads to duplicates after a crash, and a commit before the work leads to lost events. Automatic commits can do either when the work runs in other threads.

Question: Why not use one topic with one partition to get a total order?
Answer: It works for low volume. But only one consumer per group can work, all writes go to one leader, and you cannot scale later without losing the order. Most systems need order only for one entity, and a key gives that.

## Longer scenarios with full answers
In a senior interview, you get a situation and 20 minutes. Nobody expects a perfect design. They want to see that you ask, decide, and name the price of the decision. A good order: ask about volume, delay and what may be lost; name topics and keys; follow one event from start to end; then break each part in your head.

### Scenario 1: orders for five teams

"Our shop calls five services for each order. The checkout is slow and fails often. Redesign it."

**Ask**: How many orders in the peak? Which of the five results does the customer need on the page? Suppose the answer is 200 per second, and only the payment.

**Design**: Checkout keeps the payment as a direct call. It saves the order and an outbox row in one transaction and answers the customer. The event `OrderCreated` goes to `shop.orders.events` with the order id as key and the full state in the event. Stock, email, reports and shipping are four consumer groups.

**Break it**: Email is down for two hours. Its lag grows, nothing else is touched, and it catches up later. The stock service handles an event twice. It has the event id in its transaction. The relay for the outbox stops. Then no events flow, so watch the age of the oldest unsent row.

**Price**: Stock is now updated a moment later, so two customers can buy the last item. Either the business accepts a rare apology, or the reservation stays a direct call. Say this yourself before you are asked.

### Scenario 2: the lag that never falls

"A group with 12 consumers on 12 partitions is three hours behind and stays there."

The lag is stable, so the group is as fast as the input but not faster. Look first at the time for one event. Suppose it is 40 ms, of which 35 ms is one database insert.

```python
def hours_to_catch_up(lag, rate_in, rate_out):
    return round(lag / (rate_out - rate_in) / 3600, 1)


rate_in = 300
lag = 3 * 3600 * rate_in
print("40 ms each, 12 consumers:", int(12 / 0.040), "per second")
print("batched, 5 ms each:", int(12 / 0.005), "per second")
print("hours to catch up:", hours_to_catch_up(lag, rate_in, 12 / 0.005))
```

Output:
```text
40 ms each, 12 consumers: 300 per second
batched, 5 ms each: 2400 per second
hours to catch up: 0.4
```

With one insert for each batch, the time falls to about 5 ms for each event. The group has eight times the speed and catches up in under half an hour. More partitions would be the slower answer: they move keys and need more machines. Check also that the database can take the larger batches, and that the lag is still smaller than the retention.

### Scenario 3: a wrong deployment

"A consumer wrote wrong prices into a database for six hours. Fix it."

1. Stop the consumer group, so that the damage does not grow.
2. Fix the code, and test it with real events from the bad time.
3. Find the offsets from six hours ago: a dry run of the reset with `--to-datetime`, a little before the deployment.
4. Ask: is the write idempotent? If each event sets the price of a product, a replay repairs everything. If it adds amounts, first undo the wrong rows, or build a new table from the whole topic and switch to it.
5. Reset, start, and watch the lag. Then compare a sample with the source.

The point: the log still has all events, so a mistake in a consumer can be repaired. This is worth saying. Also mention side effects. If the consumer sends emails too, turn that part off for the replay.

### Scenario 4: delete everything about one person

"A customer asks for deletion. Their data is in 30 topics."

Topics with a short retention forget by themselves. For compacted state topics, send a tombstone for the key, and check that compaction runs within the legal time, for example with `max.compaction.lag.ms`. For long logs, you cannot remove single events. There, the design must help: keep personal fields in one compacted topic and only the customer id in all others, or encrypt the fields with a key for each person and delete that key. Name the databases that consumers filled as well. They need the deletion event too.

### Scenario 5: two data centers

"We want no downtime when a data center is lost."

Three zones with low delay between them: one cluster over all three, with racks set and controllers in each. Writes wait for a second zone, and nothing confirmed is lost.

Two regions far apart: two clusters and MirrorMaker 2. The copy is a little behind. After a switch, some events may be missing and some are repeated, so consumers must be idempotent. Ask how much loss is acceptable. Zero loss over a long distance means that each write waits for the other region.

### Exercise

Take scenario 1. The interviewer adds: "Reports must have each order exactly once, and they write to files in object storage." Answer in four sentences.

### Solution

The sink writes one file for each partition and range of offsets, and the file name contains both. After a crash, it starts from the last committed offset and must build the same ranges again, for example always 10,000 events in each file. Then a repeat overwrites the same file with the same content, so nothing is doubled. The offset is committed only after the file is complete.

### Key points

- Ask for volume, delay and what may be lost before you design.
- Follow one event through the system, and then break each part.
- Name the price of your choice yourself, such as stock that is updated later.
- A log lets you repair a consumer by a replay, if its writes are idempotent.

### Questions

Question: You must replay six hours of events for a consumer that also sends emails. What do you watch out for?
Answer: The replay would send the emails again. Separate the email part or turn it off, or check the event ids that were already sent. Then make sure that the database writes are idempotent, reset the offsets with a dry run first, and start.

Question: How would you migrate a topic from 6 to 24 partitions without losing the order per key?
Answer: Create a new topic with 24 partitions. Move the producers to it, let the consumers finish the old topic completely, and only then start reading the new one. Or copy the old topic to the new one with a stream program and switch at a known point. Just adding partitions would split the keys.

Question: One customer creates 60 percent of all events. What are your options?
Answer: Ask whether all events of this customer must stay in order. If only the order per document matters, use the document id as key. If not, add a number to the key of this customer to spread it over several partitions and join the results later, or give this customer a separate topic with its own consumers.

Question: The team wants to send commands and wait for the answer over Kafka. What do you say?
Answer: It can be done with a reply topic and a correlation id, but it is slower and more complex than a normal request, and the caller is still tied to the receiver. If the caller needs the answer now, use a direct call. If it does not, change the flow so that it reacts to an event.
