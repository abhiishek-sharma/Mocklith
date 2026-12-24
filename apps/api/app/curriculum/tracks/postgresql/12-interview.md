---
title: PostgreSQL interview preparation
level: advanced
---

## Quick review and facts that surprise people
An interview about PostgreSQL has three parts in most cases: concepts, tasks at the keyboard, and stories from production. This chapter trains all three. Start with the concepts. The goal is not to recite, but to explain a thing in three sentences, with a reason and an example.

### How a good answer is built

First give the direct answer. Then the reason. Then a case where it matters. For "What is VACUUM?": "It makes the space of dead row versions usable again. PostgreSQL needs it because an update writes a new version and keeps the old one for running transactions. If a forgotten transaction holds an old snapshot, vacuum cannot clean, and the table grows." Then stop. The interviewer will ask further where they want to know more.

If you do not know something, say what you do know and how you would find out: "I have not used BRIN in production. I know that it stores the smallest and largest value per block, so I would check the correlation of the column first."

### The map

| Topic | The sentence to remember |
|---|---|
| Processes | one process per connection, so pool the connections |
| MVCC | updates write new versions, readers and writers do not block each other |
| VACUUM | frees dead versions, old snapshots prevent it |
| WAL | a commit is safe when its log is on disk; replicas and PITR use the same log |
| B-tree | equality first, then range or sort |
| GIN, GiST, BRIN | parts inside values, overlap, huge ordered tables |
| Planner | works with statistics; compare estimated with real rows |
| Isolation | read committed by default; stricter levels need retries |
| Locks | a waiting ALTER TABLE blocks everybody behind it |
| Security | the application is not the owner; RLS with SET LOCAL |
| Backups | replication is no backup; test the restore |

### Facts that surprise people

**A failed statement breaks the transaction.** After an error, every further statement fails with `current transaction is aborted`, until you roll back. Use a savepoint when you expect an error.

**A foreign key has no index of its own.** The deletes of the parent get slow.

**`count(*)` reads.** There is no stored row count, because each transaction can see another number.

**Sequences have gaps**, since they are not part of the transaction.

**`now()` stands still** inside a transaction.

**`timestamptz` stores no zone**, only the moment.

**Unquoted names become lower case.** `"Users"` and `users` are different tables.

**DDL is transactional.** You can create three tables and roll all of it back. Not every database can do this. `CREATE INDEX CONCURRENTLY` and `VACUUM` are exceptions.

**A `CHECK` accepts NULL**, and `UNIQUE` allows many NULL values.

**`char(n)` pads with spaces**, and has no advantage in speed.

### NULL in practice

These rules hold in every SQL database, and interviewers like to combine them.

```sql
CREATE TABLE t (x INTEGER);
INSERT INTO t VALUES (1), (2), (NULL);

SELECT count(*) AS all_rows, count(x) AS known, sum(x) AS total FROM t;
SELECT count(*) AS not_one FROM t WHERE x <> 1;
SELECT count(*) AS outside FROM t WHERE x NOT IN (1, NULL);
SELECT coalesce(max(x), 0) AS biggest FROM t WHERE x > 5;
```

Output:
```text
all_rows | known | total
3 | 2 | 3
not_one
1
outside
0
biggest
0
```

The row with NULL fails `x <> 1`. The list with a NULL makes `NOT IN` useless. An aggregate over no rows returns one row with NULL, which `coalesce` turns into 0.

### Compared with MySQL

This question comes often. Be fair, and speak about what you know.

| Point | PostgreSQL | MySQL with InnoDB |
|---|---|---|
| Table storage | heap, separate indexes | sorted by the primary key |
| Old row versions | in the table, cleaned by vacuum | in a separate undo log |
| Default isolation | read committed | repeatable read |
| Connections | a process each | a thread each |
| Index types | many, also partial and on expressions | mainly B-tree, plus full text and spatial |
| Schema changes in a transaction | yes | no, each commits by itself |

### Exercise

Explain in at most four sentences each, without looking: what happens on disk during an `UPDATE` and its commit, and why an index-only scan can be slow.

### Solution

The update writes a new row version into a page in the shared buffers, marks the old version as ended, and adds entries to the indexes unless it is a HOT update. All of this is recorded in the WAL. The commit flushes the WAL to disk, and only then does the client get its answer. The changed pages reach the data files later, at a checkpoint.

