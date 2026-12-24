---
title: Row versions, locks and isolation
level: advanced
---

## How MVCC works
A report reads a big table for ten minutes. In the meantime, hundreds of users change rows. The report must not see half of a change, and the users must not wait for ten minutes. PostgreSQL solves this by keeping several versions of a row. The method is called **multiversion concurrency control**, or MVCC. Most of what is special in PostgreSQL follows from it.

### Versions, not changes in place

An `UPDATE` never overwrites a row. It writes a new version and marks the old one as ended. A `DELETE` only marks. Each version, also called a **tuple**, has two hidden columns.

- `xmin` is the number of the transaction that created the version.
- `xmax` is the number of the transaction that ended it, or 0.

```sql
CREATE TABLE notes (id int PRIMARY KEY, body text);
INSERT INTO notes VALUES (1, 'first');
SELECT ctid, xmin IS NOT NULL AS has_xmin, xmax, body FROM notes;

UPDATE notes SET body = 'second' WHERE id = 1;
SELECT ctid, body FROM notes;
```

The result is:

```text
 ctid  | has_xmin | xmax | body
-------+----------+------+-------
 (0,1) | t        |    0 | first

 ctid  |  body
-------+--------
 (0,2) | second
```

The `ctid`, the place of the row, has changed from `(0,1)` to `(0,2)`. The old version still lies at `(0,1)`. It is just no longer visible to you.

### Snapshots

When a query starts, it takes a **snapshot**: a note of which transactions were finished at that moment. A version is visible if the transaction in `xmin` was committed before the snapshot, and the one in `xmax` was not. So each query sees one consistent state, however long it runs.

This gives the famous rule: **readers do not block writers, and writers do not block readers.** Only two writers of the same row wait for each other.

`ROLLBACK` is cheap for the same reason. Nothing must be restored. The transaction is marked as aborted, and its versions are never visible to anybody.

### The price

**Dead rows.** When no snapshot can see a version any more, it is dead, but it still takes space. If you update every row of a table once, the table can be twice as large. `VACUUM` makes the space available again, and the next lesson explains how.

**Indexes.** A new version is at a new place. So by default, every index of the table needs a new entry, even when the indexed column did not change.

**HOT updates** avoid this. If no indexed column changes, and the new version fits into the same page, PostgreSQL links the old version to the new one and leaves the indexes alone. Such updates are much cheaper, and their dead versions can be removed by any later query that visits the page. You can help in two ways: do not index columns that change often, and leave free space in the pages with a **fillfactor**.

```sql
CREATE TABLE counters (id int PRIMARY KEY, n int NOT NULL)
WITH (fillfactor = 70);

SELECT relname, n_tup_upd, n_tup_hot_upd, n_dead_tup
FROM pg_stat_user_tables
WHERE relname = 'counters';
```

A fillfactor of 70 leaves 30 percent of each page free at the first filling. Compare `n_tup_hot_upd` with `n_tup_upd` to see how many updates were HOT.

**Long transactions.** A snapshot that stays open for hours prevents the removal of every version that ended after it began, in all tables of the database. One forgotten session with an open transaction can make a busy database grow without limit.

### The transaction number

Transaction numbers have 32 bits, which is about 4 billion. The database compares them in a circle: 2 billion are in the past and 2 billion in the future. Before a row becomes too old for this comparison, vacuum marks it as **frozen**, which means visible to everybody. A later lesson returns to what happens when this work is neglected.

### Large values

A row must fit into a page of 8 KB. Long texts and JSON documents are compressed, and if they are still too long, they are cut into pieces and stored in a second table, the **TOAST** table. The row holds only a pointer. So `SELECT id` on a table with large documents is fast, and `SELECT *` is slow, because it must collect and unpack all the pieces.

### Exercise

A table `sessions` has 100,000 rows and is 10 MB large. A job updates `last_seen` of every row once per minute. After a few hours the table is 900 MB large, although it still has 100,000 rows. Explain, and give two possible causes and cures.

### Solution

Each minute writes 100,000 new versions and leaves 100,000 dead ones. The space can be used again only after vacuum has removed the dead ones. Possible causes:

