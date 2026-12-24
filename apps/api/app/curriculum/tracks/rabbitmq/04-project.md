---
title: Project, reliable order processing
level: advanced
---

## Project: from an order to an email without loss
You build a small system that contains nearly everything from this course: an order is saved with an outbox, a relay publishes it with confirms, a consumer sends an email, failures wait and repeat, and hopeless messages go to a dead letter queue. All code uses Python with SQLite and `pika`.

### Step 1: the topology

```text
shop --(transaction)--> table outbox
relay --> exchange shop.events (topic)
              |
              +-- order.placed --> queue mailer.orders --> mailer
                                      |  after 5 failures
                                      v
                 exchange shop.dead --> queue mailer.orders.dead
```

One file `topology.py` declares everything. Both programs call it, so the order of the start does not matter.

```python
def declare(channel):
    channel.exchange_declare("shop.events", "topic", durable=True)
    channel.exchange_declare("shop.dead", "direct", durable=True)

    quorum = {"x-queue-type": "quorum"}
    channel.queue_declare("mailer.orders.dead", durable=True,
                          arguments=quorum)
    channel.queue_bind("mailer.orders.dead", "shop.dead", "mailer.orders")

    channel.queue_declare(
        "mailer.orders",
        durable=True,
        arguments={
            **quorum,
            "x-delivery-limit": 5,
            "x-dead-letter-exchange": "shop.dead",
            "x-dead-letter-routing-key": "mailer.orders",
        },
    )
    channel.queue_bind("mailer.orders", "shop.events", "order.placed")
```

The dead letter routing key is fixed to the name of the queue. So several queues can share the exchange `shop.dead`, and each has its own dead letter queue. For a real system, the limit and the dead letter settings would stand in a policy.

### Step 2: save the order and the event together

This part needs no broker, and it is the heart of the reliability. `place_order` writes two rows in one transaction, so either both exist or none. `relay_once` reads the open rows in the order of their creation, hands each to `publish`, and marks it only when `publish` has returned without an error:

```python
import json
import sqlite3


def connect(path=":memory:"):
    db = sqlite3.connect(path)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL, total INTEGER);
    CREATE TABLE IF NOT EXISTS outbox (
      id INTEGER PRIMARY KEY, message_id TEXT UNIQUE,
      routing_key TEXT, body TEXT, sent INTEGER DEFAULT 0);
    """)
    return db


def place_order(db, order_id, email, total):
    body = {"schema": 1, "id": order_id, "email": email, "total": total}
    with db:
        db.execute("INSERT INTO orders VALUES (?, ?, ?)",
                   (order_id, email, total))
        db.execute(
            "INSERT INTO outbox (message_id, routing_key, body)"
            " VALUES (?, 'order.placed', ?)",
            (f"order-{order_id}-placed", json.dumps(body)),
        )


def relay_once(db, publish):
    rows = db.execute("SELECT id, message_id, routing_key, body"
                      " FROM outbox WHERE sent = 0 ORDER BY id").fetchall()
    for row_id, message_id, key, body in rows:
        publish(message_id, key, body)
        with db:
            db.execute("UPDATE outbox SET sent = 1 WHERE id = ?", (row_id,))
    return len(rows)


if __name__ == "__main__":
    db = connect()
    place_order(db, 42, "anna@example.com", 9900)
    place_order(db, 43, "ben@example.com", 500)

    def broken(message_id, key, body):
        raise ConnectionError("broker is away")

    try:
        relay_once(db, broken)
    except ConnectionError as error:
        print("relay failed:", error)
    print("sent:", relay_once(db, lambda m, k, b: print(" ", m, k)))
    print("sent:", relay_once(db, print))
```

Output:
```text
relay failed: broker is away
  order-42-placed order.placed
  order-43-placed order.placed
sent: 2
sent: 0
```

The function `publish` comes from outside. So you can test the logic without a broker. After the failure, nothing is lost, and the next run sends both.

### Step 3: the relay with a real broker

```python
import time
import pika
from shop import connect, relay_once
from topology import declare


def main():
    db = connect("shop.db")
    while True:
        try:
            connection = pika.BlockingConnection(
                pika.ConnectionParameters("localhost",
                                          blocked_connection_timeout=30))
            channel = connection.channel()
            declare(channel)
            channel.confirm_delivery()

            def publish(message_id, key, body):
                channel.basic_publish(
                    "shop.events", key, body.encode(),
                    pika.BasicProperties(
                        message_id=message_id, type=key,
                        content_type="application/json",
                        delivery_mode=pika.DeliveryMode.Persistent),
                    mandatory=True)

            while True:
                relay_once(db, publish)
                connection.sleep(1)
        except pika.exceptions.AMQPError as error:
            print("broker problem, trying again:", repr(error))
            time.sleep(3)


main()
```

