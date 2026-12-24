---
title: Indexes, plans and slow queries
level: advanced
---

## How an index works
A table with ten million orders lies on disk in no useful order. To find the orders of customer 42, the database must read all of them. An **index** is a second, sorted structure that leads straight to the right rows, as the index at the end of a book leads to a page. It is the most important tool for speed, and the most misunderstood.

### The B-tree

The normal index type is the **B-tree**. Picture sorted entries, each one holding a value and the place of its row. The entries are kept in blocks called **pages**, often 8 KB each. Above them are pages that say which page holds which range, and so on up to a single root page.

```text
                 [ 40 | 80 ]
               /      |      \
     [10 | 25]    [40 | 62]    [80 | 95]
      /  |  \      /  |  \      /  |  \
   sorted values, each with a pointer to its row
```

To find 62, start at the root, choose the middle branch, and go down to the leaf page. Each step rules out almost everything. Because one page holds hundreds of entries, a tree with three or four levels covers many millions of rows. So a lookup reads a handful of pages instead of the whole table. The leaf pages are linked in order, so the database can also walk from one value to the next.

This explains what a B-tree is good for.

- Equality: `customer_id = 42`
- Ranges: `created_at >= '2026-01-01'`, `BETWEEN`
- The start of a text: `name LIKE 'Ash%'`, depending on the collation
- Sorting: `ORDER BY created_at` without a sort step
- `MIN` and `MAX`, which are at the ends
- Joins, where the index finds the partner rows

It does not help with `LIKE '%sha'`, because the sorted order starts from the first letter.

### Creating one

```sql
CREATE INDEX orders_customer_idx ON orders (customer_id);
CREATE UNIQUE INDEX users_email_idx ON users (email);
```

The primary key and every `UNIQUE` constraint already have an index. Do not create the same one twice.

In SQLite, `EXPLAIN QUERY PLAN` in front of a query shows whether an index is used. Before and after the first index above, the plan for `WHERE customer_id = 42` changes like this:

```text
SCAN orders
SEARCH orders USING INDEX orders_customer_idx (customer_id=?)
```

`SCAN` reads the whole table. `SEARCH` jumps to the entries.

### The way from the index to the row

An ordinary index entry holds the value and a pointer. If you also need `total`, the database must fetch the row from the table. Each fetch may touch another page. For 20 rows this is nothing. For half of the table, jumping back and forth is slower than reading the table from start to end.

So the planner ignores an index when a condition matches a large part of the rows. **Selectivity** is the share of rows that pass. A column like `is_active`, where 95 percent are true, is a poor index for finding the active ones. There is no fixed limit. It depends on the row size, the storage and how the rows are ordered on disk.

### Clustered tables

In some databases the table itself is stored as a B-tree, sorted by the primary key. MySQL with InnoDB always works this way, and SQL Server does so by default. This is a **clustered index**. Reading a range of primary keys is then very fast. Every other index holds the primary key as its pointer, so a long primary key makes all indexes larger. PostgreSQL keeps rows in an unordered **heap**, and all its indexes are separate.

### What an index costs

- Each `INSERT` and `DELETE`, and each `UPDATE` of an indexed column, must also change the index. Ten indexes mean ten extra writes.
- It uses disk space and memory, sometimes more than the table.
- Each additional index is one more choice for the planner.

So create indexes for queries that you have, not for columns that might matter. Check from time to time which indexes are never used, and remove them.

### Exercise

A table `users(id, email, country, created_at, is_admin)` has a million rows, and 20 of them are admins. For each condition, say whether a simple index on that column would help: `email = '...'`, `country <> 'IN'` when half of the users are in India, `is_admin = 1`, `id = 7`.

### Solution

- `email`: yes, an exact lookup of one row.
- `country <> 'IN'`: no. Half of the table matches, so a full scan is cheaper.
- `is_admin = 1`: yes, although the column has only two values, because this value is very rare. A partial index, shown in the next lesson, is even better.
- `id = 7`: the primary key already has an index.

What counts is how many rows the condition returns, not how many different values the column has.

### Key points

- A B-tree keeps values sorted, so it serves equality, ranges, sorting, MIN and MAX.
- An index helps when few rows match. For a large part of the table, a full scan is cheaper.
- Primary keys and unique constraints already have an index.
- Every index slows down writes and takes space.

### Questions

Question: What is an index, and how does it make a query faster?
Answer: It is a separate sorted structure, usually a B-tree, that maps values to rows. The database walks from the root to the right leaf in a few steps in place of reading every row. The price is extra space and extra work on each write.