An index entry does not say whether its row version is visible. An index-only scan therefore checks the visibility map, and for pages that are not marked it must read the table. After many changes without a vacuum, most pages are not marked, so there are many heap fetches. A vacuum fixes it.

### Key points

- Answer directly, give the reason, name a case, and stop.
- Say honestly what you have not used, and how you would find out.
- Most deep questions lead back to MVCC, WAL, statistics or locks.
- Know a few differences to MySQL without calling either one bad.

### Questions

Question: What makes PostgreSQL different from other relational databases?
Answer: Its extensibility, with own types, operators, index types and extensions, its close following of the SQL standard, transactional DDL, and features such as jsonb, ranges, exclusion constraints and row level security. Its MVCC keeps old versions in the table, which makes vacuum an important topic.

Question: After an error in the middle of a transaction, the next SELECT also fails. Why?
Answer: PostgreSQL marks the transaction as aborted and refuses everything until ROLLBACK. This prevents half finished work from being committed. If an error is expected, set a savepoint before the statement and roll back to it.

Question: Can you roll back a CREATE TABLE in PostgreSQL?
Answer: Yes. DDL is transactional, so a migration with several changes is applied completely or not at all. Exceptions are commands that cannot run in a transaction block, such as CREATE INDEX CONCURRENTLY, VACUUM and CREATE DATABASE.

Question: How do you explain MVCC to someone who knows only locks?
Answer: Instead of making readers wait for a writer, the database keeps the old version of the row for them. Each query has a snapshot that says which versions it may see. Only two writers of the same row wait. The price is that old versions must be removed later, which is the job of vacuum.

Question: What is the difference between a clustered index in MySQL and the CLUSTER command in PostgreSQL?
Answer: InnoDB keeps the table sorted by the primary key at all times. CLUSTER in PostgreSQL rewrites the table once in the order of an index, with an exclusive lock, and later changes do not keep that order. The table remains a heap.

## Tasks at the keyboard
Now the practical part. Each task is typical for an interview of 45 minutes. Read the task, think about ties and NULL, write your solution, and compare it. The solutions with an Output also run in SQLite, so you can practice anywhere. The others show tools that only PostgreSQL has.

### How to work in the interview

- Ask how large the tables are, which columns are unique, and what should happen with ties.
- Start with a version that is simple and right. Then speak about speed.
- Name the index that you would create, with the order of its columns and the reason.
- If you use a feature of PostgreSQL such as `DISTINCT ON`, say that it is one, and how you would write it in standard SQL.

### What is tested

| Task | They want to see |
|---|---|
| the newest row per group | `DISTINCT ON` or `ROW_NUMBER`, and the index |
| a safe counter or stock | one `UPDATE` with a condition, not read and write |
| no overlap | range and exclusion constraint |
| a report with gaps | `generate_series` and a left join |
| data in JSON | operators, casts, the right index |
| delete duplicates | window function, and the unique index afterwards |

### Five patterns to know by heart

**Upsert.** `INSERT ... ON CONFLICT (key) DO UPDATE SET n = t.n + excluded.n`. Mention that it needs a unique index, and that it avoids the race between a check and a write.

**Queue.** `SELECT ... WHERE state = 'ready' ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1`, inside an `UPDATE` that marks the job. Mention what happens when a worker dies.

**Keyset paging.** `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20`, with an index on both columns. Mention that `OFFSET` reads and throws away all the rows before.

**Complete time axis.** Left join the data to `generate_series(start, stop, '1 day')`, and group by the day of the series and not by the day of the data. Here is the whole pattern once, because the details are easy to get wrong:

```sql
CREATE TABLE orders (id int, created_at timestamptz, total int);
INSERT INTO orders VALUES
  (1, '2026-05-01 09:00+00', 40), (2, '2026-05-03 10:00+00', 25);

SELECT d.day::date, count(o.id) AS orders, coalesce(sum(o.total), 0) AS total
FROM generate_series(timestamptz '2026-05-01 00:00+00', '2026-05-03 00:00+00',
                     '1 day') AS d(day)
LEFT JOIN orders o
  ON o.created_at >= d.day AND o.created_at < d.day + interval '1 day'
GROUP BY d.day
ORDER BY d.day;
```

