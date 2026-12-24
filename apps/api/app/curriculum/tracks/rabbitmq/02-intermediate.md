---
title: Going further
level: intermediate
---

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

### Key points

- Check the prefetch count.

### Questions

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

### Key points

- A message with broken data fails every time, so it returns at once and uses the consumer in an endless loop.

### Questions

Question: Why is it a bad idea to always requeue a message when its handler fails?
Answer: A message with broken data fails every time, so it returns at once and uses the consumer in an endless loop. Limit the attempts, wait between them and then move it to a dead letter queue.
