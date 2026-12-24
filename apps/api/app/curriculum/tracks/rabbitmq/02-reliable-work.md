---
title: Reliable work with messages
level: intermediate
---

## Acknowledgements, redelivery and prefetch
A consumer receives an order and crashes one second later. Was the order handled? The broker cannot know. The **acknowledgement**, short ack, is the answer. It decides whether you lose messages, repeat them, or share them fairly.

### Automatic or manual

With **automatic** acknowledgement (`auto_ack=True`), a message counts as done as soon as the broker has sent it. This is fast. But if the program crashes, everything on the way and in its memory is lost.

With **manual** acknowledgement, the message stays in the broker, marked as unacked, until the consumer confirms it. If the channel or the connection closes before that, the message returns to the queue and goes to another consumer. Use this for all work that matters.

| Answer of the consumer | Effect |
|---|---|
| `basic_ack` | done, remove the message |
| `basic_reject(requeue=False)` | remove, or send to the dead letter exchange |
| `basic_reject(requeue=True)` | put it back, it failed |
| `basic_nack` | like reject, and can cover several messages with `multiple=True` |

`multiple=True` in an ack confirms this message and all earlier ones on the channel. This saves traffic with very small tasks.

### When to confirm

Confirm **after** the work and after its result is stored. If you confirm first, a crash loses the task. If you confirm after, a crash between the work and the ack repeats the task. There is no order that avoids both. So you choose "at least once" and make the work safe to repeat. The next lessons come back to this.

A message that was delivered before has the flag `redelivered=True`. This is a hint and no proof: the first consumer may have done everything or nothing.

### The mistake that fills the memory

If you forget the ack, the program seems to work. Each message is handled once. But the broker keeps all of them as unacked. After a restart of the consumer, all messages come again. In the management page, you see a number of unacked messages that only grows.

### Prefetch

Without a limit, the broker sends everything to the first consumer that connects. Ten thousand messages then wait in the memory of one program, and a second consumer has nothing to do. **Prefetch** limits the number of unconfirmed messages for each consumer:

```python
channel.basic_qos(prefetch_count=20)
```

This simulation shows two consumers. Every second message is slow. With a large prefetch, the messages are divided at the beginning, and one consumer gets all slow ones:

```python
from collections import deque


def finish_time(costs, prefetch):
    waiting = deque(costs)
    consumers = [deque(), deque()]
    seconds = 0
    while waiting or any(consumers):
        for held in consumers * prefetch:
            if waiting and len(held) < prefetch:
                held.append(waiting.popleft())
        seconds += 1
        for held in consumers:
            if held:
                held[0] -= 1
                if held[0] == 0:
                    held.popleft()
    return seconds


costs = [10, 1] * 6
print("prefetch 100:", finish_time(costs, 100), "seconds")
print("prefetch 1:  ", finish_time(costs, 1), "seconds")
```

Output:
```text
prefetch 100: 60 seconds
prefetch 1:   33 seconds
```

In each second, the loop first fills the consumers up to the prefetch, in turn, and then lets each one work on its first message. With prefetch 1, the free consumer takes the next message, whatever it costs.

### Choosing the number

- **Slow tasks** (a second or more): 1 to 5. Fair sharing matters most.
- **Fast tasks** (milliseconds): 50 to 300. With prefetch 1, the consumer waits for the network after each message.
- A good first value is the number of tasks that you handle at the same time, plus as many as fit into one trip over the network.

If one message takes 5 milliseconds and a trip to the broker and back takes 50, then with prefetch 1 the consumer works only 5 of 55 milliseconds. With 11 or more, it is always busy.

A large prefetch also means that a crash returns many messages at once, and that the order changes more.

### Several consumers and the order

A queue delivers in the order in which messages arrived. But with two consumers, message 2 can be finished before message 1. A returned message goes back near its old place, but later ones may be done already. If the order matters, you need one active consumer. The lesson about patterns shows how.

### Hanging consumers

A consumer that neither confirms nor closes holds its messages. For quorum queues, there is a timeout of 30 minutes by default. After that, the messages return to the queue, and the consumer is canceled or its channel is closed, depending on the version and the client. If your tasks need longer, raise the value for this queue, or better, split the task into parts.

### Exercise

Three consumers with prefetch 250 read a queue. Each task takes 4 seconds. You start 10 more consumers because 600 messages are waiting, but the new ones get nothing. Explain it and give the right setting.

### Solution

