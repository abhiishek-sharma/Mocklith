---
title: Inside InnoDB with logs, versions and locks
level: advanced
---

## What happens when you commit
A customer pays, MySQL answers "OK", and one second later the power fails. After the restart the payment must still be there. But writing every changed page to disk at each commit would be far too slow. InnoDB solves this with memory, two logs and a careful order of steps. Knowing them lets you answer half of all advanced interview questions.

### The buffer pool

InnoDB never works on the disk directly. It reads a page into the **buffer pool**, a large area of memory, and changes it there. A changed page that is not yet written back is called **dirty**. Background threads write dirty pages to disk later.

The size of the buffer pool is the most important setting of the whole server. The default is only 128 MB. On a machine that runs nothing else, 60 to 75 percent of the memory is a common value.

```sql
SET PERSIST innodb_buffer_pool_size = 24 * 1024 * 1024 * 1024;

SELECT variable_name, variable_value
FROM performance_schema.global_status
WHERE variable_name IN
  ('Innodb_buffer_pool_read_requests', 'Innodb_buffer_pool_reads');
```

The first counter is all page requests, the second those that had to go to the disk. If the second grows quickly during normal work, the pages that you use every day do not fit into memory.

The pool keeps recently used pages. A new page does not go to the front of the list but to a point at about five eighths of it. Only when it is used again a little later does it move to the front. So a backup or a report that reads a whole table does not push out all useful pages.

### The redo log

Before a changed page may reach the disk, InnoDB writes a small description of the change to the **redo log**: "on page 812, at position 90, write these bytes". The log is written in order, at the end, which is fast. At commit, only this log must be on disk. This idea is called **write-ahead logging**.

After a crash, InnoDB reads the redo log from the last **checkpoint** and repeats all changes that had not reached the data files. A checkpoint is the point up to which all dirty pages are written.

```text
UPDATE  -> 1. old version goes to the undo log
           2. page is changed in the buffer pool (dirty)
           3. redo records go to the log buffer
COMMIT  -> 4. redo log is flushed to disk
           5. binary log is flushed to disk
           6. client gets OK
later   -> 7. dirty page is written to the data file
```

The redo log has a fixed capacity, `innodb_redo_log_capacity`. If many writes fill it quickly, InnoDB must write dirty pages in a hurry, and writes get slow in waves. For a server with many writes, a few gigabytes are normal. The default of 100 MB is small.

### The undo log

The **undo log** keeps the opposite information: how to get back to the old version. It has two uses. `ROLLBACK` uses it to undo your changes. And other transactions use it to read the version that was valid when they started, which is the subject of the next lesson.

### The doublewrite buffer

A page has 16 KB, but disks often guarantee only 4 KB as one unit. If the power fails in the middle, a page can be half new and half old, and the redo log cannot repair that. So InnoDB writes pages first to a separate area, the **doublewrite buffer**, and then to their place. After a crash, one of the two copies is whole.

### The binary log

The **binary log**, or binlog, belongs to the SQL layer, not to InnoDB. It lists the changes that were committed, for replicas and for restoring to a point in time. In the default format, `ROW`, it holds the changed rows and not the statements.

| Log | Written by | Used for |
|---|---|---|
| redo log | InnoDB | crash recovery, repeats changes |
| undo log | InnoDB | rollback and old versions |
| binary log | the server | replication and point in time recovery |

Redo log and binary log must agree about each transaction. If one says "committed" and the other does not know it, source and replica differ. So MySQL uses a **two-phase commit** inside: prepare in the redo log, write the binary log, then commit in the redo log. After a crash, a prepared transaction is committed if it is in the binary log, and rolled back if not.

### Durable or fast

| Setting | 1 (default) | Other values |
|---|---|---|
| `innodb_flush_log_at_trx_commit` | flush the redo log at each commit | 2: write at commit, flush about once a second; 0: write and flush about once a second |
| `sync_binlog` | flush the binary log at each commit | 0: let the system decide; N: after N groups of commits |

With 1 and 1, no confirmed transaction is lost when the server or the machine crashes. With 2, a crash of `mysqld` alone loses nothing, but a power failure can lose about the last second. For payments, keep both at 1. For a server whose data you can load again, 2 and 0 can be fine.

Many commits at the same moment share one flush. This is called **group commit**, and it is why a hundred clients together commit much faster than one client that commits a hundred times. It is also why a loop with one commit per row is slow: each row waits for the disk.

### Exercise

