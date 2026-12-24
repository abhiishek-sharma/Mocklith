---
title: Query plans, slow queries and applications
level: intermediate
---

## Reading EXPLAIN
A page takes four seconds, and you suspect the database. Before you change anything, ask MySQL how it runs the query. `EXPLAIN` in front of a statement shows the plan that the optimizer chose, without running it.

### The table form

```sql
EXPLAIN FORMAT=TRADITIONAL
SELECT c.name, SUM(o.total) AS spent
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
WHERE c.country = 'IN' AND o.status = 'open'
GROUP BY c.id
ORDER BY spent DESC;
```

Suppose that `orders` has an index `ix_orders_cust_status_date` on `(customer_id, status, created_at)` and `customers` has only its primary key. The result has one line for each table and looks like this (some columns are left out):

| table | type | key | ref | rows | filtered | Extra |
|---|---|---|---|---|---|---|
| c | ALL | NULL | NULL | 5000 | 10.00 | Using where; Using temporary; Using filesort |
| o | ref | ix_orders_cust_status_date | shop.c.id,const | 40 | 100.00 | NULL |

Read it from top to bottom. MySQL reads the whole table `customers` first. For each customer that passes the filter, it looks up the orders in the index with two values: the id of the customer and a constant. Then it groups with a temporary table and sorts.

### The column type

`type` says how rows are found. From best to worst:

| type | Meaning |
|---|---|
| const, system | at most one row, by primary or unique key and a constant |
| eq_ref | in a join: exactly one row per row of the earlier table |
| ref | all rows with one value in a normal index |
| range | a part of an index, for `>`, `BETWEEN`, `IN` |
| index_merge | several indexes, combined |
| index | the whole index, from start to end |
| ALL | the whole table |

`ALL` on a small table is fine. `ALL` on a large table, or on the second table of a join, is the first thing to fix. Be careful with `index`: the word sounds good, but it reads every entry.

### The other columns

- **possible_keys** lists the indexes that could help, and **key** is the one that was chosen.
- **key_len** says how many bytes of the index are used. So you see how many columns of a composite index work. `customer_id INT UNSIGNED` is 4 bytes. `status VARCHAR(10)` in `utf8mb4` adds 40 plus 2 for the length. A `key_len` of 46 means both, and 4 means only the first. A column that allows `NULL` adds one byte.
- **rows** is an estimate of the rows read per lookup, and **filtered** is the estimated percentage that passes the remaining conditions.

Multiply to understand a join. Here, 10 percent of 5000 customers, times 40 orders each, makes 20,000 rows. If the second line said 100,000 rows per lookup, the query could not be fast.

### The column Extra

| Text | Meaning |
|---|---|
| Using index | covering: the table is not read |
| Using where | rows are filtered after reading |
| Using index condition | some filtering happens inside the index |
| Using filesort | the rows must be sorted, in memory or on disk |
| Using temporary | an internal table is needed, for example for grouping |
| Using join buffer (hash join) | no index for the join, so MySQL builds a hash table |
| Impossible WHERE | the condition can never be true |

`Using filesort` does not mean that files are used. It only means that a sort is needed. For 50 rows nobody cares.

### Which table comes first

MySQL decides the join order itself. It wants to begin with the table that gives the fewest rows after filtering, and then follow indexes. The classic method is the **nested loop**: for each row of the first table, look up matches in the second. Since version 8.0.18 there is also the **hash join** for joins without a usable index. It reads one table into a hash table and then the other table once. It is a rescue for joins that lack an index, and it can also be right for large reports.

### Fixing the example

Two things stand out. The customers are read completely to find the few from one country. And `status` comes behind the customer. If only a few orders are open, it is better to start there.

```sql
CREATE INDEX ix_orders_status ON orders (status, customer_id, total);
```

Now MySQL can read only the open orders from this index, which also covers `total`, and look up each customer by primary key. The plan starts with `o`, type `ref`, `Using index`, and continues with `c`, type `eq_ref`. The filter on the country is checked on the customer row.