The result is:

```text
    day     | orders | total
------------+--------+-------
 2026-05-01 |      1 |    40
 2026-05-02 |      0 |     0
 2026-05-03 |      1 |    25
```

The join condition is a half open range, so an index on `created_at` can be used. `count(o.id)` gives 0 for the empty day, where `count(*)` would give 1.

**Safe decrement.** `UPDATE stock SET qty = qty - 1 WHERE sku = $1 AND qty > 0 RETURNING qty`. No row back means sold out. Mention that reading first and writing later loses updates.

For each pattern, be ready for the next question: what if two sessions do this at the same moment? The answer is nearly always a unique index, a row lock or a single statement.

### Exercise

`logins(user_id, at, ok)` records attempts. Return users whose last three attempts all failed. Users with fewer than three attempts do not count.

### Solution

```sql
CREATE TABLE logins (user_id INTEGER, at INTEGER, ok INTEGER);
INSERT INTO logins VALUES
  (1, 10, 1), (1, 20, 0), (1, 30, 0), (1, 40, 0),
  (2, 10, 0), (2, 20, 0), (2, 30, 1), (3, 10, 0), (3, 20, 0);

SELECT user_id
FROM (
  SELECT user_id, ok,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC) AS n
  FROM logins
) AS recent
WHERE n <= 3
GROUP BY user_id
HAVING COUNT(*) = 3 AND SUM(ok) = 0;
```

Output:
```text
user_id
1
```

User 3 has only two attempts, and the count excludes them. An index on `(user_id, at DESC)` helps. In PostgreSQL, `ok` would be a boolean, and the condition `NOT bool_or(ok)`.

### Exercise

`stock(sku, qty)` and an order with several items. Write one statement for PostgreSQL that lowers the stock for all items of the order, but only if **every** item is available. Then name the condition that the program must check.

### Solution

```sql
CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0));
INSERT INTO stock VALUES ('pen', 5), ('cup', 1);

BEGIN;
WITH wanted (sku, n) AS (VALUES ('pen', 2), ('cup', 3)),
locked AS (
  SELECT s.sku, s.qty, w.n
  FROM stock s JOIN wanted w USING (sku)
  ORDER BY s.sku
  FOR UPDATE OF s
)
UPDATE stock s SET qty = s.qty - l.n
FROM locked l
WHERE s.sku = l.sku
  AND (SELECT bool_and(qty >= n) AND count(*) = 2 FROM locked)
RETURNING s.sku, s.qty;
ROLLBACK;

SELECT * FROM stock ORDER BY sku;
```

```text
 sku | qty
-----+-----

 sku | qty
-----+-----
 cup |   1
 pen |   5
```

Three cups are not there, so no row is changed at all. The rows are locked in a fixed order, which avoids deadlocks. The program compares the number of returned rows with the number of items, and rolls back if they differ. The `CHECK` is a last protection. A simpler and equally good answer is one `UPDATE ... AND qty >= n` per item in a transaction, with a rollback at the first that changes no row.

### Exercise

`events(id, body jsonb)` holds `{"type": "order", "user": 7, "total": 50}` and similar. Return the total per user for the type "order", from users with more than 60. Which index would you create?

### Solution

```sql
CREATE TABLE events (id int PRIMARY KEY, body jsonb NOT NULL);
INSERT INTO events VALUES
  (1, '{"type": "order", "user": 7, "total": 50}'),
  (2, '{"type": "order", "user": 7, "total": 30}'),
  (3, '{"type": "login", "user": 7}'),
  (4, '{"type": "order", "user": 8, "total": 20}');

SELECT (body ->> 'user')::int AS user_id,
       sum((body ->> 'total')::numeric) AS total
FROM events
WHERE body @> '{"type": "order"}'
GROUP BY 1
HAVING sum((body ->> 'total')::numeric) > 60;

CREATE INDEX events_body_idx ON events USING gin (body jsonb_path_ops);
```

```text
 user_id | total
---------+-------
       7 |    80
```

The GIN index serves `@>`. If orders are most of the rows, no index helps this report. Then say that `type`, `user` and `total` are asked for so often that they should be columns.

### Exercise

`rides(id, driver_id, status, city)`. For each city, show the number of rides, the percent that was cancelled with one decimal, and only cities with at least 3 rides.

