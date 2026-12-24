---
title: First steps with RabbitMQ
level: basic
---

## Why programs talk through a queue
A user places an order. The shop must save it, charge the card, send an email, inform the warehouse and update the statistics. If the web request does all of this, the user waits for the slowest part. If the mail server is down, the order fails, although nothing is wrong with it.

A **queue** separates the two sides. The shop saves the order and puts a **message** into a queue: "order 42 was placed". Then it answers the user. Other programs take the message and do their part when they are ready.

### The roles

- The **producer** creates messages.
- The **broker** receives, stores and delivers them. RabbitMQ is a broker.
- The **consumer** takes messages and does the work.

A message is a block of bytes, often JSON, with some properties. RabbitMQ does not look into the content.

### What you gain

| Problem | Effect of the queue |
|---|---|
| slow work in a request | the user gets an answer at once |
| a peak of orders | messages wait, and the consumers work at their own speed |
| a consumer is down | nothing is lost, it continues later |
| too much work for one program | start more consumers on the same queue |
| new interested programs | they get their own queue, and the producer does not change |

A small calculation shows the second row. In the first three seconds, more messages arrive than the consumers can handle:

```python
arrivals = [50, 80, 40, 10, 5, 0, 0]
capacity = 30
waiting = 0
for second, new in enumerate(arrivals, start=1):
    waiting = max(0, waiting + new - capacity)
    print(f"second {second}: {new:2} new, {waiting:2} waiting")
```

Output:
```text
second 1: 50 new, 20 waiting
second 2: 80 new, 70 waiting
second 3: 40 new, 80 waiting
second 4: 10 new, 60 waiting
second 5:  5 new, 35 waiting
second 6:  0 new,  5 waiting
second 7:  0 new,  0 waiting
```

The queue takes up the peak and is empty again soon after. But look at what this needs: over a longer time, the consumers must be faster than the producers. If they are always slower, the queue only grows. A queue moves work in time. It does not make work disappear.

### What it costs

- **Another server** that you must run and watch.
- **No immediate result.** The producer knows only that the message was accepted, and not that the email was sent.
- **Repeated messages.** After a failure, a message can be delivered twice. Consumers must be able to handle that.
- **Harder search for errors,** because one task is spread over several programs.

If the caller needs the result to go on, such as "is this password right?", a direct call is better. Use a queue for work that may happen a moment later.

### Queue or log

RabbitMQ is a **message broker** with smart routing. A message is normally removed when a consumer has handled it. Systems such as Kafka are **event logs**. They keep all events for days, and each reader has its own position. For tasks such as sending emails, resizing images or calling a partner, a broker is the natural choice. For long histories, many independent readers and very high rates, a log fits better. RabbitMQ also has a log type, called streams, which a later lesson explains.

### Start a broker

```bash
docker run -d --name rabbit --hostname rabbit \
  -p 127.0.0.1:5672:5672 -p 127.0.0.1:15672:15672 \
  rabbitmq:4-management
docker exec rabbit rabbitmq-diagnostics check_running
docker exec rabbit rabbitmqctl list_queues
```

Port 5672 is for programs. Port 15672 has a web page for people: open `http://localhost:15672` and log in with `guest` and `guest`. This user works only from the same machine, or in the image for practice, so create other users for real servers.

`--hostname` matters. RabbitMQ stores its data under the name of the machine. Without a fixed name, a new container would not find the old data.

The page shows connections, channels, exchanges and queues. In the tab `Queues`, you can create a queue, publish a message and read it, all without a program. Try this first. You will see the same objects in the next lesson from code.

> The protocol between programs and RabbitMQ is called **AMQP**. Version 0-9-1 is used by most client libraries and by this course. RabbitMQ 4 also speaks AMQP 1.0 without a plugin, and MQTT and STOMP with plugins.

### Exercise

Decide for each case: a queue or a direct call? (a) Check the stock before an order is accepted. (b) Create a PDF invoice. (c) Tell three other teams that a customer moved. (d) Log a user in. Give a reason in one sentence each.

### Solution

- (a) Direct call: the answer decides whether the order is accepted.
- (b) Queue: it takes time, and the user does not wait for it.
- (c) Queue, one for each team: the sender must not depend on whether all three systems are running.
- (d) Direct call: the user waits for the result.

### Key points

- A queue separates producer and consumer in time, so peaks and failures do less harm.
- On average, consumers must be faster than producers.
- Messages can arrive twice, and the producer does not learn the result of the work.
- Use a direct call when the caller needs the answer now.

