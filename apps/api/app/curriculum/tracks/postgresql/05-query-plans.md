---
title: Query plans and the planner
level: intermediate
---

## Reading EXPLAIN ANALYZE
A report takes eleven seconds. Is it the join, the sort, a missing index, or the disk? Do not guess. PostgreSQL shows you every step it took, with the time and the number of rows. Reading this output is the skill that separates people who tune databases from people who try things.

### The forms of EXPLAIN

- `EXPLAIN query` shows the chosen plan with estimates. It does not run the query.
- `EXPLAIN ANALYZE query` runs it and adds real times and row counts.
- `EXPLAIN (ANALYZE, BUFFERS) query` also shows how many pages were read. Since version 18, `ANALYZE` includes the buffers by default.

`ANALYZE` really runs the statement. For a change, use a transaction: `BEGIN; EXPLAIN ANALYZE DELETE ...; ROLLBACK;`.

### An example, line by line

Create a second table next to `orders` from the first chapter:

```sql
CREATE TABLE IF NOT EXISTS customers (
  id int PRIMARY KEY, name text NOT NULL, country text NOT NULL
);
INSERT INTO customers
SELECT n, 'Customer ' || n, CASE WHEN n % 7 = 0 THEN 'IN' ELSE 'DE' END
FROM generate_series(1, 5000) AS n
ON CONFLICT DO NOTHING;
ANALYZE customers;

EXPLAIN (ANALYZE, BUFFERS)
SELECT c.name, sum(o.total)
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE c.country = 'IN' AND o.created_at >= '2026-05-01'
GROUP BY c.name
ORDER BY 2 DESC
LIMIT 3;
```

The plan, with the less important lines removed:

```text
Limit  (cost=4182..4182 rows=3) (actual time=26.860..26.867 rows=3 loops=1)
  Buffers: shared hit=1503
  ->  Sort  (rows=714) (actual time=26.858..26.864 rows=3)
        Sort Method: top-N heapsort  Memory: 25kB
        ->  HashAggregate  (rows=714) (actual time=26.460..26.686 rows=714)
              ->  Hash Join  (rows=3840) (actual time=17.065..24.920 rows=3878)
                    Hash Cond: (o.customer_id = c.id)
                    ->  Seq Scan on orders o  (rows=26892)
                          (actual time=16.349..20.388 rows=27201)
                          Filter: (created_at >= '2026-05-01 ...')
                          Rows Removed by Filter: 172799
                          Buffers: shared hit=1471
                    ->  Hash  (rows=714) (actual time=0.691..0.692 rows=714)
                          ->  Seq Scan on customers c  (rows=714)
                                Filter: (country = 'IN'::text)
Execution Time: 26.930 ms
```

A plan is a tree. Each arrow is a step, called a **node**. The most indented nodes run first and hand their rows up. Here, the customers from India go into a hash table. The orders since May are read, and each one looks up its customer in the hash. The result is grouped, sorted and cut.

### The numbers

| Part | Meaning |
|---|---|
| `cost=4182..4182` | the planner's estimate for the first row and for all rows, in its own units |
| `rows=3840` in the first bracket | estimated number of rows |
| `actual time=17.065..24.920` | milliseconds until the first and until the last row, including the nodes below |
| `rows=3878` in the second bracket | real number of rows, per loop |
| `loops=1` | how often the node ran |
| `shared hit` / `read` | pages found in the shared buffers / fetched from the system |

Two rules avoid mistakes. The time of a node **includes** its children. The join ended at 24.920, but 20.388 of that belongs to the scan of the orders, so the join itself is cheap. And with `loops` above 1, time and rows are averages per loop. Multiply them.

### What to look for

1. **The node with the largest own time.** Here it is the sequential scan on `orders`, with about three quarters of the total.
2. **A gap between estimated and real rows.** 3840 and 3878 are close, so this plan was chosen with good information. A factor of 10 or more is a warning.
3. **`Rows Removed by Filter`.** 172,799 rows were read for nothing. An index on `created_at` would help if the range is a small part of the table.
4. **`Sort Method: external merge  Disk: ...`.** The sort did not fit in memory.
5. **`Heap Fetches`** in index-only scans, and **`loops`** with large numbers.