1. A long open transaction holds an old snapshot, so vacuum may not remove anything. Find it in `pg_stat_activity` and end it.
2. Autovacuum is too slow for this rate of change. Lower the thresholds for this table, and give autovacuum more speed.

It also helps to make the updates HOT: drop an index on `last_seen`, and set a lower fillfactor. And ask whether the value must be written every minute for every session, or only when it differs by more than five minutes.

### Key points

- UPDATE writes a new row version and ends the old one. DELETE only marks the row.
- Each query works with a snapshot, so readers and writers do not block each other.
- Dead versions take space until VACUUM removes them, and an old snapshot prevents this.
- HOT updates skip the indexes when no indexed column changes and the page has room.

### Questions

Question: What does MVCC mean, and what is its main benefit?
Answer: Multiversion concurrency control keeps several versions of a row, and each query sees the versions that belong to its snapshot. So reads do not block writes and writes do not block reads, and every query sees a consistent state. The cost is dead versions that must be cleaned up.

Question: What happens inside PostgreSQL when you update one column of a row?
Answer: A complete new version of the row is written, with the current transaction in xmin, and the old version gets the same number in xmax. Indexes get new entries, unless it is a HOT update. After the commit, new snapshots see the new version, and the old one becomes dead when nobody can need it.

Question: How can one forgotten open transaction make a busy table grow, even when autovacuum is running?
Answer: Vacuum may only remove versions that no open snapshot could still see. An old snapshot therefore keeps all versions that ended after it, in every table. The dead rows pile up. Find such sessions in pg_stat_activity and set idle_in_transaction_session_timeout.

Question: What is a HOT update?
Answer: A heap-only tuple update. If no indexed column changes and the page has enough free space, the new version stays in the same page and is linked to the old one, so no index entry is needed. It saves writes, and the dead versions can be cleaned up without a full vacuum.

## VACUUM, bloat and transaction ID wraparound
Dead rows do not disappear by themselves. If nobody cleans up, tables grow, scans become slower and, in the worst case, the database refuses to write at all. The cleaning is called `VACUUM`. It normally runs by itself, and your job is to notice when it cannot keep up.

### What VACUUM does

1. It scans the pages that contain dead rows.
2. It removes the entries of these rows from all indexes.
3. It marks their space in the table as free, so that new rows can use it.
4. It updates the visibility map, which index-only scans need.
5. It freezes old rows, to protect against wraparound.

It does not block reads or writes. It also normally does **not** make the file smaller. The space stays with the table and is filled again. That is fine, because a table that is changed all the time needs some free space.

### VACUUM FULL is different

| Point | VACUUM | VACUUM FULL |
|---|---|---|
| Method | marks space as free | writes a new, compact copy of the table |
| File size | stays the same as a rule | shrinks |
| Lock | reads and writes continue | nobody can read or write until it is done |
| Extra disk space | little | as much as the new table |

On a live system, `VACUUM FULL` on a large table is an outage. The extension `pg_repack` rebuilds a table with only short locks. Before you do either, find out why the table became so large, or it will happen again.

### Autovacuum

Background workers look at each table about once a minute. A table is vacuumed when its dead rows exceed a limit: `50 + 0.2 * number of rows` by default, which means 20 percent. For a table with 500 million rows, this is 100 million dead rows, which is far too late. Set a lower value for big tables:

```sql
CREATE TABLE big_events (id bigint, body text);
ALTER TABLE big_events SET (
  autovacuum_vacuum_scale_factor = 0.01,
  autovacuum_analyze_scale_factor = 0.02
);
```

Autovacuum also takes breaks, so that it does not disturb other work. On modern disks these breaks are longer than needed. If vacuum cannot keep up, raise `autovacuum_vacuum_cost_limit` or lower the delay, and allow more workers. Turning autovacuum off is almost always a mistake.

### Watching it

```sql
SELECT relname, n_live_tup, n_dead_tup,
       round(100.0 * n_dead_tup / nullif(n_live_tup + n_dead_tup, 0), 1)
         AS dead_percent,
       last_autovacuum, last_autoanalyze
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 10;
```

If a table has many dead rows and a recent `last_autovacuum`, then vacuum ran but was not allowed to remove them. Look for what holds them back:

