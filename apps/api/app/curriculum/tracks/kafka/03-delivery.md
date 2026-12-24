---
title: Delivery guarantees
level: intermediate
---

## Replicas, leaders and acks
A disk fails, and with it a broker. If each partition existed only once, its events would be gone, and producers could not write. So Kafka keeps several copies of each partition on different brokers. A copy is called a **replica**, and the number of copies is the **replication factor**. In production it is normally 3.

### Leaders and followers

One replica of each partition is the **leader**. The others are **followers**. Producers write to the leader. The followers fetch new events from the leader all the time, just as consumers do. Normally consumers read from the leader too.

```text
            broker 1      broker 2      broker 3
partition 0 LEADER        follower      follower
partition 1 follower      LEADER        follower
partition 2 follower      follower      LEADER
```

The leaders are spread over the brokers, so the work is spread too. When a broker dies, a follower becomes the leader for each partition that lost its leader. Clients notice this, ask for new metadata and go on, usually within seconds.

### In-sync replicas

A follower can fall behind, because its broker is slow or was restarted. The replicas that keep up are called **in-sync replicas**, or **ISR**. The leader is always one of them. A follower that has not caught up for `replica.lag.time.max.ms`, 30 seconds by default, is removed from the ISR. When it has caught up again, it returns. Only a member of the ISR becomes leader in the normal case, because only it is known to have all confirmed events.

### The three values of acks

The producer decides when a write counts as successful.

| `acks` | The leader answers | Risk |
|---|---|---|
| `0` | never, the producer does not wait | events are lost without notice |
| `1` | after writing to its own log | lost if the leader dies before the followers copy |
| `all` | after all current in-sync replicas have the event | safe with a good `min.insync.replicas` |

`all` is the default since version 3.0. It costs some time for each request, but because events travel in batches, the total speed often stays high.

### Why all is not enough

"All in-sync replicas" can be one. Suppose that both followers are down. The ISR contains only the leader, so `acks=all` is satisfied with a single copy. If that broker dies next, a confirmed event is gone.

`min.insync.replicas` closes this hole. It is a setting of the topic or the broker. When fewer replicas are in sync, the broker refuses writes with `acks=all`, and the producer gets `NotEnoughReplicasException`. This program shows the decision:

```python
def write(in_sync, minimum, acks):
    if acks == "all" and in_sync < minimum:
        return "refused: not enough replicas"
    copies = in_sync if acks == "all" else 1
    return f"confirmed with at least {copies} copies"


for in_sync in (3, 2, 1):
    for minimum in (1, 2):
        result = write(in_sync, minimum, "all")
        print(f"in sync {in_sync}, minimum {minimum}: {result}")
```

Output:
```text
in sync 3, minimum 1: confirmed with at least 3 copies
in sync 3, minimum 2: confirmed with at least 3 copies
in sync 2, minimum 1: confirmed with at least 2 copies
in sync 2, minimum 2: confirmed with at least 2 copies
in sync 1, minimum 1: confirmed with at least 1 copies
in sync 1, minimum 2: refused: not enough replicas
```

The usual setup is replication factor 3, `min.insync.replicas=2` and `acks=all`. One broker can fail, or be restarted for an update, and writes continue. If two fail, writes stop, but no confirmed event is lost. Reading is still possible.

> Do not set the minimum equal to the replication factor. With 3 and 3, a single restart of a broker stops all writes.

### Speed for consumers

A consumer sees an event only after all in-sync replicas have it. The offset up to which this is true is called the **high watermark**. So a consumer never reads an event that disappears when the leader changes in the normal way.

### When no in-sync replica is left

If all in-sync replicas are gone, Kafka waits for one of them to come back. The partition is offline in the meantime. The setting `unclean.leader.election.enable=true` allows a replica that is behind to become leader. The partition works again, but the events that this replica missed are lost for good. The default is `false`. Turn it on only for topics where being available matters more than being complete.

### Exercise

A topic has a replication factor of 3 and `min.insync.replicas=2`. Producers use `acks=all`. Say what happens to writes and reads: (a) one follower fails, (b) both followers fail, (c) the leader fails while both followers are in sync.

### Solution

(a) Two replicas are in sync, so writes and reads continue. (b) Only the leader is in sync. Writes are refused, and reads continue. (c) One of the followers becomes the leader. Clients get a short error, refresh their metadata and go on. Two replicas are in sync, so writes continue.