An import script inserts 100,000 rows, one statement and one commit each, and needs 8 minutes. A flush of the disk takes about 4 milliseconds. Explain the time and make it faster without changing any server setting.

### Solution

Each commit waits for at least one flush. 100,000 times 4 ms is 400 seconds, nearly 7 minutes. Put 1000 rows into each statement and commit after each. That gives 100 commits, or about half a second of flushing, plus the real work. Do not put all rows into a single huge transaction either, since it holds locks for long and makes a large undo log.

### Key points

- Pages are changed in the buffer pool and written to disk later.
- A commit is safe when the redo log is flushed, not when the data pages are written.
- The undo log serves rollback and old versions, and the binary log serves replication.
- `innodb_flush_log_at_trx_commit = 1` and `sync_binlog = 1` give full durability.

### Questions

Question: What is the difference between the redo log and the binary log?
Answer: The redo log belongs to InnoDB, describes changes to pages, is reused in a circle, and serves crash recovery. The binary log belongs to the server, describes logical changes of rows for all engines, is kept as a series of files, and serves replication and point in time recovery.

Question: Why does InnoDB write to a log first and not directly to the table files?
Answer: A transaction can change pages all over the disk, and writing them at each commit would need many random writes. The log is one sequential write. After a crash the changes are repeated from the log, so nothing that was confirmed is lost.

Question: What do you risk with innodb_flush_log_at_trx_commit = 2?
Answer: At commit, the log goes to the operating system but is flushed only about once a second. If only the MySQL process crashes, nothing is lost. If the machine loses power, about the last second of confirmed transactions can disappear.

Question: The daily report reads a table larger than the memory. Why does the rest of the application not become slow afterwards?
Answer: New pages enter the buffer pool in the middle of its list and move to the front only when they are used again after a short time. A scan touches each page once, so its pages leave quickly and the pages used all day stay. The disk may still be busy during the report.

## Transactions, isolation levels and row versions
Two people work on the same data at the same moment. One reads a long report while the other changes prices. Should the report wait? Should it see half of the changes? InnoDB's answer is to keep old versions, so that readers and writers do not disturb each other.

### Transactions in short

`START TRANSACTION` begins a unit of work, `COMMIT` keeps it, `ROLLBACK` undoes it. Without `START TRANSACTION`, each statement commits by itself. Three things are special in MySQL.

- **Schema changes commit.** `CREATE TABLE`, `ALTER TABLE`, `DROP`, `TRUNCATE` and some others first commit your open transaction, and you cannot roll them back.
- **An error does not end the transaction.** After a duplicate key error, only that statement is undone. The transaction is still open, and you decide what to do. A deadlock is different: it rolls back everything.
- `SAVEPOINT a` and `ROLLBACK TO a` undo a part.

### Old versions

Each row has two hidden fields: the number of the transaction that changed it last, and a pointer to its previous version in the undo log. When a transaction reads for the first time, it takes a **read view**: a list of which transactions had committed at that moment. For each row, InnoDB checks whether the version is visible in this view. If not, it follows the pointer to older versions until it finds one that is. This method is called **MVCC**, multi-version concurrency control.

So a plain `SELECT` takes no row locks and waits for nobody, and a writer does not wait for readers. Two writers of the same row still wait for each other.

### The four levels

| Level | A plain SELECT sees |
|---|---|
| READ UNCOMMITTED | also changes that are not committed (dirty reads) |
| READ COMMITTED | what was committed when this **statement** began |
| REPEATABLE READ | what was committed at the **first read** of the transaction |
| SERIALIZABLE | like the one above, but each plain SELECT also locks what it reads |

The default is `REPEATABLE READ`, while many other databases use `READ COMMITTED`.

```sql
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT @@transaction_isolation;
```

### Watch it happen

The product 1 has the price 10. Both sessions use the default level.

| Step | Session | Statement | Result |
|---|---|---|---|
| 1 | A | `START TRANSACTION;` | ok |
| 2 | A | `SELECT price ...` | 10 |
| 3 | B | `UPDATE products SET price = 12 WHERE id = 1;` | committed at once |
| 4 | A | `SELECT price ...` | still 10 |
| 5 | A | `SELECT price ... FOR UPDATE;` | 12 |
| 6 | A | `COMMIT;` | ok |
| 7 | A | `SELECT price ...` | 12 |

Step 5 is the surprise. A **locking read** (`FOR UPDATE`, `FOR SHARE`) and every `UPDATE` and `DELETE` work on the **latest committed** row and not on the snapshot. They must, since you cannot change an old version. So within one transaction, a plain `SELECT` and an `UPDATE` can see different data.

