---
title: BigQuery
group: data
summary: Query very large tables while keeping the bytes scanned and the cost low.
aliases: Google BigQuery, GCP BigQuery
---

# Basic

## Columns, bytes and cost
BigQuery is a data warehouse without servers for you to manage. You write SQL, and it finds the machines. It stores each column separately, so a query reads only the columns it names. With on-demand billing you pay for the bytes read, which makes `SELECT *` on a wide table expensive. The common trap is `LIMIT 10`: on an ordinary table it limits the rows you see, not the bytes that are read. Name your columns, use the free table preview to look at rows, and do a dry run to see how many bytes a query would read before you run it.

```bash
bq query --use_legacy_sql=false --dry_run \
  'SELECT customer_id, total FROM shop.orders WHERE status = "paid"'
```

Question: Why does adding LIMIT 10 usually not make a query on a large table cheaper?
Answer: BigQuery still reads the full columns that the query names and only then returns ten rows. To pay less, select fewer columns or filter on a partition.

## Partitioned tables
A partitioned table is divided by the value of one column, most often a date. When a query filters on that column, BigQuery skips the other partitions and does not charge for them. Write the filter plainly, such as a range of dates. If the limit comes from a subquery, BigQuery may not know which partitions to skip and can read them all. Set `require_partition_filter` so that nobody scans the whole table by mistake. Do not split into very small pieces: daily partitions suit most event tables, and monthly ones suit small tables with a long history. Partitions can also expire on their own.

```sql
CREATE TABLE shop.events (
  event_time TIMESTAMP NOT NULL,
  user_id STRING,
  name STRING
)
PARTITION BY DATE(event_time)
OPTIONS (require_partition_filter = TRUE, partition_expiration_days = 400);

SELECT COUNT(*) FROM shop.events
WHERE event_time >= '2026-03-01' AND event_time < '2026-03-08';
```

Question: How does partitioning by date make a query for one week cheaper?
Answer: The filter tells BigQuery which daily partitions can hold matching rows. It reads only those seven and skips the rest, so fewer bytes are scanned and billed.

# Intermediate

## Clustering inside partitions
Clustering sorts the data by up to four columns, so rows with similar values are stored in the same blocks. A filter on those columns lets BigQuery skip blocks. It suits columns with many values, such as a user id, where partitions would be too many and too small. It also works on text columns, which cannot be used for partitioning. Order matters: a filter on the second column alone helps much less than one that includes the first. Partitioning gives an exact cost estimate before you run a query. With clustering, the dry run shows an upper bound, and the real number is known only afterwards. BigQuery sorts new data again in the background. On small tables, clustering makes little difference.

```sql
CREATE TABLE shop.events_by_user
PARTITION BY DATE(event_time)
CLUSTER BY user_id, name AS
SELECT event_time, user_id, name
FROM shop.events
WHERE event_time >= '2026-01-01';
```

Question: Why would you cluster by user_id and not partition by it?
Answer: There are far too many users. Each partition would be tiny, and a table may have only a limited number of them. Clustering stores each user's rows close together without creating separate partitions.

## Nested and repeated fields
A BigQuery row can hold a `STRUCT`, which is a group of fields, and an `ARRAY`, which is a list. So an order can carry its lines in the same row, and reading both needs no join between two large tables. `UNNEST` turns the array into rows. The trap is double counting: after `UNNEST`, the order's own fields repeat once per line, so adding up `total` counts each order several times. Use a subquery on the array when you need one result per order. A plain comma join with `UNNEST` also drops orders whose array is empty, and a `LEFT JOIN` keeps them.

```sql
SELECT
  order_id,
  total,
  (SELECT SUM(line.qty) FROM UNNEST(lines) AS line) AS items
FROM shop.orders;

SELECT line.sku, SUM(line.qty) AS sold
FROM shop.orders, UNNEST(lines) AS line
GROUP BY line.sku;
```

Question: You unnest the order lines and sum the order total, and revenue is three times too high. Why?
Answer: Unnesting repeats the order's fields once for every line, so each total is added once per line. Sum the line amounts, or compute the order total before you unnest.

# Advanced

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

Question: Why do you remove duplicates from the source before running MERGE?
Answer: If two source rows match the same target row, BigQuery cannot know which one to apply and the statement fails. Keeping the newest row per key also makes the result the same on every run.