### Key points

- Each partition has one leader. Followers copy from it, and in-sync followers can take over.
- `acks=all` waits for all replicas that are in sync now, which can be only one.
- Use replication factor 3, `min.insync.replicas=2` and `acks=all` for data that you must not lose.
- An unclean leader election brings a partition back at the price of lost events.

### Questions

Question: You use acks=all, but min.insync.replicas is 1. Why can you still lose a confirmed event?
Answer: If the followers have fallen behind, the leader may be the only in-sync replica, so the write is confirmed with one copy. If that broker then dies, the event is gone. A minimum of 2 refuses such writes instead.

Question: What happens to a partition when its leader dies?
Answer: The controller chooses a new leader from the in-sync replicas and tells the brokers. Clients get an error for the old leader, refresh their metadata and connect to the new one. No confirmed event is lost if acks=all was used with a proper minimum.

Question: What does the producer see when min.insync.replicas is not met?
Answer: The broker refuses the write with a NotEnoughReplicas error. The producer treats it as retriable and tries again until its delivery timeout ends. Then the callback gets the error, and the application must decide what to do.

Question: Does a replication factor of 3 protect against a mistake such as deleting a topic?
Answer: No. Replicas copy every change, also the wrong ones. Replication protects against lost machines. Against mistakes you need access rights, a second cluster or a copy of the data in other storage.

## Retries, order and duplicates
Networks lose answers. A producer sends a batch, the broker stores it, and the answer never arrives. The producer cannot know whether the batch was stored. If it does not try again, it may lose events. If it tries again, it may store them twice. This lesson shows how Kafka solves this for the producer.

### Retries are on

The producer repeats failed requests by itself when the error may go away, such as a new leader, a timeout or too few replicas. Errors that will not go away are reported at once, for example an event that is too large or a missing permission.

You do not count the attempts. You set the total time instead. `delivery.timeout.ms`, two minutes by default, covers everything from `send` to the final result: waiting in the buffer, all attempts and the pauses between them.

```text
|<------------------- delivery.timeout.ms ------------------->|
| wait in buffer | request | pause | request | pause | request |
```

When this time ends, the callback gets a `TimeoutException`. Then your program must decide: write the event to a local file, stop, or answer with an error. Many teams forget this last step, and it is where events are really lost.

### How duplicates and wrong order appear

By default, the producer has up to five requests on their way to one broker at the same time. Without protection, two things can go wrong. A batch that was stored is sent again, so there are duplicates. Or batch 1 fails while batch 2 succeeds, and then batch 1 is repeated, so the order is 2, 1.

### The idempotent producer

An **idempotent** action has the same result when it is done twice. Kafka makes the producer idempotent with a small trick. The broker gives each producer an id. The producer numbers its batches for each partition: 0, 1, 2 and so on. The leader remembers the last numbers for each producer.

```python
class Partition:
    def __init__(self):
        self.log = []
        self.last = {}

    def append(self, producer, number, event):
        expected = self.last.get(producer, -1) + 1
        if number < expected:
            return "duplicate, not stored again"
        if number > expected:
            return "out of order, send the missing one first"
        self.last[producer] = number
        self.log.append(event)
        return "stored"


p = Partition()
print(p.append("producer-9", 0, "created"))
print(p.append("producer-9", 0, "created"))
print(p.append("producer-9", 2, "shipped"))
print(p.append("producer-9", 1, "paid"))
print(p.append("producer-9", 2, "shipped"))
print(p.log)
```

Output:
```text
stored
duplicate, not stored again
out of order, send the missing one first
stored
stored
['created', 'paid', 'shipped']
```

A repeated batch has a known number, so it is not stored again. A gap in the numbers shows that an earlier batch is missing, so the later one must wait. This gives you no duplicates **and** the right order, even with five requests at the same time.

It is on by default since version 3.0 (`enable.idempotence=true`). It needs `acks=all`, retries, and at most five open requests. If you set `acks=1` yourself, the protection is switched off without an error, unless you also asked for idempotence in the config. So write it down explicitly:

```properties
acks=all
enable.idempotence=true
max.in.flight.requests.per.connection=5
delivery.timeout.ms=120000
```

### What it does not cover