`START TRANSACTION` alone does not take the snapshot. The first read does. If you need it at once, write `START TRANSACTION WITH CONSISTENT SNAPSHOT`.

### The lost update

Two clerks add stock. Both read 10. One adds 5 and writes 15. The other adds 3 and writes 13. The 5 are gone. `REPEATABLE READ` in MySQL does **not** prevent this. The second write simply overwrites the first. There are three cures.

```sql
UPDATE products SET stock = stock + 3 WHERE id = 1;

START TRANSACTION;
SELECT stock FROM products WHERE id = 1 FOR UPDATE;
UPDATE products SET stock = 13 WHERE id = 1;
COMMIT;

UPDATE products SET stock = 13, version = 8 WHERE id = 1 AND version = 7;
```

The first computes in the database and is the best when it is possible. The second locks the row before reading, so the other clerk waits. The third is **optimistic locking**: the update matches no row if somebody else has raised the version in the meantime. Check the number of changed rows, and if it is 0, read again.

### Which level to choose

`READ COMMITTED` takes fewer locks, as the next lesson explains, and many busy systems use it. `REPEATABLE READ` gives a stable picture for reports with several queries. `SERIALIZABLE` turns plain reads into locking reads, so writers and readers block each other. It is seldom worth it in MySQL.

### Long transactions hurt

InnoDB must keep all undo records that the oldest open read view may need. A background task named **purge** removes the rest. If someone opens a transaction, reads a row and goes home, purge must stop at that point. The undo log grows, and queries must walk through long chains of versions.

```sql
SELECT trx_id, trx_started, trx_mysql_thread_id, trx_query
FROM information_schema.innodb_trx
ORDER BY trx_started
LIMIT 5;
```

`SHOW ENGINE INNODB STATUS` shows a `History list length`. When it grows into the millions, look for the oldest transaction. The typical causes are an application that forgets to commit, and a terminal with autocommit off.

### Exercise

A nightly job runs `START TRANSACTION; SELECT SUM(amount) FROM payments; SELECT COUNT(*) FROM payments; COMMIT;`, and other sessions insert payments all the time. Do the two results fit together under `REPEATABLE READ`? Under `READ COMMITTED`?

### Solution

Under `REPEATABLE READ`, yes. Both reads use the snapshot of the first read, so they describe the same set of rows. Under `READ COMMITTED`, each statement takes a new snapshot, so the count can include payments that are not in the sum. Another way that works in both levels is to compute both in one statement, because one statement always sees one snapshot.

### Key points

- Plain reads use a snapshot and take no row locks.
- `REPEATABLE READ` takes the snapshot at the first read, `READ COMMITTED` for every statement.
- Locking reads and changes see the latest committed rows.
- The default level does not stop lost updates, so compute in SQL, lock, or check a version.
- Old open transactions block the cleaning of old versions.

### Questions

Question: What is the default isolation level of InnoDB, and what does it guarantee?
Answer: REPEATABLE READ. All plain SELECT statements of a transaction see the snapshot that was taken at its first read, so repeated reads give the same rows. Locking reads and changes still work on the latest committed data.

Question: How can InnoDB read a row while another transaction is changing it?
Answer: The changed row points to its earlier version in the undo log. The reader's read view says that the new version is not visible yet, so it follows the pointer and reads the old one. It needs no lock.

Question: Two transactions read a stock of 10 and both write 9 after a sale. Which isolation level is the problem, and what do you do?
Answer: This is a lost update, and it can happen in READ COMMITTED and also in MySQL's REPEATABLE READ. Write UPDATE ... SET stock = stock - 1 WHERE stock >= 1, or read with SELECT ... FOR UPDATE first, or use a version column.

Question: Why is a transaction that stays open for hours harmful even if it only reads?
Answer: InnoDB must keep every old row version that its snapshot might need. Purge cannot remove them, so the undo log grows and other queries walk through long chains of versions. Find it in information_schema.innodb_trx and end it.

Question: What happens to your open transaction when you run ALTER TABLE?
Answer: MySQL commits it first, because most DDL statements cause an implicit commit. So you cannot combine data changes and schema changes in one transaction that can be rolled back.

## Row locks, gap locks and next-key locks
InnoDB locks rows and not whole tables. But then an insert waits, although nobody has touched that row, which does not even exist yet. To understand this, you must know what InnoDB really locks: entries of an index, and the space between them.