### Common nodes

| Node | Does |
|---|---|
| Nested Loop, Hash Join, Merge Join | the three ways to join |
| HashAggregate, GroupAggregate | grouping with a hash table, or on sorted input |
| Materialize, Memoize | keep rows for reuse; keep results of repeated lookups |
| Gather, Gather Merge | collect rows from parallel workers |
| Append | puts together several parts, such as partitions or a UNION ALL |
| CTE Scan, Subquery Scan | reads the result of a part of the query |

### Fair measurements

Run the query several times. The first run may read from disk (`read`), and the next ones from memory (`hit`). Use a database with a realistic size and real distributions of values, because with a hundred rows, every plan is a sequential scan. And use the same parameters as the slow request: one customer may have 40 orders and another two million.

`EXPLAIN ANALYZE` does not include the time to send the rows to the client. The extension `auto_explain` writes the plans of slow queries to the log, so you can catch a problem that happens only at night.

### Exercise

In a plan you see this:

```text
Nested Loop  (rows=12) (actual time=0.05..9100 rows=52000 loops=1)
  ->  Seq Scan on tasks t  (rows=12) (actual time=0.02..15 rows=52000 loops=1)
  ->  Index Scan using users_pkey on users u
        (rows=1) (actual time=0.17..0.17 rows=1 loops=52000)
```

Where does the time go, and why did the planner choose this?

### Solution

The inner index scan takes only 0.17 ms, but it ran 52,000 times, which is about 8.8 seconds of the 9.1. The planner expected 12 rows from `tasks`, and for 12 lookups a nested loop is ideal. With 52,000 rows, a hash join that reads `users` once would be better. So the join is not the cause. The wrong estimate for `tasks` is. Run `ANALYZE tasks` and look at its filter.

### Key points

- EXPLAIN shows estimates, and EXPLAIN ANALYZE runs the query and shows the truth.
- Read from the most indented node outward. Times include the children and must be multiplied by loops.
- Compare estimated rows with real rows first, because bad estimates cause bad plans.
- Test with realistic data and the real parameters.

### Questions

Question: What is the difference between EXPLAIN and EXPLAIN ANALYZE?
Answer: EXPLAIN only plans the query and shows estimated costs and rows. EXPLAIN ANALYZE runs it and adds the real times, row counts and loops. Because it runs the statement, wrap changes in a transaction and roll back.

Question: What does cost mean in a plan?
Answer: It is the planner's estimate in units without a name, where reading one page in order is 1.0 by default. The first number is the cost until the first row, and the second the total. It is used to compare plans for one query and is not a time in milliseconds.

Question: A node shows actual time 0.2 ms, rows 1 and loops 100000. How much time did it take?
Answer: About 20 seconds, because time and rows are averages per loop. This is a typical nested loop problem: each lookup is quick, but there are far too many of them.

Question: The same query takes 5 seconds the first time and 50 ms the second. Why?
Answer: The first run read the pages from disk, and they are then in the shared buffers or in the cache of the operating system. With the BUFFERS option you see read turn into hit. The question is then whether the data used every day fits in memory, or whether the query reads more pages than it needs.

## Statistics and how the planner estimates
The planner never looks at your data when it plans a query. It looks at a small summary that was collected earlier. When the summary is right, plans are good. When it is wrong or missing, the planner makes a reasonable choice for data that does not exist.

### What is collected

`ANALYZE` reads a random sample of rows, 30,000 by default, and stores a description of each column. Autovacuum runs it when about 10 percent of a table has changed. You can read the result:

```sql
SELECT attname, n_distinct, most_common_vals, most_common_freqs
FROM pg_stats
WHERE tablename = 'orders' AND attname = 'status';
```

For the orders table, this shows two values, with `paid` at about 0.98 and `open` at about 0.02.

- `n_distinct`: number of different values. A negative number is a share of the rows: -1 means unique.
- `most_common_vals` and `most_common_freqs`: the most frequent values and their shares.
- `histogram_bounds`: limits that cut the other values into equal parts.
- `null_frac`: the share of NULL.
- `correlation`: how well the order on disk follows the values.

For `status = 'open'`, the planner takes 0.02 times 200,000 rows and expects about 4,000. For a range, it reads the histogram.