Question: Why does the database sometimes ignore an index and scan the whole table?
Answer: Because the scan is cheaper. If a condition matches a large part of the rows, or the table is small, jumping from the index to the table for each row costs more than reading all pages in order. Old statistics or a function around the column can be other reasons.

Question: What is the difference between a clustered and a non-clustered index?
Answer: A clustered index is the table itself, stored in the order of the key, so there can be only one. A non-clustered index is a separate structure with pointers to the rows, and there can be many. InnoDB always clusters by the primary key, and PostgreSQL uses only separate indexes.

Question: Why not put an index on every column?
Answer: Each index must be updated on writes, takes space and memory, and gives the planner more to consider. Most of them would never be used, because a query usually benefits from one well chosen index, often over several columns.

## Composite, covering and partial indexes
Most slow queries filter on more than one column. A single index over the right columns in the right order is often ten times better than two separate ones. The order is what people get wrong.

### Column order

An index on `(customer_id, created_at)` is a **composite index**. It is sorted by customer, and within one customer by date, like a phone book sorted by last name and then by first name.

| Condition | Uses the index well? |
|---|---|
| `customer_id = 42` | yes, the first column alone works |
| `customer_id = 42 AND created_at >= '2026-01-01'` | yes, one short range |
| `customer_id = 42 ORDER BY created_at DESC LIMIT 10` | yes, no sort needed |
| `created_at >= '2026-01-01'` | poorly, those dates are spread over all customers |

You cannot find all people with the first name Asha in a phone book without reading it all. This is the **leftmost prefix** rule: an index helps when the query uses its first columns. An index on `(a, b)` therefore also does the job of an index on `(a)`.

The rule for the order is: columns compared with `=` first, then the column for the sort or the range. After a range column, later columns can no longer narrow the search, because their order starts again for each value of the range.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer_id INTEGER, status TEXT,
  created_at TEXT, total INTEGER
);
CREATE INDEX by_customer_date ON orders (customer_id, created_at);
INSERT INTO orders VALUES
  (1, 42, 'paid', '2026-01-05', 10), (2, 42, 'open', '2026-02-01', 20),
  (3, 7, 'paid', '2026-02-02', 30), (4, 42, 'paid', '2026-03-01', 40);

SELECT id, created_at, total
FROM orders
WHERE customer_id = 42 AND created_at >= '2026-02-01'
ORDER BY created_at DESC;
```

Output:
```text
id | created_at | total
4 | 2026-03-01 | 40
2 | 2026-02-01 | 20
```

The database goes to customer 42, starts at the end of the dates and walks back until February. It reads exactly the rows it returns, in the right order.

"Put the most selective column first" is common advice that misleads. If all columns are compared with `=`, their order matters little for that query. Choose the order so that the index also serves other queries.

### Covering indexes

If the index holds every column that the query needs, the database does not visit the table at all. This is an **index-only scan**, and the index is a **covering index** for that query. SQLite shows it as `USING COVERING INDEX`.

PostgreSQL and SQL Server let you add columns only as cargo: `CREATE INDEX ... ON orders (customer_id, created_at) INCLUDE (total)`. The extra column is stored in the leaves and is not part of the sort order. `SELECT *` prevents this kind of plan, which is one more reason to name your columns.

### Partial indexes

A queue table has five million finished jobs and 200 open ones, and you always ask for the open ones. A **partial index** contains only the rows that pass a condition, so it is tiny and quick to maintain.

```sql
CREATE TABLE jobs (id INTEGER PRIMARY KEY, state TEXT, priority INTEGER);
CREATE INDEX open_jobs ON jobs (priority, id) WHERE state = 'open';
INSERT INTO jobs VALUES
  (1, 'done', 1), (2, 'open', 5), (3, 'open', 2), (4, 'done', 9);

