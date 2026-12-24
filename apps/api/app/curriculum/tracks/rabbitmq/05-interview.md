---
title: Interview preparation
level: advanced
---

## Quick review, tricky cases and scenarios on messaging
Questions about RabbitMQ are mostly questions about failure. What if the consumer crashes? What if the message comes twice? What if nobody reads the queue? If you can answer these three without hesitation, you are well prepared. This lesson collects the rest.

### One sentence for each term

| Term | Sentence |
|---|---|
| Exchange | receives messages and copies them into bound queues |
| Binding | the rule between an exchange and a queue |
| Routing key | text of the producer that is compared with bindings |
| Ack | the consumer says that the work is done |
| Prefetch | the largest number of unconfirmed messages for a consumer |
| Publisher confirm | the broker says that it has taken responsibility |
| Durable | the queue survives a restart |
| Persistent | the message is on disk |
| Dead letter exchange | receives what a queue gives up |
| Quorum queue | copies on several nodes, needs a majority |
| Stream | a log that is not emptied by reading |
| Vhost | separate names and rights in one broker |

### Cases that surprise people

- A message without a fitting binding is confirmed and dropped.
- A durable queue does not make its messages persistent.
- `Ready` 0 does not mean that everything is done. Look at `Unacked`.
- A second declaration with other settings closes the channel.
- Since version 4.3, a `basic_nack` with requeue does not count for the delivery limit, but `basic_reject` does.
- A cluster of classic queues protects no messages.
- Two nodes are no better than one for quorum queues.
- Only one policy is active for each queue.
- A memory alarm stops publishers that have nothing to do with the full queue.
- More consumers do not help if all of them wait for the same database.

### RabbitMQ, Kafka or a cloud queue

| Question | RabbitMQ | Kafka | Cloud queue |
|---|---|---|---|
| main idea | routing and tasks | log of events | tasks without a server |
| after reading | message is removed | event stays for a set time | removed |
| order | for each queue with one consumer | for each partition | depends on the type of queue |
| routing | rich: topic, headers | by topic and partition | simple |
| single slow message | others go on | holds up its partition | others go on |
| retry and dead letters | built in | built by you or a library | built in |
| operation | medium | higher | none |

A good answer names the need first. "We send tasks to workers, some of them slow, with retries and priorities. So I take RabbitMQ. If five teams wanted to read the same history again and again, I would take a log."

### How to draw a design

Draw the producer, the exchange, one queue for each consumer, and the dead letter queue. Then go along each arrow and say what happens if it breaks at this point. This is exactly what the interviewer wants to hear, and it needs no special knowledge.

### Exercise

Scenario: "Users upload photos. For each photo we need three sizes and a text recognition that takes 20 seconds. On Sunday evening, there is ten times the usual traffic. Design it." Take five minutes before you read on.

### Solution

"The upload goes to an object store. The web application saves a row and an outbox event `photo.uploaded` with the identifier and the address of the file, not with the file itself. The user sees the photo as 'in progress'.

A topic exchange sends the event to two queues, `resize.jobs` and `ocr.jobs`. They are separate, because one task takes a second and the other 20, and because a failure of the text recognition must not stop the resizing. Both are quorum queues with a delivery limit of 5 and a dead letter queue.

Consumers for the text recognition have prefetch 1, since the tasks are long, and they work in another thread than the connection, so that heartbeats continue. The result is written under a fixed name for each photo and size, so a repeated task overwrites the same file. That makes it idempotent.

For Sunday, I calculate: with 5 uploads a second at the peak and 20 seconds for each, I need 100 parallel workers to keep up. If a delay of 30 minutes is acceptable for the text, fewer are enough, and the queue takes up the peak. I scale the workers by the waiting time, that is length divided by the ack rate, and set an upper limit because of the database.

I alert on the waiting time, on queues without consumers and on dead letters. If the queue gets too long, the uploads still work, because they do not depend on it."

The answer is strong because it uses numbers, separates the queues for a reason, and explains the effect of a failure.

### Exercise

Scenario: "Since yesterday's release, some customers are charged twice. The payment service consumes from RabbitMQ." How do you search, and how do you repair it?

### Solution

First stop the damage: pause the consumer, so that payments wait safely in the queue, and tell the business. Then compare the duplicates in the log. If both have the same message identifier, the message was delivered twice. If the identifiers differ, the producer sent two events. For the first case, look at what changed: perhaps the handler became slower than a timeout, the connection breaks, and the message returns after the money was taken. Or the ack moved behind a call that now fails. The lasting repair does not depend on the cause. Store the message identifier with a unique key in the same transaction as the payment, and send it as an idempotency key to the payment provider. Then test it by delivering the same message twice. Finally, find all customers with two charges and pay them back.

### Key points

- Go along every arrow of your design and say what happens when it breaks.
- At least once with idempotent consumers is the standard answer to "exactly once".
- Calculate workers from the arrival rate and the time for each task.
- Name the reason for a tool before you name the tool.

### Questions

Question: Walk through the life of a message from the producer to its removal.
Answer: The producer opens a channel and publishes to an exchange with a routing key. The exchange copies the message into all queues with a fitting binding. A quorum queue stores it on a majority of nodes, and the broker confirms it. The queue pushes it to a consumer within its prefetch. After the work, the consumer sends an ack, and the message is removed.

Question: How many consumers do you need for 40 messages a second when each takes 0.5 seconds?
Answer: 40 times 0.5 is 20 tasks at the same time, so at least 20 workers. I would plan about 30, so that the queue can recover after a failure, and check that the database can take 40 to 60 tasks a second.

Question: Your consumer must call a partner that allows only ten requests a second. How do you build this?
Answer: The queue takes up the peak. The consumers together must respect the limit, for example with one consumer and a rate limiter, or a shared counter in Redis. For status 429, I delay the message. I also estimate the waiting time and alert if it becomes too long.

Question: Somebody proposes to replace RabbitMQ by a table in the database. What do you say?
Answer: For small rates this is a fair solution: one system less, and the task is saved in the same transaction as the data. With row locks that skip locked rows, several workers can share it. RabbitMQ becomes better with high rates, many consumers, routing to several services, and when polling loads the database.

Question: What are the first things you would check in a RabbitMQ setup that you take over?
Answer: Type and number of copies of the important queues, whether producers use confirms and consumers use manual acks, dead letter queues and who looks at them, limits for memory and disk, alerts, users and open ports, the version and its support, and whether the definitions are backed up.
