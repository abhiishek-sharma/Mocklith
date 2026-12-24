---
title: Indexes of every kind
level: intermediate
---

## Heap pages and B-tree indexes
A query for one customer reads 200,000 rows to return 40. The cure is an index. To choose and judge indexes, you need a picture of how PostgreSQL stores a table and what an index really points at.

### The heap

A table is stored as a **heap**: a file of pages of 8 KB, with rows placed wherever there is room. The rows have no order. Each row version has an address, the page number and its position in the page, called **ctid**.

```sql
SELECT ctid, id, customer_id FROM orders WHERE id IN (1, 2, 200) ORDER BY id;
SELECT relpages, reltuples::int AS rows FROM pg_class WHERE relname = 'orders';
```

With the table `orders` of 200,000 rows that you made in the first chapter, the result is:

```text
  ctid  | id  | customer_id
--------+-----+-------------
 (0,1)  |   1 |        2920
 (0,2)  |   2 |         839
 (1,64) | 200 |        3801

 relpages |  rows
----------+--------
     1471 | 200000
```

About 136 rows fit in one page, and the table has 1471 pages.

Primary keys do not change this. In PostgreSQL, unlike in MySQL, the table is not sorted by its primary key. The primary key is one more index beside the heap.

### The B-tree

`CREATE INDEX` makes a B-tree unless you say something else. Its leaves hold the indexed values in sorted order, each with the ctid of the row. The upper levels lead from the root to the right leaf. With hundreds of entries per page, three or four levels are enough for hundreds of millions of rows.

```sql
EXPLAIN ANALYZE SELECT * FROM orders WHERE customer_id = 42;

CREATE INDEX orders_customer_idx ON orders (customer_id);
EXPLAIN ANALYZE SELECT * FROM orders WHERE customer_id = 42;
```

Here are the two plans, shortened. Your times will differ.

```text
Seq Scan on orders  (rows=40) (actual time=0.166..6.568 rows=40)
  Filter: (customer_id = 42)
  Rows Removed by Filter: 199960
Execution Time: 6.588 ms

Bitmap Heap Scan on orders  (rows=40) (actual time=0.025..0.089 rows=40)
  Recheck Cond: (customer_id = 42)
  Heap Blocks: exact=40
  ->  Bitmap Index Scan on orders_customer_idx  (rows=40)
        Index Cond: (customer_id = 42)
Execution Time: 0.111 ms
```

Before, every row was read and 199,960 were thrown away. After, the index gave 40 addresses in 40 different pages, and only those pages were read. This is 60 times faster here, and the gap grows with the table.

### Four ways to read

| Plan node | What it does | When |
|---|---|---|
| Seq Scan | reads the whole table | many rows match, or the table is small |
| Index Scan | follows the index entry by entry to the heap | few rows, or sorted output is needed |
| Bitmap Heap Scan | collects all addresses first, sorts them by page, then reads each page once | a medium number of rows |
| Index Only Scan | answers from the index | all columns are in the index |

An index entry does not know whether a row version is visible to you, so PostgreSQL must look at the row. To avoid this in an index-only scan, it uses the **visibility map**. This is a small file that marks pages where all rows are visible to everybody. `VACUUM` sets these marks. So `Heap Fetches: 12000` in an index-only scan means that the table needs a vacuum.

### When the planner refuses your index

`WHERE status = 'paid'` matches 98 percent of the rows, and the plan is a sequential scan, even with an index on `status`. That is right. Reading 98 percent of a table through an index would touch every page anyway, in a worse order. For `status = 'open'`, with 2 percent, the same index is used.

An index can also be unusable for a condition:

- a function around the column, as in `lower(email) = ...`, unless you index that expression
- a type that forces a cast of the column, as in `id::text = '42'`
- `LIKE 'abc%'`, when the database uses a collation other than C. Create the index with `text_pattern_ops` for such patterns.
- `LIKE '%abc'`, which has no fixed beginning

To test whether an index could be used at all, run `SET enable_seqscan = off` in your session and look at the plan again. This only makes the scan look very expensive. It is a tool for tests, not for production.

### Costs