SELECT id, priority FROM jobs
WHERE state = 'open'
ORDER BY priority, id
LIMIT 1;
```

Output:
```text
id | priority
3 | 2
```

The query must contain the condition of the index, or the planner cannot use it. PostgreSQL, SQL Server and SQLite have partial indexes. MySQL does not.

### Indexes on expressions

`WHERE lower(email) = 'asha@example.com'` cannot use an index on `email`, because the index is sorted by the original text. You can index the expression itself: `CREATE INDEX ON users (lower(email))` in PostgreSQL. The query must use the same expression. SQLite, Oracle and MySQL 8 have this too, and in SQL Server you index a computed column.

### Two indexes or one?

Some planners can combine two single indexes: they collect the matches of each and keep the rows that are in both. This works, but a composite index is normally much better, because it goes directly to the rows.

### Other kinds, in short

- **Hash index:** only equality, no ranges.
- **Inverted index:** for searching words, arrays or JSON inside a value.
- **Spatial index:** for points and areas on a map.
- **Bitmap index:** for columns with few values in data warehouses.

### Exercise

These queries run all day on `tickets(id, team_id, status, priority, created_at)`. Which indexes do you create?

1. `WHERE team_id = ? AND status = ? ORDER BY created_at DESC LIMIT 20`
2. `WHERE team_id = ?`
3. `WHERE status = 'urgent'`, which is 0.1 percent of the rows

### Solution

Create `(team_id, status, created_at)` for the first query: two equalities and then the sort. It serves the second query too, because `team_id` is its first column. For the third, create a partial index on `(created_at) WHERE status = 'urgent'`, or a plain index on `status` in MySQL. The first index does not help it, since `status` is not in front. So two indexes cover three queries.

### Key points

- A composite index helps only if the query uses its first columns.
- Put equality columns first, and then the sort or range column.
- A covering index answers a query without reading the table.
- A partial index holds only the rows that a query looks for, so it stays small.

### Questions

Question: You have an index on (customer_id, created_at). Why does it help little for a filter on created_at alone?
Answer: The index is sorted by customer first, and dates are sorted only within one customer. The rows for a date range are spread over the whole index, so the database cannot jump to one part. That query needs an index that starts with created_at.

Question: In which order do you put the columns of an index for `WHERE status = ? AND created_at > ? ORDER BY created_at`?
Answer: status first and then created_at. The equality narrows the search to one block of the index, and inside it the dates are sorted, so both the range and the ORDER BY are served without a sort.

Question: What is a covering index?
Answer: An index that holds all columns a query needs, so the database can answer from the index alone and does not fetch the rows from the table. Some products let you add such columns with INCLUDE. It saves many page reads, at the cost of a larger index.

Question: When is a partial index a good idea?
Answer: When queries always look for a small, known part of the table, such as open jobs or rows that are not deleted. The index is small, cheap to update, and can also enforce uniqueness within that part. The query must repeat the condition.

## Reading query plans and join methods
A query takes twelve seconds. Guessing at the cause wastes hours. The database can tell you what it does. The list of steps is the **query plan** or execution plan, and the part of the database that picks it is the **planner** or optimizer.

### How the planner decides

There are many ways to run a query: which index to use, which table to read first, how to join. The planner estimates the cost of each and takes the cheapest. For the estimate it uses **statistics**: the number of rows, the number of different values, the most common values and how values are spread. It does not know the truth. When the statistics are old or the data is unusual, the guess is wrong, and a bad plan follows.

### Getting a plan

| Product | Estimated plan | With real numbers |
|---|---|---|
| PostgreSQL | `EXPLAIN` | `EXPLAIN (ANALYZE, BUFFERS)` |
| MySQL 8 | `EXPLAIN` | `EXPLAIN ANALYZE` |
| SQLite | `EXPLAIN QUERY PLAN` | use `.timer on` |
| SQL Server | estimated plan in the tool | actual plan in the tool |

`EXPLAIN ANALYZE` really runs the statement. With an `UPDATE` or `DELETE`, the rows really change, so wrap it in a transaction and roll it back.

### Ways to read a table

- **Full scan**, also called sequential scan: read everything. Right for small tables and for queries that need most rows.
- **Index scan** or seek: go down the index and fetch the rows.
- **Index-only scan**: answer from the index alone.

A full scan is not a mistake in itself. It is a warning sign when the table is large and the query returns few rows.

### Three ways to join

| Method | How it works | Good when |
|---|---|---|
| Nested loop | for each row of one input, look up partners in the other | the outer side is small and the inner has an index |
| Hash join | build a hash table of the smaller input, then test each row of the larger | large inputs, joined with equality |
| Merge join | walk through two sorted inputs side by side | both are sorted already, for example by indexes |

The most common disaster is a nested loop chosen for a small input that turns out to be large. The planner expected 5 rows and got 500,000, so it does 500,000 lookups, or 500,000 full scans if there is no index.

### Reading a real plan

This is a plan from PostgreSQL, shortened. It is a tree. The inner, more indented steps run first and feed the ones above.

```text
Hash Join  (rows=48)  (actual rows=51200)
  Hash Cond: (o.customer_id = c.id)
  ->  Seq Scan on orders o  (rows=50)  (actual rows=51200)
        Filter: (status = 'open')
        Rows Removed by Filter: 1948800
  ->  Hash
        ->  Seq Scan on customers c  (rows=1000)  (actual rows=1000)