### Questions

Question: Which problems does a message broker solve between two services?
Answer: The sender does not wait for slow work, and it does not fail when the receiver is down. Peaks wait in the queue. You can add consumers for more speed, and new receivers can join without a change in the sender.

Question: When is a queue the wrong choice?
Answer: When the caller needs the result to continue, for example for a login or a stock check. Then a queue adds delay and complexity. Also when the consumers are always too slow, because the queue then only hides the problem until it is full.

Question: What is the main difference between RabbitMQ and Kafka?
Answer: RabbitMQ routes messages to queues and removes them after they were handled, which fits tasks. Kafka keeps an ordered log for a set time, and many readers have their own position, which fits event histories and very high rates. RabbitMQ streams offer something similar to a log.

Question: The queue grows by 1,000 messages every hour, day and night. Is this a problem?
Answer: Yes. A queue may grow during a peak and must shrink afterwards. If it grows all the time, the consumers are too slow on average. Add consumers or make the work faster. Otherwise the waiting time grows without a limit and memory or disk fills up.

## Your first producer and consumer
You now write both sides. The examples use Python with the library `pika`, because the code is short. The steps are the same in every language: connect, open a channel, declare, publish or consume.

### The producer

```bash
python -m pip install pika
```

```python
import json
import pika

params = pika.ConnectionParameters(host="localhost")
connection = pika.BlockingConnection(params)
channel = connection.channel()

channel.queue_declare(
    queue="emails",
    durable=True,
    arguments={"x-queue-type": "quorum"},
)

message = {"to": "anna@example.com", "template": "welcome"}
channel.basic_publish(
    exchange="",
    routing_key="emails",
    body=json.dumps(message).encode(),
)
print("sent")
connection.close()
```

- `BlockingConnection` opens a TCP connection and logs in.
- A **channel** is a light connection inside of the real one. Nearly all commands go through a channel.
- `queue_declare` creates the queue if it does not exist. If it exists with the **same** settings, nothing happens. So both sides can declare it, and the order in which they start does not matter.
- `durable=True` means that the queue survives a restart of the broker.
- `x-queue-type` selects a quorum queue, the type for data that you must not lose. A later lesson compares the types.
- `basic_publish` sends the message. With an empty exchange name, the routing key is simply the name of the queue.

Run it three times. `docker exec rabbit rabbitmqctl list_queues` shows `emails 3`. No consumer exists yet, and the messages wait.

### The consumer

```python
import json
import pika


def handle(channel, method, properties, body):
    message = json.loads(body)
    print("send", message["template"], "to", message["to"])
    channel.basic_ack(delivery_tag=method.delivery_tag)


params = pika.ConnectionParameters(host="localhost")
connection = pika.BlockingConnection(params)
channel = connection.channel()
channel.queue_declare(
    queue="emails", durable=True, arguments={"x-queue-type": "quorum"}
)
channel.basic_qos(prefetch_count=10)
channel.basic_consume(queue="emails", on_message_callback=handle)
channel.start_consuming()
```

- `basic_consume` tells the broker: send messages of this queue to me. The broker **pushes** them. The consumer does not ask again and again.
- `handle` is called for each message. `method` holds data about the delivery, `properties` the properties of the message, and `body` the bytes.
- `basic_ack` tells the broker that the work is done. Only then is the message removed. If the program ends before that, the message goes back into the queue.
- `basic_qos` limits how many messages one consumer holds at the same time.
- `start_consuming` waits for messages until you stop it with Ctrl+C.

### See the behavior

1. Start two consumers and send ten messages. Each message goes to **one** of them, more or less in turn. This is how you spread work.
2. Put `time.sleep(20)` before the `ack`, send a message, and stop the consumer in the middle. The other consumer receives the same message.
3. Look at the queue in the web page. **Ready** counts waiting messages. **Unacked** counts those that were delivered but not yet confirmed.

### Fetching one message

`basic_get` fetches a single message or nothing. It looks simpler, but it needs a full trip to the server for each message, and asking an empty queue again and again wastes work. Use it for tests and tools, not for normal consumers.

### Common first errors

| Message | Cause |
|---|---|
| `AMQPConnectionError`, connection refused | broker not running, wrong host or port |
| `ACCESS_REFUSED` | wrong user or password, or `guest` from another machine |
| `NOT_FOUND - no queue 'emails'` | the consumer started before the queue existed |
| `PRECONDITION_FAILED - inequivalent arg 'durable'` | the queue exists with other settings |