The first three may hold 750 messages, so all 600 are already with them, unacked, and `Ready` shows 0. The new consumers get only new messages. With prefetch 1 or 2, the messages stay in the queue, and each free consumer takes the next. After the change, the old consumers must be restarted, so that their messages return to the queue.

### Key points

- Use manual acknowledgements and confirm after the work.
- A closed channel returns unconfirmed messages, so work can run twice.
- A small prefetch shares slow tasks fairly. A larger one keeps fast consumers busy.
- A growing number of unacked messages means a missing ack or hanging consumers.

### Questions

Question: What happens if a consumer crashes before it sends the ack?
Answer: The broker notices the closed connection and puts the message back into the queue. Another consumer receives it, marked as redelivered. The work may have been done already, so it must be safe to repeat.

Question: What is prefetch, and what happens without it?
Answer: It is the largest number of unconfirmed messages for a consumer. Without it, the broker sends all waiting messages to the consumers that are connected now. One program can fill its memory, and new consumers get nothing.

Question: Why is auto_ack dangerous?
Answer: The message counts as handled when it is sent. If the program crashes or is slow, everything in its memory is lost, and nothing slows down the broker. It fits only data that you can lose, such as live measurements.

Question: You send the ack before the work, to avoid duplicates. What did you get in return?
Answer: Possible loss. If the program crashes after the ack, the task is gone. This is called at most once. For most business tasks, at least once with a repeatable handler is the better choice.

## Making sure that no message is lost
"We use a queue, so nothing can be lost." This is not true by itself. A message passes several stations, and at each one it can disappear. This lesson goes through them and closes the holes one by one.

### Where messages disappear

| Station | What happens | Protection |
|---|---|---|
| producer to broker | the connection breaks after sending | publisher confirms |
| exchange | no binding fits | `mandatory` or an alternate exchange |
| queue | the broker restarts | durable queue and persistent messages |
| node | a disk or a machine is lost | quorum queue on several nodes |
| consumer | crash during the work | manual acknowledgement |
| queue limit or time limit | old messages are removed | dead letter exchange |

All of them must be closed. A durable queue does not help if the producer never knew that its message did not arrive.

### Durable and persistent

These two words are often mixed up. **Durable** is a property of the queue or exchange: it exists again after a restart. **Persistent** is a property of a message: it is written to disk. A persistent message in a queue that is not durable is lost, and a transient message in a durable classic queue is lost as well. In a quorum queue, all messages are always stored on disk.

### Publisher confirms

`basic_publish` returns before the broker has done anything. With **confirms**, the broker answers each message when it has taken responsibility. For a quorum queue, this means that a majority of the nodes has stored it.

```python
import pika

channel.confirm_delivery()
try:
    channel.basic_publish(
        exchange="orders",
        routing_key="order.paid.eu",
        body=body,
        properties=pika.BasicProperties(
            delivery_mode=pika.DeliveryMode.Persistent,
            message_id="order-42-paid",
        ),
        mandatory=True,
    )
except pika.exceptions.UnroutableError:
    print("no queue is bound for this key")
except pika.exceptions.NackError:
    print("the broker refused the message")
```

With the blocking client of `pika`, each call now waits for the answer. This is safe and slow, because every message costs one trip. Faster ways are to send a batch and wait for all answers, or to collect the answers in the background. Each message has a number, and you keep it in a list until its answer arrives:

```python
class Outbox:
    def __init__(self):
        self.next_tag = 1
        self.open = {}

    def publish(self, body):
        self.open[self.next_tag] = body
        self.next_tag += 1

    def confirmed(self, tag, multiple=False):
        done = [t for t in self.open if t == tag or (multiple and t < tag)]
        for t in done:
            del self.open[t]


box = Outbox()
for body in ["a", "b", "c", "d", "e"]:
    box.publish(body)
box.confirmed(3, multiple=True)
box.confirmed(5)
print("send again after a broken connection:", list(box.open.values()))
```

Output:
```text
send again after a broken connection: ['d']
```

The broker may answer several messages at once with `multiple`. What is still open after a broken connection must be sent again. It may have arrived, though, and only the answer was lost. So confirms protect against loss and **create duplicates**.

### An unroutable message is confirmed too

If no binding fits, the broker confirms the message, because it has done its duty: there is no queue. Without `mandatory`, you therefore see a success for a dropped message. This surprises many people.

### Limits that delete messages

A queue can have a maximum length or a time to live. When it is full, the default behavior is to remove the **oldest** messages (`drop-head`). With `x-overflow: reject-publish`, the broker refuses the new ones instead, and the producer learns it from a negative confirm. For tasks that matter, this is the better choice.