### Solution

```sql
CREATE TABLE rides (id INTEGER, driver_id INTEGER, status TEXT, city TEXT);
INSERT INTO rides VALUES
  (1, 1, 'done', 'Pune'), (2, 1, 'cancelled', 'Pune'), (3, 2, 'done', 'Pune'),
  (4, 3, 'done', 'Goa'), (5, 3, 'cancelled', 'Goa');

SELECT city,
       COUNT(*) AS rides,
       ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'cancelled') / COUNT(*), 1)
         AS cancelled_percent
FROM rides
GROUP BY city
HAVING COUNT(*) >= 3;
```

Output:
```text
city | rides | cancelled_percent
Pune | 3 | 33.3
```

`100.0` keeps the division from being a whole number division. This detail is watched for.

### Exercise

`salaries(person, valid_from, amount)` has a row for each change. Write a query that shows each person's current salary on 2026-06-01 and the change against the one before it, in percent.

### Solution

```sql
CREATE TABLE salaries (person text, valid_from date, amount numeric);
INSERT INTO salaries VALUES
  ('Asha', '2025-01-01', 100), ('Asha', '2026-01-01', 120),
  ('Asha', '2026-09-01', 150),
  ('Ben', '2026-02-01', 90);

SELECT DISTINCT ON (person) person, amount,
       round(100 * (amount / previous - 1), 1) AS change_percent
FROM (
  SELECT person, valid_from, amount,
         lag(amount) OVER (PARTITION BY person ORDER BY valid_from) AS previous
  FROM salaries
) AS s
WHERE valid_from <= '2026-06-01'
ORDER BY person, valid_from DESC;
```

```text
 person | amount | change_percent
--------+--------+----------------
 Asha   |    120 |           20.0
 Ben    |     90 |           NULL
```

The change in September lies in the future and is left out. `lag` is worked out in the inner query, so the filter outside does not disturb it. In standard SQL, use `ROW_NUMBER` in place of `DISTINCT ON`.

### Exercise

A table `payments(id, customer_id, paid_at, amount)` has 100 million rows. This query is slow. Improve the query and suggest an index.

```sql
SELECT * FROM payments
WHERE to_char(paid_at, 'YYYY-MM') = '2026-03' AND customer_id = 7
ORDER BY paid_at DESC;
```

### Solution

```sql
SELECT id, paid_at, amount FROM payments
WHERE customer_id = 7
  AND paid_at >= '2026-03-01' AND paid_at < '2026-04-01'
ORDER BY paid_at DESC;

CREATE INDEX CONCURRENTLY payments_customer_paid_idx
ON payments (customer_id, paid_at);
```

The function on `paid_at` prevented the use of an index. The range keeps the column bare. The index has the equality first and then the range, and read backwards it also delivers the order, so there is no sort. Built with `CONCURRENTLY`, it does not stop the writes.

### Key points

- Ask about size, uniqueness and ties before you write.
- Give the simple right answer first, and then the index and the edge cases.
- Say when you use a feature that only PostgreSQL has.
- Watch for whole number division, functions on columns and read-then-write.

### Questions

Question: How would you explain your choice between DISTINCT ON and ROW_NUMBER?
Answer: Both give the newest row per group. DISTINCT ON is shorter and works only in PostgreSQL. ROW_NUMBER is standard and can return more than one row per group. With an index on the group and the time, both can avoid a sort, and for few groups with many rows a LATERAL join is the fastest.

Question: An interviewer asks you to make a query faster. What do you ask before you change anything?
Answer: How large the tables are, which indexes exist, how often the query runs, and what the plan with ANALYZE and BUFFERS shows. Then I look for the step with the most time or the largest wrong estimate, and I change one thing.

Question: Why is it better to write `amount >= 100` in the query than to filter the rows in the program?
Answer: The database can use an index or at least drop rows early, and only the result travels over the network. The program would have to receive and hold all rows. It is also right under concurrent changes, because the check happens in the same snapshot.

## Production scenarios and a study plan
For a middle or senior role, the most important questions begin with "Imagine that ...". There is no single right answer. The interviewer looks at how you think: do you look before you act, do you limit the damage, and do you prevent the next time?

### A frame for every scenario