The last one happens often. The settings of a queue cannot be changed by a new declaration. The broker closes the channel to show that the two programs have a different idea of the queue. Delete the queue if it is empty and you may, or use a new name.

> A program that only publishes with `basic_publish` and exits does not know whether the message was stored. The lesson about losing messages repairs this with confirms.

### Exercise

Change the consumer so that a message with broken JSON does not end the program. Print `bad message` and tell the broker not to deliver it again. Which command do you need?

### Solution

```python
def handle(channel, method, properties, body):
    try:
        message = json.loads(body)
    except ValueError:
        print("bad message")
        channel.basic_reject(delivery_tag=method.delivery_tag, requeue=False)
        return
    print("send", message["template"], "to", message["to"])
    channel.basic_ack(delivery_tag=method.delivery_tag)
```

`basic_reject` with `requeue=False` removes the message from the queue. Without a dead letter exchange, it is gone. Without this handling, the program would crash, the message would return, and the next consumer would crash as well.

### Key points

- Connect, open a channel, declare the queue, then publish or consume.
- Declaring is safe to repeat, but only with equal settings.
- The broker pushes messages, and each message goes to one consumer of the queue.
- A message is removed only after its `ack`.

### Questions

Question: Why do both the producer and the consumer declare the queue?
Answer: So that it does not matter which one starts first. The declaration creates the queue only if it is missing. If it exists with the same settings, nothing changes.

Question: You get PRECONDITION_FAILED when you declare a queue. What does it mean?
Answer: The queue already exists with other settings, for example not durable or with another type. A declaration cannot change them. Use the same settings in all programs, or create a new queue and move the messages.

Question: What is the difference between Ready and Unacked in the management page?
Answer: Ready messages wait in the queue. Unacked messages were delivered to a consumer that has not confirmed them yet. Many unacked messages point to slow or hanging consumers or to a prefetch that is too large.

Question: Two consumers read from the same queue. Does each of them get all messages?
Answer: No. Each message goes to only one of them, so they share the work. If both programs need every message, each needs its own queue that is bound to the same exchange.

## Exchanges, bindings and routing keys
In the last lesson, the producer named the queue directly. This is fine for simple tasks. But when an order is paid, three departments want to know. Should the producer publish three times and change its code for the fourth? RabbitMQ has a better idea: the producer sends to an **exchange**, and the exchange decides.

### The three terms

- The **exchange** receives messages from producers and copies them into queues. It stores nothing.
- A **binding** connects a queue with an exchange, usually with a pattern.
- The **routing key** is a short text that the producer gives to each message, for example `order.paid.eu`.

```python
channel.exchange_declare("orders", exchange_type="topic", durable=True)
channel.queue_declare("billing", durable=True,
                      arguments={"x-queue-type": "quorum"})
channel.queue_bind("billing", "orders", routing_key="order.paid.*")

channel.basic_publish(
    exchange="orders", routing_key="order.paid.eu", body=b'{"id": 42}'
)
```

The producer knows only the exchange and the key. The team of the new department creates its own queue and its own binding. The producer needs no change.

### Four types of exchanges

| Type | A queue gets the message if | Typical use |
|---|---|---|
| `direct` | the binding key equals the routing key | selected tasks, log levels |
| `topic` | the pattern fits the routing key | events with several attributes |
| `fanout` | always | tell everybody |
| `headers` | the headers fit, the key is ignored | rules with several values |

If a message fits several queues, each of them gets its **own copy**. If one queue has two fitting bindings to the exchange, it still gets the message only once.

### Patterns of a topic exchange

The routing key consists of words separated by dots. In a binding, `*` stands for exactly **one** word and `#` for **zero or more** words. The following function has the same rule:

```python
def matches(pattern, key):
    def fits(p, k):
        if not p:
            return not k
        if p[0] == "#":
            return fits(p[1:], k) or (bool(k) and fits(p, k[1:]))
        return bool(k) and p[0] in ("*", k[0]) and fits(p[1:], k[1:])

    return fits(pattern.split("."), key.split("."))


bindings = {
    "billing": "order.paid.*",
    "europe": "order.*.eu",
    "audit": "#",
    "orders-only": "order.#",
}
for key in ["order.paid.eu", "order.sent.us", "user.new", "order"]:
    queues = [q for q, pattern in bindings.items() if matches(pattern, key)]
    print(f"{key:15}{', '.join(queues)}")
```