The optimizer chooses between both plans by estimates. The next lesson shows how to check them.

### Exercise

A plan line shows: `type: range`, `key: ix_a_b_c`, `key_len: 4`, `rows: 480000`, `Extra: Using index condition`. The index is on `(a INT NOT NULL, b INT NOT NULL, c INT NOT NULL)`. The query has `WHERE a > 100 AND b = 5`. What happens, and what do you change?

### Solution

Only 4 bytes are used, so only column `a` narrows the search. The range on `a` ends the prefix, and `b` is only tested inside the index for 480,000 entries. An index on `(b, a)` puts the equality first. Then `key_len` is 8, and only the entries with `b = 5` and `a > 100` are read.

### Key points

- Read the lines from top to bottom, since that is the join order.
- `type` tells how rows are found, and `ALL` on a large table is the first suspect.
- `key_len` shows how many columns of a composite index are used.
- `Using index` is good news, while `Using filesort` and `Using temporary` matter only for many rows.

### Questions

Question: What do the values ref, range and ALL in the type column mean?
Answer: ref means that all rows with one value are looked up in an index. range means that a part of an index is read, for example for a comparison or IN. ALL means that the whole table is read.

Question: What is the difference between "Using index" and "Using index condition"?
Answer: Using index means that the index holds everything the query needs, so the table is not read. Using index condition means that a part of the filter is checked inside the index, and only matching entries lead to a read of the row.

Question: The plan shows type index. Is that good?
Answer: Not by itself. It means that the complete index is read, every entry of it. It is usually better than ALL, because the index is smaller, and it can be fine with a LIMIT that stops early. For a selective query you want ref or range.

Question: How can you see whether MySQL uses two or three columns of a composite index?
Answer: Compare key_len with the sizes of the columns. Each used column adds its bytes, plus one if it may be NULL and two for the length of a VARCHAR. EXPLAIN ANALYZE also prints the used conditions directly.

## EXPLAIN ANALYZE, statistics and hints
`EXPLAIN` shows what the optimizer believes. If a belief is wrong, the plan is bad, and `EXPLAIN` alone looks innocent. `EXPLAIN ANALYZE` runs the query and puts the truth next to the belief.

### The tree form

```sql
EXPLAIN ANALYZE
SELECT c.name, o.total
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'open' AND c.country = 'IN';
```

The result is a tree. It looks like this, with rounded numbers:

```text
-> Nested loop inner join  (cost=1820 rows=400)
      (actual time=0.11..9.80 rows=560 loops=1)
    -> Covering index lookup on o using ix_orders_status (status='open')
          (cost=420 rows=4000) (actual time=0.08..1.90 rows=4000 loops=1)
    -> Filter: (c.country = 'IN')  (cost=0.25 rows=0.1)
          (actual time=0.0018..0.0018 rows=0.14 loops=4000)
        -> Single-row index lookup on c using PRIMARY (id=o.customer_id)
              (cost=0.25 rows=1) (actual time=0.0014..0.0015 rows=1 loops=4000)
```

The deepest lines run first and pass rows up. The first bracket holds the estimates, the second the measured values.

- `actual time=a..b` is the time in milliseconds to the first row and to the last row.
- `rows` is the average for each loop, and `loops` says how often the step ran.
- The time of a step includes the steps below it.

So multiply by `loops`. The lookup of a customer takes 0.0015 ms, but it ran 4000 times, which makes 6 ms. That is most of the total.

> `EXPLAIN ANALYZE` really runs the query. For a query that takes an hour, it takes an hour. It works with `SELECT`, and with `UPDATE` and `DELETE` only in special multi-table forms, so test the matching `SELECT`.

### Where estimates come from

InnoDB keeps two kinds of statistics.