1. **Clarify.** What do users see? Since when? What changed?
2. **Look.** Name the exact view, log or command.
3. **Limit the damage** with the smallest safe step.
4. **Find the cause.**
5. **Fix it, and prevent it** with a setting, an alert or a rule.

Speak in this order, and even an unknown problem sounds under control.

### From the symptom to the first look

| Symptom | Look at | Usual cause |
|---|---|---|
| everything hangs suddenly | `pg_blocking_pids`, wait events | a migration that waits for a lock, an open transaction |
| one query became slow | its plan, `last_analyze` | old statistics, more data, a generic plan |
| slow only at peak time | active sessions, processor, pool | too many connections, no cache |
| table grows, rows do not | oldest transaction, slots | vacuum is held back |
| disk fills with WAL | slots, `pg_stat_archiver` | a dead replica, a failing archive command |
| `too many clients` | sessions per application | pools too large, connections that are not returned |
| deletes are slow | foreign keys of the children | a missing index on the referencing column |
| replica far behind | `pg_stat_replication`, long queries there | network, disk, a conflict with a report |
| error 40P01 | the log with both queries | rows locked in different order |
| error 40001 | isolation level | normal at strict levels, no retry |

Learn the table by covering the two right columns. In the interview, name the view first and the cause second, since the view shows that you have done this before.

### What weak answers have in common

They begin with a fix: "I would add an index", "I would restart it", "I would raise the limit". A restart does free locks and connections, but it also removes the evidence, empties the cache and cuts off everybody. Say that you would avoid it, and when it would be justified: when nobody can log in any more, for example.

The second weakness is certainty. "It is surely autovacuum" sounds wrong even if it is right. Say "I would first check whether ..., because ...". You show a way of working, and that is what the question is about.

### Questions that you can ask

At the end you are asked whether you have questions. Good ones show experience: How large is the database, and how fast does it grow? When was the last restore test? Who runs the migrations, and how? What was the last incident with the database, and what did you change afterwards? The answers also tell you what your work would look like.

### Exercise

"Since this morning, the main table grows by 10 GB an hour, although the number of rows is the same. The disk will be full tonight." Work through it aloud, and then compare.

### Solution

1. More space with the same rows means dead rows that are not cleaned. Many updates plus something that holds an old snapshot is the likely reason.
2. I look at `pg_stat_activity`, sorted by `xact_start`, for an old transaction. I also look at `pg_replication_slots` for a slot that is behind, at `pg_prepared_xacts`, and at `n_dead_tup` for the table.
3. If I find a session that has been idle in a transaction since the morning, I ask its owner if possible, and terminate it. If the disk is close to full, I also free space in other places or enlarge it. I do not delete WAL files.
4. Then I run `VACUUM (VERBOSE)` on the table and see that the dead rows are removed. The growth stops, because new versions use the free space.
5. The file stays large. If that is a problem, I plan `pg_repack`. To prevent it, I set `idle_in_transaction_session_timeout`, add an alert for transactions older than some minutes, and look at what program left the transaction open.

### Exercise

"We want to delete all data of a customer who left: 40 million rows in 12 tables, on a live system." How do you do it?

### Solution

I find out the order of the tables from the foreign keys, children first, and check that each foreign key column has an index. I first run the conditions as a count on a replica, to know the numbers. Then a script deletes in batches of some thousand rows, chosen by primary key, with a commit after each, a short pause, and a check of the replication lag. It can be stopped and started again. Autovacuum gets a lower threshold on these tables for that time. Before the start I make sure that a tested backup exists, and I ask whether some records, such as invoices, must be kept by law. In the end I count again. If deleting whole customers happens often, I would suggest partitions by customer group, or separate schemas for very large ones.

### Exercise

"Design the storage for 50,000 devices that send a value every 10 seconds. We need charts for the last day and monthly reports. Raw data can go after 90 days."

### Solution

That is 5,000 rows per second and more than 400 million a day, so I plan for writes and for deletion. The raw table has the device, the time and the value, with small types, and is partitioned by day. Dropping a partition removes old data at once. Writers collect values and insert them with `COPY` or multi-row inserts, not one by one. The index is `(device_id, at)` for the chart of one device. For questions over time only, a BRIN index on the time is enough.