Output:
```text
order.paid.eu  billing, europe, audit, orders-only
order.sent.us  audit, orders-only
user.new       audit
order          audit, orders-only
```

Plan the words from general to special and always in the same order, such as `object.event.region`. A key can have up to 255 bytes. Do not put changing values such as an order number into it, because nobody can bind to that in a useful way.

### The default exchange

Every queue is automatically bound to an exchange without a name, with the name of the queue as the key. This is why `exchange=""` with `routing_key="emails"` works. You cannot bind to it yourself. RabbitMQ also creates exchanges such as `amq.direct` and `amq.topic`. Use your own names instead.

### A message that fits nowhere

If no binding fits, the message is **dropped**, and the producer gets no error. This happens after a typing error in the key or when the consumer team has not created its queue yet. There are two protections:

- The flag `mandatory=True` sends the message back to the producer.
- An **alternate exchange** receives everything that fits nowhere. You set it with the argument `alternate-exchange` or by a policy, and bind a queue to it that you watch.

### Exchange to exchange

A binding can also connect two exchanges. A company can have one central exchange for all events, and each team its own exchange behind it. The team then manages its queues without touching the central one.

### One queue for each interest

This is the most important rule for the design. The queue belongs to the **consumer**, not to the producer. Billing and shipping need the same events, so there are two queues with two bindings. If both read from one queue, each would see only half of the orders.

```text
                      +--> queue billing  --> billing (3 copies of the program)
producer --> orders --+
                      +--> queue shipping --> shipping (1 copy)
```

### Exercise

A system for alarms uses keys of the form `site.device.level`, for example `berlin.pump.critical`. Give a binding for each: (a) all critical alarms, (b) everything from Berlin, (c) warnings of all pumps, (d) everything. Would `*.critical` work for (a)?

### Solution

(a) `*.*.critical` or `#.critical`, (b) `berlin.#`, (c) `*.pump.warning`, (d) `#`. The pattern `*.critical` fits only keys with exactly two words, so it matches none of these alarms. This is the typical mistake with `*`, and nobody gets an error message.

### Key points

- Producers send to an exchange, and bindings decide which queues get a copy.
- In a topic pattern, `*` is one word and `#` is zero or more words.
- A message without a fitting binding is dropped silently by default.
- Each interested program gets its own queue.

### Questions

Question: Why does a producer send to an exchange and not to a queue?
Answer: So that it does not need to know the receivers. New consumers create a queue and a binding, and the producer stays unchanged. The exchange can also copy one message to several queues.

Question: Explain the difference between direct, topic and fanout exchanges.
Answer: Direct compares the routing key exactly. Topic compares it with patterns of words, where * is one word and # any number. Fanout ignores the key and copies to all bound queues.

Question: Two services need every order event, but each receives only about half of them. What is wrong?
Answer: Both read from the same queue, so they share the messages. Create one queue for each service and bind both to the exchange.

Question: A producer publishes without errors, but nothing arrives in any queue. What do you check?
Answer: The bindings of the exchange and the exact routing key. If no binding fits, the message is dropped. With mandatory or an alternate exchange, such messages become visible.

## Connections, channels, virtual hosts and properties
The first programs work. Before you build larger ones, you should know what stands behind the words connection and channel, how several applications share one broker, and what a message carries besides its body.

### Connections and channels

A **connection** is a TCP connection with a login, often with TLS. Opening it needs several trips over the network, and it uses memory on the broker. A **channel** is a numbered conversation inside of it. It is cheap, and one connection can hold many.

- Open **one connection** for each process and keep it open.
- Use **one channel for each thread** or for each independent task. A channel is not made for use by several threads at once.
- Use different connections for publishing and for consuming. If the broker slows down publishers, the consumers of the other connection go on.

A web application that opens a new connection for each request is a classic mistake. The broker is then busy with logins, and the ports of the machine run out.

Many errors close the **channel**, not the connection, for example a declaration with wrong settings. After this, the channel cannot be used any more, and you open a new one.

### Heartbeats

If a cable is pulled, a TCP connection can look healthy for many minutes. So both sides send **heartbeats**, small signs of life. The usual timeout is 60 seconds. If nothing arrives for this time, the connection is closed, and the unconfirmed messages go back to the queue.