Each insert adds an entry to every index. An update writes a new row version and normally also new entries in every index. If no indexed column changes and the page has room, PostgreSQL can skip the indexes. This is called a **HOT update**, and a later lesson explains it. It is one more reason not to index columns that change all the time.

### Exercise

Create an index for finding orders by time, and compare the plans of these two queries: orders of one day, and orders since February 1. Explain the difference.

### Solution

```sql
CREATE INDEX orders_created_idx ON orders (created_at);
EXPLAIN SELECT * FROM orders
WHERE created_at >= '2026-03-01' AND created_at < '2026-03-02';
EXPLAIN SELECT * FROM orders WHERE created_at >= '2026-02-01';
```

```text
Index Scan using orders_created_idx on orders  (cost=0.42..57.94 rows=1376 width=31)
  Index Cond: ((created_at >= '2026-03-01') AND (created_at < '2026-03-02'))

Seq Scan on orders  (cost=0.00..3971.00 rows=154753 width=31)
  Filter: (created_at >= '2026-02-01')
```

One day has 1440 of 200,000 rows, so the index is used. Since February 1, about 78 percent of the rows match, and the sequential scan is cheaper.

### Key points

- A table is an unordered heap of 8 KB pages, and every index, also that of the primary key, points into it.
- Seq scan suits many rows, index scan few, and bitmap scan the middle.
- Index-only scans need all columns in the index and a fresh visibility map from VACUUM.
- The planner skips an index when most rows match, and that is right.

### Questions

Question: How is the primary key stored in PostgreSQL compared with MySQL InnoDB?
Answer: In PostgreSQL the table is an unordered heap, and the primary key is a separate B-tree whose entries point at row addresses. In InnoDB the table itself is a B-tree sorted by the primary key, and other indexes store the primary key value. So a range over the primary key is not automatically fast to read in PostgreSQL.

Question: What is a bitmap heap scan?
Answer: PostgreSQL first collects the addresses of all matching rows from an index, sorted by page, and then reads each needed page once. It suits a medium number of rows and can combine several indexes with AND or OR. The result does not come in index order.

Question: An index-only scan shows many heap fetches. What does it mean?
Answer: Many pages are not marked as visible to all, so PostgreSQL had to look into the table to check the rows. The table was changed a lot since the last vacuum. Run VACUUM, or make autovacuum more frequent for this table.

Question: Why might PostgreSQL ignore an index you just created?
Answer: The condition matches a large part of the table, the table is small, the condition uses a function or a cast on the column, the statistics are old, or the operator is not supported by that index. EXPLAIN with enable_seqscan switched off in a test session shows whether the index can be used at all.

## Multicolumn, partial, expression and covering indexes
The best index is made for a query. PostgreSQL gives you four ways to shape a B-tree: several columns, a condition, an expression and extra payload. Used together, they make indexes that are small and exact.

### Several columns and their order

```sql
CREATE INDEX orders_customer_created_idx ON orders (customer_id, created_at);
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, total FROM orders
WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 5;
```

The plan, shortened:

```text
Limit  (actual time=0.030..0.037 rows=5)
  Buffers: shared hit=5 read=3
  ->  Index Scan Backward using orders_customer_created_idx on orders
        Index Cond: (customer_id = 42)
Execution Time: 0.060 ms
```

Eight pages were touched in total. There is no sort, because the entries of customer 42 are already in the order of time, and PostgreSQL can read an index backwards. It stopped after five rows.

The rule for the order: columns with `=` first, then the column for the range or the sort. A query with only `created_at` gets little from this index. PostgreSQL 18 added a **skip scan**, which can help when the first column has few different values, but do not build on it.

`DESC` in the definition matters only when a query mixes directions, such as `ORDER BY customer_id ASC, created_at DESC` over many customers.

### Partial indexes

Only 2 percent of the orders are open, and one screen always asks for them.

```sql
CREATE INDEX orders_open_idx ON orders (created_at) WHERE status = 'open';
EXPLAIN SELECT id FROM orders
WHERE status = 'open' AND created_at >= '2026-05-01';

SELECT indexrelname, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes WHERE relname = 'orders' ORDER BY 1;
```