The producer id lives as long as the producer object. The protection covers the **retries inside the client**. It does not cover these cases:

- Your own code calls `send` twice for the same event, for example because a web request was repeated.
- The program restarts and sends the same data again. It gets a new producer id.
- Your callback sees a timeout and you call `send` again. The first attempt may have been stored after all.

For all of these, put a unique **event id** into each event. Create it where the event is born, and let the reader ignore an id that it has seen. The next lesson does this.

### Exercise

A payment service calls `send`. After two minutes, the callback reports a timeout. A developer adds a loop that calls `send` again with a new random event id. What can go wrong, and what should change?

### Solution

The first attempt may have reached the broker, with only the answer lost. The second `send` is a new event for Kafka, so the payment can be in the topic twice. Because the id is new, readers cannot see that both are the same payment. The loop must reuse the same event id, so that readers can drop the second one.

### Key points

- The client retries by itself until `delivery.timeout.ms` ends. After that your code must act.
- The idempotent producer numbers its batches, so the broker drops repeats and keeps the order.
- It is on by default, but setting `acks=1` switches it off.
- It does not cover a second call of `send` or a restart. For that you need an event id.

### Questions

Question: How does the idempotent producer avoid duplicates?
Answer: The broker gives the producer an id, and the producer adds a sequence number for each partition to its batches. The leader remembers the last numbers and does not store a batch that it already has. It also refuses a batch when an earlier one is missing, which keeps the order.

Question: Does enable.idempotence mean that a topic never contains duplicates?
Answer: No. It only removes duplicates that come from the retries of one producer session. If the application sends the same event twice, or restarts and sends it again, both are stored. Event ids and idempotent consumers solve that.

Question: What is delivery.timeout.ms, and why is it better to set than the number of retries?
Answer: It is the total time that the producer may spend on a record, with the wait in the buffer and all attempts. It says directly what the business cares about, which is how long to try. A number of retries says little, because the time for each attempt varies.

Question: The callback reports an error after all retries. What should a service do?
Answer: It must not ignore it. It can fail the request to the caller, store the event in a local outbox to send later, or stop if it cannot work safely. It should also count these errors and raise an alarm.

## Process events safely more than once
The last lessons protected the way into Kafka. Now look at the way out. A consumer reads an event, does some work and commits. A crash between work and commit means that the event is read again. You choose one of three guarantees.

| Guarantee | How | Result after a crash |
|---|---|---|
| At most once | commit first, then work | an event may be lost |
| At least once | work first, then commit | an event may be handled again |
| Exactly once | work and position are saved together | each event has one effect |

**At least once with an idempotent consumer** is the normal choice in practice. The consumer may see an event twice, but the second time changes nothing. The result is the same as if it had come once. People call this **effectively once**.

### Way 1: actions that are safe by nature

Some actions can be repeated without harm. "Set the address of customer 7 to X" gives the same result each time. "Add 10 to the balance" does not. Often you can change the event so that it carries the new state, not the change. An insert that replaces an old row with the same key, called an **upsert**, is also safe.

### Way 2: remember the event ids

If the action is not safe by nature, store the id of each handled event **in the same database transaction** as the result.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE balances (account TEXT PRIMARY KEY, amount INTEGER)")
db.execute("CREATE TABLE handled (event_id TEXT PRIMARY KEY)")
db.execute("INSERT INTO balances VALUES ('acc-1', 0)")
db.commit()


def handle(event):
    try:
        with db:
            db.execute("INSERT INTO handled VALUES (?)", (event["id"],))
            db.execute(
                "UPDATE balances SET amount = amount + ? WHERE account = ?",
                (event["amount"], event["account"]),
            )
        return "applied"
    except sqlite3.IntegrityError:
        return "seen before"


