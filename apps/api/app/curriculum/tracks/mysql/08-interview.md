---
title: MySQL interview preparation
level: advanced
---

## Quick review and facts that surprise people
An interview about MySQL has two halves. The first asks for concepts: indexes, transactions, locks, replication. The second gives you a story: something is slow, stuck or lost, and you must find out why. This lesson prepares the first half.

### How to answer

Give the direct answer first, then the reason, then a case where it matters. For "What is a clustered index?" say: "In InnoDB, the table is stored in the leaves of the primary key index. So a lookup by primary key ends at the row, while a secondary index needs a second lookup. That is why I keep primary keys short." Then stop and let them ask.

If you do not know something, say so, and say how you would find out. "I have not run Group Replication. I know that it needs a majority, so I would plan three servers and test what happens when one is cut off."

### The sentences to remember

| Topic | One sentence |
|---|---|
| InnoDB | the table is the primary key index, and secondary indexes hold the primary key |
| Composite index | usable from the left without a hole; equality first, then range or sort |
| Covering index | the query never touches the table, `Using index` |
| Redo, undo, binlog | crash recovery; rollback and old versions; replication and restore |
| MVCC | plain reads use a snapshot and take no row locks |
| Isolation | repeatable read by default, snapshot at the first read |
| Next-key lock | index entry plus the gap before it, stops phantoms |
| Deadlock | one transaction is rolled back; repeat it; fixed order prevents it |
| Replication | asynchronous by default, so replicas lag |
| Backup | a consistent dump or a hot copy, plus the binary log |

### Facts that surprise people

**DDL cannot be rolled back.** `ALTER TABLE` commits your open transaction first.

**`TRUNCATE` is DDL.** It drops and creates the table again, resets `AUTO_INCREMENT`, fires no delete triggers, and fails if a foreign key refers to the table.

**`utf8` is not UTF-8.** It means the old three-byte form. Use `utf8mb4`.

**`REPLACE` deletes.** The old row goes, with all columns that you did not name.

**`COUNT(*)` and `COUNT(1)` are equally fast.** `COUNT(col)` is different, because it does not count `NULL`.

**`'abc' = 0` is true**, because the text becomes the number 0.

**Default repeatable read does not stop lost updates.** A plain read followed by a write can overwrite another change.

**An error inside a transaction leaves it open.** Only a deadlock rolls everything back by itself.

**`NOW()` is the start of the statement.** `SYSDATE()` is the current moment, and can differ in one long query.

**A unique index allows many `NULL` values.**

**Rows without `ORDER BY` have no order.** They often come in the order of the primary key, until the optimizer picks another index.

### Compared with PostgreSQL

| Point | MySQL with InnoDB | PostgreSQL |
|---|---|---|
| Table storage | sorted by the primary key | heap with separate indexes |
| Old versions | undo log, cleaned by purge | in the table, cleaned by vacuum |
| Default isolation | repeatable read | read committed |
| Connection | a thread | a process |
| DDL in a transaction | no | yes |
| Replication | logical row changes in the binary log | physical log, or logical by table |

Neither is better in general. MySQL is simple to replicate and very good at short lookups by key. PostgreSQL has more types and index kinds, and stricter SQL.

### NULL and grouping at the keyboard

These rules are standard SQL, so you can try them anywhere.

```sql
CREATE TABLE t (id INTEGER PRIMARY KEY, team TEXT, points INTEGER);
INSERT INTO t VALUES (1, 'a', 5), (2, 'a', NULL), (3, 'b', 7), (4, NULL, 2);

SELECT COUNT(*) AS rows_all, COUNT(points) AS known, SUM(points) AS total
FROM t;
SELECT COUNT(*) AS not_a FROM t WHERE team <> 'a';
SELECT COALESCE(team, 'none') AS team, COUNT(*) AS n
FROM t GROUP BY team ORDER BY n DESC, team;
```

Output:
```text
rows_all | known | total
4 | 3 | 14
not_a
1
team | n
a | 2
b | 1
none | 1
```

The row without a team is not counted by `team <> 'a'`, since a comparison with `NULL` is unknown. MySQL offers `NOT (team <=> 'a')`, which would count it. `GROUP BY` puts all `NULL` values into one group.

### Exercise

Explain in a few sentences what InnoDB does for `UPDATE accounts SET balance = balance - 10 WHERE id = 7; COMMIT;`, from the lock to the disk.

### Solution

It finds the row through the primary key and takes an exclusive record lock. If the page is not in the buffer pool, it is read from disk. The old version goes to the undo log, the page is changed in memory, and redo records are created. At the commit, the redo log is prepared and flushed, the binary log is written and flushed, and the transaction is marked as committed. The client gets its answer and the lock is released. The changed page is written to the data file later. If the server crashes before that, the redo log repeats the change at the next start.