**Index statistics.** For each index it stores how many different values there are, the **cardinality**. It looks at a sample of pages, 20 by default. The statistics are refreshed when about 10 percent of the rows have changed, or by `ANALYZE TABLE`. You can see them with `SHOW INDEX FROM orders`. After a big load, run `ANALYZE TABLE` yourself, since it is quick.

For a filter with constants, MySQL goes further. It looks into the index and counts how many entries lie in the range. This **index dive** is quite exact. With very long `IN` lists, more than 200 values by default (`eq_range_index_dive_limit`), it stops doing that and uses only the average.

**Histograms.** A column without an index has no statistics, so MySQL guesses. For `=` it assumes 10 percent, which you see as `filtered: 10.00`. In the example, 10 percent of 4000 gives 400, while 560 is true. You can create a histogram, which records how the values are distributed:

```sql
ANALYZE TABLE customers UPDATE HISTOGRAM ON country WITH 32 BUCKETS;
```

Use histograms for columns with uneven values that you filter on but do not want to index. By default they are not refreshed on their own, so make it part of your maintenance.

### When the optimizer is wrong

Compare the estimated and the actual rows at each step. A factor of 10 or more is where to dig. The usual causes are old statistics, columns that depend on each other, and expressions that hide a column. First try `ANALYZE TABLE`, then a better index, then a simpler query. If all of this fails, there are **hints**, written as a comment after the first word.

```sql
SELECT /*+ JOIN_ORDER(o, c) */ c.name, o.total
FROM orders AS o JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'open' AND c.country = 'IN';

SELECT /*+ MAX_EXECUTION_TIME(2000) */ COUNT(*) FROM orders;

SELECT id FROM orders FORCE INDEX (ix_orders_status)
WHERE status = 'open';
```

| Hint | Effect |
|---|---|
| `JOIN_ORDER(a, b)` | joins the tables in this order |
| `INDEX(t ix)`, `NO_INDEX(t ix)` | use or avoid an index |
| `NO_HASH_JOIN(t)`, `NO_ICP(t)` | switch off one method |
| `SET_VAR(name = value)` | sets a variable for this query only |
| `MAX_EXECUTION_TIME(ms)` | stops a long SELECT |

A hint freezes a decision. It is right today, and may be wrong when the data has changed. Write down why it exists, and check it again later. `MAX_EXECUTION_TIME` is different: it is a good protection for any page that must never hang.

### Watching a query live

`SHOW FULL PROCESSLIST` lists all connections and what they do. `KILL QUERY 1234` stops the statement of connection 1234, and `KILL 1234` closes the connection. If you want the plan of a statement that is running now, use `EXPLAIN FOR CONNECTION 1234`. That is a great help when a query is slow only for special values.

### Exercise

In a plan you read: `Index lookup on m using ix_user (cost=1.1 rows=3) (actual time=0.02..61 rows=88000 loops=1)`. The table holds messages, and the filter is `user_id = 17`. A step above, a nested loop looks up another table for each row and takes 40 seconds. What went wrong?

### Solution

MySQL expected 3 rows and got 88,000. User 17 is far above the average, for example a system account. Since the query filters with a constant, an index dive should have seen this. So the value was probably not known at planning time, because it came from another table in the join. With 3 rows a nested loop is ideal, with 88,000 it is slow. Handle this user separately, filter further before the join, or give the second table a covering index so that each lookup is cheap.

### Key points

- `EXPLAIN ANALYZE` runs the query and shows real times and row counts.
- Multiply time and rows by `loops`.
- `ANALYZE TABLE` refreshes statistics, and histograms help for columns without an index.
- Hints are the last step, after statistics, indexes and rewriting.

### Questions

Question: What does EXPLAIN ANALYZE give you that EXPLAIN does not?
Answer: It runs the query and shows the real time, the real number of rows and the number of loops for each step next to the estimates. So you see where the time goes and where the optimizer was wrong. Plain EXPLAIN shows only estimates.

