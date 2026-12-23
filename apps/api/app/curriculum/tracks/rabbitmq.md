---
title: RabbitMQ
group: devops
summary: Pass work between services with exchanges, queues, acknowledgements and safe retries.
aliases: AMQP, AMQP 0-9-1, message broker
---

# Basic

## Queues let work wait
RabbitMQ is a message broker. One program, the producer, sends a message, and another, the consumer, handles it later. The queue between them holds messages until someone is ready. This helps in three ways. The producer does not wait for slow work, such as sending an email. A sudden peak waits in the queue and does not break the consumer. And you can add consumers to finish faster, because RabbitMQ gives each message in a queue to one of them. The trap is to see a queue as endless storage: if consumers are always slower than producers, the queue only grows, and waiting longer does not fix it.

```python
import pika

connection = pika.BlockingConnection(pika.ConnectionParameters("localhost"))
channel = connection.channel()
channel.queue_declare(queue="emails", durable=True)
channel.basic_publish(exchange="", routing_key="emails", body=b"welcome:42")
connection.close()
```

Question: A web request must send an email. What do you gain by putting that work on a queue?
Answer: The user gets an answer without waiting for the mail server, and the work can be tried again if that server is down. A peak of requests waits in the queue instead of overloading the mail sender.

## Exchanges decide where messages go
Producers do not write to queues directly. They send a message to an exchange with a routing key, and bindings connect the exchange to queues. A direct exchange matches the key exactly. A topic exchange matches patterns, where `*` stands for one word and `#` for zero or more words. A fanout exchange ignores the key and copies the message to every bound queue. So the producer does not need to know who listens, and a new service can bind its own queue without any change to the producer. The trap is a message that matches no binding: by default it is dropped without an error.

```python
channel.exchange_declare(exchange="orders", exchange_type="topic", durable=True)
channel.queue_declare(queue="billing", durable=True)
channel.queue_bind(queue="billing", exchange="orders", routing_key="order.paid.*")

channel.basic_publish(
    exchange="orders",
    routing_key="order.paid.eu",
    body=b'{"id": 42}',
)
```

Question: Two services must each receive every paid order. How do you arrange exchanges and queues for that?
Answer: Give each service its own queue and bind both queues to the same exchange with a matching key. If they shared one queue, each order would go to only one of them.

# Intermediate

## Acknowledgements and prefetch
A consumer should confirm a message only after the work is done. If the connection closes before that, RabbitMQ delivers the message again, so nothing is lost, but the work can run twice. Make handlers safe to repeat. With automatic acknowledgement the message counts as done as soon as it is sent out, and a crash loses it. Prefetch limits how many unconfirmed messages one consumer may hold. Without a limit, the first consumer can take the whole queue into memory while the others are idle. Use a small number for slow tasks, so that they are shared fairly, and a larger one for very fast tasks, to avoid waiting for the network.

```python
def handle(ch, method, properties, body):
    send_email(body)
    ch.basic_ack(delivery_tag=method.delivery_tag)


channel.basic_qos(prefetch_count=10)
channel.basic_consume(queue="emails", on_message_callback=handle)
channel.start_consuming()
```

Question: You add three more consumers, but one still does almost all of the work. What setting do you check, and why?
Answer: Check the prefetch count. If it is unlimited or very high, the first consumer already holds most messages, so the new ones have little to take. A low limit shares the work fairly.

## Failed messages and dead letters
Some messages can never succeed, for example because the data is broken. If you reject one and put it back in the queue, it returns at once and can keep a consumer busy forever. A dead letter exchange solves this. When a message is rejected without requeue, expires, or passes a limit, RabbitMQ can send it to that exchange and on to a separate queue, where a person can look at it. For a temporary error, wait before the next try: put the message in a waiting queue with a time limit, and let it return to the main queue when the time is over. Count the attempts and stop after a few. Watch the dead letter queue, or it becomes a place where problems are forgotten.

```python
channel.exchange_declare(exchange="failed", exchange_type="fanout", durable=True)
channel.queue_declare(queue="emails.failed", durable=True)
channel.queue_bind(queue="emails.failed", exchange="failed")

channel.queue_declare(
    queue="emails",
    durable=True,
    arguments={"x-dead-letter-exchange": "failed"},
)
# in the handler, for a message that can never work:
# ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)
```

Question: Why is it a bad idea to always requeue a message when its handler fails?
Answer: A message with broken data fails every time, so it returns at once and uses the consumer in an endless loop. Limit the attempts, wait between them and then move it to a dead letter queue.

# Advanced

## What it takes not to lose a message
Three things must be true for a message to survive. The queue must be durable, so it exists after a restart. The message must be persistent, so it is written to disk. And the producer must know that the broker took it. Publishing alone tells you nothing, because the connection can break on the way. Publisher confirms solve this: the broker answers when it has taken responsibility for the message, and the producer sends it again if no answer comes. This can create duplicates, so consumers should recognize a message id. Set the `mandatory` flag too, so that a message that fits no queue comes back to you. If your database write and your message must agree, write the message to a table in the same transaction and send it from there.

```python
channel.confirm_delivery()
channel.basic_publish(
    exchange="orders",
    routing_key="order.paid.eu",
    body=b'{"id": 42}',
    properties=pika.BasicProperties(
        delivery_mode=pika.DeliveryMode.Persistent,
        message_id="order-42-paid",
    ),
    mandatory=True,
)
```

Question: The queue is durable and messages are persistent. How can a message still be lost, and what prevents it?
Answer: It can be lost on the way to the broker or match no queue, and the producer would not notice. Publisher confirms with a new attempt cover the first case, and the mandatory flag shows the second.

## Quorum queues and overload
A normal classic queue lives on one node, so its messages are unavailable when that node is down. A quorum queue keeps copies on several nodes and accepts a write only when a majority has it. With three nodes it continues after losing one, and it stops accepting writes after losing two, because it prefers safety over availability. The price is more disk and network work, so use it for data that matters and not for short-lived replies. The second danger is overload. When a node runs low on memory or disk, RabbitMQ blocks connections that publish. Your web servers then hang in the middle of a request. Set a limit on queue length, use a timeout when you publish, and alert on the age and number of waiting messages.

```python
channel.queue_declare(
    queue="payments",
    durable=True,
    arguments={
        "x-queue-type": "quorum",
        "x-delivery-limit": 5,
    },
)
```

Question: A quorum queue has copies on three nodes. What happens when one node fails, and what when two fail?
Answer: With one node lost, two of three still form a majority, so the queue keeps working. With two lost there is no majority, so it stops accepting work instead of risking different versions of the data.