### Key points

- Answer directly, give the reason and a case, and stop.
- Know what each of the three logs is for.
- Say that plain reads and locking reads see different data in one transaction.
- Compare databases by facts, not by taste.

### Questions

Question: What is the difference between DELETE, TRUNCATE and DROP in MySQL?
Answer: DELETE removes rows one by one, can have a WHERE, fires triggers and can be rolled back. TRUNCATE recreates the empty table, is fast, resets AUTO_INCREMENT and commits by itself. DROP removes the table with its definition.

Question: Why does a primary key lookup beat a lookup by a secondary index in InnoDB?
Answer: The leaves of the primary key index hold the complete rows, so one search is enough. A secondary index gives only the primary key, and a second search in the clustered index follows, unless the index covers the query.

Question: Is COUNT(1) faster than COUNT(*)?
Answer: No, MySQL treats them the same. Both count rows and choose the smallest suitable index. COUNT(column) counts only rows where the column is not NULL, so it can give another result.

Question: How do MVCC and locks work together in InnoDB?
Answer: Plain reads use old versions and take no row locks, so readers and writers do not wait for each other. Writers lock the index entries that they change, and under repeatable read also gaps. Locking reads and changes work on the latest committed version.

Question: What changed in recent versions that you should know?
Answer: Version 8 brought window functions, common table expressions, roles, enforced CHECK constraints, invisible and functional indexes, hash joins, EXPLAIN ANALYZE, SKIP LOCKED and instant column changes. The query cache is gone, and the default character set is utf8mb4.

## Query tasks and production scenarios
Now the second half. First three query tasks of the kind you get at the keyboard, then five stories. Cover the answers, speak your own aloud, and compare. In a story, the interviewer wants to hear an order: observe, limit the damage, find the cause, prevent the next time.

### Task 1: the newest row per group

"Show the latest order of each customer." Ask first what should happen when two orders have the same time.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, total INTEGER, day TEXT
);
INSERT INTO orders VALUES
  (1, 'Mina', 40, '2026-03-01'), (2, 'Mina', 15, '2026-03-05'),
  (3, 'Omar', 22, '2026-03-02'), (4, 'Omar', 90, '2026-03-02');

SELECT customer, id, total
FROM (
  SELECT o.*, ROW_NUMBER() OVER (
    PARTITION BY customer ORDER BY day DESC, id DESC
  ) AS n
  FROM orders AS o
) AS ranked
WHERE n = 1
ORDER BY customer;
```

Output:
```text
customer | id | total
Mina | 2 | 15
Omar | 4 | 90
```

The `id` breaks ties. For a big table with few customers, name the index `(customer, day, id)`. For version 5.7, which has no window functions, join with a grouped subquery on `MAX(day)`.

### Task 2: find duplicates and keep one

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);
INSERT INTO users VALUES (1, 'a@example.com'), (2, 'b@example.com'),
  (3, 'A@example.com'), (4, 'a@example.com');

SELECT LOWER(email) AS email, COUNT(*) AS n, MIN(id) AS keep_id
FROM users
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;
```

Output:
```text
email | n | keep_id
a@example.com | 3 | 1
```

In MySQL, delete with a self join: `DELETE u FROM users u JOIN users k ON k.email = u.email AND k.id < u.id`. With the default collation, the comparison already ignores case. Then add a unique index, or the duplicates return. First check which other tables refer to the ids that you delete.

### Task 3: days in a row

"Which users logged in on three days in a row?" Subtract a running number from the date: inside a series, the result stays the same.

```sql
CREATE TABLE logins (user_id INTEGER, day INTEGER);
INSERT INTO logins VALUES (1, 10), (1, 11), (1, 12), (2, 10), (2, 12), (2, 13);

SELECT user_id, MIN(day) AS first_day, COUNT(*) AS days
FROM (
  SELECT user_id, day,
         day - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS grp
  FROM logins
) AS s
GROUP BY user_id, grp
HAVING COUNT(*) >= 3;
```

Output:
```text
user_id | first_day | days
1 | 10 | 3
```

Days are plain numbers here. With real dates in MySQL, write `day - INTERVAL ROW_NUMBER() OVER (...) DAY`, and remove duplicate days first.

### What they listen for in a story

- You ask what changed: a release, more data, a new job.
- You look at evidence before you change something.
- You stop the damage first and search for the deeper cause afterwards.
- You name the cost of your solution.

At the keyboard the order is similar. Repeat the task in your own words. Write two or three sample rows and the result that you expect. Then write the simplest query that gives it, and only then speak about indexes and size.

### Exercise