Question: What is the cardinality of an index, and why does it matter?
Answer: It is the estimated number of different values. From it, MySQL computes how many rows a lookup returns on average and whether the index is worth using. If it is out of date, MySQL may choose the wrong index, and ANALYZE TABLE refreshes it.

Question: When would you create a histogram and not an index?
Answer: When a column has an uneven distribution and is used in filters, but is not selective enough or not important enough for an index. The histogram gives better estimates for the join order and costs nothing on writes. It does not make finding the rows faster.

Question: The same query is fast for most customers and very slow for one. How do you investigate?
Answer: Run EXPLAIN ANALYZE with the values of the slow customer and compare rows and loops with a normal one. Probably this customer has many more rows. Then look for an index that also covers the query for large customers, or limit the rows with a date range.

## Finding and fixing slow queries
You know how to read a plan. But which of the ten thousand statements of an application deserves your time? Not always the slowest one. A query of 20 milliseconds that runs a million times a day costs more than a report of ten minutes at night.

### Find them

The **slow query log** writes down statements that take too long.

```sql
SET PERSIST slow_query_log = ON;
SET PERSIST long_query_time = 0.5;
```

`SET PERSIST` changes the value now and keeps it after a restart. New connections use the new `long_query_time`. The default of 10 seconds is much too high for a web application. An entry shows the times and two important numbers:

```text
# Query_time: 1.92  Lock_time: 0.00  Rows_sent: 20  Rows_examined: 812440
SELECT id, title FROM posts WHERE author_id = 5 ORDER BY created_at DESC LIMIT 20;
```

It read 812,440 rows to return 20. A large gap between **examined** and **sent** almost always means a missing or a wrong index. The tool `mysqldumpslow` groups the log by the shape of the statement.

Without any log, the `sys` schema can answer the question "which statement cost the most in total?":

```sql
SELECT query, exec_count, total_latency, avg_latency, rows_examined_avg
FROM sys.statement_analysis
LIMIT 10;
```

It is sorted by total time. This is the best place to begin. The numbers count since the server started or the table was cleared.

### Large offsets

`LIMIT 20 OFFSET 100000` reads 100,020 rows and throws nearly all away. Each page gets slower. Remember where the last page ended instead, which is called **keyset pagination**:

```sql
SELECT id, total, created_at
FROM orders
WHERE customer_id = 7
  AND (created_at, id) < ('2026-03-01 10:00:00', 5120)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

The `id` breaks ties between equal times. MySQL does not always use an index well for a comparison of pairs. The longer form `created_at <= x AND (created_at < x OR id < y)` gives it a clear range on `created_at`.

If you must jump to page 5000, at least do the skipping in a covering index and join the rows afterwards:

```sql
SELECT o.*
FROM orders AS o
JOIN (
  SELECT id FROM orders ORDER BY created_at DESC LIMIT 20 OFFSET 100000
) AS page ON page.id = o.id
ORDER BY o.created_at DESC;
```

With an index on `created_at`, the inner query reads only that index. Only 20 full rows are looked up. This is called a **deferred join**.

### OR and mixed conditions

`WHERE customer_id = 7 OR email = 'a@example.com'` cannot use one composite index. MySQL may combine two indexes, or give up and read all. Two queries with `UNION` are often clearer and faster, each with its own index.

### Subqueries

MySQL turns `IN (SELECT ...)` and `EXISTS` into a **semijoin** when it can, so both are usually fine. A subquery that runs for each row shows as `DEPENDENT SUBQUERY` in the plan. With an index on the inner table it can be quick. Without one, rewrite it as a join to a grouped derived table.

### Counting

`SELECT COUNT(*) FROM orders` without a filter reads a whole index in InnoDB, because each transaction may see another number of rows. For a page that shows "about 200,000 orders", the estimate in `information_schema.tables` is enough. For exact and frequent counts, keep a summary table.

### Sorting and temporary tables

A sort uses up to `sort_buffer_size` of memory (256 KB by default) and then files. An internal temporary table lives in memory up to a limit and then moves to disk. Compare the counters:

```sql
SHOW GLOBAL STATUS LIKE 'Created_tmp%tables';
SHOW GLOBAL STATUS LIKE 'Sort_merge_passes';
```

Do not raise these buffers for the whole server as a first reaction, since they count for each connection. First ask whether an index can deliver the order, or whether the query sorts wide rows that it does not need yet.

### A method

1. Take the statement with the highest total time.
2. Run it with the real values and `EXPLAIN ANALYZE`.
3. Find the step where most time is spent, or where many rows are read and few survive.
4. Change one thing: an index, the form of the query, or the amount of data asked for.
5. Measure again, and check that writes did not get noticeably slower.

And ask the oldest question: does the page need this query at all? A result that changes once an hour can be cached or computed ahead.

### Exercise

This query needs 6 seconds on 40 million rows. Rewrite it and give the index.

```sql
SELECT * FROM logins
WHERE DATE(created_at) = '2026-03-08' AND user_id = '77'
ORDER BY created_at DESC LIMIT 50;
```

`user_id` is `BIGINT`.

### Solution

```sql
CREATE INDEX ix_logins_user_time ON logins (user_id, created_at);

