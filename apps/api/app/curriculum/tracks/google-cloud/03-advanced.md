---
title: In depth
level: advanced
---

## Paying for less data in BigQuery
BigQuery stores each column separately, and with on-demand pricing you pay for the bytes a query reads. So `SELECT *` is expensive on a wide table, and adding `LIMIT 10` does not make it cheaper in general, because the columns are still read. Partitioning splits a table, usually by day. A filter on the partition column skips whole parts. Clustering sorts data inside each partition by chosen columns, so a filter on them reads fewer blocks. Wrapping the partition column in some functions can stop the skipping, so compare the column directly with constant values. Set `require_partition_filter`, and use a dry run to see the bytes before you run a large query.

```sql
CREATE TABLE shop.events (
  event_time TIMESTAMP NOT NULL,
  customer_id STRING,
  event_name STRING
)
PARTITION BY DATE(event_time)
CLUSTER BY customer_id
OPTIONS (require_partition_filter = TRUE);

SELECT event_name, COUNT(*) AS total
FROM shop.events
WHERE event_time >= TIMESTAMP '2026-03-01'
  AND event_time < TIMESTAMP '2026-03-02'
  AND customer_id = 'c-1042'
GROUP BY event_name;
```

### Key points

- LIMIT cuts the result after the data was read, and the price depends on the bytes read.

### Questions

Question: A colleague adds LIMIT 100 to an on-demand query over a large table to save money, and the cost stays the same. Why, and what would help?
Answer: LIMIT cuts the result after the data was read, and the price depends on the bytes read. Select only the columns you need, filter on the partition column, and cluster by the columns you often filter on.

## Tuning Cloud Run under load
One Cloud Run instance can handle many requests at once, up to its concurrency setting. A high value means fewer instances and fewer cold starts, but heavy CPU work then competes inside one instance. A low value isolates requests and starts more instances. Set the maximum number of instances with your database in mind: instances times connections per instance must stay under its connection limit. With request-based billing, an instance gets almost no CPU between requests, so work started in the background after the response may stall. Finish it first, send it to a queue, or choose instance-based billing. Minimum instances reduce cold starts, and you pay for them while they are idle.

```bash
gcloud run services update orders-api \
  --region europe-west1 \
  --concurrency 40 \
  --min-instances 1 \
  --max-instances 20
```

### Key points

- With request-based billing the instance loses its CPU when no request is active, so the thread stalls and may be lost when the instance stops.

### Questions

Question: A Cloud Run service sends an email in a background thread after it returns the response, and some emails arrive very late or never. Why?
Answer: With request-based billing the instance loses its CPU when no request is active, so the thread stalls and may be lost when the instance stops. Send the email before responding, hand it to a queue, or use instance-based billing.

## Delivery guarantees in Pub/Sub
Pub/Sub sits between services that send events and services that handle them. Each subscription gets its own copy of every message, so two services can process the same event separately. A subscriber must acknowledge a message before its deadline, or the message is sent again. By default delivery is at least once and in no fixed order, so handlers must be safe to repeat. Ordering keys keep the order for messages with the same key, but one stuck message then holds back the others with that key. Exactly-once delivery exists for pull subscriptions, yet a sender that publishes twice still creates two messages. Add a dead-letter topic, so a message that always fails does not return forever.

```bash
gcloud pubsub topics create orders
gcloud pubsub topics create orders-failed
gcloud pubsub subscriptions create orders-billing \
  --topic=orders \
  --ack-deadline=60 \
  --enable-message-ordering \
  --dead-letter-topic=orders-failed \
  --max-delivery-attempts=10
```

### Key points

- If the handler does not acknowledge in time, the same message is delivered again, because the default is at-least-once delivery.

### Questions

Question: Billing charges some customers twice for one order event. How can Pub/Sub cause this, and what is the fix?
Answer: If the handler does not acknowledge in time, the same message is delivered again, because the default is at-least-once delivery. Make the handler idempotent, for example by recording each order id and skipping an order that is already billed.