### The gap between database and broker

Even with all of this, one hole is left:

```python
save_order(order)          # step 1: database
publish("order.placed")    # step 2: broker
```

If the program crashes between the two steps, the order exists, but nobody is told. If you turn them around, an event may exist for an order that was never saved. A transaction of the database does not include the broker. The next lesson shows the usual solution.

### The price

Every protection costs time. Writing to a majority of disks takes milliseconds, not microseconds. For a payment, this is nothing. For a mouse position that is sent fifty times a second, it is waste. Decide for each type of message: what does it cost if one is lost? Write the answer down, and choose the settings accordingly.

### Exercise

A producer uses a durable queue, persistent messages and no confirms. During a restart of the broker, 40 orders are missing. The log of the producer shows no errors for 38 of them. Explain the 38, and say what to change.

### Solution

The client had written these messages to the operating system, and `basic_publish` returned without an error. The connection broke before the broker received or stored them. Switch on confirms, treat a message as sent only after the positive answer, and send open ones again after connecting anew. Give each message an identifier, because some of them may arrive twice.

### Key points

- Durable is for queues, persistent is for messages, and you need both.
- Only a publisher confirm tells the producer that the broker has the message.
- A message without a fitting queue is confirmed, unless `mandatory` reports it.
- Sending again after a missing confirm creates duplicates.

### Questions

Question: What must be true so that a message survives a restart of the broker?
Answer: The queue must be durable, and the message must be persistent and already stored. With publisher confirms, the producer knows when it is stored. A quorum queue stores all messages on several nodes.

Question: What does a publisher confirm tell you, and what does it not tell you?
Answer: It says that the broker has taken responsibility for the message. It does not say that a consumer has handled it, and without mandatory it does not even say that a queue received it.

Question: Why can publisher confirms lead to duplicates?
Answer: If the connection breaks after the broker stored the message but before its answer arrived, the producer must send it again. The broker cannot know that it is the same one. Consumers recognize it by the message id.

Question: The queue has a limit of 10,000 messages. What happens to number 10,001?
Answer: By default, the oldest message is removed or goes to the dead letter exchange. With overflow set to reject-publish, the new message is refused, and a producer with confirms receives a negative answer.

## Handling duplicates and the outbox pattern
The last two lessons ended with the same sentence: a message can arrive twice. A customer who gets two emails is annoyed. A customer who pays twice calls a lawyer. This lesson shows how to make repeated messages harmless, and how a database and a broker stay in agreement.

### Why exactly once is not a setting

The broker sends a message, and the consumer works and answers. If the answer is lost, the broker has two choices: send again (at least once) or do not (at most once). No setting can remove this choice. But you can reach the same **effect** as exactly once: deliver at least once, and let the second delivery change nothing. Such a handler is called **idempotent**.

### Ways to be idempotent

**1. The operation is naturally safe.** "Set the status to paid" can run ten times with the same result. "Add 10 to the balance" cannot. Write commands as a target state where you can.

**2. A unique key in the database.** Insert the result with the message identifier in a column that must be unique. The second insert fails, and the work is skipped.