- a long open transaction in `pg_stat_activity`
- a replication slot whose reader is far behind, in `pg_replication_slots`
- a forgotten prepared transaction, in `pg_prepared_xacts`
- a long query on a replica with `hot_standby_feedback` on

A session that is `idle in transaction` holds back the cleaning when it has already written something, or when it uses repeatable read or serializable. The columns `backend_xid` and `backend_xmin` in `pg_stat_activity` show the transaction numbers that a session holds on to.

`VACUUM (VERBOSE) tablename` prints how many dead rows could not be removed yet.

### Bloat

**Bloat** is space that a table or index occupies without need. Some is normal. If a table is five times as large as its data, scans read five times as many pages. The extension `pgstattuple` measures it exactly by reading the table. For an index, `REINDEX CONCURRENTLY` is the cure.

### Transaction ID wraparound

Transaction numbers come from a circle of about 4 billion. A row that is not frozen may not become older than about 2 billion transactions, or it would seem to lie in the future and vanish. So autovacuum starts a special run for a table when its oldest row reaches an age of 200 million transactions, even if it has no dead rows. This run does not give way to other work as easily.

If this is blocked for long enough, PostgreSQL first writes warnings, and shortly before the limit it refuses new transactions that write. This has stopped large systems. Watch the age:

```sql
SELECT datname, age(datfrozenxid) AS age
FROM pg_database
ORDER BY age DESC;
```

Normal values stay near 200 million or below. Raise an alarm at 500 million, and look for the same causes as above, because it is nearly always an old snapshot or slot that stops the freezing.

### Exercise

A table shows 80 million dead rows and 20 million live ones, `last_autovacuum` is 10 minutes ago, and `pg_stat_activity` has a session in the state `idle in transaction` since yesterday. What do you do, in which order?

### Solution

1. Find out who owns the session, and end it: `SELECT pg_terminate_backend(pid)`. Such a session can stop the cleaning of all tables in the database.
2. Run `VACUUM (VERBOSE, ANALYZE)` on the table, and check that the dead rows are gone.
3. The file stays large. If the space will be used again soon, leave it. If not, plan `pg_repack` for a quiet hour, and rebuild large indexes with `REINDEX CONCURRENTLY`.
4. Prevent it: set `idle_in_transaction_session_timeout`, for example to 5 minutes, fix the program that opens a transaction and does not close it, and add an alert for long transactions.

### Key points

- VACUUM makes the space of dead rows usable again and does not block. VACUUM FULL rewrites the table and blocks everything.
- The default threshold of 20 percent is too high for very large tables.
- Dead rows that stay after a vacuum point to an old snapshot, a slot or a prepared transaction.
- Freezing protects against transaction ID wraparound, so watch the age of the databases.

### Questions

Question: What is the difference between VACUUM and VACUUM FULL?
Answer: VACUUM marks the space of dead rows as free for new rows and works beside normal traffic, but it normally does not shrink the file. VACUUM FULL writes a compact copy of the table and gives space back to the system, with a lock that blocks reads and writes. Use pg_repack for that on live systems.

Question: Autovacuum ran a few minutes ago, but the number of dead rows is still high. Why?
Answer: Something still needs the old versions: a long transaction, a replication slot that lags behind, a prepared transaction, or feedback from a replica. Vacuum cannot remove versions that a snapshot could still see. Find the cause and end it, and then vacuum again.

Question: What is transaction ID wraparound, and how does PostgreSQL prevent it?
Answer: Transaction numbers have 32 bits and are compared in a circle, so very old rows would one day appear to be in the future. Vacuum freezes old rows so that they are visible to everyone. If freezing is blocked too long, PostgreSQL stops accepting writes to protect the data. Monitor age(datfrozenxid).

Question: How would you tune autovacuum for a table with 500 million rows?
Answer: Lower the scale factor for this table, for example to 0.01, so that a vacuum starts after 5 million dead rows and not after 100 million. Give autovacuum more cost limit or less delay so that it finishes, and check that no long transactions hold it back.

## Isolation levels in PostgreSQL
Your code is right when one user runs it. With a thousand users, the stock becomes negative once a week. To find such a bug by testing is nearly impossible. You must know what the database promises, and that depends on the isolation level.

### The three real levels

You can ask for four levels, but PostgreSQL treats `READ UNCOMMITTED` as `READ COMMITTED`. It never shows data that is not committed.