Story 1: On Monday at 9:00 the shop is slow. `Threads_running` is 180. The process list shows 150 times the same `SELECT` on `orders`, which was fast last week. Nothing was released. What do you do?

### Solution

First limit the damage: stop the longest copies with `KILL QUERY`, and if possible switch off the page that sends them. Then compare the plan now with the plan from before. Since no code changed, the data or the statistics changed, for example after a large import on Sunday. `EXPLAIN` probably shows another index or a full scan. Run `ANALYZE TABLE orders` and check again. If the plan is still wrong, use an index hint or a better index as a quick fix. For the future: refresh statistics after each import, set a limit with `MAX_EXECUTION_TIME` for this page, and add an alarm on `Threads_running`.

### Exercise

Story 2: Your team wants to add an index to a table with 500 million rows on the source, during the day. A colleague says "it is online, so it is safe". What do you answer?

### Solution

The build itself allows writes, but three risks remain. It needs a metadata lock at the start and the end, so one old transaction can make every query wait. I would set a short `lock_wait_timeout` and look for old transactions first. The build reads the whole table and sorts it, so it uses disk, temporary space and buffer pool. And each replica repeats it only after the source has finished, so it falls behind for as long as the build takes. For these reasons I would build it at a quiet time with an online copy tool that watches the lag, or on the replicas one by one, followed by a switchover.

### Exercise

Story 3: After a crash of the source, a replica was made the new source. Some customers say that their last orders are missing. Why, what now, and how do you prevent it?

### Solution

Replication is asynchronous by default. The old source had confirmed commits that the replica had not yet received. If the disk of the old source is intact, start it separately, without letting the application in, and compare its set of GTIDs with the new source. The difference is exactly the missing transactions, which can be read from its binary log and entered again after a review. The old server must not simply join as a replica, since it has transactions that the others lack. Clone it anew. For the future, use semisynchronous replication or Group Replication, and accept a slightly longer commit.

### Exercise

Story 4: An application gets about 40 deadlocks per hour since a new feature went live. It processes shopping baskets and changes the stock of each product. How do you find and fix it?

### Solution

Read `LATEST DETECTED DEADLOCK` in `SHOW ENGINE INNODB STATUS`, or log all with `innodb_print_all_deadlocks`. Probably two baskets with the same products in a different order lock the rows crosswise. Sort the products by id before the updates, so that all transactions lock in one order. Check that the update finds the row by primary key, because a missing index would lock far more. Keep the transaction free of calls to other services. Finally, repeat the transaction after error 1213, so that the remaining cases are invisible for users.

### Exercise

Story 5: Design the tables and indexes for a chat with groups. A user opens a group and sees the last 50 messages, and scrolls back. There are 2 billion messages. What do you say?

### Solution

The main query is "messages of one group, newest first, in pages". So I would make the clustered index serve it: `PRIMARY KEY (group_id, message_id)` with a `message_id` that grows over time. The messages of a group then lie together, and a page is one short range read: `WHERE group_id = ? AND message_id < ? ORDER BY message_id DESC LIMIT 50`. There is no `OFFSET`. Membership is a table with `PRIMARY KEY (user_id, group_id)` and a second index in the other direction. For unread counts, store the last read `message_id` per member and not a flag per message. If one server is no longer enough, `group_id` is the natural shard key, because no query on messages crosses groups. A list of all groups of a user then needs a table that is sharded by user.

### Key points

- Ask about ties, `NULL` and duplicates before you write a query.
- Name the index that your query needs, with the order of its columns.
- In a story: limit the damage, look at evidence, find the cause, prevent the next case.
- Every solution has a price, and you should be the one who names it.

### Questions

Question: A query is fast in the morning and slow at noon. Which causes do you consider?
Answer: Lock waits from other transactions, a colder buffer pool because a report reads large tables, more running threads than cores, or another plan because statistics were refreshed. I would compare EXPLAIN ANALYZE at both times and look at sys.innodb_lock_waits and Threads_running at noon.

Question: Would you store files such as photos in MySQL?
Answer: Usually not. Large values fill the buffer pool, the binary log and every backup, and the database becomes slow to copy. I would keep the files in an object store and save the key, size and checksum in the table. Small files that must be in the same transaction as the row can be an exception.

Question: How do you delete 200 million old rows from a busy table?
Answer: In batches of a few thousand rows by primary key range, with a commit and a short pause after each, while watching the replica lag. If most rows go, copying the rest to a new table and exchanging names is faster. For the future, partition by date and drop partitions.

Question: Your boss asks to "just add more replicas" because writes are slow. What do you explain?
Answer: Every replica must apply every write, so replicas add capacity only for reads. For slow writes, look at the indexes, the size of the commits, the redo log, hot rows and the disk. Only when one server is really full of writes, split by function or by shards.
