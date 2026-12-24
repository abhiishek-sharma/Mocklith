---
title: In depth
level: advanced
---

## Slots, shuffle and skew
A query runs as a tree of stages. Each stage is split among slots, which are units of compute, and data moves between stages through a shuffle. When a query is slow, open the execution details. A large gap between the average and the longest worker in a stage points to skew: one join or group key has most of the rows. Many slots waiting points to too little capacity. Filter and aggregate before a join, so there is less to shuffle. A small table can be sent to every worker, which avoids a shuffle. A final `ORDER BY` without `LIMIT` on a huge result sorts on one worker and can run out of resources. `APPROX_COUNT_DISTINCT` is often good enough and much lighter than an exact count.

```sql
WITH totals AS (
  SELECT customer_id, SUM(total) AS spent
  FROM shop.orders
  WHERE order_date >= '2026-01-01' AND customer_id IS NOT NULL
  GROUP BY customer_id
)
SELECT c.country, SUM(t.spent) AS spent
FROM totals AS t
JOIN shop.customers AS c USING (customer_id)
GROUP BY c.country;
```

### Key points

- Skew: one key value holds a very large share of the rows, and they all go to one worker.

### Questions

Question: One worker in a join stage runs for ten minutes while the others finish in seconds. What does that suggest?
Answer: Skew: one key value holds a very large share of the rows, and they all go to one worker. Filter out or treat that value separately, or aggregate before the join so fewer rows are moved.

## Loads you can run twice
Pipelines fail and run again, so a load must give the same result the second time. Plain inserts add the rows twice. One way is to replace a whole partition on every run. Another is `MERGE`, which updates rows that exist and adds the ones that do not. The source must have one row per key, or `MERGE` fails when several rows match the same target, so remove duplicates first. `MERGE` also reads the target table, so add a fixed filter on its partition column to avoid scanning all of it. That filter must cover every date the source can touch. An order older than the filter would not match and would be inserted a second time. Primary keys can be declared, but BigQuery does not enforce them.

```sql
MERGE shop.orders AS t
USING (
  SELECT * FROM shop.orders_new
  WHERE order_date >= '2026-03-01'
  QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC) = 1
) AS s
ON t.order_id = s.order_id AND t.order_date >= '2026-03-01'
WHEN MATCHED THEN
  UPDATE SET status = s.status, updated_at = s.updated_at
WHEN NOT MATCHED THEN
  INSERT ROW;
```

### Key points

- If two source rows match the same target row, BigQuery cannot know which one to apply and the statement fails.

### Questions

Question: Why do you remove duplicates from the source before running MERGE?
Answer: If two source rows match the same target row, BigQuery cannot know which one to apply and the statement fails. Keeping the newest row per key also makes the result the same on every run.
