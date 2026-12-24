---
title: In depth
level: advanced
---

## Repeatable read and gap locks
InnoDB's default isolation level is repeatable read. Plain `SELECT` statements read from a snapshot taken at the first read, so they repeat without locking. Locking reads, updates and deletes see the latest committed rows instead. On a range they take next-key locks, which cover the index records and the gaps between them, so nobody can insert into the range. This stops phantom rows, but it can block inserts that look unrelated. Without a useful index, the statement may lock every row it scans. Two sessions that lock in different orders can deadlock. InnoDB then rolls one back, so your code must retry.

```sql
START TRANSACTION;
SELECT id FROM bookings
WHERE room_id = 5 AND day BETWEEN '2026-03-01' AND '2026-03-07'
FOR UPDATE;
INSERT INTO bookings (room_id, day) VALUES (5, '2026-03-04');
COMMIT;
```

### Key points

- InnoDB locks the index records it scans, not only the ones that match.

### Questions

Question: Why might an UPDATE with no useful index block writes to rows it does not change?
Answer: InnoDB locks the index records it scans, not only the ones that match. With no useful index it scans the whole table, so under repeatable read it can lock every row and the gaps between them.

## Redo log, undo log and binary log
Three logs do three jobs. The redo log lets InnoDB repeat committed changes after a crash, so a commit only has to write a small log record in order, and the data pages can follow later. The undo log keeps old row values, for rollback and for snapshot reads. The binary log is written by the server and records changes for replication and for restoring to a point in time. For full durability, both `innodb_flush_log_at_trx_commit` and `sync_binlog` should be 1. Relaxing them makes commits faster, but a power failure can lose recent commits or leave replicas out of step.

```sql
SHOW VARIABLES
WHERE Variable_name IN ('innodb_flush_log_at_trx_commit', 'sync_binlog');

SHOW BINARY LOGS;
```

### Key points

- The binary log.

### Questions

Question: You have last night's full backup and an error at noon deleted a table. Which log helps you recover the morning's work?
Answer: The binary log. Restore the backup, then replay the binary log up to just before the delete. The redo log only serves crash recovery and does not keep that history.

## Replication lag and stale reads
In the usual setup, one source takes the writes and replicas copy its binary log. The copying is asynchronous, so a replica is always a little behind and sometimes far behind, for example after one huge update. If a user saves a form and the next page reads from a replica, the change can seem lost. Send reads that must be fresh to the source, or wait on the replica until it has applied that transaction's global id. Asynchronous copying also means that a source that dies can take its last commits with it. Semisynchronous replication narrows that gap by waiting for a replica to receive each commit, which makes writes slower.

```sql
SHOW REPLICA STATUS;

SELECT WAIT_FOR_EXECUTED_GTID_SET(
  'aaaaaaaa-0000-4000-8000-000000000001:1-57', 1);
```

### Key points

- The write went to the source, but the read came from a replica that had not applied it yet.

### Questions

Question: A user changes their name and still sees the old one after reloading. How can replicas cause this, and what can you do?
Answer: The write went to the source, but the read came from a replica that had not applied it yet. Read from the source for a short time after a write, or wait until the replica has reached that transaction.