The result is:

```text
Index Scan using orders_open_idx on orders  (cost=0.28..24.48 rows=526 width=8)
  Index Cond: (created_at >= '2026-05-01')

       indexrelname         |  size
-----------------------------+---------
orders_customer_created_idx | 6184 kB
orders_open_idx             | 104 kB
orders_pkey                 | 4408 kB
```

The partial index has 104 KB, compared with several MB for the full ones. It costs nothing when paid orders are written. The planner uses it only if it can see that the query's condition implies the index condition. `status = 'open'` is fine. `status = $1` with a parameter may not be, because the value is unknown when a generic plan is made. Write the fixed value into the query in such cases.

### Expression indexes

```sql
CREATE TABLE users (id bigint GENERATED ALWAYS AS IDENTITY, email text NOT NULL);
INSERT INTO users (email) SELECT 'User' || n || '@example.com'
FROM generate_series(1, 20000) n;
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));
ANALYZE users;

EXPLAIN SELECT id FROM users WHERE lower(email) = 'user77@example.com';
```

The result is:

```text
Index Scan using users_email_lower_idx on users  (cost=0.29..8.30 rows=1 width=8)
  Index Cond: (lower(email) = 'user77@example.com')
```

The index stores the result of `lower(email)`. It also makes the rule "one account per address, whatever the capitals". The expression must be **immutable**, which means that the same input always gives the same output. `now()`, or a cast from `timestamptz` to `date`, is not allowed, because the result depends on the time or on a setting. After creating an expression index, run `ANALYZE`, since PostgreSQL then also collects statistics about the expression.

### Covering indexes with INCLUDE

```sql
CREATE INDEX orders_customer_total_idx ON orders (customer_id) INCLUDE (total);
VACUUM ANALYZE orders;
EXPLAIN SELECT sum(total) FROM orders WHERE customer_id = 42;
```

The result is:

```text
Aggregate  (cost=5.22..5.23 rows=1 width=32)
  ->  Index Only Scan using orders_customer_total_idx on orders  (cost=0.42..5.12 rows=40 width=6)
        Index Cond: (customer_id = 42)
```

`total` is stored in the leaves but is not part of the sort order. The query never visits the table. With `INCLUDE`, a unique index can also carry extra columns without changing what is unique. Do not put wide columns in it: the index grows, and each update of such a column then has to change the index.

### One index for several queries

| Index | Serves |
|---|---|
| `(customer_id, created_at)` | filter by customer, customer with time range, newest per customer |
| `(customer_id)` | only the first, so it is not needed when the index above exists |
| `(status, customer_id, created_at)` | queries that fix status and customer |

An index on the first column alone is **redundant** when a longer one starts with the same column. It is still smaller, so keep it only if you have measured a benefit.

### Exercise

An application runs these queries on `messages(id, inbox_id, read_at, sent_at, subject)`, a table with 80 million rows. Most messages have been read.

1. The newest 50 messages of an inbox.
2. The number of unread messages of an inbox (`read_at IS NULL`).

Which indexes would you create?

### Solution

```sql
CREATE TABLE messages (
  id bigint, inbox_id bigint, read_at timestamptz, sent_at timestamptz, subject text
);
CREATE INDEX messages_inbox_sent_idx ON messages (inbox_id, sent_at DESC);
CREATE INDEX messages_unread_idx ON messages (inbox_id) WHERE read_at IS NULL;
```

The first gives the newest messages without a sort. The second holds only unread messages, so it is a small part of the table, and the count needs only the index when the visibility map is fresh. Marking a message as read removes it from the index at the next cleaning.

### Key points

- Equality columns first, then the range or sort column.
- A partial index is small and must be implied by the query's condition.
- An expression index needs an immutable expression and the same expression in the query.
- INCLUDE adds columns for index-only scans without changing the order.

### Questions

Question: You need the 20 newest orders of a customer. Which index, and why is there no sort in the plan?
Answer: An index on (customer_id, created_at). All entries of one customer lie together, sorted by time, so PostgreSQL goes to the end of that block and reads 20 entries backwards. The LIMIT stops it there.

