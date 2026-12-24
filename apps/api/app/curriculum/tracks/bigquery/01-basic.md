---
title: The basics
level: basic
---

## Columns, bytes and cost
BigQuery is a data warehouse without servers for you to manage. You write SQL, and it finds the machines. It stores each column separately, so a query reads only the columns it names. With on-demand billing you pay for the bytes read, which makes `SELECT *` on a wide table expensive. The common trap is `LIMIT 10`: on an ordinary table it limits the rows you see, not the bytes that are read. Name your columns, use the free table preview to look at rows, and do a dry run to see how many bytes a query would read before you run it.

```bash
bq query --use_legacy_sql=false --dry_run \
  'SELECT customer_id, total FROM shop.orders WHERE status = "paid"'
```

### Key points

- BigQuery still reads the full columns that the query names and only then returns ten rows.

### Questions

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

### Key points

- The filter tells BigQuery which daily partitions can hold matching rows.

### Questions

Question: How does partitioning by date make a query for one week cheaper?
Answer: The filter tells BigQuery which daily partitions can hold matching rows. It reads only those seven and skips the rest, so fewer bytes are scanned and billed.