deposit = {"id": "ev-100", "account": "acc-1", "amount": 50}
print(handle(deposit))
print(handle(deposit))
print(db.execute("SELECT amount FROM balances").fetchone()[0])
```

Output:
```text
applied
seen before
50
```

The primary key does the real work. The second insert fails, the transaction is undone, and the balance is not touched. If the program crashes in the middle, both changes are undone, and the next attempt starts clean.

Two details are important. First, the check and the change must be in **one** transaction. If you first ask "have I seen this id?" and then act, two consumers can both get "no" during a rebalance. Second, the table grows, so delete ids that are older than the longest time in which a repeat can happen.

A good id comes from the producer. If there is none, the topic, partition and offset together identify a record. But they do not detect a record that was sent twice, because both copies have different offsets.

### Way 3: store the position with the result

You can also keep the offset in your own database, in the same transaction as the result. When the consumer gets a partition, it reads the offset from there and calls `seek`. Then the result and the position can never differ. This is what many sinks for databases do.

### When the action is outside

An email or a call to a payment service cannot be part of your transaction. If the crash happens after the call and before you note it, you call again. You need help from the other side: send an **idempotency key**, for example the event id, and the service ignores a second request with the same key. Many payment services offer this. For an email without such a feature, accept that a rare duplicate can happen, and make it unlikely.

### A choice for each case

- Metrics where one lost point is fine: at most once is acceptable and fast.
- Almost all business events: at least once, with an idempotent consumer.
- Reading from Kafka and writing to Kafka: transactions, the next lesson.

### Exercise

A consumer handles `stock-reserved` events with the fields `event_id`, `item` and `quantity`. It runs `UPDATE stock SET free = free - quantity`. The team sees negative stock after each deployment. Explain the cause and write the steps of a fix.

### Solution

At a deployment, consumers stop and partitions move. Some events were applied but not yet committed, so the next member applies them again. The update is not idempotent. The fix: start a transaction, insert `event_id` into a table with a primary key on it, run the update, commit the database transaction, and only then commit the offset. If the insert fails because the id exists, skip the update and commit the offset.

### Key points

- At least once with an idempotent consumer is the normal design.
- Save the event id in the same transaction as the result, with a unique key.
- Events that carry the new state are easier to repeat than events that carry a change.
- For calls to other systems, pass an idempotency key.

### Questions

Question: Compare at most once, at least once and exactly once in one sentence each.
Answer: At most once commits before the work, so a crash can lose events. At least once commits after the work, so a crash can repeat events. Exactly once saves the result and the position together, so each event has one effect even after a crash.

Question: Why is it not enough to check first whether an event id exists and then do the work?
Answer: Two consumers can handle the same event at almost the same time during a rebalance, and both find no id. The unique key in the same transaction as the change decides safely, because only one insert can succeed.

Question: Why can you not simply use the offset to find duplicates?
Answer: The offset finds a record that is read twice. It does not find an event that the producer sent twice, because the two copies have different offsets. An event id created at the source covers both cases.

Question: How long do you keep handled event ids?
Answer: At least as long as a repeat can appear, which includes the time that a consumer may be down and any planned replay. Often this is close to the retention time of the topic. After that, old ids can be deleted in batches.

## Transactions and exactly once
A program reads from the topic `orders`, computes an invoice and writes it to the topic `invoices`. This read, compute, write pattern is common in Kafka. It has three steps that can fail between each other: write the invoice, write a stock event, commit the input offset. You want all of them or none. That is a Kafka **transaction**.

### The code

```java
config.put("transactional.id", "invoice-service-1");
var producer = new KafkaProducer<String, String>(config);
producer.initTransactions();