### Where estimates fail

**Old statistics.** After a big load, the table still looks empty to the planner. Run `ANALYZE` at the end of each load job.

**Columns that depend on each other.** The planner multiplies the shares of two conditions, as if they had nothing to do with each other.

```sql
CREATE TABLE addresses AS
SELECT n AS id, 'city' || n % 100 AS city, 'country' || n % 10 AS country
FROM generate_series(1, 100000) n;
ANALYZE addresses;
EXPLAIN SELECT * FROM addresses WHERE city = 'city7' AND country = 'country7';

CREATE STATISTICS addresses_city_country (dependencies, ndistinct)
ON city, country FROM addresses;
ANALYZE addresses;
EXPLAIN SELECT * FROM addresses WHERE city = 'city7' AND country = 'country7';
```

The result is:

```text
Seq Scan on addresses  (cost=0.00..2156.00 rows=98 width=19)
  Filter: ((city = 'city7') AND (country = 'country7'))

Seq Scan on addresses  (cost=0.00..2156.00 rows=1017 width=19)
  Filter: ((city = 'city7') AND (country = 'country7'))
```

Every row of `city7` is in `country7`, so 1000 rows match. The first plan expects about 100, which is 1 percent times 10 percent. **Extended statistics** tell the planner about the connection, and the second estimate is right. A factor of ten is harmless in this query. In a join of six tables, such errors multiply.

**Functions and expressions.** For `created_at::date = '2026-03-01'` the planner knows nothing and assumes a fixed 0.5 percent. Use a range on the bare column, or create an expression index or `CREATE STATISTICS` on the expression, so that statistics exist.

**A few very frequent values.** The list of common values has 100 entries by default. If you have 2,000 customers of very different size, increase the detail for that column: `ALTER TABLE orders ALTER COLUMN customer_id SET STATISTICS 1000`, and then `ANALYZE`.

### Prepared statements and generic plans

When a program prepares a statement, PostgreSQL makes a plan for the real values in the first five executions. Then it compares their average cost with a **generic plan** that works for any value. If the generic one does not look more expensive, it is used from then on. With uneven data, this can go wrong: the plan is right for most customers and terrible for the biggest one. The sign is a query that is fast in psql and slow from the application. Test it with `SET plan_cache_mode = force_custom_plan`.

### Cost settings

The planner adds up costs for pages and rows. Two settings deserve attention.

| Setting | Default | Advice |
|---|---|---|
| `random_page_cost` | 4 | for SSDs, a value near 1.1 fits better and favors indexes |
| `effective_cache_size` | 4 GB | set it to about half to three quarters of the memory; it reserves nothing, it only informs the planner |

There are switches such as `enable_nestloop` and `enable_seqscan`. Use them in a session to see what the other plan would cost and how long it would take. Do not turn them off for the whole server.

### No hints, on purpose

PostgreSQL has no built-in hints that force an index. The idea is to fix the cause: statistics, indexes, or the way the query is written. The extension `pg_hint_plan` exists for emergencies.

### Exercise

After a nightly import of 5 million rows into `measurements`, the first morning report takes 30 minutes. At noon the same report takes 20 seconds. Explain, and fix it.

### Solution

Directly after the import, the statistics describe the old state. The newest day is not in the histogram at all, so the planner expects almost no rows for it and picks a nested loop. Later, autovacuum runs `ANALYZE`, and the plan becomes a hash join. Add `ANALYZE measurements` as the last step of the import job. If the table is very large, lower `autovacuum_analyze_scale_factor` for it as well.

### Key points

- The planner estimates rows from statistics that ANALYZE collects from a sample.
- Run ANALYZE after big loads.
- CREATE STATISTICS fixes estimates for columns that depend on each other.
- A generic plan can explain why the application is slow while psql is fast.

### Questions

Question: What does ANALYZE do, and how does it differ from VACUUM?
Answer: ANALYZE reads a sample of the rows and stores statistics for the planner. VACUUM removes dead row versions so that their space can be used again. Autovacuum starts both, each with its own threshold, and VACUUM ANALYZE runs them together.