### Shared and exclusive

A **shared lock** (S) lets others read with a lock but not change. An **exclusive lock** (X) allows neither. `SELECT ... FOR SHARE` takes S locks. `SELECT ... FOR UPDATE`, `UPDATE` and `DELETE` take X locks. A plain `SELECT` takes none. All locks are held until the end of the transaction, not only until the end of the statement.

Before a row lock, InnoDB puts an **intention lock** (IS or IX) on the table. It is a note that says "I hold row locks in here". It only conflicts with someone who wants to lock the complete table.

### Three kinds of row locks

Suppose that an index holds the values 10, 20 and 30.

| Lock | Covers | Purpose |
|---|---|---|
| record lock | the entry 20 | nobody changes or deletes it |
| gap lock | the space between 10 and 20 | nobody inserts there |
| next-key lock | the gap before 20 and the entry 20 | both together |

Why lock a gap? Under `REPEATABLE READ`, a transaction may run `SELECT ... WHERE v BETWEEN 15 AND 25 FOR UPDATE` twice. If another session could insert 17 in between, a new row would appear, a **phantom**. Locking the gap prevents it.

### What a statement locks

Under `REPEATABLE READ`, InnoDB locks every index entry that it **reads**, with next-key locks. There are two refinements.

- An equality on a complete unique key that finds a row takes only a record lock. `UPDATE t SET ... WHERE id = 20` blocks nobody else's inserts.
- An equality that finds nothing takes a gap lock. `SELECT ... WHERE id = 15 FOR UPDATE` locks the gap between 10 and 20.

```sql
CREATE TABLE seats (
  id INT PRIMARY KEY,
  row_no INT NOT NULL,
  KEY ix_row (row_no)
);
INSERT INTO seats VALUES (1, 10), (2, 20), (3, 30);

START TRANSACTION;
SELECT * FROM seats WHERE row_no = 20 FOR UPDATE;
```

While this transaction is open, another session gets these results:

| Statement in session B | Result | Reason |
|---|---|---|
| `INSERT INTO seats VALUES (4, 15)` | waits | gap between 10 and 20 is locked |
| `INSERT INTO seats VALUES (5, 25)` | waits | gap between 20 and 30 is locked |
| `INSERT INTO seats VALUES (6, 35)` | works | outside |
| `UPDATE seats SET row_no = 11 WHERE id = 1` | waits | the new entry 11 belongs into the locked gap |
| `SELECT * FROM seats` | works | plain reads do not lock |

`ix_row` is not unique, so another 20 could be inserted on either side. That is why both gaps are locked.

### No index means everything is locked

InnoDB can only lock what it reads through an index. If the filter column has no index, `UPDATE seats SET ... WHERE name = 'x'` reads the whole clustered index. Under `REPEATABLE READ`, it locks **every row and every gap** until the commit. The table is closed for all other writers. This is one of the most frequent causes of a sudden standstill. An index on the columns in the `WHERE` of your updates is a matter of locking, not only of speed.

### READ COMMITTED locks less

Under `READ COMMITTED`, InnoDB does not use gap locks for searches (only for the checks of foreign keys and duplicates), and it releases the locks of rows that it read but that did not match. So there is less waiting, and phantoms are possible. If your application does not rely on repeatable reads, this level is a good choice for systems with many writes.

### Looking at locks

```sql
SELECT object_name, index_name, lock_type, lock_mode, lock_status, lock_data
FROM performance_schema.data_locks;

SELECT waiting_pid, waiting_query, blocking_pid, blocking_query
FROM sys.innodb_lock_waits\G
```

In `lock_mode`, `X` alone means a next-key lock, `X,REC_NOT_GAP` a record lock, and `X,GAP` a gap lock. `lock_data` shows the entry. The value `supremum pseudo-record` stands for the end of the index, so the gap after the last entry.

`blocking_query` is often empty. The blocker finished its statement long ago and has only not committed. Then `blocking_pid` tells you which connection it is, and you can look in the application or end it with `KILL`.

### Metadata locks

Each transaction that has used a table, even only for reading, holds a **metadata lock** on it until it ends. `ALTER TABLE` needs this lock exclusively for a moment. So a forgotten transaction blocks the `ALTER`, and the waiting `ALTER` blocks all new queries on the table. The process list is then full of `Waiting for table metadata lock`. Run schema changes with a short `lock_wait_timeout`, so that they give up quickly.

### Exercise

