---
title: PostgreSQL
group: data
summary: Design tables, read query plans and understand how rows, locks and vacuum work.
aliases: Postgres, PSQL, PL/pgSQL
---

# Basic

## Types and constraints guard your data
A PostgreSQL table gives each column a type, and constraints add rules on top. `NOT NULL` demands a value, `UNIQUE` blocks duplicates, `CHECK` tests a condition, and `REFERENCES` makes sure the related row exists. The database checks these rules on every write, whichever program sends it. Checks that live only in your app can be skipped by a script, a second service or two requests at the same moment. Store money as `numeric`, not as a float, because floats cannot hold most decimal fractions exactly.

```sql
CREATE TABLE customers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE
);

CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers (id),
  total numeric(10, 2) NOT NULL CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
```

Question: Your app already checks that an email is not taken. Why add a UNIQUE constraint in the database too?
Answer: Two requests can check at the same moment, both see the email as free, and both insert it. The constraint is enforced by the database on every write, so it also covers scripts and other services that skip the app's check.

## Transactions keep changes together
A transaction groups several statements so that all of them take effect or none do. You start it with `BEGIN` and finish with `COMMIT`, or cancel it with `ROLLBACK`. Other sessions do not see your changes until you commit. Without `BEGIN`, each statement is its own transaction. If one statement inside a transaction fails, PostgreSQL refuses further statements until you roll back. Keep transactions short, because the row locks they take are held until the end.

```sql
BEGIN;
UPDATE accounts SET balance = balance - 50 WHERE id = 1;
UPDATE accounts SET balance = balance + 50 WHERE id = 2;
COMMIT;
```

Question: A transfer takes money from one account and adds it to another. What could go wrong if the two updates are not in one transaction?
Answer: If the program or server fails after the first update, the money has left one account but never reached the other. In one transaction, both updates commit together or both are undone.

## Insert or update in one statement
Often you want to add a row if it is new and change it if it already exists. This is called an upsert. `INSERT ... ON CONFLICT` does it in one statement, so two sessions cannot slip between your check and your write. The columns you name after `ON CONFLICT` must have a unique constraint or unique index. The word `excluded` means the row you tried to insert. `RETURNING` hands back the final row, which saves a second query.

```sql
INSERT INTO page_views (page, views)
VALUES ('/pricing', 1)
ON CONFLICT (page)
DO UPDATE SET views = page_views.views + excluded.views
RETURNING page, views;
```

Question: Why is ON CONFLICT safer than running a SELECT first and then choosing between INSERT and UPDATE?
Answer: Between your SELECT and your write, another session can insert the same row, so your insert fails or work is lost. ON CONFLICT relies on a unique index and handles both cases inside one statement.

# Intermediate

## Indexes and the order of columns
An index is an extra sorted structure that lets PostgreSQL find rows without reading the whole table. The default kind is a B-tree, which helps with equality, ranges and sorting. In an index on several columns, order matters. It works best when the query fixes the first columns with equality and then uses a range or a sort on the next one. A query that uses only a later column usually gains little. Every index also takes space and slows down writes, so add one for a query you really run.

```sql
CREATE INDEX orders_customer_created
ON orders (customer_id, created_at DESC);

SELECT id, total
FROM orders
WHERE customer_id = 42
ORDER BY created_at DESC
LIMIT 20;
```

Question: Why does an index on customer_id and then created_at suit this query better than the same columns in the opposite order?
Answer: With customer_id first, all rows for one customer sit together and are already sorted by date, so the first 20 can be read directly. With created_at first, that customer's rows are spread among everyone else's.

