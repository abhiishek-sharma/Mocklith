---
title: The basics
level: basic
---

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

### Key points

- The user gets an answer without waiting for the mail server, and the work can be tried again if that server is down.

### Questions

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

### Key points

- Give each service its own queue and bind both queues to the same exchange with a matching key.

### Questions

Question: Two services must each receive every paid order. How do you arrange exchanges and queues for that?
Answer: Give each service its own queue and bind both queues to the same exchange with a matching key. If they shared one queue, each order would go to only one of them.
