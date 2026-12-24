---
title: In depth
level: advanced
---

## Micro-partitions and pruning
Snowflake cuts tables into micro-partitions, small compressed files stored by column. For each one it keeps the lowest and highest value of every column. A query with a filter can then skip every partition whose range cannot match, which is called pruning. There are no ordinary indexes on standard tables, so pruning is what keeps queries fast. It works when rows with similar values are stored together, as dates often are when data arrives in order. Putting a function around the column can stop pruning. Check partitions scanned against partitions total in the query profile. A clustering key can reorder a very large table, but the upkeep costs compute, so use it only where many queries filter on that key.

```sql
SELECT SUM(total) FROM orders
WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01';

SELECT SYSTEM$CLUSTERING_INFORMATION('orders', '(order_date)');

ALTER TABLE orders CLUSTER BY (order_date);
```

### Key points

- Rows arrive by date, so each partition holds customers from the whole range, and its lowest and highest values rule nothing out.

### Questions

Question: A query filters on customer_id but still scans every micro-partition. Why?
Answer: Rows arrive by date, so each partition holds customers from the whole range, and its lowest and highest values rule nothing out. Pruning helps only when values of the filtered column are stored close together.

## Scale up or scale out
A slow query and a full queue are different problems. If one query is slow because it sorts or joins more data than fits in memory, it spills to local disk and then to remote storage, which is much slower. A larger warehouse has more memory and servers, so it helps, and if it finishes twice as fast the cost is about the same. If queries wait in a queue because many people run them at once, use a multi-cluster warehouse that adds clusters of the same size. A larger size does little for a small query, and extra clusters never speed up a single one. Look at the query profile for spilling and at queue time before you change anything.

```sql
SELECT query_id, warehouse_size, queued_overload_time,
       bytes_spilled_to_remote_storage
FROM snowflake.account_usage.query_history
WHERE start_time > DATEADD('day', -1, CURRENT_TIMESTAMP())
ORDER BY bytes_spilled_to_remote_storage DESC
LIMIT 20;
```

### Key points

- More clusters, because the problem is many queries at the same time and not one heavy query.

### Questions

Question: At nine every morning, simple dashboard queries wait in a queue. Would you choose a larger warehouse or more clusters, and why?
Answer: More clusters, because the problem is many queries at the same time and not one heavy query. Extra clusters run more queries side by side, while a larger size mainly helps single queries that lack memory.
