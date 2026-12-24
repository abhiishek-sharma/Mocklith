---
title: The basics
level: basic
---

## The partition key decides where data lives
Cassandra spreads data over many equal nodes. There is no main node, so the cluster keeps working when some nodes fail. The first part of the primary key is the partition key. Cassandra hashes it, and the hash picks the nodes that store the row. All rows with the same partition key stay together. A query that gives the partition key goes straight to those nodes. A query without it would have to ask the whole cluster, so without an extra index Cassandra refuses it unless you add `ALLOW FILTERING`, which is a warning sign in production code.

```sql
CREATE TABLE users (
  user_id uuid PRIMARY KEY,
  name text,
  city text
);

SELECT name FROM users WHERE user_id = 7b1c2f5e-0000-4000-8000-000000000001;
```

### Key points

- city is not part of the key, so Cassandra cannot tell which nodes hold the matching rows.

### Questions

Question: Why does Cassandra refuse a query that filters only by city on this table?
Answer: city is not part of the key, so Cassandra cannot tell which nodes hold the matching rows. It would have to scan the whole cluster, so it makes you ask for that openly.

## Clustering columns order the rows
After the partition key, a primary key can have clustering columns. They sort the rows inside a partition on disk, so reading a range in that order is quick. In `PRIMARY KEY ((sensor_id, day), at)`, the inner brackets hold the partition key and `at` is the clustering column. The whole primary key must be unique, and this is the trap: an `INSERT` with an existing key does not fail. It replaces the values, so inserts and updates are nearly the same thing. If two readings can share a timestamp, add another column to the key.

```sql
CREATE TABLE readings (
  sensor_id text,
  day date,
  at timestamp,
  value double,
  PRIMARY KEY ((sensor_id, day), at)
) WITH CLUSTERING ORDER BY (at DESC);

SELECT at, value FROM readings
WHERE sensor_id = 'tank-4' AND day = '2026-03-01'
LIMIT 10;
```

### Key points

- Only one row.

### Questions

Question: Two readings arrive with the same sensor, day and timestamp. What does the table hold afterwards?
Answer: Only one row. The primary key is the same, so the second insert silently replaces the first. Add another column, such as a unique id, to the key if both must be kept.
