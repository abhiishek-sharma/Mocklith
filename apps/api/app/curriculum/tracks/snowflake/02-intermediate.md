---
title: Going further
level: intermediate
---

## Time travel and zero copy clones
Snowflake never changes stored files in place, so it can keep old versions of a table. With Time Travel you can query a table as it was at an earlier moment, or bring back a dropped table. The period is one day by default, and higher editions allow up to 90 days. A clone is a new table that points at the same stored data, so making one is quick and takes no extra space at first. Only changes made later to either side need new storage. Clones are handy for testing on real data. Long retention on a table that changes all day costs storage, because every old version is kept.

```sql
SELECT * FROM orders AT (OFFSET => -3600);

CREATE TABLE orders_before_fix CLONE orders;

DROP TABLE orders;
UNDROP TABLE orders;
```

### Key points

- The clone only copies the list of stored files, not the files.

### Questions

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

### Key points

- Check the path and the case of its names.

### Questions

Question: A new column built from a JSON path is NULL in every row. What should you check first?
Answer: Check the path and the case of its names. Names in the JSON are case sensitive, and a path that does not exist returns NULL without an error.