Question: A query with a parameter does not use a partial index on status = 'open'. Why?
Answer: The planner must prove that the condition of the query implies the condition of the index. With a prepared statement and a generic plan, the value of the parameter is not known, so it cannot prove it. Write the literal value in the query, or force custom plans.

Question: What does INCLUDE do in CREATE INDEX?
Answer: It stores extra columns in the leaf pages that are not part of the key. A query that needs only these columns can then run as an index-only scan. The columns do not influence the order or the uniqueness, but they make the index larger.

Question: Why can you not create an index on (created_at::date) for a timestamptz column?
Answer: The cast depends on the time zone of the session, so it is not immutable, and the index could give wrong results in another session. Use an expression with a fixed zone, such as ((created_at AT TIME ZONE 'UTC')::date), or filter with a range on the plain column.

## GIN, GiST, BRIN and hash indexes
A B-tree sorts single values. But how do you sort documents, arrays, areas on a map, or a billion log lines? PostgreSQL has other index types for these. Knowing which one fits is a typical interview topic, and it can save gigabytes.

### Which one for what

| Type | Made for | Typical operators |
|---|---|---|
| B-tree | values with an order | `=`, `<`, `>`, `BETWEEN`, sorting |
| GIN | values that contain many parts | `@>`, `?`, `&&`, `@@` |
| GiST | things that overlap or lie near each other | `&&`, `@>`, `<->` |
| SP-GiST | data that splits into uneven regions | points, prefixes of text, network addresses |
| BRIN | huge tables stored in a natural order | `=`, ranges |
| Hash | equality only | `=` |

### GIN

A **GIN** index is inverted, like the index of a book. For each part, such as a word, a tag or a JSON key with its value, it holds the list of rows that contain it.

```sql
CREATE TABLE articles (id int PRIMARY KEY, tags text[] NOT NULL);
INSERT INTO articles
SELECT n, ARRAY['t' || n % 100, 'g' || n % 7] FROM generate_series(1, 50000) n;
CREATE INDEX articles_tags_idx ON articles USING gin (tags);
ANALYZE articles;

EXPLAIN SELECT id FROM articles WHERE tags @> '{t5,g3}';
```

The result is:

```text
Bitmap Heap Scan on articles  (cost=21.79..200.53 rows=65 width=4)
  Recheck Cond: (tags @> '{t5,g3}'[])
  ->  Bitmap Index Scan on articles_tags_idx  (cost=0.00..21.77 rows=65 width=0)
        Index Cond: (tags @> '{t5,g3}'[])
```

It takes the list for `t5` and the list for `g3` and keeps what is in both. GIN serves arrays, `jsonb`, full text search and, with the extension `pg_trgm`, `LIKE '%text%'`.

GIN is slow to update, since one row can touch many lists. PostgreSQL collects new entries in a pending list and merges them later, which is the setting `fastupdate`. The merge can sometimes make a single insert slow.

### GiST

A **GiST** index groups things in boxes that may overlap. A search goes into every box that could contain a match. It is used for ranges, for geometric data and for maps with the extension PostGIS. You met it with the exclusion constraint for bookings. It can also return the nearest neighbors: `ORDER BY location <-> point '(1,2)' LIMIT 10` uses the index.

### BRIN

A log table has a billion rows, written in the order of time. A **BRIN** index does not store each row. For each block of 128 pages it stores only the smallest and the largest value. A query for one hour skips all blocks whose limits do not fit.

```sql
CREATE INDEX orders_created_brin ON orders USING brin (created_at);
CREATE INDEX orders_created_btree ON orders (created_at);
SELECT relname, pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class WHERE relname IN ('orders_created_brin', 'orders_created_btree');
```

The result is:

```text
       relname        |  size
----------------------+---------
 orders_created_brin  | 24 kB
 orders_created_btree | 4408 kB
```

The size is tiny, and stays tiny for a billion rows. But it works only if the order on disk follows the value. If rows are updated, or old dates are inserted later, the limits of the blocks grow until every block could match. You can see the fit in the statistics:

```sql
SELECT attname, correlation FROM pg_stats
WHERE tablename = 'orders' AND attname IN ('created_at', 'customer_id')
ORDER BY attname;
```

