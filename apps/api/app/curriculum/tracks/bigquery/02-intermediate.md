---
title: Going further
level: intermediate
---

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

### Key points

- There are far too many users.

### Questions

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

### Key points

- Unnesting repeats the order's fields once for every line, so each total is added once per line.

### Questions

Question: You unnest the order lines and sum the order total, and revenue is three times too high. Why?
Answer: Unnesting repeats the order's fields once for every line, so each total is added once per line. Sum the line amounts, or compute the order total before you unnest.