Under `REPEATABLE READ`, session A runs `START TRANSACTION; DELETE FROM coupons WHERE expires_on < '2026-01-01';` on a table without an index on `expires_on`. It deletes 12 rows and stays open. Session B inserts a new coupon and waits. Why? Give two improvements.

### Solution

Without an index, the delete reads the full clustered index and puts next-key locks on all entries, also on the gap at the end where the new coupon belongs. First, create an index on `expires_on`, so that only the expired part is locked. Second, commit right after the delete. As a third option, `READ COMMITTED` would release the rows that did not match.

### Key points

- InnoDB locks index entries and the gaps before them, until the transaction ends.
- An equality on a unique key locks one record. Ranges and non-unique searches also lock gaps.
- An update without a usable index locks the whole table in effect.
- `READ COMMITTED` avoids most gap locks.
- A waiting `ALTER TABLE` blocks every query that comes after it.

### Questions

Question: What is a next-key lock?
Answer: A record lock on an index entry together with a gap lock on the space before it. InnoDB uses it under REPEATABLE READ for ranges and non-unique searches, so that no other transaction can change the entries or insert new ones into the range.

Question: Why can an UPDATE of a few rows block all inserts into a table?
Answer: Probably the filter has no usable index. InnoDB then reads the whole clustered index and locks every entry and gap that it reads, not only the matching rows. An index on the filter column limits the locks to the relevant range.

Question: Session B waits for a lock, but the process list shows that session A is sleeping. How can that be?
Answer: Locks are held until the transaction ends, not until the statement ends. Session A finished its update but has not committed. sys.innodb_lock_waits shows it as the blocker, usually without a current query.

Question: Do plain SELECT statements wait for row locks in InnoDB?
Answer: No, except under SERIALIZABLE. They read a snapshot from row versions and take no row locks. They can still wait for a metadata lock when an ALTER TABLE is waiting or running.

## Deadlocks, lock waits and job queues
Locks make some transactions wait. Sometimes two of them wait for each other, and nobody can go on. That is a deadlock. It is not a bug in MySQL, and with enough traffic you will see some. You need to know how to handle them, how to make them rare, and how to use locks for your own purposes.

### Two ways to fail

**Lock wait timeout.** A transaction waits for a lock longer than `innodb_lock_wait_timeout`, 50 seconds by default. It gets error 1205. By default only the statement is undone, and the transaction stays open with all its other locks. Your code must roll it back. For a web application, 50 seconds is far too long. A value such as 5 is better.

**Deadlock.** InnoDB notices a circle of waiting transactions at once. It picks one as the victim, usually the one that changed fewer rows, rolls it back completely, and gives it error 1213. The other one continues.

### The classic circle

| Step | Session | Statement | Result |
|---|---|---|---|
| 1 | A | `UPDATE accounts ... WHERE id = 1` | locks row 1 |
| 2 | B | `UPDATE accounts ... WHERE id = 2` | locks row 2 |
| 3 | A | `UPDATE accounts ... WHERE id = 2` | waits for B |
| 4 | B | `UPDATE accounts ... WHERE id = 1` | deadlock |

A transfers money from 1 to 2, and B from 2 to 1. The cure is a fixed order: always lock the account with the smaller id first.

```python
def lock_order(transfers):
    plan = []
    for source, target in transfers:
        first, second = sorted((source, target))
        plan.append(f"{source}->{target}: lock {first}, then {second}")
    return plan


print("\n".join(lock_order([(1, 2), (2, 1), (9, 4)])))
```

Output:
```text
1->2: lock 1, then 2
2->1: lock 1, then 2
9->4: lock 4, then 9
```

With this order, the second transfer waits for the first and then runs. A circle is no longer possible.

### A circle through gaps

This one is typical for MySQL. Two sessions both check for a row that does not exist and then insert it.

```sql
START TRANSACTION;
SELECT * FROM seats WHERE id = 50 FOR UPDATE;
INSERT INTO seats VALUES (50, 90);
```

Both get the gap lock, since gap locks do not conflict with each other. Both then want to insert, and each waits for the gap lock of the other. Do not check first. Insert directly and handle the duplicate key error, or use `ON DUPLICATE KEY UPDATE`.

### Reading the report

`SHOW ENGINE INNODB STATUS\G` contains the part `LATEST DETECTED DEADLOCK`. It shows both transactions, the last statement of each, the lock it holds and the lock it waits for. Look at the index names and at the order. With `innodb_print_all_deadlocks = ON`, every deadlock goes to the error log.

### How to make them rare