SELECT id, created_at, ip FROM logins
WHERE user_id = 77
  AND created_at >= '2026-03-08' AND created_at < '2026-03-09'
ORDER BY created_at DESC LIMIT 50;
```

`DATE()` hid the column from the index. The new index has the equality first, then the range that is also the sort order, so MySQL reads 50 entries backwards and stops. The quotes around 77 were harmless, but a number belongs to a number column.

### Key points

- Look for the highest total time, not only for the longest single run.
- Many rows examined for few rows sent points to a missing index.
- Replace large offsets with keyset pagination.
- Change one thing at a time and measure again.

### Questions

Question: How do you find the queries that load a MySQL server most?
Answer: Use sys.statement_analysis or the statement tables in performance_schema, sorted by total latency. They count every statement by its shape. The slow query log with a low long_query_time gives concrete examples with their values. Then look at total time, executions, and rows examined against rows sent.

Question: Why is LIMIT 10 OFFSET 500000 slow, and what is the alternative?
Answer: MySQL reads and discards 500,000 rows before it returns ten. Keyset pagination remembers the last key of the previous page and starts there with a range condition on an index, so every page costs the same. If random page numbers are required, use a deferred join on a covering index.

Question: Why is COUNT(*) on a large InnoDB table slow?
Answer: InnoDB does not store an exact row count, because transactions can see different versions of the table. It must walk through an index and count the visible rows. Use an estimate or a counter table when you need the number often.

Question: Should you raise sort_buffer_size to 256 MB because you see Using filesort?
Answer: No. The buffer can be used by every connection at the same time, so the server may run out of memory. First check how many rows are sorted, then try an index in the right order or fewer columns. If one report needs more, set it in that session only.

## Using MySQL from an application
Many "slow database" problems are born in the application. It opens a new connection for each request, sends one query per row, or glues text into SQL. This lesson shows the pattern that works, with Python. The ideas are the same in every language.

### Never build SQL from text

If you put user input into the SQL string, the input can change the statement. With `name = "x' OR '1'='1"` a login check becomes true for everybody. This is **SQL injection**. Pass values separately, as parameters.

```python
import mysql.connector