Question: The planner expects 100 rows for `city = 'X' AND country = 'Y'` but finds 1000. Why, and what can you do?
Answer: It multiplies the two shares as if the columns were independent, but the city determines the country. Create extended statistics on both columns with CREATE STATISTICS and run ANALYZE, so that the planner knows the dependency.

Question: A query is fast in psql with a literal value but slow from the application. What could be the reason?
Answer: The application uses a prepared statement, and after several executions PostgreSQL may use a generic plan that does not know the value. For uneven data, that plan can be bad. Other reasons are a parameter with another type, or a different search_path or setting. Test with plan_cache_mode set to force_custom_plan.

Question: Should you set enable_seqscan to off in production to force index use?
Answer: No. It makes every plan with a scan look very expensive, also where a scan is best. It is a tool for tests in one session. In production, fix the statistics, the index or the query, and set random_page_cost to fit the storage.

## Joins, sorts, memory and parallel work
Two queries return the same rows. One needs a second, the other a minute. Often the difference is how the rows are joined, and whether the work fits in memory. This lesson looks at the machines behind the plan nodes.

### The three joins in PostgreSQL

**Nested loop.** For each outer row, look up the matches in the inner table. With 10 outer rows and an index on the inner side, nothing is faster. With 100,000 outer rows, it is usually slow. It is the only method that works for conditions without an equality, such as overlapping ranges.

**Hash join.** Read the smaller input and build a hash table in memory. Then read the larger input once and look up each row. It is the usual choice for large joins, needs an equality, and needs no index.

**Merge join.** Both inputs are sorted by the join key and are read side by side. It is good when both come sorted from an index, or when the result must be sorted anyway.

The node **Memoize** makes nested loops better. It remembers the results of earlier lookups. If 200,000 orders belong to 5,000 customers, only 5,000 lookups are needed.

### Work memory

Sorts and hash tables use memory up to `work_mem`, 4 MB by default. Above that, PostgreSQL writes temporary files. This is correct but slow.

```sql
EXPLAIN ANALYZE SELECT * FROM orders ORDER BY total;
SET work_mem = '64MB';
EXPLAIN ANALYZE SELECT * FROM orders ORDER BY total;
```

The lines to look at, from the two plans:

```text
Sort Method: external merge  Disk: 8240kB
Sort Method: quicksort  Memory: 17082kB
```

The sort needed 8 MB on disk, and 17 MB in memory, since rows in memory have extra overhead. For a hash join, look at `Batches`. `Batches: 1` means that all fit in memory. `Batches: 16` means that it was split and written to files.

> `work_mem` counts for each sort or hash of each query, and for each parallel worker, not for each connection. With 200 connections and 256 MB, a busy moment can use up all memory of the server. Keep the global value moderate, for example 16 to 64 MB, and raise it for single jobs with `SET LOCAL work_mem = '512MB'` inside a transaction. Hash tables may use twice this value by default, by the setting `hash_mem_multiplier`.

`log_temp_files = '10MB'` writes a line to the log for each larger temporary file. So you find the queries that need more memory.

### Avoiding the sort

The best sort is no sort. An index in the right order delivers sorted rows, and with `LIMIT` the query can stop early. If the data is already sorted by the first column, an **incremental sort** sorts only small groups by the next column. With `ORDER BY ... LIMIT 10` and no index, PostgreSQL keeps only the best ten rows in memory, a `top-N heapsort`. That uses little memory but still reads all rows.

### Parallel queries

For large scans, PostgreSQL can start extra worker processes. The plan then has a `Gather` node, and below it are nodes named `Parallel ...`.

```sql
EXPLAIN SELECT status, sum(total) FROM orders GROUP BY status;
```

On the small test table, the plan may or may not be parallel. For a big table it looks like this:

```text
Finalize GroupAggregate
  ->  Gather Merge
        Workers Planned: 2
        ->  Sort
              ->  Partial HashAggregate
                    ->  Parallel Seq Scan on orders
```

Each worker reads a part of the pages and builds partial sums. The main process adds them up. The number of workers depends on the size of the table and on `max_parallel_workers_per_gather`, 2 by default. Parallel work helps for large scans and aggregates in reports. It does not help for short lookups, and with many users at once the processors are busy anyway.

### Just-in-time compilation