The result is:

```text
   attname   | correlation
-------------+--------------
 created_at  |            1
 customer_id | 0.0006815418
```

A **correlation** near 1 or -1 means that the column follows the order on disk. For `customer_id` it is near 0, so BRIN would be useless there.

### Hash

A hash index stores a number computed from the value. It supports only `=`. It can be smaller than a B-tree for long texts, such as addresses of web pages. It cannot sort, cannot be unique, and cannot have several columns. In practice, a B-tree is nearly always the better first choice.

### Extensions with index types

- `pg_trgm` adds operator classes for GIN and GiST that support similarity and `LIKE '%x%'`.
- `btree_gin` and `btree_gist` allow plain columns in these indexes, for example a customer id together with an array.
- The extension `vector` adds index types for finding similar embeddings, which are lists of numbers made by a machine learning model.

### Exercise

Choose an index type for each case.

1. A table of 2 billion sensor readings, only inserted in the order of time, asked for ranges of time.
2. A column `permissions text[]`, asked for rows that contain a certain permission.
3. Hotel stays as `daterange`, asked for stays that overlap a week.
4. `invoice_number`, asked for one number, which must be unique.

### Solution

1. BRIN on the time column, since the rows lie in the order of time and the index stays very small. If single points must be found quickly, a B-tree is faster, at a much larger size.
2. GIN on the array, with the condition `permissions @> ARRAY['admin']`. The form `'admin' = ANY (permissions)` does not use the index.
3. GiST on the range, with the operator `&&`.
4. A unique B-tree. A hash index cannot enforce uniqueness.

### Key points

- GIN is for values with many parts: arrays, jsonb, words, trigrams.
- GiST is for overlap and distance: ranges, maps, nearest neighbors.
- BRIN stores only minimum and maximum per block, and needs data in natural order.
- Hash supports only equality and is rarely worth it.

### Questions

Question: When would you choose BRIN over a B-tree?
Answer: For very large tables where the column follows the physical order, such as the time in an append-only log, and queries read ranges. The BRIN index is a tiny fraction of the size and cheap to maintain. It is less exact, because it reads whole blocks, and it is useless when the values are scattered.

Question: What is the difference between GIN and GiST?
Answer: GIN is an inverted index that maps each part, such as a word or an array element, to its rows. It is exact and fast to search but slower to update. GiST is a tree of overlapping regions, suited to ranges, geometry and nearest neighbor searches, and it may need to check rows again.

Question: Which index supports `LIKE '%lamp%'`?
Answer: A GIN or GiST index with the trigram operator class from the pg_trgm extension. It splits the text into groups of three letters and looks for rows that have all groups of the pattern. A B-tree can only help when the beginning of the text is known.

Question: Why does `'sql' = ANY (tags)` not use the GIN index on tags?
Answer: The index supports certain operators, such as containment and overlap, and = ANY with the column inside is not one of them. Write tags @> ARRAY['sql'], which means the same and is supported.

## Creating, checking and repairing indexes in production
An index that took a second on your laptop takes twenty minutes on the production table, and during that time nobody can write to it. Then, a year later, the database has 300 indexes, and nobody knows which are needed. Indexes need care like any other part of a system.

### Creating without blocking writes

`CREATE INDEX` lets others read but blocks all inserts, updates and deletes on the table until it is done. `CREATE INDEX CONCURRENTLY` does not.

```sql
CREATE INDEX CONCURRENTLY orders_total_idx ON orders (total);
```

It works in several steps and waits for running transactions in between. So it takes longer, it cannot run inside a transaction block, and one long transaction can hold it up. If it fails, for example because of a duplicate in a unique index, an **invalid** index stays behind. It is not used for queries, but it still costs time on every write. Look for such indexes and drop them:

```sql
SELECT indexrelid::regclass AS index, indisvalid
FROM pg_index
WHERE NOT indisvalid;
```

Then use `DROP INDEX CONCURRENTLY` and create it again. On a partitioned table, `CONCURRENTLY` is not supported for the parent. Create the index on each partition, and then attach them to an index on the parent.