connection = mysql.connector.connect(
    host="127.0.0.1", user="shop_app", password=load_password(),
    database="shop", charset="utf8mb4", connection_timeout=5,
)
cursor = connection.cursor(dictionary=True)
cursor.execute(
    "SELECT id, total FROM orders WHERE customer_id = %s AND status = %s",
    (7, "open"),
)
rows = cursor.fetchall()
```

`load_password` stands for your way to read a secret. `%s` is a placeholder of the driver, not text formatting, so do not put quotes around it. Names of tables and columns cannot be parameters. If a user can choose the sort column, compare the input with a fixed list of allowed names.

Some drivers only insert the values with correct escaping. Others use real **prepared statements**: the server parses the statement once and gets the values in a separate message. For a statement that runs many times, this also saves parsing.

### Transactions in code

With **autocommit**, which is the server's default, every statement is its own transaction. The Python driver turns it off, so you must call `commit()`, or your changes vanish when the connection closes. This is the most common beginner's bug with this driver.

```python
def place_order(connection, customer_id, product_id, quantity):
    cursor = connection.cursor()
    try:
        connection.start_transaction()
        cursor.execute(
            "UPDATE products SET stock = stock - %s "
            "WHERE id = %s AND stock >= %s",
            (quantity, product_id, quantity),
        )
        if cursor.rowcount != 1:
            raise ValueError("not enough stock")
        cursor.execute(
            "INSERT INTO orders (customer_id, status, total, created_at) "
            "SELECT %s, 'open', price * %s, UTC_TIMESTAMP() "
            "FROM products WHERE id = %s",
            (customer_id, quantity, product_id),
        )
        order_id = cursor.lastrowid
        connection.commit()
        return order_id
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
```

The check and the change of the stock are one statement, so two buyers cannot both take the last item. Between `start_transaction` and `commit`, do nothing slow: no mail, no call to another service. Every lock is held during that time.

Note what `rowcount` means: by default, MySQL reports the rows that were really **changed**. An update that sets a column to the value it already has gives 0. Drivers have an option to report found rows instead.

### A pool of connections

Opening a connection takes several network round trips, plus encryption and login. A **connection pool** keeps some connections open and lends them out.

```python
from mysql.connector import pooling

pool = pooling.MySQLConnectionPool(pool_name="shop", pool_size=10, **settings)


def open_orders(customer_id):
    connection = pool.get_connection()
    try:
        cursor = connection.cursor()
        cursor.execute(
            "SELECT id FROM orders WHERE customer_id = %s", (customer_id,)
        )
        return [row[0] for row in cursor.fetchall()]
    finally:
        connection.close()
