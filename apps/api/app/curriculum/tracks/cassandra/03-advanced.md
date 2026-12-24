---
title: In depth
level: advanced
---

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

### Key points

- A write only appends to a log and updates memory.

### Questions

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

### Key points

- A replica was down and never got the tombstone.

### Questions

Question: How can a deleted row come back in Cassandra?
Answer: A replica was down and never got the tombstone. After the grace period the other nodes removed their tombstones, so when the old replica is repaired its live copy looks valid and spreads. Regular repair within the grace period prevents this.