### Which indexes are used?

```sql
SELECT relname AS table, indexrelname AS index, idx_scan AS scans,
       pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
ORDER BY idx_scan, pg_relation_size(indexrelid) DESC;
```

An index with zero scans is a candidate for removal. Before you drop it, check four things.

1. Does it enforce a primary key or unique constraint? Then it is needed, even without scans.
2. Since when do the statistics count? A report that runs once a year may need it.
3. Is it used on a replica? Each server counts for itself.
4. Does a foreign key need it for deletes in the parent table?

### Which indexes are missing?

A large table with many sequential scans is a first hint.

```sql
SELECT relname, seq_scan, seq_tup_read, idx_scan, n_live_tup
FROM pg_stat_user_tables
WHERE n_live_tup > 10000
ORDER BY seq_tup_read DESC;
```

Then find the queries with `pg_stat_statements`, look at their plans, and design an index for them. The extension `hypopg` can pretend that an index exists, so you can see whether the planner would use it before you spend an hour building it.

### Bloat

When rows are deleted or updated, their index entries stay until vacuum removes them. Half empty pages are often not filled again, so an index grows larger than it needs to be. This waste is called **bloat**. It means more pages in memory and slower scans.

The extension `pgstattuple` measures it: `SELECT avg_leaf_density FROM pgstatindex('orders_total_idx')`. A new index has about 90 percent. If a large index is far below 50, rebuild it:

```sql
REINDEX INDEX CONCURRENTLY orders_total_idx;
```

This builds a new index beside the old one and swaps them, with writes going on. It needs free disk space for the copy.

### After an upgrade of the operating system

Text indexes are sorted by the rules of the collation, and for many databases those rules come from a library of the operating system. A new version of this library can sort some letters differently. The old index is then in the wrong order, and queries can miss rows, or duplicates can get into a unique index. PostgreSQL warns about a collation version mismatch. In that case, reindex the text indexes and then run `ALTER DATABASE ... REFRESH COLLATION VERSION`.

The extension `amcheck` tests whether a B-tree is in order: `SELECT bt_index_check('orders_pkey')`.

### Exercise

`pg_stat_user_indexes` shows: `orders_pkey` 0 scans, `orders_customer_idx` 0 scans, `orders_customer_created_idx` 5 million scans, `orders_note_idx` 0 scans and 9 GB. Which would you drop, and in what order do you work?

### Solution

1. Keep `orders_pkey`. It guarantees uniqueness, and foreign keys may point at it.
2. `orders_customer_idx` is redundant. `orders_customer_created_idx` begins with the same column and does its work, also for the foreign key.
3. `orders_note_idx` is the big gain. Check that the statistics were not reset recently, that no replica uses it, and that no rare report needs it.
4. Drop one at a time with `DROP INDEX CONCURRENTLY`, watch the slow queries for some days, and keep the `CREATE` statements so that you can build them again.

### Key points

- Use CREATE INDEX CONCURRENTLY on live tables, and drop invalid leftovers.
- idx_scan shows unused indexes, but check constraints, replicas and the age of the statistics.
- Bloated indexes can be rebuilt with REINDEX CONCURRENTLY.
- After a change of the system's collation library, reindex text indexes.

### Questions

Question: What is the difference between CREATE INDEX and CREATE INDEX CONCURRENTLY?
Answer: The plain form blocks writes to the table while it builds. The concurrent form allows writes, scans the table twice, waits for old transactions, takes longer and cannot run in a transaction block. If it fails, it leaves an invalid index that you must drop.

Question: How do you find indexes that can be removed?
Answer: Look at idx_scan in pg_stat_user_indexes for indexes with no or few scans, and compare column lists for redundant ones. Before you drop one, make sure that it does not enforce a constraint, that the statistics cover a long enough time, and that replicas do not use it.

Question: Why did queries start to miss rows after the operating system was upgraded?
Answer: The collation library changed its sort order, so existing B-tree indexes on text are no longer sorted as PostgreSQL expects, and searches look in the wrong place. Reindex the text indexes and refresh the recorded collation version. The amcheck extension can confirm the damage.