The charts and reports must not read raw data. A job builds a table with the minimum, maximum, average and count per device and hour, and from that one per day. Averages of averages would be wrong, so I store the sum and the count. If one server is not enough, or compression becomes important, I would look at TimescaleDB or a column store. I would test with real numbers before that.

### Exercise

"After the release, one endpoint sometimes returns error 40001." What is it, and what do you tell the team?

### Solution

It is a serialization failure. The release probably set a transaction to repeatable read or serializable. Two transactions touched the same data, and PostgreSQL canceled one to keep the promise of the level. It is not a defect of the database. The program must roll back and repeat the whole transaction, including its reads, a few times with a short random pause. If the code calls other services inside the transaction, that must move out, because it would happen twice. If the errors are frequent, I check whether the transactions are short, whether they read more rows than they need because an index is missing, and whether one `UPDATE` with a condition would do the job at the default level.

### A plan for the last week

| Day | Do |
|---|---|
| 1 | Types, constraints, `ON CONFLICT`, `RETURNING`; write ten queries without help |
| 2 | Indexes: design five for given queries and check them with EXPLAIN |
| 3 | Read plans: break the statistics on purpose and repair them |
| 4 | MVCC, vacuum, isolation: two psql windows side by side |
| 5 | Backup and restore, a replica in two containers, a failover |
| 6 | Migrations, pooling, row level security, monitoring |
| 7 | Explain ten topics aloud, and prepare two stories of your own |

Day 4 deserves special care. Open two psql sessions, start a transaction in each, and look at what blocks and what does not. Reading about locks is not the same as seeing a session hang.

### Your own stories

Prepare two real situations: a slow query that you fixed, and something that went wrong. For each, know the size of the data, what you measured, what you changed and the result in numbers. For the failure, say what you learned and what you changed afterwards. If you have no job experience yet, use the project of the last chapter. You loaded 196,000 tickets, saw 1,950 rows thrown away in the plan, and removed the sort with a partial index. That is a true story with numbers.

### Key points

- Clarify, look, limit the damage, find the cause, prevent it.
- Name the exact view or command, not only "I would check the logs".
- Say what you would not do, such as deleting WAL files or raising max_connections.
- Practice with two sessions side by side, and prepare stories with numbers.

### Questions

Question: The database server is at 100 percent processor load. What do you do?
Answer: Look at pg_stat_activity for the number of active sessions and at their queries. If many run the same statement, check what was released and look at its plan. If the count of active sessions is far above the number of cores, the pool is too large. In an emergency, cancel the worst queries or turn off the feature, and then fix the index or the query.

Question: How would you move a 500 GB database to another provider with little interruption?
Answer: With logical replication: create the schema at the target, publish all tables, subscribe, and wait until the copy has caught up. Compare counts and samples. Then stop writes briefly, let the last changes arrive, set the sequences, and switch the connection. Before that, check extensions, roles, large objects and that each table has a primary key.

Question: A developer wants to store everything in one jsonb column to avoid migrations. What do you say?
Answer: Migrations do not disappear, they move into the code, because old and new shapes of the documents exist side by side. You lose types, foreign keys, good statistics and small updates. I would use columns for the known fields that are queried and one jsonb column for what really varies.

Question: When is PostgreSQL not the right choice?
Answer: For a pure cache, a store in memory is simpler and faster. For analytics over billions of rows with few columns, a column store reads far less. For writes beyond what one primary server can take, a distributed system may be needed. For most applications, PostgreSQL carries much further than people expect, so measure first.

Question: What do you check before you approve a migration from a colleague?
Answer: Which locks it takes and for how long, whether it rewrites or scans a large table, whether lock_timeout is set, and whether indexes are built concurrently. Whether old and new code both work during the deployment, how the backfill is done, how it was tested with realistic data, and how to go back.

Question: How do you prove that a backup is good?
Answer: Only by restoring it. A regular job restores the latest backup to an empty server, checks the row counts and the newest records, and records how long it took. An alert fires if the backup is missing, old or unusually small. A backup that was never restored is only a hope.

Question: Two teams share one database, and their queries disturb each other. What are your options?
Answer: Separate roles with own timeouts, connection limits and work_mem, so that one team cannot take everything. Reports can go to a replica. A pooler can hold a pool per team. In the long run, give each team its own schema with clear rights, or its own database when they do not need to join their data.