| Level | Snapshot | On a conflict |
|---|---|---|
| Read committed (default) | new for each statement | waits, then continues with the newest version |
| Repeatable read | one for the whole transaction | error 40001 when you change a row that somebody changed since |
| Serializable | one for the whole transaction | error 40001 also for dangerous patterns of reads and writes |

### Read committed

Each statement sees what was committed before **it** began. So two identical queries in one transaction can give different results.

An `UPDATE` that meets a row that is locked by another transaction waits. After the other one commits, PostgreSQL reads the new version, checks the `WHERE` again, and updates that version. That is why this is safe:

```sql
CREATE TABLE products (id int PRIMARY KEY, stock int NOT NULL);
INSERT INTO products VALUES (7, 1);
UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0 RETURNING stock;
```

If two sessions run it at once, the second waits, sees a stock of 0 and changes nothing.

And this is the unsafe pattern, a **lost update**:

```text
session A                               session B
SELECT stock ... -> 5
                                        SELECT stock ... -> 5
UPDATE ... SET stock = 4; COMMIT
                                        UPDATE ... SET stock = 4; COMMIT
```

One sale is lost, because each program calculated with an old value. The fixes: calculate in the `UPDATE`, or lock the row with `SELECT ... FOR UPDATE`, or use a version column, or use a stricter level.

### Repeatable read

All statements see the state at the first query of the transaction. This is right for reports with several queries that must fit together, and for exports. `pg_dump` uses it.

If you try to change a row that another transaction changed after your snapshot, you get `ERROR: could not serialize access due to concurrent update`. In the example above, session B would get this error, and no update is lost. The program must then run the whole transaction again, from the first read on.

What it does not prevent is **write skew**. Suppose that a workspace must always keep at least one admin. Two admins each check that there are two, and each removes the own role. They change different rows, so there is no conflict, and afterwards there is no admin.

### Serializable

This level promises that the result is the same as if the transactions had run one after another, in some order. PostgreSQL watches which data each transaction has read and written. When it finds a dangerous pattern, one of them gets the error 40001. In the example with the admins, one of them would fail and must try again.

It does not lock out readers. The price is some extra work, and retries. It works only if all transactions that take part use this level.

### Retrying

With the two stricter levels, a retry loop is not optional.

```python
import random
import time

RETRY_CODES = {"40001", "40P01"}


def run_with_retry(connect, work, attempts=5):
    for attempt in range(attempts):
        conn = connect()
        try:
            result = work(conn)
            conn.commit()
            return result
        except Exception as error:
            conn.rollback()
            code = getattr(error, "sqlstate", None)
            if code not in RETRY_CODES or attempt == attempts - 1:
                raise
            time.sleep(random.uniform(0, 0.05 * 2 ** attempt))
        finally:
            conn.close()
```

The function `work` must do everything again, also the reads, because its decisions were based on old data. It must not send mail or call other services. Code 40P01 is a deadlock, which deserves a retry as well.

### Choosing a level