```

Ask these questions, in this order.

1. Which step takes most of the time? Work on that one only.
2. Where do the estimated and the actual rows differ by a factor of ten or more? Here it is 50 against 51200. The statistics are old, or the condition is hard to estimate. Refresh them with `ANALYZE`.
3. Does a step throw away most of what it reads? `Rows Removed by Filter` shows almost two million rows read for 51200. An index on the filter could help.
4. Is there a sort or a hash that does not fit in memory and goes to disk?
5. Does an inner step run many thousands of times?

### SQLite as a trainer

Plans in SQLite are short, so they are good for learning. For a join of `customers c` and `orders o` with an index on `orders.customer_id` and a filter on one customer, the plan is:

```text
SEARCH c USING INTEGER PRIMARY KEY (rowid=?)
SEARCH o USING INDEX by_customer (customer_id=?)
```

This is a nested loop. It finds one customer and then its orders. A line such as `USE TEMP B-TREE FOR ORDER BY` means that a sort was needed.

### Exercise

A plan shows a nested loop. The outer step expected 3 rows and returned 80,000. The inner step is an index lookup. The query takes 40 seconds. What do you do first, and what may the better plan look like?

### Solution

Refresh the statistics of the outer table with `ANALYZE`, and look at the plan again. The estimate of 3 rows made the nested loop look cheap. With an estimate near 80,000, the planner will probably pick a hash join, which reads the inner table once. If the estimate stays wrong, look at the condition: a function around a column, or two columns that depend on each other, such as city and country, are hard to estimate. Many products let you create statistics for such column groups.

### Key points

- The planner picks the cheapest plan by estimated cost, from statistics.
- Compare estimated and actual row counts. A large gap explains most bad plans.
- Nested loop suits few rows with an index, hash join suits large sets, and merge join suits sorted inputs.
- A full scan is right when the query needs much of the table.

### Questions

Question: How do you find out why a query is slow?
Answer: Get the plan with real numbers, for example with EXPLAIN ANALYZE. Find the step that uses most of the time, compare estimated with actual rows, and look for rows that are read and thrown away. Then fix that cause with an index, fresh statistics or a rewrite, and measure again.

Question: Explain nested loop, hash join and merge join.
Answer: A nested loop looks up partners for each outer row, which is good for few rows with an index on the inner side. A hash join builds a hash table on the smaller input and probes it with the larger, which is good for large equality joins. A merge join walks two sorted inputs together.

Question: What are table statistics, and what happens when they are out of date?
Answer: They describe the data: row counts, distinct values, common values and spread. The planner estimates row counts from them. After a big load without a refresh, it may think a table is tiny and choose a nested loop or a wrong index, so the query suddenly gets slow.

Question: Is a full table scan always bad?
Answer: No. For a small table, or a query that needs a large share of the rows, reading the table in order is the fastest way. It is a problem when a large table is read to return a few rows.

## Fixing slow queries step by step
Most slow queries fall into a small number of patterns. When you know them, you can often see the fix by reading the SQL. This lesson collects them, with a method for real work.

### The method

1. **Measure.** Which query costs the most in total? A query of 50 ms that runs a million times a day matters more than a report of 20 seconds that runs once. Databases keep such statistics, for example in `pg_stat_statements` or the slow query log.
2. **Look at the plan** with realistic data and real parameters.
3. **Change one thing**, and measure again.
4. **Write down** the numbers before and after.

### Conditions that hide the column

A condition that can use an index is called **sargable**. It has the bare column on one side.

| Slow | Better |
|---|---|
| `WHERE date(created_at) = '2026-03-01'` | `WHERE created_at >= '2026-03-01' AND created_at < '2026-03-02'` |
| `WHERE price * 1.2 > 100` | `WHERE price > 100 / 1.2` |
| `WHERE lower(email) = ?` | an index on `lower(email)`, or store it in lower case |
| `WHERE name LIKE '%son'` | full text or trigram index, or another search |
| `WHERE text_column = 123` | `WHERE text_column = '123'` |

### One query per row

A program loads 100 orders and then, in a loop, the customer of each one. That is 101 queries, and each needs a trip over the network. It is called the **N+1 problem**, and it often comes from an object mapper that loads related data silently. The database looks healthy, because every query is fast. Load everything with one join, or with a second query that uses `WHERE id IN (...)`.

### Deep pages

`LIMIT 20 OFFSET 100000` must produce 100,020 rows and throw away 100,000. Each page is slower than the one before. It also repeats or skips rows when somebody inserts while the user is paging. **Keyset paging** remembers the last row of the page and continues after it.

```sql
CREATE TABLE posts (id INTEGER PRIMARY KEY, likes INTEGER NOT NULL);
CREATE INDEX posts_by_likes ON posts (likes, id);
INSERT INTO posts VALUES (1, 9), (2, 7), (3, 7), (4, 5), (5, 3);

