---
title: Apache Cassandra
group: data
summary: Model tables by query and understand partitions, consistency and tombstones.
aliases: Cassandra, CQL, ScyllaDB
---

# Basic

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

Question: Two readings arrive with the same sensor, day and timestamp. What does the table hold afterwards?
Answer: Only one row. The primary key is the same, so the second insert silently replaces the first. Add another column, such as a unique id, to the key if both must be kept.

# Intermediate

## One table per query
Cassandra has no joins, so you design from the questions your app asks and not from the entities. If you need orders by customer and orders by status, make two tables that hold the same facts with different keys, and write to both. Writes are cheap, and duplicate data is normal here. You must then keep the copies in step: a logged batch makes sure all its writes happen in the end, but it is slower, and readers may see one copy change before the other. Keep partitions limited in size, with about 100 MB as a common guide. A partition that grows forever needs a time bucket, such as the month, in its key.

```sql
CREATE TABLE orders_by_customer (
  customer_id uuid, ordered_at timestamp, order_id uuid, total decimal,
  PRIMARY KEY (customer_id, ordered_at, order_id)
);

CREATE TABLE orders_by_status (
  status text, day date, order_id uuid, customer_id uuid,
  PRIMARY KEY ((status, day), order_id)
);
```

Question: Why does orders_by_status include the day in its partition key?
Answer: There are few statuses, so without the day all paid orders ever made would sit in one partition that keeps growing on the same nodes. The day limits the size of each partition and spreads the load.

## Tunable consistency
Each partition is stored on several nodes, set by the replication factor. For each read or write you choose how many of them must answer. `ONE` is fast and survives more failures but can return old data. `QUORUM` means more than half. If the replicas that answer a read and the replicas that confirmed the write add up to more than the replication factor, they share at least one node, so the read sees the write. With a factor of 3, quorum on both sides gives 2 + 2 > 3 and still works with one node down. With several data centers, `LOCAL_QUORUM` avoids waiting for the far one.

```python
def overlaps(replicas, write, read):
    return write + read > replicas


print("ONE and ONE:", overlaps(3, 1, 1))
print("QUORUM and QUORUM:", overlaps(3, 2, 2))
print("ALL and ONE:", overlaps(3, 3, 1))
```

Output:
```text
ONE and ONE: False
QUORUM and QUORUM: True
ALL and ONE: True
```

Question: With three replicas, why are quorum writes and quorum reads often better than writing to all and reading from one?
Answer: Both make reads see the latest confirmed write. But writing to all fails as soon as one node is down, while quorum needs only two of three and keeps working.

# Advanced

## Memtables, SSTables and compaction
A write is appended to a commit log and put in a table in memory, the memtable. When that fills up, it is written to disk as an SSTable, a sorted file that never changes. Nothing is read or updated in place, so writes are fast. Reads pay instead: one row may be spread over several SSTables, and Cassandra merges them by keeping the value with the newest timestamp. Bloom filters let it skip files that cannot hold the key. Compaction merges files in the background, removes old values and needs spare disk space. Since the newest timestamp wins, nodes with wrong clocks can make an older write win.

```sql
ALTER TABLE readings
WITH compaction = {
  'class': 'TimeWindowCompactionStrategy',
  'compaction_window_unit': 'DAYS',
  'compaction_window_size': 1
};
```

Question: Why are writes in Cassandra usually cheaper than reads?
Answer: A write only appends to a log and updates memory. A read may have to check several files on disk and merge the pieces by timestamp, though Bloom filters and compaction reduce that work.

## Tombstones and deleted data that returns
Files on disk never change, so a delete writes a marker called a tombstone. Reads must step over tombstones, and a query that meets thousands of them becomes slow or fails. This is why a queue is a bad use of Cassandra: it writes and deletes in the same place all day. A tombstone is kept for a grace period, 10 days by default, so that a node that was down can learn about the delete. If that node misses the delete and is not repaired in time, the tombstone is removed elsewhere, and the old value spreads back. So run repair on every node within the grace period, and prefer data that expires in time windows.

```sql
CREATE TABLE sessions (
  user_id uuid,
  started_at timestamp,
  token_hash text,
  PRIMARY KEY (user_id, started_at)
) WITH default_time_to_live = 86400
  AND gc_grace_seconds = 864000;
```

Question: How can a deleted row come back in Cassandra?
Answer: A replica was down and never got the tombstone. After the grace period the other nodes removed their tombstones, so when the old replica is repaired its live copy looks valid and spreads. Regular repair within the grace period prevents this.
