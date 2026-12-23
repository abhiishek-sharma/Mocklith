---
title: Snowflake
group: data
summary: Load data, size warehouses and keep queries fast in a cloud data warehouse.
aliases: Snowflake Data Cloud, SnowSQL, Snowpipe, Snowpark
---

# Basic

## Storage and compute are separate
Snowflake is a cloud data warehouse. Tables live in shared storage, and queries run on virtual warehouses, which are groups of servers that you start when you need them. Because the two parts are separate, the loading team and the reporting team can each use their own warehouse on the same tables without slowing each other down. You pay for a warehouse while it runs, even if it is idle, so let it suspend itself after a short time and resume on the next query. Do not suspend too eagerly for a busy dashboard, because a stopped warehouse loses its local cache and the next queries are slower.

```sql
CREATE WAREHOUSE reporting
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 120
  AUTO_RESUME = TRUE
  INITIALLY_SUSPENDED = TRUE;

USE WAREHOUSE reporting;
SELECT COUNT(*) FROM sales.public.orders;
```

Question: Heavy nightly loads slow down the reports. How does Snowflake's design help you fix this?
Answer: Give loading and reporting separate warehouses. They read the same stored tables but use different servers, so one cannot take compute power from the other.

## Loading files with copy into
Large data arrives as files. You put them in a stage, which is a named place for files inside Snowflake or in your own cloud storage, and then `COPY INTO` loads them into a table. This is far faster than many single row inserts. Snowflake remembers which files it loaded into a table for 64 days, so running the same command again skips them. That makes retries safe. Many medium files load faster than one huge file, since they are read in parallel. Use `VALIDATION_MODE` to look for errors first, and choose with `ON_ERROR` whether one bad row stops the load.

```sql
CREATE FILE FORMAT csv_file TYPE = CSV SKIP_HEADER = 1;
CREATE STAGE incoming FILE_FORMAT = csv_file;

COPY INTO orders
FROM @incoming/orders/
ON_ERROR = 'ABORT_STATEMENT';
```

Question: A load job crashed and you do not know if the files were loaded. Why is it normally safe to run COPY INTO again?
Answer: Snowflake keeps a record of the files already loaded into that table, for 64 days, and skips them. Only files that were not loaded are read, unless you force a reload.

# Intermediate

## Time travel and zero copy clones
Snowflake never changes stored files in place, so it can keep old versions of a table. With Time Travel you can query a table as it was at an earlier moment, or bring back a dropped table. The period is one day by default, and higher editions allow up to 90 days. A clone is a new table that points at the same stored data, so making one is quick and takes no extra space at first. Only changes made later to either side need new storage. Clones are handy for testing on real data. Long retention on a table that changes all day costs storage, because every old version is kept.

```sql
SELECT * FROM orders AT (OFFSET => -3600);

CREATE TABLE orders_before_fix CLONE orders;

DROP TABLE orders;
UNDROP TABLE orders;
```

Question: Why can Snowflake clone a very large table in a short time and with almost no extra storage?
Answer: The clone only copies the list of stored files, not the files. Both tables share the same data until one of them changes, and only the changed parts need new storage.

## Querying JSON in variant columns
A `VARIANT` column holds JSON and similar data. You reach into it with a colon and dots, and cast the result with `::`, as in `body:user.id::NUMBER`. Snowflake stores common paths in columnar form, so queries on them can be quick. `LATERAL FLATTEN` turns an array into rows, one per element. Two traps: names inside the JSON are case sensitive, and a wrong path gives `NULL` and not an error, so a typo looks like missing data. Cast before you compare or join, because an uncast value is still a variant. Move fields that everyone uses into normal columns.

```sql
SELECT
  body:order_id::NUMBER AS order_id,
  item.value:sku::STRING AS sku,
  item.value:qty::NUMBER AS qty
FROM raw_orders,
  LATERAL FLATTEN(INPUT => body:items) AS item;
```

Question: A new column built from a JSON path is NULL in every row. What should you check first?
Answer: Check the path and the case of its names. Names in the JSON are case sensitive, and a path that does not exist returns NULL without an error.

# Advanced

## Micro-partitions and pruning
Snowflake cuts tables into micro-partitions, small compressed files stored by column. For each one it keeps the lowest and highest value of every column. A query with a filter can then skip every partition whose range cannot match, which is called pruning. There are no ordinary indexes on standard tables, so pruning is what keeps queries fast. It works when rows with similar values are stored together, as dates often are when data arrives in order. Putting a function around the column can stop pruning. Check partitions scanned against partitions total in the query profile. A clustering key can reorder a very large table, but the upkeep costs compute, so use it only where many queries filter on that key.

```sql
SELECT SUM(total) FROM orders
WHERE order_date >= '2026-03-01' AND order_date < '2026-04-01';

SELECT SYSTEM$CLUSTERING_INFORMATION('orders', '(order_date)');

ALTER TABLE orders CLUSTER BY (order_date);
```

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

Question: At nine every morning, simple dashboard queries wait in a queue. Would you choose a larger warehouse or more clusters, and why?
Answer: More clusters, because the problem is many queries at the same time and not one heavy query. Extra clusters run more queries side by side, while a larger size mainly helps single queries that lack memory.
