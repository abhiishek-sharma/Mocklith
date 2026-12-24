---
title: MySQL
group: data
summary: Work with InnoDB tables, indexes, locks, logs and replication in MySQL.
aliases: MySQL Server, InnoDB
---

# Basic

## InnoDB is the default storage engine
MySQL splits the work in two. The server part parses SQL and plans queries. A storage engine keeps the rows on disk. InnoDB is the default and the right choice for almost every table, because it supports transactions, row locks, foreign keys and recovery after a crash. Older engines such as MyISAM lack these. The trap is an old table that still uses another engine: `ROLLBACK` does not undo changes there. Also note that most schema statements, such as `ALTER TABLE`, commit the open transaction on their own.

```sql
CREATE TABLE accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner VARCHAR(100) NOT NULL,
  balance DECIMAL(12, 2) NOT NULL DEFAULT 0
) ENGINE = InnoDB;

SELECT table_name, engine
FROM information_schema.tables
WHERE table_schema = DATABASE();
```

Question: You roll back a transaction, but the changes in one old table stay. What would you check?
Answer: Check the storage engine of that table. Engines such as MyISAM do not support transactions, so rollback has no effect on them. Converting the table to InnoDB fixes it.

## Text needs utf8mb4
A character set decides which characters a column can hold. In MySQL, use `utf8mb4`, which is full UTF-8 with up to four bytes per character. The older `utf8mb3`, long available under the short name `utf8`, holds at most three bytes, so it cannot store emoji and some rarer characters. A collation then decides how text is compared and sorted. Names ending in `_ci` ignore case, so `'Ana' = 'ana'` is true and a unique index treats the two as the same value. Joining columns with different collations can fail or stop an index from being used.

```sql
CREATE TABLE people (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

ALTER TABLE old_notes CONVERT TO CHARACTER SET utf8mb4;
```

Question: Saving a comment with an emoji fails in an old MySQL table. What is the likely cause, and what is the fix?
Answer: The column probably uses the three-byte utf8mb3 character set, which cannot store four-byte characters. Convert the table to utf8mb4 and make sure the connection uses it too.

## Grouping rows and only_full_group_by
`GROUP BY` turns many rows into one row per group, and functions such as `COUNT` and `SUM` describe each group. Every other column you select must be part of the group, or be fixed by it. Otherwise MySQL would have to pick a value from some row in the group. The setting `ONLY_FULL_GROUP_BY`, on by default in current versions, rejects such queries. Do not switch it off to silence the error, because the values you get then are not predictable. Use `WHERE` to filter rows before grouping and `HAVING` to filter groups after.

```sql
SELECT customer_id, COUNT(*) AS orders, MAX(total) AS largest
FROM orders
WHERE status = 'paid'
GROUP BY customer_id
HAVING COUNT(*) >= 3;
```

Question: Why does MySQL reject a query that groups by customer_id but also selects the plain column status?
Answer: A customer can have many orders with different statuses, so there is no single right value to show. You must group by status too, or use an aggregate such as MAX.

# Intermediate

## The primary key holds the row
InnoDB stores each table as a B-tree ordered by the primary key, with the full row in the leaf pages. This is called a clustered index. Every other index is a secondary index: its leaves hold the indexed columns plus the primary key. So a lookup by a secondary index often needs two steps, first the index and then the row. If the index already holds every column the query needs, the second step is skipped, and we call it a covering index. A long or random primary key costs twice, since it is copied into every secondary index and random inserts split pages all over the tree.

```sql
CREATE TABLE orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  total DECIMAL(10, 2) NOT NULL,
  KEY by_customer (customer_id, total)
);

SELECT SUM(total) FROM orders WHERE customer_id = 42;
```

Question: Why can a random UUID string be a costly primary key in InnoDB?
Answer: Rows are stored in primary key order, so random values insert all over the tree and split pages. The key is also copied into every secondary index, so a long key makes all of them larger.

## The leftmost prefix rule
An index on `(country, city, age)` is sorted by country, then city, then age. MySQL can use it to jump to the right place for a filter on `country`, on `country` and `city`, or on all three. A filter on `city` alone normally cannot use it that way. Columns after the first range condition help less, because the rows are no longer in a single sorted run. So put columns tested with equality first and the range or sort column last. One good index on two columns usually beats two separate indexes for the same query.

```sql
CREATE INDEX by_place ON users (country, city, age);

SELECT id FROM users WHERE country = 'IN' AND city = 'Pune';
SELECT id FROM users WHERE city = 'Pune';
```

Question: You have an index on country, city and age. Which of the two queries above can seek with it, and why?
Answer: The first one, because it fixes the leading columns, country and city. The second skips country, and matching cities are spread through the index under every country.

## Finding slow queries with explain
Turn on the slow query log to find which statements deserve work, then put `EXPLAIN` in front of one. The `type` column shows how rows are found: `const`, `ref` and `range` use an index to narrow the search, `index` reads a whole index, and `ALL` reads the whole table. `key` names the index used and `rows` is an estimate of rows examined. `EXPLAIN ANALYZE` runs the query and shows real times. A common trap is wrapping the column in a function, because a normal index is sorted by the column's value and not by the function's result.

```sql
EXPLAIN SELECT id FROM orders WHERE YEAR(created_at) = 2026;

EXPLAIN SELECT id FROM orders
WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01';
```

Question: Why can the second query use an index on created_at to narrow the search when the first cannot?
Answer: The second compares the column itself with a range, which matches the sorted order of the index. The first compares the result of YEAR for each row, and that result is not what the index is sorted by.

# Advanced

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

Question: Why might an UPDATE with no useful index block writes to rows it does not change?
Answer: InnoDB locks the index records it scans, not only the ones that match. With no useful index it scans the whole table, so under repeatable read it can lock every row and the gaps between them.

## Redo log, undo log and binary log
Three logs do three jobs. The redo log lets InnoDB repeat committed changes after a crash, so a commit only has to write a small log record in order, and the data pages can follow later. The undo log keeps old row values, for rollback and for snapshot reads. The binary log is written by the server and records changes for replication and for restoring to a point in time. For full durability, both `innodb_flush_log_at_trx_commit` and `sync_binlog` should be 1. Relaxing them makes commits faster, but a power failure can lose recent commits or leave replicas out of step.

```sql
SHOW VARIABLES
WHERE Variable_name IN ('innodb_flush_log_at_trx_commit', 'sync_binlog');

SHOW BINARY LOGS;
```

Question: You have last night's full backup and an error at noon deleted a table. Which log helps you recover the morning's work?
Answer: The binary log. Restore the backup, then replay the binary log up to just before the delete. The redo log only serves crash recovery and does not keep that history.

## Replication lag and stale reads
In the usual setup, one source takes the writes and replicas copy its binary log. The copying is asynchronous, so a replica is always a little behind and sometimes far behind, for example after one huge update. If a user saves a form and the next page reads from a replica, the change can seem lost. Send reads that must be fresh to the source, or wait on the replica until it has applied that transaction's global id. Asynchronous copying also means that a source that dies can take its last commits with it. Semisynchronous replication narrows that gap by waiting for a replica to receive each commit, which makes writes slower.

```sql
SHOW REPLICA STATUS;

SELECT WAIT_FOR_EXECUTED_GTID_SET(
  'aaaaaaaa-0000-4000-8000-000000000001:1-57', 1);
```

Question: A user changes their name and still sees the old one after reloading. How can replicas cause this, and what can you do?
Answer: The write went to the source, but the read came from a replica that had not applied it yet. Read from the source for a short time after a write, or wait until the replica has reached that transaction.