- Stay with read committed, and write each critical change as one statement or with `FOR UPDATE`. This covers most applications.
- Use repeatable read for reports of several queries.
- Use serializable for rules that involve several rows, when an explicit lock is hard to place, and when your code has a retry loop.

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT count(*) FROM products;
SELECT sum(stock) FROM products;
COMMIT;
```

### Exercise

A booking system allows at most 10 guests per tour. The code runs `SELECT count(*) FROM guests WHERE tour_id = 5` and inserts when the result is below 10. Sometimes a tour has 11 guests. Explain why, and give two solutions with read committed.

### Solution

Two sessions count 9 at the same time, both insert, and there are 11. The rows are new, so there is no row on which they would wait for each other.

1. Lock the parent row first: `SELECT 1 FROM tours WHERE id = 5 FOR UPDATE`, then count and insert. The second session waits until the first has committed, and then counts 10.
2. Keep a counter in `tours` with a check: `UPDATE tours SET guest_count = guest_count + 1 WHERE id = 5 AND guest_count < 10`. If no row was changed, the tour is full. Do this in the same transaction as the insert.

### Key points

- Read committed takes a new snapshot for each statement, and repeatable read takes one for the transaction.
- Read-then-write in the program loses updates under read committed. Use one UPDATE or FOR UPDATE.
- Repeatable read allows write skew, and serializable prevents it.
- The stricter levels need code that retries on error 40001.

### Questions

Question: What is the default isolation level in PostgreSQL, and what does it allow?
Answer: Read committed. Each statement sees the data committed before it started, so two reads in one transaction can differ, and a value that was read earlier may be out of date when you write. Dirty reads never happen in PostgreSQL.

Question: Two requests read stock 5, each subtracts one in the application, and both write 4. How do you prevent this?
Answer: Subtract inside the UPDATE with a condition that stock remains, or lock the row with SELECT ... FOR UPDATE before reading. A version column or repeatable read also works, where one of the transactions fails and must be repeated.

Question: What does the error "could not serialize access due to concurrent update" mean, and what should the program do?
Answer: Under repeatable read or serializable, another transaction changed a row after your snapshot was taken, and you tried to change it too. Roll back and run the whole transaction again, including the reads, with a limited number of attempts and a short random pause.

Question: When would you use the serializable level?
Answer: When a rule depends on several rows or on rows that do not exist yet, such as "at least one admin must remain", and placing locks by hand would be difficult. All transactions that touch the data must use it, and the application needs a retry loop.

## Locks, deadlocks and job queues
Somebody runs an `ALTER TABLE` that should take a millisecond, and the whole site stops for four minutes. To understand this, you need to know which locks exist and how they wait. The same knowledge lets you build a job queue in a table.

### Row locks

An `UPDATE` or `DELETE` locks the rows that it changes until the end of the transaction. You can also lock on purpose while reading.

| Clause | Use |
|---|---|
| `FOR UPDATE` | you will change or delete the row |
| `FOR NO KEY UPDATE` | you will change it, but not its key; an ordinary UPDATE takes this lock |
| `FOR SHARE` | the row must not change while you use it |
| `FOR KEY SHARE` | the row must not be deleted; foreign key checks use this |

Plain `SELECT` statements are never blocked by row locks. What should happen when the row is already locked? By default you wait. `NOWAIT` gives an error at once, and `SKIP LOCKED` leaves the row out.

### A job queue

`SKIP LOCKED` turns a table into a queue for many workers.

```sql
CREATE TABLE jobs (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payload  jsonb NOT NULL,
  state    text NOT NULL DEFAULT 'ready',
  run_at   timestamptz NOT NULL DEFAULT '2026-05-01 00:00+00',
  attempts int NOT NULL DEFAULT 0
);
CREATE INDEX jobs_ready_idx ON jobs (run_at, id) WHERE state = 'ready';
INSERT INTO jobs (payload) VALUES ('{"mail": 1}'), ('{"mail": 2}');