```

`close()` gives the connection back to the pool here. The server allows 151 connections by default (`max_connections`). With 20 application processes and a pool of 10 each, you already need 200. Bigger pools do not make the server faster. When the processors are busy, more connections only wait inside the server. Start small, about 5 to 10 per process.

### The error "server has gone away"

The server closes a connection that was idle for `wait_timeout`, 8 hours by default, and firewalls often much earlier. The next query on it fails with "MySQL server has gone away" or "Lost connection". Let the pool test connections before use, and set the maximum age of a connection below the timeout. The same error appears when one statement is larger than `max_allowed_packet`.

### The N+1 problem

```text
SELECT id, name FROM customers LIMIT 50;
SELECT * FROM orders WHERE customer_id = 1;
SELECT * FROM orders WHERE customer_id = 2;
... 48 more
```

One query for the list, and one for each of its N rows. Each one is fast, but 50 round trips of 1 ms are 50 ms, and with a list of 1000 it is a second. Object mappers do this silently when you touch a relation in a loop. Load the related rows with one join or with `WHERE customer_id IN (...)`. Turn on the query log of your framework in development and count.

### Many rows

For inserts, send many rows in one statement, for example 500 to 1000, and commit once per batch. For reading millions of rows, use an unbuffered cursor, which streams the result, because by default the driver first collects everything in memory.

### Retry what may be retried

A deadlock (error 1213) or a lock wait timeout (1205) is a normal event under load. Roll back and run the **whole** transaction again, two or three times, with a short random pause. After a lost connection during `commit`, you do not know whether it worked. A unique key such as an order number from the client makes a repeat safe.

### Exercise

An application has 12 servers with 8 processes each, and each process has a pool of 15 connections. MySQL runs with `max_connections = 1000` on 16 cores. At peak time you see "Too many connections". What do you do?

### Solution

The application may open 12 * 8 * 15 = 1440 connections. Raising the limit to 1500 would remove the error, but 16 cores cannot run hundreds of queries at once, and each connection takes memory. Measure how many are busy (`Threads_running`), which is often below 50. Set the pool to about 5, which gives 480 in total, with a short timeout for waiting. If there are still too many idle connections, put a proxy that shares connections between the application and MySQL.

### Key points

- Pass values as parameters. Check names against a fixed list.
- Know whether your driver commits by itself.
- Use a small pool, and compute the total over all processes.
- Repeat the whole transaction after a deadlock.

### Questions

Question: How do prepared statements prevent SQL injection?
Answer: The text of the statement and the values travel separately. The server has parsed the statement before it sees the values, so a value can never become part of the SQL. Drivers that insert values on the client side must escape them correctly, and also prevent it when used with parameters.

Question: What is the N+1 query problem?
Answer: The application loads a list with one query and then sends one more query for each row of the list. The single queries are fast, but the many round trips add up. The fix is a join, or one query with IN for all ids.

Question: Your Python script inserts rows without any error, but the table stays empty. Why?
Answer: The driver has autocommit off, so the inserts are in an open transaction that is rolled back when the connection closes. Call commit() at the end, or turn autocommit on for simple scripts.

Question: Does a pool with 500 connections make a server with 16 cores faster than one with 50?
Answer: Usually not. Only about as many queries as there are cores can compute at the same time, and more threads mean more switching, more memory and more lock conflicts. A smaller pool lets requests wait in the application, and the total throughput is often higher.

## Views, procedures, triggers and events
MySQL can store programs next to the data. Used well, they keep a rule in one place. Used badly, they hide work that nobody finds. This lesson shows each kind and says when it fits.

### Views

A **view** is a stored query with a name.

```sql
CREATE SQL SECURITY INVOKER VIEW open_orders AS
SELECT o.id, c.name, o.total, o.created_at
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
WHERE o.status = 'open';

SELECT name, total FROM open_orders WHERE total > 100;
```

A view stores no rows. For simple views, MySQL merges the view's query with yours, so an index still works. If the view contains `GROUP BY`, `DISTINCT`, `LIMIT`, a window function or `UNION`, MySQL first computes its result into a temporary table. The plan then shows `DERIVED`. A chain of views on views gets slow for this reason.

`SQL SECURITY` decides whose rights count. With `DEFINER`, the default, the view runs with the rights of the person who created it. So a user can read the view without rights on the tables. With `INVOKER`, the caller needs rights on the tables. MySQL has no materialized views. Build a summary table and refresh it with an event or a job.

### Stored procedures

A **procedure** is a named block of statements that runs on the server.

```sql
DELIMITER //
CREATE PROCEDURE delete_old_logs(IN keep_days INT, OUT removed INT)
BEGIN
  DECLARE batch INT DEFAULT 1;
  SET removed = 0;
  WHILE batch > 0 DO
    DELETE FROM logs
    WHERE created_at < NOW() - INTERVAL keep_days DAY
    LIMIT 5000;
    SET batch = ROW_COUNT();
    SET removed = removed + batch;
  END WHILE;
END //
DELIMITER ;

CALL delete_old_logs(90, @n);
SELECT @n;
```

`DELIMITER` is a command of the client, not of the server. The body contains semicolons, so the client needs another sign for the end of the whole statement. `IN` parameters bring values in, `OUT` parameters bring results back. `@n` is a user variable that lives as long as the connection.

For errors, you declare a **handler**. This one undoes everything and passes the error on:

```sql
DECLARE EXIT HANDLER FOR SQLEXCEPTION
BEGIN
  ROLLBACK;
  RESIGNAL;
END;
```

It stands at the beginning of the body, after the variables. `SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stock is too low'` raises an error of your own.

### Stored functions

A **function** returns one value and is used inside a query.