**3. A table of handled messages.** In **one transaction**, save the identifier and the result:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE handled (message_id TEXT PRIMARY KEY);
CREATE TABLE account (id INTEGER PRIMARY KEY, balance INTEGER);
INSERT INTO account VALUES (1, 100);
""")


def handle(message_id, amount):
    try:
        with db:
            db.execute("INSERT INTO handled VALUES (?)", (message_id,))
            db.execute(
                "UPDATE account SET balance = balance + ? WHERE id = 1",
                (amount,),
            )
        return "done"
    except sqlite3.IntegrityError:
        return "already handled"


print(handle("pay-7", 50))
print(handle("pay-7", 50))
print(handle("pay-8", -30))
print("balance", db.execute("SELECT balance FROM account").fetchone()[0])
```

Output:
```text
done
already handled
done
balance 120
```

`with db` starts a transaction and rolls it back after an error. Both changes happen together or not at all. If the program crashes between them, the message comes again, and the first attempt has left no trace. After either result, the consumer sends the ack, because "already handled" is a success.

A frequent mistake is to look first and write later: `if not exists: do work; insert`. Two consumers can look at the same moment, and both find nothing. Let the unique key decide.

**4. The other system helps.** Many payment services accept an idempotency key. Send the message identifier with the request, and the service ignores the second one. For an email there is no such help. Here you accept a rare duplicate, or you keep a note "email sent" and accept that it can be wrong after a crash.

> The identifier must come from the **producer** and belong to the event, such as `order-42-paid`. If the producer makes a new random number for each attempt, repeated messages look different, and the check finds nothing.

Delete old entries from the table of handled messages after some days, longer than the longest possible delay, including the time in a dead letter queue.

### The outbox

Now the producer side: an order must be saved **and** an event sent. The database and the broker have no common transaction. The **transactional outbox** solves it with one more table:

1. In one transaction, save the order and a row in the table `outbox`.
2. A separate process, the **relay**, reads new rows and publishes them with confirms.
3. After the confirm, it marks the row as sent.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, total INTEGER);
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY,
  message_id TEXT UNIQUE,
  routing_key TEXT,
  body TEXT,
  sent INTEGER DEFAULT 0
);

BEGIN;
INSERT INTO orders VALUES (42, 9900);
INSERT INTO outbox (message_id, routing_key, body)
VALUES ('order-42-placed', 'order.placed', '{"id": 42}');
COMMIT;

SELECT message_id, routing_key FROM outbox WHERE sent = 0 ORDER BY id;
UPDATE outbox SET sent = 1 WHERE message_id = 'order-42-placed';
SELECT count(*) AS open_rows FROM outbox WHERE sent = 0;
```

Output:
```text
message_id | routing_key
order-42-placed | order.placed
open_rows
0
```

If the application crashes before `COMMIT`, there is neither an order nor an event. If the relay crashes after publishing and before marking, it publishes again. So the outbox also gives "at least once", and the consumers must be idempotent. Both halves belong together.

The relay can ask the table every second, or it can follow the change log of the database (change data capture). With several relays, each must lock its rows, in PostgreSQL with `FOR UPDATE SKIP LOCKED`.

### The inbox

If you store the incoming message itself in a table first, confirm it, and work from the table afterwards, you have an **inbox**. This helps when the work takes long or needs several steps. The broker is free early, and your database shows what is still open.

### Which cases need all this

| Message | Loss is bad | Duplicate is bad | Solution |
|---|---|---|---|
| payment | yes | yes | outbox and idempotent handler |
| welcome email | a little | a little | confirms, note "sent" |
| update of a search index | yes | no | confirms, "set" operation |
| live position | no | no | nothing |

### Exercise

A handler for `order.placed` reduces the stock: `UPDATE stock SET amount = amount - 2 WHERE item = 'cup'`. After a crash, the stock is too low. Give two different repairs.

### Solution

First: save the message identifier in a table with a unique key in the same transaction as the update. The second delivery fails at the insert, and nothing is changed. Second: do not store a number that is changed, but one row for each reservation, with the order number and the item as a unique key. The available stock is then the starting amount minus the sum of the reservations. The second way also shows which order took which items.

### Key points

- Deliver at least once and make the handler idempotent. This has the effect of exactly once.
- Save the message identifier and the result in one transaction, and let a unique key decide.
- The outbox saves the event in the same transaction as the data, and a relay publishes it.
- The identifier belongs to the event, not to the attempt.

### Questions

Question: Can RabbitMQ deliver a message exactly once?
Answer: No. After a lost acknowledgement, the broker can only send again or give up. In practice, you use at least once and an idempotent consumer, so the effect happens only once.

Question: What is an idempotent consumer? Give an example.
Answer: A consumer for which a repeated message changes nothing. For example, it stores the message id with a unique key in the same transaction as the payment. The second attempt fails at the insert and is confirmed without any change.

Question: Which problem does the transactional outbox solve?
Answer: The database and the broker cannot share a transaction, so a crash can leave an order without an event or an event without an order. The outbox stores the event in the same database transaction. A relay publishes it later and repeats until it is confirmed.

Question: Why is it wrong to check first whether a message was handled and to insert its id afterwards?
Answer: Two consumers can check at the same time, and both see nothing. Also, a crash between the work and the insert loses the information. Insert under a unique key in the same transaction, so that the database decides.

## Failed messages: retries, time limits and dead letters
A partner system is down for ten minutes. A message contains a broken date. Both fail in your handler, but they need different treatment. The first will work later. The second will never work. A good consumer knows the difference.

### The endless loop

The simplest reaction to an error is to put the message back. It returns to the queue at once, is delivered at once, fails at once, thousands of times a minute. Such a message is called a **poison message**. It uses the consumer and fills the logs.

Quorum queues have a protection: the **delivery limit**, 20 by default in version 4. After this number of failed deliveries, the message is removed or goes to the dead letter exchange. There is one important detail. Since version 4.3, only failures count: `basic_reject` with requeue and a crash of the consumer. A `basic_nack` with requeue means "I give it back" and does not count. So use `basic_reject` for a failure.

### The dead letter exchange

A **dead letter exchange** (DLX) is a normal exchange that a queue uses for messages it must give up. This happens in four cases:

| Reason in the header | Cause |
|---|---|
| `rejected` | reject or nack with `requeue=False` |
| `expired` | the time to live is over |
| `maxlen` | the queue is full |
| `delivery_limit` | too many failed deliveries |

You normally set it with a **policy**, because arguments in the code cannot be changed later without deleting the queue:

```bash
rabbitmqctl set_policy -p shop dead "^shop\.emails$" \
  '{"dead-letter-exchange": "shop.dead", "delivery-limit": 5}' \
  --apply-to quorum_queues
```

A queue `shop.emails.dead` is bound to the exchange `shop.dead`. The message keeps its routing key unless you set `dead-letter-routing-key`. RabbitMQ adds a header `x-death` with the queue, the reason, the count and the time.

> If you name a dead letter exchange that does not exist, or no queue is bound to it, the messages are dropped without any warning. Test this path with a message that you break on purpose.

### Waiting before the next attempt

For temporary errors you want to wait: 10 seconds, then a minute, then five. There are three ways.

**Delayed retry of quorum queues** exists since version 4.3. The queue keeps the returned message for a time that grows with each failure:

```python
arguments = {
    "x-queue-type": "quorum",
    "x-delivery-limit": 6,
    "x-dead-letter-exchange": "shop.dead",
    "x-delayed-retry-type": "failed",
    "x-delayed-retry-min": 10_000,
    "x-delayed-retry-max": 300_000,
}
```

The delay is the minimum multiplied by the number of failures, up to the maximum. Here that is 10, 20, 30 seconds and so on.

**Waiting queues** work in all versions. You create a queue without a consumer, with a time to live and with the main exchange as its dead letter exchange. A failed message goes there, waits until it expires, and falls back into the main queue. For several waiting times, you create several queues:

```python
delays = {1: "wait.10s", 2: "wait.60s", 3: "wait.300s"}


def next_step(error_kind, attempts):
    if error_kind == "permanent":
        return "dead"
    return delays.get(attempts + 1, "dead")


for kind, attempts in [("temporary", 0), ("temporary", 2),
                       ("temporary", 3), ("permanent", 0)]:
    print(f"{kind:10} after {attempts} retries -> {next_step(kind, attempts)}")
```

Output:
```text
temporary  after 0 retries -> wait.10s
temporary  after 2 retries -> wait.300s
temporary  after 3 retries -> dead
permanent  after 0 retries -> dead
```

The consumer publishes the message to the waiting queue with a counter in a header, waits for the confirm, and then confirms the original.

**Sleeping in the handler** is the wrong way. It blocks the consumer, and one failing partner stops all other work.

### Time to live

`x-message-ttl` on a queue sets a time in milliseconds for all its messages. The property `expiration` sets it for a single message, as text. In a classic queue, a message with its own time is removed only when it reaches the **front**. If a message with one hour stands before one with ten seconds, the second waits for an hour. This is why you use one waiting queue for each delay and not one queue with mixed times.

### Which errors are permanent

- **Permanent:** broken JSON, missing fields, unknown customer, status 400 from a partner. Reject at once.
- **Temporary:** timeout, connection refused, status 429 or 503, a lock in the database. Try again later.
- **Unknown:** treat as temporary with few attempts.

If a partner is completely down, thousands of messages would each go through all attempts. Then it is better to stop consuming for some time. The messages wait safely in the main queue.

### Living with the dead letter queue

It is not a grave but a to-do list. Alert if it is not empty. Show the reason and the error text, which your consumer can add as a header. After the fault is repaired, move the messages back, for example with the shovel function in the management page, in small portions. Quorum queues move dead letters "at most once" by default. For important data, set `dead-letter-strategy` to `at-least-once` together with `overflow: reject-publish`.

### Exercise

An importer rejects a message with `requeue=True` whenever the partner answers with status 400. At night, one message is delivered 40,000 times. Say what is wrong in the code and what in the setup, and correct both.

### Solution

In the code: status 400 means that the request itself is wrong. It will never succeed, so the consumer must reject without requeue. In the setup: 40,000 deliveries show that no limit was active, for example in a classic queue, which has no delivery limit. Use a quorum queue with a delivery limit of about 5, a dead letter exchange with a bound queue, and an alert on that queue.

### Key points

- Separate permanent from temporary errors. Reject the first at once, and delay the second.
- A dead letter exchange needs an existing exchange and a bound queue.
- Quorum queues have a delivery limit. Use `basic_reject` for failures, so that they count.
- Never sleep in a handler, and never requeue without a limit.

### Questions

Question: What is a poison message, and how do you protect yourself?
Answer: A message that always fails, for example because of broken data. With requeue, it returns at once and keeps the consumer busy. A delivery limit and a dead letter exchange remove it from the main queue after a few attempts.

Question: When does a message go to the dead letter exchange?
Answer: When it is rejected or nacked without requeue, when its time to live is over, when the queue exceeds its length limit, or when it reaches the delivery limit of a quorum queue.

Question: How do you retry a message after five minutes without blocking the consumer?
Answer: Publish it to a waiting queue without consumers that has a time to live of five minutes and the main exchange as its dead letter exchange, then confirm the original. In newer versions, a quorum queue can delay returned messages itself.

Question: Messages with an expiration of ten seconds stay in the queue for an hour. How is this possible?
Answer: In a classic queue, a message with its own expiration is removed only at the front of the queue. If a message with a longer time stands before it, it must wait. Use separate queues, each with one time.

## Classic queues, quorum queues and streams
RabbitMQ has three types of queues. They look alike in the code, but they promise different things. The type is fixed when the queue is created, so choose before you go live.

### Classic queues

A **classic queue** lives on **one** node. It is fast and simple. If this node is down, the queue is not available, and if its disk is lost, so are the messages. Older versions could copy classic queues to other nodes, called mirroring. This was removed in version 4.

Use it for data that you can lose, for temporary queues of one client, and on a developer machine.

### Quorum queues

A **quorum queue** keeps copies on several nodes, normally three. One of them is the **leader**, and the others follow. They use the Raft method: a message counts as stored when a **majority** has written it to disk.

| Copies | Majority | Nodes that may fail |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 5 | 3 | 2 |

If the leader fails, the others elect a new one in seconds, and consumers go on. If the majority is missing, the queue stops accepting messages. It prefers to stop over losing data or giving two different answers.

```python
channel.queue_declare(
    queue="payments",
    durable=True,
    arguments={
        "x-queue-type": "quorum",
        "x-quorum-initial-group-size": 3,
    },
)
```

What you should know about them:

- They are always durable, and all messages are stored on disk.
- They have a delivery limit against poison messages, and dead letters with "at least once".
- They cannot be exclusive or temporary.
- They need more disk writes and network traffic. Fast disks matter.
- They are made for queues that stay short. Many millions of waiting messages are possible, but this is not what they are for.

### Streams

A **stream** is a log. Messages are added at the end and are **not** removed when somebody reads them. Each reader has its own position, called the **offset**. Old data is removed by age or size.

```python
channel.queue_declare(
    queue="events",
    durable=True,
    arguments={
        "x-queue-type": "stream",
        "x-max-age": "7D",
        "x-max-length-bytes": 20_000_000_000,
    },
)
channel.basic_qos(prefetch_count=100)
channel.basic_consume(
    queue="events",
    on_message_callback=handle,
    arguments={"x-stream-offset": "first"},
)
```

`x-stream-offset` says where to begin: `first`, `last`, `next` for only new ones, a number, or a time. The consumer must set a prefetch and must send acks, but these only control the flow and do not delete anything.

The difference in a few lines:

```python
from collections import deque

queue = deque(["a", "b", "c"])
stream = ["a", "b", "c"]
offsets = {"billing": 0, "report": 0}


def read_stream(reader, count):
    start = offsets[reader]
    offsets[reader] = min(start + count, len(stream))
    return stream[start:offsets[reader]]


print("queue: ", queue.popleft(), queue.popleft(), "left:", list(queue))
print("stream:", read_stream("billing", 2), read_stream("report", 3))
print("again: ", stream[0:2], "still there:", len(stream))
```

Output:
```text
queue:  a b left: ['c']
stream: ['a', 'b'] ['a', 'b', 'c']
again:  ['a', 'b'] still there: 3
```

There is also a separate, faster protocol for streams on port 5552, with its own client libraries. A **super stream** divides one logical stream into several partitions for higher rates.

### Comparison

| Question | Classic | Quorum | Stream |
|---|---|---|---|
| copies on other nodes | no | yes | yes |
| removed after the ack | yes | yes | no |
| read again later | no | no | yes |
| many readers of the same data | one queue each | one queue each | one stream for all |
| delivery limit | no | yes | no |
| may be temporary | yes | no | no |
| best for | data that can be lost, short-lived clients | tasks and orders | history, large fan-out, very high rates |

### Durable, exclusive, auto-delete

These options apply to classic queues:

- **exclusive**: only the connection that created it can use it, and it disappears with this connection. Good for answers to one client.
- **auto-delete**: disappears when its last consumer leaves. If the consumer only reconnects, the queue and its messages are gone, so be careful.
- **not durable**: disappears at a restart. In version 4.3, a queue that is neither durable nor exclusive is refused.

To remove unused queues, there is also `x-expires`: the queue is deleted if nobody uses it for this time.

### Changing the type

You cannot turn a classic queue into a quorum queue. The way is: create the new queue under a new name, bind it to the same exchange, let the consumers read both, remove the binding of the old one, and delete it when it is empty. Or create a new vhost whose default type is `quorum`, and move applications one by one.

### Exercise

Choose a type for each: (a) payment tasks, (b) temporary answers for a web session, (c) all events of 30 days that five teams evaluate at different times, (d) sensor values, where only the newest matters. Give one setting for each.

### Solution

- (a) Quorum with three copies and a dead letter exchange.
- (b) Classic with `exclusive`, so it disappears with the connection.
- (c) Stream with `x-max-age` of `30D`.
- (d) Classic with `x-max-length` of 1, so an old value is dropped when a new one arrives.

### Key points

- Classic queues live on one node. Quorum queues have copies and need a majority.
- A stream keeps its messages after reading, and each reader has an offset.
- The type cannot be changed later. Moving needs a second queue.
- Mirrored classic queues no longer exist in version 4.

### Questions

Question: What is a quorum queue, and what happens when nodes fail?
Answer: A queue with copies on several nodes that uses Raft. A message counts as stored when a majority has it. With three copies, one node may fail, and the queue goes on. With two failed, it stops accepting messages until a majority is back.

Question: When would you still use a classic queue?
Answer: For data that can be lost and for temporary queues, such as exclusive queues for answers. It is faster and needs less disk and network, but it exists on only one node.

Question: How does a stream differ from a queue?
Answer: Reading does not remove messages. Each consumer has an offset and can read old data again. Old messages leave by age or size. A stream fits histories and many readers, while a queue fits tasks that are done once.

Question: You upgrade from an old version with mirrored classic queues to version 4. What must you plan?
Answer: Mirroring no longer exists, so these queues would have only one copy. Move them to quorum queues before the upgrade: new queues, same bindings, consumers on both until the old ones are empty.

## Patterns: work queues, events, requests, order and priority
You know the parts. In daily work, they come together in a few arrangements that you meet again and again. This lesson shows the common ones with their traps.

### Work queue

One queue, many equal consumers. Each task goes to one of them. Prefetch is small, acks are manual, and the number of consumers follows the length of the queue. This is the pattern for emails, images, imports and all background jobs.

### Publish and subscribe

One exchange, one queue for each interested application. Behind each queue there is again a work queue with several consumers. Name the queue after the consumer: `billing.order-events`, not `order-queue`.

The producer describes a fact in the past: `order.paid`. It does not give an order such as `send.invoice`. With a fact, new consumers can join. With a command, producer and consumer are tied together. Both exist, but do not mix them in one exchange.

### Request and reply

Sometimes you want an answer, but through the broker. The client creates a queue for answers, writes its name into `reply_to`, and gives the request a `correlation_id`. The server sends the result to this queue with the same identifier. The client waits for the right one:

```python
import uuid

waiting = {}
answer_queue = []


def call(number):
    correlation_id = str(uuid.UUID(int=number))
    waiting[correlation_id] = None
    return correlation_id


def server(correlation_id, number):
    answer_queue.append((correlation_id, number * number))


first, second = call(3), call(5)
server(second, 5)
server(first, 3)
server(str(uuid.UUID(int=99)), 99)

for correlation_id, result in answer_queue:
    if correlation_id in waiting:
        waiting[correlation_id] = result
print("3 ->", waiting[first])
print("5 ->", waiting[second])
```

Output:
```text
3 -> 9
5 -> 25
```

The answers come in another order, and one belongs to nobody, for example to a request that was given up. The identifier solves both. For the answers, RabbitMQ has a special fast way called **direct reply-to**: the client consumes from `amq.rabbitmq.reply-to` and needs no queue of its own.

Always set a time limit for waiting, and give the request a time to live, so that the server does not work for a client that has left. Ask yourself whether a normal HTTP call would be simpler. Usually it is.

### Keeping the order

Messages of one order must be handled in sequence: placed, paid, sent. With several consumers, this is not guaranteed. Three solutions:

1. **Single active consumer.** With `x-single-active-consumer: true`, only one consumer gets messages, and another takes over if it fails. The order stays, but the speed is that of one consumer.
2. **Divide by a key.** A consistent hash exchange, a plugin that comes with RabbitMQ, sends all messages with the same routing key, for example the order number, to the same queue. Each queue has one active consumer. The order is kept for each key, and the whole is still parallel.
3. **Make order unimportant.** Give each event a version number. The consumer ignores an event that is older than what it has already stored.

```python
import zlib

queues = {0: [], 1: [], 2: []}
events = [("A", "placed"), ("B", "placed"), ("A", "paid"),
          ("C", "placed"), ("B", "canceled"), ("A", "sent")]
for order, event in events:
    queues[zlib.crc32(order.encode()) % 3].append(f"{order}:{event}")

for number, content in queues.items():
    print(number, content)
```

Output:
```text
0 []
1 ['B:placed', 'B:canceled']
2 ['A:placed', 'A:paid', 'C:placed', 'A:sent']
```

All events of one order are in one queue, in the right order. With only three keys, one queue stays empty here. With thousands of keys, the shares become nearly equal. If you change the number of queues, keys move to other queues, so plan enough from the beginning.

A retry also breaks the order: while the failed message waits, the next one overtakes it. If the order is strict, the queue must stop at the failed message, or the later messages of the same key must wait too.

### Priority

Classic queues take `x-max-priority` at creation, and messages a `priority`. Quorum queues support priorities without a setting in version 4. In version 4.3, higher values are always delivered first. The danger is that low ones never get their turn when there are always high ones. Often two queues with their own consumers are clearer: `orders.express` and `orders.normal`. Each has its own capacity.

Priority has an effect only on messages that are still in the queue. With a large prefetch, the consumer already holds many low ones.

### Doing something later

"Remind the user in 24 hours" is not a strength of RabbitMQ. A waiting queue with a time to live works for a few fixed delays. For free times, a table with a due date and a small scheduler is more robust. You can then also see and cancel planned tasks.

### Several steps

Placing an order needs payment, stock and shipping. If shipping fails, the payment must be returned. Such a chain with steps back is called a **saga**. In one form, each service reacts to the events of others. In the other, a coordinator sends commands and waits for results. The second is easier to follow from about four steps on. In both, every step must be idempotent.

### Exercise

A shop sends newsletters (200,000 messages) and password reset emails through one queue. After each newsletter, customers wait an hour for their reset email. Give two solutions and say which one you prefer.

### Solution

Two queues: `mail.urgent` and `mail.bulk`, each with its own consumers. The urgent one is nearly always empty, so its messages leave at once, however long the other is. Or one queue with priorities. This also works, but the consumers may still hold low messages from the prefetch, and a limit of the mail provider is shared. I prefer two queues, because capacity, limits and alerts can be set separately.

### Key points

- One queue with many consumers shares work. One queue for each application spreads events.
- Request and reply needs `reply_to`, `correlation_id` and a time limit.
- Order is safe only with one active consumer, or for each key with hashed queues.
- Separate queues are often better than priorities.

### Questions

Question: How do you implement request and reply over RabbitMQ?
Answer: The client sends the request with reply_to and a unique correlation_id and consumes from its answer queue. The server sends the result to that queue with the same id. The client compares ids, ignores unknown ones, and stops waiting after a time limit.

Question: How can you keep the order of messages and still work in parallel?
Answer: Divide by a key. A consistent hash exchange sends all messages of one order to the same queue, and each queue has a single active consumer. The order is kept for each key, and different keys run in parallel.

Question: What is the difference between an event and a command?
Answer: An event states a fact, such as order.paid, and the sender does not care who reacts. A command tells one receiver to do something, such as send.invoice. Events go to an exchange with many queues, commands to one queue.

Question: Urgent messages wait behind many unimportant ones. What do you do?
Answer: Use a separate queue with its own consumers for the urgent ones. Priorities in one queue are possible, but they work only for messages that are not prefetched, and low ones may starve.