This has a consequence for simple clients such as `BlockingConnection`. If your handler works for five minutes in the same thread, no heartbeat is sent, and the broker closes the connection. The work is done, but the `ack` fails with `Stream connection lost`, and the message is delivered again. Do long work in a second thread and hand the `ack` back to the thread of the connection:

```python
import functools
import threading


def handle(channel, method, properties, body):
    def work():
        slow_task(body)
        done = functools.partial(channel.basic_ack, method.delivery_tag)
        channel.connection.add_callback_threadsafe(done)

    threading.Thread(target=work).start()
```

### Virtual hosts

A **virtual host**, or vhost, is a separate area in a broker, with its own exchanges, queues and rights. The first one is called `/`. Use one for each application or environment. Two applications can then both have a queue `emails` without touching each other.

```bash
rabbitmqctl add_vhost shop
rabbitmqctl add_user shop_app
rabbitmqctl set_permissions -p shop shop_app "^shop\." "^shop\." "^shop\."
```

A connection belongs to one vhost. As an address, it looks like this: `amqp://user:password@rabbit:5672/shop`. The name `/` must be written as `%2F` there. A missing vhost or a slash too many is a common reason for a failed first connection.

A vhost separates names and rights, but not power. All of them share the memory, disk and CPU of the broker.

### Properties of a message

| Property | Use |
|---|---|
| `content_type` | `application/json`, so that the consumer knows how to read |
| `delivery_mode` | 2 means persistent, 1 means transient |
| `message_id` | a unique number, to recognize a repeated message |
| `correlation_id` | connects an answer or a chain of steps |
| `reply_to` | the queue for an answer |
| `expiration` | time to live in milliseconds, as text |
| `type` | the kind of the event, such as `order.paid` |
| `timestamp` | time of creation |
| `priority` | higher values first, if the queue supports it |
| `headers` | your own names and values |

```python
import json
import uuid
import pika

properties = pika.BasicProperties(
    content_type="application/json",
    delivery_mode=pika.DeliveryMode.Persistent,
    message_id=str(uuid.uuid4()),
    type="order.paid",
    headers={"trace_id": "example-trace", "schema": 2},
)
channel.basic_publish("orders", "order.paid.eu",
                      json.dumps({"id": 42}).encode(), properties)
```

RabbitMQ does not check whether these values are true. They are an agreement between producers and consumers. Write down which ones are required in your company. `message_id`, `type` and a version number are a good minimum.

### What belongs in the body

- **Small.** Up to some tens of kilobytes is fine. Put a large file into an object store and send its address. In version 4, the largest allowed message has 16 MiB by default.
- **Complete enough.** With only `{"id": 42}`, each consumer must ask the shop for details, and it may see a newer state than at the time of the event. With all data, messages are larger and may contain private data that not every reader should see. Include the fields that nearly every consumer needs.
- **Able to grow.** Add new fields, and do not rename or remove old ones. Consumers must ignore fields that they do not know.

### Exercise

A service has 8 worker threads. Each opens a connection, publishes one message and closes it, 200 times a second in total. The broker shows high CPU use and few messages. Describe a better structure.

### Solution

One connection for the process, opened at the start, and one channel for each thread that stays open. If the library is not made for threads, as `pika` is not, the threads put their messages into a queue inside of the program, and one thread owns the connection and publishes. The number of logins falls from 200 a second to one. Both structures need code that opens the connection again after a failure.

### Key points

- One long-lived connection for each process, and one channel for each thread.
- A blocked handler sends no heartbeats, so long work needs another thread.
- A vhost separates names and rights, not resources.
- Every message should have an identifier, a type and a version.

### Questions

Question: What is the difference between a connection and a channel?
Answer: A connection is a TCP connection with a login, which is expensive to open. Channels are light conversations inside of it. You keep one connection per process and use a channel for each thread.

Question: A handler needs ten minutes. At the end, the ack fails and the message comes again. Why?
Answer: The client could not send heartbeats while the handler blocked its thread, so the broker closed the connection and returned the message. Do the work in another thread and confirm from the connection thread. Also check the consumer timeout for quorum queues, which is 30 minutes by default.

Question: What is a virtual host for?
Answer: It separates applications or environments in one broker. Each has its own queues, exchanges, users and permissions. It does not separate memory or disk, so a busy vhost can still disturb others.

Question: How large may a message be?
Answer: The default limit in version 4 is 16 MiB, but good messages have a few kilobytes. For files, store the data elsewhere and send a reference. Large messages use memory and make replication slow.