1. Change rows in the same order everywhere. For a batch, sort the ids first.
2. Keep transactions short. Do slow work before or after.
3. Create indexes for your updates, so that they lock few rows.
4. Take the strongest lock first: `SELECT ... FOR UPDATE`, and not a shared lock that you raise later. Two sessions that both hold a shared lock and both want to write are a sure deadlock.
5. Consider `READ COMMITTED` if gap locks are the cause.

And always have a retry of the whole transaction in the code. You cannot avoid all deadlocks.

### NOWAIT and SKIP LOCKED

```sql
SELECT * FROM seats WHERE id = 7 FOR UPDATE NOWAIT;
```

`NOWAIT` gives an error at once if the row is locked. `SKIP LOCKED` leaves out locked rows. This makes a good job queue in a table.

```sql
CREATE TABLE jobs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  state ENUM('ready', 'running', 'done', 'failed') NOT NULL DEFAULT 'ready',
  run_after DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tries INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  payload JSON NOT NULL,
  KEY ix_jobs_state (state, run_after)
);

START TRANSACTION;
SELECT id, payload FROM jobs
WHERE state = 'ready' AND run_after <= NOW()
ORDER BY run_after
LIMIT 1
FOR UPDATE SKIP LOCKED;

UPDATE jobs
SET state = 'running', tries = tries + 1,
    locked_until = NOW() + INTERVAL 5 MINUTE
WHERE id = 42;
COMMIT;
```

42 stands for the id that the `SELECT` returned. Ten workers can run this at the same time, and each gets another job. The transaction is short: it only reserves the job. The work happens afterwards, without a lock. If a worker dies, `locked_until` passes, and a cleaning query sets the job back to `ready`. So a job can run twice, and the work must tolerate that.

### Named locks

Sometimes you want to protect something that is not a row, such as "only one server runs the nightly job".

```sql
SELECT GET_LOCK('nightly-report', 0) AS got_it;
SELECT RELEASE_LOCK('nightly-report');
```

`GET_LOCK` returns 1 if you have the lock and 0 if the waiting time, here 0 seconds, is over. The lock belongs to the connection and not to the transaction. It ends when the connection closes. With a connection pool, be sure to release it yourself.

### Exercise

Hotel bookings must not overlap for one room. Two guests ask for overlapping dates at the same moment. MySQL has no constraint for this. Write the transaction.

### Solution

Lock something that both requests share, the row of the room, and only then check.

```sql
START TRANSACTION;
SELECT id FROM rooms WHERE id = 5 FOR UPDATE;
SELECT COUNT(*) FROM bookings
WHERE room_id = 5 AND first_day < '2026-03-08' AND last_day > '2026-03-04'
FOR SHARE;
INSERT INTO bookings (room_id, guest_id, first_day, last_day)
VALUES (5, 42, '2026-03-04', '2026-03-08');
COMMIT;
```

If the count is not 0, the application rolls back and does not insert. The second request waits at the first `SELECT` until the first commits. `FOR SHARE` makes the check read the latest committed rows and not an older snapshot.

### Key points

- Error 1213 rolls back the whole transaction. Error 1205 only the statement, by default.
- Lock rows in a fixed order, and keep transactions short.
- Checking for a missing row with `FOR UPDATE` and then inserting is a classic deadlock.
- `FOR UPDATE SKIP LOCKED` lets many workers share a queue table.

### Questions

Question: What is a deadlock, and what does InnoDB do about it?
Answer: Two or more transactions each hold a lock that another one needs, so none can continue. InnoDB detects the circle, rolls back one of them and returns error 1213 to it, and the others go on. The application should repeat the transaction.

Question: How do you reduce deadlocks?
Answer: Access rows in the same order in all code, keep transactions short, have indexes so that updates lock only a few rows, and take an exclusive lock at the start if you will write later. READ COMMITTED also removes many gap locks. Since some will remain, add a retry.

Question: Two sessions run SELECT ... FOR UPDATE for the same missing id and then both insert it. What happens?
Answer: Both get a gap lock, because gap locks do not block each other. Each insert then waits for the other's gap lock, so InnoDB reports a deadlock and rolls one back. Insert directly and handle a duplicate key instead.

Question: How would you build a job queue in MySQL for several workers?
Answer: Keep jobs in a table with a state and a time, and an index on both. Each worker selects one ready job with FOR UPDATE SKIP LOCKED, marks it as running with a time limit, and commits. It then does the work and marks it as done. Jobs whose limit has passed are set back, so the work must be safe to repeat.