SELECT id, likes FROM posts
WHERE (likes, id) < (7, 3)
ORDER BY likes DESC, id DESC
LIMIT 2;
```

Output:
```text
id | likes
2 | 7
4 | 5
```

The last page ended with post 3, which has 7 likes. The pair `(likes, id)` is compared like a word: first the likes, and with equal likes the id. The index goes directly to that place, so page 5000 costs the same as page 1. The user can only go to the next page, not jump to page 5000. SQL Server does not support this pair comparison, so there you write `likes < 7 OR (likes = 7 AND id < 3)`.

### Doing work that nobody needs

- `SELECT *` over wide rows moves data that is thrown away, and prevents index-only scans.
- `COUNT(*) > 0` counts everything to answer a yes or no question. `EXISTS` stops at the first row.
- `DISTINCT` and `ORDER BY` in inner queries sort for nothing.
- `UNION` where `UNION ALL` is right.
- Joins to tables from which no column is used.

### Aggregating late

If you join a million order lines to products and customers and then group, all these wide rows go through the join. Group the lines first and join the small result. You saw this pattern as the fix for the fan-out trap, and it is also faster.

### Fixes outside the query

- Refresh the statistics after a big load.
- Keep a stored result: a materialized view or a summary table that is updated each hour. A dashboard rarely needs the last second.
- Split very large tables by date, which is called **partitioning**. Queries for one month then read one part, and old data can be dropped at once.
- A cache in the application helps with values that are read often and may be a little old.
- More memory helps when the data that is in daily use does not fit. More processors rarely save a bad query.

### Exercise

Rewrite this query so that an index on `orders(customer_id, created_at)` can be used, and so that it stops early. It should tell whether customer 42 ordered something in 2026.

```sql
SELECT COUNT(*) FROM orders
WHERE customer_id = 42 AND strftime('%Y', created_at) = '2026';
```

### Solution

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, created_at TEXT);
CREATE INDEX by_customer_date ON orders (customer_id, created_at);
INSERT INTO orders VALUES
  (1, 42, '2025-12-31'), (2, 42, '2026-02-10'), (3, 7, '2026-01-01');

SELECT EXISTS (
  SELECT 1 FROM orders
  WHERE customer_id = 42
    AND created_at >= '2026-01-01' AND created_at < '2027-01-01'
) AS ordered_in_2026;
```

Output:
```text
ordered_in_2026
1
```

The range keeps the column bare, so the index leads to the first order of 2026, and `EXISTS` stops there.

### Key points

- Measure total cost per query, read the plan, change one thing, and measure again.
- Keep the column bare in conditions so that an index can be used.
- Many small queries in a loop, the N+1 problem, are often worse than one slow query.
- Use keyset paging for deep pages and EXISTS for yes or no questions.

### Questions

Question: What does it mean that a condition is sargable?
Answer: The database can use an index to find the matching rows, because the column stands alone on one side of the comparison. Wrapping the column in a function or a calculation prevents this, unless there is an index on exactly that expression.

Question: Why do pages get slower with a growing OFFSET, and what is the alternative?
Answer: The database must produce all skipped rows and discard them. Keyset paging filters for rows after the last one seen, with a unique sort order, so an index leads straight to the next page. The user can then only move page by page.

Question: What is the N+1 query problem, and how do you find it?
Answer: The program runs one query for a list and then one more for each item. Each is fast, but together they take long because of the many round trips. You find it by logging queries per request or looking at call counts in the database statistics. Load the related rows with a join or one IN query.

Question: A query was fast for a year and became slow overnight, with no change in the code. What do you check?
Answer: The plan first, against the old one if it was saved. Typical causes are stale statistics after a large load, a data size that crossed a limit so that a sort goes to disk, a parameter value that matches far more rows than usual, a missing index after a migration, or another session that holds locks.
