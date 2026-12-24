---
title: In depth
level: advanced
---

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

### Key points

- It can be lost on the way to the broker or match no queue, and the producer would not notice.

### Questions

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

### Key points

- With one node lost, two of three still form a majority, so the queue keeps working.

### Questions

Question: A quorum queue has copies on three nodes. What happens when one node fails, and what when two fail?
Answer: With one node lost, two of three still form a majority, so the queue keeps working. With two lost there is no majority, so it stops accepting work instead of risking different versions of the data.