With confirms, `basic_publish` returns only when the broker has the message, and an unroutable one raises an error. `connection.sleep` waits and still answers heartbeats, which `time.sleep` would not do.

### Step 4: the consumer

Its decision logic is again separate from the broker:

```python
import json


class Permanent(Exception):
    pass


def process(body, message_id, handled, send):
    if message_id in handled:
        return "ack"
    try:
        order = json.loads(body)
        if order.get("schema") != 1 or "@" not in order.get("email", ""):
            raise Permanent("unknown schema or bad address")
        send(order["email"], f"Thank you for order {order['id']}")
    except (ValueError, Permanent):
        return "dead"
    except OSError:
        return "retry"
    handled.add(message_id)
    return "ack"


def works(to, text):
    print("  mail to", to)


def down(to, text):
    raise ConnectionError("mail server is away")


handled = set()
good = '{"schema": 1, "id": 42, "email": "anna@example.com"}'
print(process(good, "order-42-placed", handled, down))
print(process(good, "order-42-placed", handled, works))
print(process(good, "order-42-placed", handled, works))
print(process("not json", "x", handled, works))
```

Output:
```text
retry
  mail to anna@example.com
ack
ack
dead
```

The third call shows the protection against duplicates: no second email. In the real program, `handled` is a table and not a set in memory. In the callback, the three results become commands:

| Result | Command |
|---|---|
| `ack` | `basic_ack` |
| `dead` | `basic_reject(requeue=False)` |
| `retry` | `basic_reject(requeue=True)`, with a delay |

For the delay, add `x-delayed-retry-type: failed` and `x-delayed-retry-min: 10000` to the queue in version 4.3 or later. In older versions, use a waiting queue, as in the lesson about failed messages.

### Step 5: break it on purpose

1. Stop the broker, place three orders, start the broker. All three emails arrive.
2. Kill the consumer in the middle of a task. The message is delivered again.
3. Let the mail function always fail. After the limit, the message is in `mailer.orders.dead`, with the header `x-death`.
4. Rename the binding key to `order.place`. The relay reports an unroutable message, and the row stays open. Without `mandatory`, it would be marked as sent and lost.
5. Kill the relay between publishing and marking. The message comes twice, and the consumer ignores the second one.

### Step 6: what is missing for production

Users with narrow rights, TLS, three nodes, metrics and alerts, a process that deletes old rows from the outbox and from the table of handled messages, several relays with row locks, and a tool that brings dead letters back after a repair.

### Exercise

The email is sent, but the program crashes before `handled` is saved. What happens? Can you avoid it completely? Discuss what is better: to save before or after sending.

### Solution

The message is delivered again, and the customer gets two emails. It cannot be avoided completely, because the mail server and your database have no common transaction. If you save before sending, a crash in between means that no email is ever sent. For a confirmation, two emails are better than none, so save after sending. If the mail provider accepts an idempotency key, send the message identifier, and the provider removes the duplicate.

### Key points

- Save the data and the event in one transaction, and let a relay publish.
- Keep the decision logic separate from the broker, so that you can test it alone.
- Use `mandatory` with confirms, so that a wrong binding is noticed.
- Test each failure on purpose, one after the other.

### Questions

Question: Describe a reliable way from a database change to a sent email.
Answer: The change and an outbox row are saved in one transaction. A relay publishes the row with confirms and marks it as sent. The consumer checks the message id, sends the email, stores the id and then acknowledges. Temporary errors are retried with a delay, permanent ones go to a dead letter queue.

Question: How do you test consumers without a running broker?
Answer: Separate the logic from the transport. The handler is a function that takes the body and returns a decision such as ack, retry or dead. Unit tests call it directly with good, broken and repeated messages. A few integration tests then run against a real broker in a container.

Question: The outbox table grows to millions of rows. What do you do?
Answer: Delete sent rows after some days in small portions, keep an index only on open rows, and check that the relay keeps up. If open rows collect, the relay or the broker has a problem, so the number of open rows and the age of the oldest are good metrics.