while (running) {
    var records = consumer.poll(Duration.ofMillis(500));
    if (records.isEmpty()) continue;
    producer.beginTransaction();
    try {
        for (var record : records) {
            var invoice = bill(record);
            producer.send(new ProducerRecord<>("invoices", record.key(), invoice));
        }
        producer.sendOffsetsToTransaction(
            nextOffsets(records), consumer.groupMetadata());
        producer.commitTransaction();
    } catch (ProducerFencedException fatal) {
        producer.close();
        throw fatal;
    } catch (KafkaException error) {
        producer.abortTransaction();
        rewind(consumer, records);
    }
}
```

`sendOffsetsToTransaction` is the key idea. The committed offset is itself a record in the topic `__consumer_offsets`. So writing results and moving the position are both writes to Kafka, and one transaction can cover them. The consumer must not commit by itself, so automatic commits are off. `rewind` stands for your code that calls `seek` back to the first record of the batch, because `poll` has already moved on.

### What the brokers do

1. The producer has a fixed `transactional.id`. `initTransactions` finds the **transaction coordinator**, a broker that is responsible for this id.
2. The producer writes events to the partitions as usual. They are in the log at once, but they are marked as part of an open transaction.
3. On commit, the coordinator writes the decision to an internal topic, `__transaction_state`. It then writes a small **commit marker** into each partition that took part. On abort, it writes abort markers.

The events of an aborted transaction stay in the log. Readers must skip them. That is the job of a consumer setting:

```properties
isolation.level=read_committed
```

With `read_committed`, the consumer sees only events of committed transactions, and events that were sent without a transaction. With the default, `read_uncommitted`, it sees everything, also events from aborted transactions. **A transaction without `read_committed` on the reading side gives you nothing.** This is the most common mistake.

### Zombies

A program hangs for a minute. The group believes that it is dead, and a new instance takes over. Then the old one wakes up and wants to commit its transaction. Such a process is called a **zombie**. Both use the same `transactional.id`, and with each `initTransactions` the coordinator raises a number, the **epoch**. The old instance has a lower epoch, so the brokers refuse it with a "fenced" error. It must stop. The group metadata in `sendOffsetsToTransaction` gives similar protection, so a member that lost its partitions cannot commit offsets for them.

### What it costs

- Consumers with `read_committed` wait until a transaction ends. A longer transaction means a longer delay. They read only up to the **last stable offset**, the point before the first open transaction.
- Each transaction adds markers and requests. So put many events in one transaction, not one each.
- A transaction that stays open too long is aborted after `transaction.timeout.ms`, one minute by default.
- Marker records use offsets, so offsets have gaps, and "end offset minus start offset" is not the number of events.

### Where it stops

A Kafka transaction covers Kafka topics and offsets. It does not cover an email, a payment call or a normal database. If the consumer calls a payment service and then crashes, the transaction is undone, but the money has moved. There you still need the idempotent actions from the last lesson. In an interview, say it exactly: Kafka offers exactly once **processing** from Kafka to Kafka.

You rarely write this code by hand. Kafka Streams does all of it with one setting, `processing.guarantee=exactly_once_v2`.

### Exercise

Decide whether a Kafka transaction solves the problem. (a) A service reads clicks and writes counts to another topic, and counts must not be wrong after a crash. (b) A service reads orders and inserts them into a SQL database. (c) A service must publish the same event to three topics, all or nothing.

### Solution

(a) Yes. Input and output are both in Kafka, and readers use `read_committed`. (b) No. The database is outside. Use an upsert, or store the offset in the same database transaction. (c) Yes. A producer can use a transaction without a consumer, and readers with `read_committed` see all three or none.

### Key points

- A transaction joins writes to several partitions and the commit of input offsets into one unit.
- Readers need `isolation.level=read_committed`, or they see aborted events.
- The `transactional.id` and its epoch lock out old instances.
- The guarantee ends at the border of Kafka. Outside effects need idempotent actions.

### Questions

Question: Your consumer charges a card through an outside API for each event. Why do Kafka transactions not protect you from charging twice?
Answer: The API call is not part of the Kafka transaction, so if the consumer crashes after the call, the event is read and charged again. Send an idempotency key based on the event id, so the outside service can refuse the repeat.

Question: How can the consumer's position be part of a producer's transaction?
Answer: A committed offset is a record in the internal topic __consumer_offsets. The producer writes it with sendOffsetsToTransaction, so the results and the new position are committed or aborted together.

Question: What happens to events of an aborted transaction?
Answer: They stay in the log, followed by an abort marker. Consumers with read_committed skip them, and consumers with the default setting still see them. They are removed later by retention, like all other events.

Question: What is a zombie producer, and how does Kafka stop it?
Answer: It is an old instance that was believed dead and continues to work after a new one took over. Both have the same transactional id, but the new one has a higher epoch. The brokers refuse writes with the older epoch, and the zombie gets a fenced error.

## Handle errors and dead letters
An event cannot be handled. Maybe the database is down, maybe the event is broken. A partition is an ordered log with one position, so you cannot confirm event 8 and leave event 7 for later. What do you do with event 7?

### Two kinds of errors

First ask: can another attempt help?

- **Passing errors**: a timeout, a database that restarts, a limit on calls. The same event will work later.
- **Lasting errors**: text that is not valid JSON, a missing field, an unknown product. No number of attempts will help.

Treating both the same is the root of most trouble. If you retry a broken event forever, the partition is blocked and the lag grows. If you skip an event during a short database outage, you lose good data.

### Retry in place

For passing errors, wait and try again in the same loop, with growing pauses. The order stays correct, because nothing behind this event is handled first. Make sure that the total wait stays below `max.poll.interval.ms`. For a longer wait, call `pause()` on the partitions and keep polling.

If the database is down, every event will fail. Then stopping the whole consumer for a while is right. Moving thousands of good events to an error topic is wrong.

### The dead letter topic

For lasting errors, write the event to a separate topic, the **dead letter topic**, commit, and go on. A person or a tool looks at it later. This program shows the full decision:

```python
import json