For expensive queries, PostgreSQL can compile parts of them to machine code, called **JIT**. It helps long reports. In medium queries, the compile time can be longer than the gain. If the end of a plan shows a `JIT` part that takes most of the time, try `SET jit = off`.

### The order of joins

For inner joins, the planner tries many orders and picks the cheapest. The order in which you write them does not matter. With more than 8 items in a query, the setting `join_collapse_limit` stops it from trying all, because the number grows explosively. Then the way you write the query has an influence. In such a case, split off a part that returns few rows into a CTE with `MATERIALIZED`, or raise the limit for that query.

### Exercise

A nightly report sorts 30 million rows. The plan says `Sort Method: external merge  Disk: 2600000kB`. The server has 64 GB of memory and 300 connections in the daytime. What do you change, and what do you not change?

### Solution

Do not raise `work_mem` for the whole server. With 300 connections, a high value is dangerous. Set it only in the report's transaction:

```sql
BEGIN;
SET LOCAL work_mem = '1GB';
SELECT count(*) FROM orders;
COMMIT;
```

`SET LOCAL` ends with the transaction. The `SELECT` stands for the report. Then ask whether the report needs all rows. Maybe it can aggregate before it sorts, or an index can deliver the order.

### Key points

- Nested loop for few rows with an index, hash join for large equality joins, merge join for sorted inputs.
- work_mem is per operation, not per connection, so raise it locally.
- "external merge" and more than one batch mean that memory was too small.
- An index in the right order avoids the sort and lets LIMIT stop early.

### Questions

Question: What is work_mem, and why is a high global value dangerous?
Answer: It is the memory that one sort or hash operation may use before it writes to disk. One query can have several such operations, each parallel worker has its own, and many connections run at once. So the total can be many times the setting, and the server can run out of memory.

Question: When does PostgreSQL choose a hash join over a nested loop?
Answer: When it expects many rows on both sides and the condition is an equality. Building one hash table and reading each table once is then cheaper than thousands of index lookups. For few outer rows with an index on the inner table, the nested loop wins.

Question: How can you see that a sort went to disk, and what are your options?
Answer: EXPLAIN ANALYZE shows Sort Method: external merge with the size on disk. You can raise work_mem for that query, reduce the rows or the width of the columns before the sort, or create an index that returns the rows in order.

Question: Why did a query not use parallel workers?
Answer: The table may be too small, the plan may use an index for few rows, the query may write data or call a function that is not marked parallel safe, or all workers may be busy. The setting max_parallel_workers_per_gather may also be 0.

## Finding and fixing slow queries
Users say that "the app is slow". There are three hundred different queries in it. You need a way from this sentence to the one query that matters, and from there to a fix that you can prove.

### Step 1: find the queries that cost the most

The extension `pg_stat_statements` counts every query, with the values replaced by `$1`. It must be loaded at the start of the server, in `postgresql.conf`: `shared_preload_libraries = 'pg_stat_statements'`. Then run `CREATE EXTENSION pg_stat_statements` in the database.

```text
SELECT calls,
       round(total_exec_time) AS total_ms,
       round(mean_exec_time, 2) AS mean_ms,
       rows,
       left(query, 60) AS query
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;
```

Sort by the **total** time, not by the mean. A query of 3 ms with 10 million calls costs more than a report of 20 seconds. Also look at queries with many calls and few rows. They are often a loop in the program.

In addition, `log_min_duration_statement = '500ms'` writes each slow query with its values to the log.

### Step 2: is it slow, or is it waiting?

A query can also be slow because it waits for a lock. Look while it happens:

```sql
SELECT pid, state, wait_event_type, wait_event,
       now() - query_start AS running, left(query, 50) AS query
FROM pg_stat_activity
WHERE state <> 'idle'
ORDER BY query_start;
```

`wait_event_type = Lock` means that another session blocks it, and no index will help. `IO` means that it reads from disk.

### Step 3: read the plan and fix one cause

| You see | Try |
|---|---|
| Seq Scan with many rows removed | an index for the filter |
| estimates far from reality | ANALYZE, extended statistics, a simpler condition |
| Nested Loop with huge loops | fix the estimate, or an index on the inner side |
| Sort on disk | more work_mem for this query, or an index in that order |
| Index Scan with many rows removed by filter | add the filter column to the index |
| many Heap Fetches | VACUUM |
| planning time above execution time | too many partitions or joins; prepared statements |