UPDATE jobs SET state = 'running', attempts = attempts + 1
WHERE id = (
  SELECT id FROM jobs
  WHERE state = 'ready' AND run_at <= now()
  ORDER BY run_at, id
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, payload, attempts;
```

The result is:

```text
 id |   payload   | attempts
----+-------------+----------
  1 | {"mail": 1} |        1
```

Each worker takes the first job that nobody else holds, without waiting and without taking one twice. If the worker dies after this commit, the job stays in `running`. So add a time when it was taken, and let a cleaner put old ones back to `ready`. A job may then run twice, so it must be idempotent. This design handles hundreds of jobs per second. The table changes a lot, so give it an aggressive autovacuum.

### Table locks

Every statement also takes a lock on the table. Most of them get along with each other.

| Statement | Lock | Blocks |
|---|---|---|
| `SELECT` | ACCESS SHARE | only the last line of this table |
| `INSERT`, `UPDATE`, `DELETE` | ROW EXCLUSIVE | index builds without CONCURRENTLY |
| `CREATE INDEX CONCURRENTLY`, `VACUUM` | SHARE UPDATE EXCLUSIVE | itself and schema changes |
| `CREATE INDEX` | SHARE | all writes |
| most `ALTER TABLE`, `DROP`, `TRUNCATE`, `VACUUM FULL` | ACCESS EXCLUSIVE | everything, also SELECT |

Waiting is a **queue**. A report runs for four minutes. An `ALTER TABLE` comes and waits for it, because it needs the exclusive lock. All later `SELECT` statements now stand behind the `ALTER`, although they would get along with the report. That is why the site stopped. The cure is `SET lock_timeout = '2s'` before such a command, and a retry.

### Who blocks whom?

```sql
SELECT a.pid,
       pg_blocking_pids(a.pid) AS blocked_by,
       now() - a.query_start AS waiting,
       left(a.query, 60) AS query
FROM pg_stat_activity a
WHERE cardinality(pg_blocking_pids(a.pid)) > 0;
```

Follow the chain to the session that blocks and is not blocked itself. `pg_cancel_backend(pid)` stops its current query, and `pg_terminate_backend(pid)` closes the session. The setting `log_lock_waits = on` writes a line whenever a session waits longer than one second.

### Deadlocks

If session A waits for B and B waits for A, PostgreSQL notices after one second (`deadlock_timeout`) and cancels one of them with error 40P01. The log shows both queries. Avoid deadlocks by locking rows in one fixed order, for example `ORDER BY id` in the locking `SELECT`. An `UPDATE` over many rows locks them in the order of its plan, so two mass updates can collide. Retry on this error.

### Advisory locks

Sometimes the thing to protect is not a row, for example "only one server may run the nightly import". An **advisory lock** is a lock on a number that you choose.

```sql
BEGIN;
SELECT pg_try_advisory_xact_lock(4711) AS got_it;
COMMIT;
```

The result is:

```text
 got_it
--------
 t
```

The form with `xact` is released at the end of the transaction. The session form stays until you release it or disconnect, which is dangerous behind a connection pool. `try` returns false at once if somebody else holds the lock.

### Exercise

Two workers run a job that updates the balances of a list of accounts, each in one transaction with one `UPDATE` per account, in the order of the input file. Sometimes one fails with a deadlock. What do you change?

### Solution

The two files have the same accounts in different order, so each worker holds a row that the other one needs. Sort the accounts by id before the loop, so that all workers lock in the same order. Better, load the file into a temporary table and change all rows with one statement, after locking them in order:

```sql
CREATE TABLE accounts (id int PRIMARY KEY, balance int NOT NULL);
CREATE TEMP TABLE changes (id int PRIMARY KEY, amount int NOT NULL);
INSERT INTO accounts VALUES (1, 100), (2, 50);
INSERT INTO changes VALUES (2, 5), (1, -20);

BEGIN;
SELECT 1 FROM accounts WHERE id IN (SELECT id FROM changes) ORDER BY id FOR UPDATE;
UPDATE accounts a SET balance = a.balance + c.amount
FROM changes c WHERE c.id = a.id;
COMMIT;
```

Keep the retry for error 40P01 all the same, since other code may lock in another order.

### Key points

- Row locks last until the end of the transaction, and plain reads ignore them.
- FOR UPDATE SKIP LOCKED makes a table into a safe job queue.
- A waiting ALTER TABLE blocks everything that comes after it, so set lock_timeout.
- Lock rows in a fixed order to avoid deadlocks, and retry on 40P01.

### Questions

Question: An ALTER TABLE that should take a millisecond stops the whole site. How is that possible?
Answer: It needs an ACCESS EXCLUSIVE lock and waits behind a long query on the same table. All new queries line up behind the ALTER, even simple reads. Set a short lock_timeout, so that it gives up quickly, and try again later.

Question: How do you build a job queue in PostgreSQL that several workers can use?
Answer: Each worker selects the next ready row with FOR UPDATE SKIP LOCKED and LIMIT 1, and marks it as running in the same statement. SKIP LOCKED lets workers pass over rows that others hold. Add attempts and a timeout for workers that died, and make the jobs safe to run twice.

Question: How do you find out which session blocks others?
Answer: Query pg_stat_activity with pg_blocking_pids(pid), which returns the sessions that a waiting one depends on. Follow the chain to the one that is not waiting itself. Often it is idle in a transaction. Then cancel its query or terminate it.

Question: What are advisory locks good for?
Answer: For protecting something that is not a row, such as making sure that only one server runs a scheduled task. The application chooses a number, and PostgreSQL only manages the lock. Prefer the transaction form, because it is released by itself, also behind a pool.