class Passing(Exception):
    pass


def handle(raw, attempt):
    order = json.loads(raw)
    if order["id"] == 2 and attempt < 3:
        raise Passing("database busy")
    if order["total"] < 0:
        raise ValueError("negative total")
    return f"saved order {order['id']}"


def consume(raw, dead_letters, attempts=5):
    for attempt in range(1, attempts + 1):
        try:
            return f"{handle(raw, attempt)} (attempt {attempt})"
        except Passing:
            pass  # a real consumer waits here, longer each time
        except (ValueError, KeyError) as error:
            dead_letters.append((raw, f"{type(error).__name__}"))
            return "moved to dead letters"
    raise RuntimeError("still failing, stop and do not commit")


dead = []
events = ['{"id": 1, "total": 5}', '{"id": 2, "total": 7}', "broken", '{"id": 3}']
for raw in events:
    print(consume(raw, dead))
print(dead)
```

Output:
```text
saved order 1 (attempt 1)
saved order 2 (attempt 3)
moved to dead letters
moved to dead letters
[('broken', 'JSONDecodeError'), ('{"id": 3}', 'KeyError')]
```

Notice the last line of `consume`. When a passing error does not pass, the program stops and does not commit. The event is read again after the restart, and nothing is lost.

### What belongs in a dead letter

Keep the original key and the original **bytes** of the value. Do not send a decoded and changed copy, because the decoding may be what failed. Add headers with the reason, the original topic, partition and offset, the name of the consumer group and the time. Then somebody can understand it a week later.

Three rules make the topic useful:

1. Raise an alarm when events arrive. A dead letter topic that nobody watches is only a slow way to lose data.
2. Give it a longer retention than normal topics, so that people have time.
3. Have a tested way to send events back after a fix, and make the consumer idempotent, because repeats are likely.

### Retry topics

If one event waits for a slow partner, the whole partition waits with it. Some teams move the event to a retry topic, such as `orders.retry.5m`. A second consumer waits until the event is five minutes old and tries again. After some rounds, the event goes to the dead letter topic.

This keeps the main topic moving, but it **breaks the order**. A later event for the same order may now be handled first. Use it only when order does not matter, or when you also send all later events of the same key to the retry topic.

### Exercise

For each problem, choose: retry in place, stop the consumer, or dead letter. (a) The value has a date written as `31-02-2026`. (b) The payment service answers "too many requests, wait 10 seconds". (c) The password for the database was changed, and every write fails.

### Solution

(a) Dead letter. The date is impossible and will stay impossible. (b) Retry in place after the given time. (c) Stop and raise an alarm. All events fail for a reason that has nothing to do with them, so moving them to the dead letter topic would only create work.

### Key points

- Separate errors that can pass from errors that will stay.
- Retry passing errors in place. Send broken events to a dead letter topic and go on.
- A dead letter keeps the original bytes, with the reason and origin in headers, and somebody must watch the topic.
- Retry topics keep the partition moving, but they lose the order.

### Questions

Question: What is a poison pill, and how do you keep it from blocking a consumer?
Answer: It is an event that always fails, for example because it cannot be decoded. The consumer reads it, fails and reads it again after each restart. Catch lasting errors, write the raw event with the reason to a dead letter topic, commit and continue.

Question: The database is down for ten minutes. Why is a dead letter topic the wrong answer?
Answer: The events are fine, and all of them fail for the same outside reason. They would fill the dead letter topic and must be sent again by hand. Pause or stop the consumer, keep the position, and continue when the database is back.

Question: What do you lose when you use retry topics?
Answer: The order for a key. A later event can be handled while the earlier one waits in the retry topic. This is fine for independent jobs, but not for a chain such as created, paid and shipped, unless later events of that key are held back too.