### An example from start to end

The dashboard asks for the ten newest open orders of customers from India.

```sql
CREATE INDEX orders_open_created_idx ON orders (created_at DESC)
WHERE status = 'open';
ANALYZE orders;

EXPLAIN
SELECT o.id, o.total, c.name
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'open' AND c.country = 'IN'
ORDER BY o.created_at DESC
LIMIT 10;
```

The result is:

```text
Limit  (cost=0.57..21.67 rows=10 width=35)
  ->  Nested Loop  (cost=0.57..1232.93 rows=584 width=35)
        ->  Index Scan using orders_open_created_idx on orders o  (cost=0.28..147.68 rows=4093 width=26)
        ->  Memoize  (cost=0.29..0.36 rows=1 width=17)
              Cache Key: o.customer_id
              Cache Mode: logical
              ->  Index Scan using customers_pkey on customers c  (cost=0.28..0.35 rows=1 width=17)
                    Index Cond: (id = o.customer_id)
                    Filter: (country = 'IN')
```

The partial index gives the open orders from new to old. For each one, the customer is looked up by its key. As soon as ten orders with an Indian customer are found, the query stops. On the test data, it looked at 62 open orders to find them. There is no sort and no full scan. Without the index, all 200,000 orders would be read, joined and sorted for ten rows.

### Rewrites that often help

- **OR over two tables.** `WHERE o.id = 5 OR c.email = 'x'` cannot use one index. Two queries with `UNION` can.
- **NOT IN with a subquery.** Use `NOT EXISTS`, which PostgreSQL turns into an anti join.
- **OFFSET for deep pages.** Use `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 20`.
- **Count for paging.** An exact `count(*)` of a large table must visit all visible rows. Show "more than 1000", or use the estimate `reltuples` from `pg_class`.
- **Correlated subquery in SELECT.** Aggregate first and join, or use `LATERAL`.

### Step 4: prove it and watch

Write down the time and the buffers before and after. Buffers are the more stable number, because they do not depend on what happens to be in memory. Reset the statistics with `pg_stat_statements_reset()` or save them each day, and compare a week later.

### Exercise

`SELECT count(*) FROM orders WHERE status = 'open' AND customer_id = 42` runs 2 million times a day at 7 ms each, for a small red number in the menu. Suggest a better index and one change that needs no index.

### Solution

A partial index makes each call tiny, because an index-only scan over a handful of entries answers it:

```sql
CREATE INDEX orders_open_customer_idx ON orders (customer_id)
WHERE status = 'open';
```

7 ms times 2 million is almost four hours of processor time each day. Without an index, the number of calls is the target: load the count once with the page and keep it for a minute, or send it only when it changes. The cheapest query is the one that you do not run.

### Key points

- Find the queries with the largest total time in pg_stat_statements.
- Check first whether the query works or waits for a lock.
- Match the symptom in the plan to its cure, and change one thing at a time.
- Compare buffers before and after, not only times.

### Questions

Question: How do you find the most expensive queries on a PostgreSQL server?
Answer: With the pg_stat_statements extension, ordered by total_exec_time, which combines frequency and duration. The log of slow statements and auto_explain add the real parameters and plans of single slow runs.

Question: Why is SELECT count(*) slow on a large table in PostgreSQL?
Answer: Each transaction may see different rows, so there is no single stored count. PostgreSQL must check every row version for visibility, by a sequential or an index-only scan. If an estimate is enough, use reltuples in pg_class. For exact numbers that are needed often, keep a counter.

Question: A query runs 5 ms alone but takes seconds at busy times. What do you check?
Answer: Whether it waits: pg_stat_activity shows the wait event, such as a lock held by another session, disk reads or a busy pool. Then the load of the machine, the number of active connections and whether the cache holds the data. The plan itself may be fine.

Question: What would you look at first when a page of an application has become slow?
Answer: Find out which queries the page runs and how often. Many small ones point to an N+1 loop, and one long one needs its plan. Then compare with the past: more data, a changed plan, missing statistics after a load, a dropped index, or locks from a migration.