```sql
CREATE FUNCTION net_price(gross DECIMAL(10, 2), rate DECIMAL(4, 2))
RETURNS DECIMAL(10, 2) DETERMINISTIC NO SQL
RETURN ROUND(gross / (1 + rate / 100), 2);
```

`DETERMINISTIC` promises that equal input gives equal output. The server does not check the promise. A function runs once per row, so one that queries a table inside is slow in a large `SELECT`. A plain join is better.

### Triggers

A **trigger** runs for each changed row, before or after the change.

```sql
CREATE TRIGGER orders_status_log
AFTER UPDATE ON orders
FOR EACH ROW
INSERT INTO order_log (order_id, old_status, new_status, changed_at)
SELECT NEW.id, OLD.status, NEW.status, NOW() FROM DUAL
WHERE NOT (OLD.status <=> NEW.status);
```

`OLD` is the row before and `NEW` the row after. `FROM DUAL` stands for "no table", and the `WHERE` skips updates that keep the status. In a `BEFORE` trigger you may change `NEW`, for example to trim a name. A trigger belongs to the transaction of the statement: if it fails, the change fails too.

Limits: MySQL has only row triggers, so an update of a million rows runs it a million times. A trigger cannot change the table that fired it. Changes made by foreign key cascades do not fire triggers.

### Events

An **event** is a job with a schedule, kept in the server.

```sql
CREATE EVENT clean_logs
ON SCHEDULE EVERY 1 DAY STARTS '2026-01-01 03:00:00'
DO CALL delete_old_logs(90, @n);
```

`SHOW EVENTS` lists them. Errors only go to the server's error log, so nobody may notice when a job stops working. For important jobs, an external scheduler with alerts is better.

### When to use which

| Tool | Good for | Be careful |
|---|---|---|
| View | hiding a complex join, limiting columns | views on views |
| Procedure | many steps close to the data, batch work | logic that is hard to test |
| Function | small pure calculations | queries inside |
| Trigger | audit logs, derived columns | surprises, slow bulk changes |
| Event | simple cleaning | no alerts |

Most teams keep business rules in the application, where they have tests, reviews and version control. If you store programs in MySQL, keep their source in your repository too and install them with your migrations. Remember them in backups, since `mysqldump` includes routines and events only with `--routines --events`.

### Exercise

Write a trigger that makes sure that the price of a product never drops by more than half in one update.

### Solution

```sql
DELIMITER //
CREATE TRIGGER products_price_guard
BEFORE UPDATE ON products
FOR EACH ROW
BEGIN
  IF NEW.price < OLD.price / 2 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'price may not drop by more than half';
  END IF;
END //
DELIMITER ;
```

A `CHECK` cannot do this, because it sees only the new row and not the old one.

### Key points

- A simple view is merged into your query. One with grouping becomes a temporary table.
- `DELIMITER` is a client command that lets a body contain semicolons.
- Triggers run once per row, inside the same transaction.
- Keep the source of stored programs in version control and in your backups.

### Questions

Question: Does a view make a query faster?
Answer: No. It is a stored query without rows of its own. A simple view is merged into the outer query and costs nothing extra. A view with grouping or DISTINCT is computed first, which can even be slower. For speed you need a summary table.

Question: What is the difference between a procedure and a function?
Answer: A procedure is called with CALL, can return result sets and OUT parameters, and can control transactions. A function returns exactly one value, is used inside an expression, and cannot commit or roll back.

Question: Why do some teams avoid triggers?
Answer: They are invisible in the code that makes the change, so side effects surprise people. They run for each row, which slows down bulk changes, and they are hard to test. They are still useful for audit logs that no application may bypass.

Question: What does SQL SECURITY DEFINER mean for a view?
Answer: The view reads its tables with the rights of the account that defined it. A user who may select from the view needs no rights on the tables. This can be used to show only some columns, but it is a risk when a powerful account defines a careless view.