## Reading a plan with explain analyze
`EXPLAIN` shows the plan PostgreSQL chose for a query, with its guesses. `EXPLAIN ANALYZE` also runs the query and shows real times and row counts. Read the plan from the most indented steps outward. Compare the estimated rows with the actual rows: when they differ by a large factor, the planner is choosing with bad information, and running `ANALYZE` on the table to refresh its statistics may help. A sequential scan is not always wrong, since it is the fastest way to read a large part of a table. Because `ANALYZE` really runs the statement, wrap an update or delete in a transaction that you roll back.

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS)
DELETE FROM sessions WHERE expires_at < now() - interval '30 days';
ROLLBACK;
```

Question: In a plan, a step was estimated at 10 rows but really returned 500,000. Why does that matter?
Answer: The planner picks join methods and scans from its estimates. A guess that is far too low can make it choose a plan that only suits a few rows, such as a nested loop, so refresh the statistics and look at why the estimate is off.

## Jsonb columns and when to use them
`jsonb` stores JSON in a parsed binary form that you can query and index. It fits data whose shape varies, such as settings or events from another system. `->` returns a JSON value and `->>` returns text. The operator `@>` asks whether the document contains another one, and a GIN index can speed that up. The trap is putting everything in JSON. Fields you filter, join or validate all the time work better as normal columns, where you get types, constraints and good planner statistics.

```sql
CREATE TABLE events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  body jsonb NOT NULL
);
CREATE INDEX events_body ON events USING gin (body);

SELECT id, body ->> 'plan' AS plan
FROM events
WHERE body @> '{"type": "signup"}';
```

Question: When would you move a field out of a jsonb column and into its own column?
Answer: When you filter or join on it often, or need it to follow rules. A real column gives you a type, constraints such as NOT NULL or a foreign key, and better statistics for the planner.

# Advanced

## Row versions, dead rows and vacuum
PostgreSQL uses multiversion concurrency control. An update does not overwrite a row. It writes a new version and marks the old one as ended, so readers holding an older snapshot can still see it. That is why plain reads and writes do not block each other. The cost is dead row versions, which waste space in tables and indexes. `VACUUM`, normally run by autovacuum, makes that space reusable once no running transaction could need those versions. The classic failure is a transaction left open for hours: vacuum cannot remove anything newer than its snapshot, so busy tables grow and slow down.

```sql
SELECT pid, state, now() - xact_start AS open_for, query
FROM pg_stat_activity
WHERE xact_start IS NOT NULL
ORDER BY xact_start;

SELECT relname, n_live_tup, n_dead_tup, last_autovacuum
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC;
```

Question: How can one forgotten open transaction make a busy table grow, even when autovacuum is running?
Answer: Each update leaves an old row version behind. Vacuum may only remove versions that no open transaction could still see, so an old snapshot keeps them all in place and the dead rows pile up.

## Isolation levels and lost updates
The default level is read committed: each statement sees data committed before that statement began. So if you read a value, compute in your app and write the result back, you can overwrite someone else's change. Three fixes are common. Do the math inside the `UPDATE`, lock the row with `SELECT ... FOR UPDATE`, or use a stricter level. Repeatable read keeps one snapshot for the whole transaction and raises an error if you update a row that changed since. Serializable also detects dangerous patterns across several rows. With both stricter levels, your code must be ready to retry the whole transaction.

```sql
BEGIN;
SELECT stock FROM products WHERE id = 7 FOR UPDATE;
UPDATE products SET stock = stock - 1 WHERE id = 7;
COMMIT;
```

Question: Two requests read stock 5, each subtracts one in the app, and both write 4. How can you prevent this?
Answer: Subtract inside the UPDATE statement, or lock the row with SELECT FOR UPDATE before reading it. You can also use repeatable read or serializable, where one transaction gets an error and must be retried.

## Schema changes without blocking traffic
Many forms of `ALTER TABLE` need a lock that blocks all reads and writes. The change may take a moment, but the wait for the lock is the danger: if a long query holds the table, your `ALTER` waits, and every new query queues behind it. Set a short `lock_timeout` and retry. Build indexes with `CREATE INDEX CONCURRENTLY`, which lets writes continue but is slower, cannot run inside a transaction block, and leaves an invalid index to drop if it fails. Add a foreign key or check as `NOT VALID` first, then validate it in a second step that does not block normal writes.

```sql
SET lock_timeout = '2s';
ALTER TABLE orders
  ADD CONSTRAINT orders_total_ok CHECK (total >= 0) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_total_ok;

CREATE INDEX CONCURRENTLY orders_status ON orders (status);
```

Question: An ALTER TABLE that should take a millisecond stops the whole site. How is that possible?
Answer: It needs an exclusive lock and is waiting behind a long query on the same table. New queries then wait behind the ALTER, so everything stops. A short lock_timeout makes it give up quickly so you can retry.
