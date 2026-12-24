---
title: Working with data
level: intermediate
---

## SQL that you will use every day
Snowflake speaks standard SQL: joins, groups, common table expressions and window functions work as you know them. This lesson shows the parts that are different or especially useful in a warehouse.

### Removing duplicates with QUALIFY

Raw data often has several versions of the same row. You want the newest one for each key. With standard SQL you number the rows in a subquery and filter outside:

```sql
CREATE TABLE raw_orders (order_id INTEGER, status TEXT, updated_at TEXT);
INSERT INTO raw_orders VALUES
  (1, 'new', '2026-03-01'), (1, 'paid', '2026-03-02'),
  (2, 'new', '2026-03-01'), (2, 'new', '2026-03-01');

SELECT order_id, status
FROM (
  SELECT order_id, status,
         ROW_NUMBER() OVER (
           PARTITION BY order_id ORDER BY updated_at DESC
         ) AS n
  FROM raw_orders
)
WHERE n = 1
ORDER BY order_id;
```

Output:
```text
order_id | status
1 | paid
2 | new
```

`WHERE` runs before window functions, so it cannot use them, and that forces the subquery. Snowflake has **QUALIFY**, a filter that runs after the window functions:

```sql
SELECT order_id, status, updated_at
FROM raw_orders
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY order_id ORDER BY updated_at DESC
) = 1;
```

The order in which the parts run is: `FROM`, `WHERE`, `GROUP BY`, `HAVING`, window functions, `QUALIFY`, `DISTINCT`, `ORDER BY`, `LIMIT`. If two rows have the same `updated_at`, the winner is not fixed. Add a second column to the order that makes it unique.

### MERGE: update and insert in one step

```sql
MERGE INTO orders AS t
USING (
  SELECT * FROM raw_orders
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY order_id ORDER BY updated_at DESC) = 1
) AS s
ON t.order_id = s.order_id
WHEN MATCHED AND s.updated_at > t.updated_at THEN
  UPDATE SET status = s.status, updated_at = s.updated_at
WHEN NOT MATCHED THEN
  INSERT (order_id, status, updated_at)
  VALUES (s.order_id, s.status, s.updated_at);
```

Run it twice, and the second time changes nothing. This is what you want from a load. The source must have one row for each key. Otherwise, by default, the statement fails with an error about duplicate row matches, since it is unclear which one counts. The condition with `updated_at` stops an old file from replacing newer data.

### Useful extras

| Feature | Example |
|---|---|
| use an alias in the same SELECT | `SELECT total * 0.2 AS tax, total + tax AS gross` |
| group by all plain columns | `GROUP BY ALL` |
| choose columns | `SELECT * EXCLUDE (note) RENAME (id AS order_id)` |
| short condition | `IFF(total > 100, 'large', 'small')` |
| count with a condition | `COUNT_IF(status = 'paid')` |
| value of another column at the maximum | `MAX_BY(status, updated_at)` |
| join by the nearest earlier time | `ASOF JOIN ... MATCH_CONDITION (o.at >= p.at)` |
| fast estimate of different values | `APPROX_COUNT_DISTINCT(user_id)` |
| list as text | `LISTAGG(sku, ', ') WITHIN GROUP (ORDER BY sku)` |

An alias with the same name as a column of the table is a trap: in `WHERE`, the name means the column of the table and not your new value. Choose new names.

### Dates

```sql
SELECT DATE_TRUNC('month', ordered_at) AS month,
       SUM(total) AS revenue
FROM orders
WHERE ordered_at >= DATEADD('month', -6, DATE_TRUNC('month', CURRENT_DATE()))
GROUP BY ALL
ORDER BY month;
```

`DATEDIFF('month', '2026-01-31', '2026-02-01')` is 1. It counts how many borders of a month lie between the dates, not whole months. Interviewers like this one. For a report with every day, also those without sales, join a **calendar table** and do not rely on the orders.

### Comparing NULL

`NULL = NULL` is not true. In joins that must treat two missing values as equal, write `a.city IS NOT DISTINCT FROM b.city`. When you sort in ascending order, `NULL` comes last by default. Text comparison respects case, so `'Paid' = 'paid'` is false. `ILIKE` ignores case.

### Star schemas

In a warehouse, tables are often arranged as a **star**. A **fact table** has one row for each event, such as an order line, with numbers and keys. **Dimension tables** describe things: customer, product, date. Before you build a fact table, say in one sentence what one row means. This is its **grain**: "one row for each line of an order". Most wrong totals come from joining tables with different grains, because rows are multiplied.

### Exercise

The table `prices(sku, valid_from, price)` holds the history of prices. Write a query for the current price of each product, without prices that start in the future.

### Solution

```sql
SELECT sku, price
FROM prices
WHERE valid_from <= CURRENT_DATE()
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY sku ORDER BY valid_from DESC
) = 1;
```

`WHERE` removes future prices first. Then the rows are numbered, and the newest one stays.

### Key points

- QUALIFY filters on window functions without a subquery.
- MERGE needs one source row for each key and makes loads safe to repeat.
- DATEDIFF counts borders and not full periods.
- Say the grain of a fact table in one sentence before you build or join it.

### Questions

Question: What does QUALIFY do?
Answer: It filters rows by the result of a window function, after WHERE, GROUP BY and HAVING have run. A typical use is to keep the newest row for each key with ROW_NUMBER() = 1, without a subquery.

Question: A MERGE fails with an error about duplicate rows. What is the reason?
Answer: The source has more than one row for the same key, so Snowflake cannot know which one should update the target. I remove duplicates in the source first, with QUALIFY and a clear order.

Question: After you join orders with order lines, the sum of the order total is too high. Why?
Answer: The grain changed. Each order now appears once for each of its lines, so its total is added several times. I sum the lines, or aggregate the lines to one row for each order before the join.

## JSON and other semi-structured data
An app sends events as JSON. New fields appear every week. If each field were a column, every change would break the load. Snowflake stores such data in a column of the type **VARIANT** and lets you query it with SQL.

```sql
CREATE TABLE raw_events (
  body      VARIANT,
  file_name VARCHAR,
  loaded_at TIMESTAMP_NTZ DEFAULT SYSDATE()
);

INSERT INTO raw_events (body)
SELECT PARSE_JSON('{
  "user": {"id": 42, "city": "Pune"},
  "at": "2026-03-01T10:15:00Z",
  "items": [{"sku": "A1", "qty": 2}, {"sku": "B7", "qty": 1}]
}');

SELECT body:user.id::NUMBER       AS user_id,
       body:user.city::VARCHAR    AS city,
       body:items[0].sku::VARCHAR AS first_sku
FROM raw_events;
```

| USER_ID | CITY | FIRST_SKU |
|---|---|---|
| 42 | Pune | A1 |

A colon goes into the document, dots go deeper, and brackets take an element of a list. `::` casts to a type. Without the cast the result is still a VARIANT, and text is shown in double quotes, as in `"Pune"`. Joins and comparisons with such values give surprises, so always cast.

Names inside the document respect case: `body:User.id` gives `NULL`, not an error. A typing mistake therefore looks like missing data.

`INSERT ... VALUES` does not accept `PARSE_JSON`, so the example uses `INSERT ... SELECT`.

### Lists become rows with FLATTEN

`FLATTEN` is a table function that returns one row for each element of a list. `LATERAL` lets it use the row on its left.

```sql
SELECT e.body:user.id::NUMBER AS user_id,
       i.index                AS position,
       i.value:sku::VARCHAR   AS sku,
       i.value:qty::NUMBER    AS qty
FROM raw_events AS e,
     LATERAL FLATTEN(INPUT => e.body:items) AS i;
```

| USER_ID | POSITION | SKU | QTY |
|---|---|---|---|
| 42 | 0 | A1 | 2 |
| 42 | 1 | B7 | 1 |

`value` is the element, `index` its position, and for objects `key` is the name. An event with an empty or missing list disappears from the result. Write `OUTER => TRUE` to keep it with `NULL` values. This is the same difference as between an inner and a left join.

In plain Python the two versions look like this:

```python
events = [
    {"id": 1, "items": ["A1", "B7"]},
    {"id": 2, "items": []},
]


def flatten(rows, outer=False):
    for row in rows:
        if not row["items"] and outer:
            yield row["id"], None
        for item in row["items"]:
            yield row["id"], item


print(list(flatten(events)))
print(list(flatten(events, outer=True)))
```

Output:
```text
[(1, 'A1'), (1, 'B7')]
[(1, 'A1'), (1, 'B7'), (2, None)]
```

### Two kinds of nothing

JSON has its own `null`. `{"city": null}` stores a **JSON null** inside the VARIANT, and `body:city IS NULL` is false for it. If the field is missing, the result is an SQL `NULL`, and `IS NULL` is true. After a cast, `body:city::VARCHAR`, both are SQL `NULL`. One more reason to cast. The option `STRIP_NULL_VALUES` of the file format removes JSON nulls while loading.

### Loading JSON

A file with one JSON object for each line loads directly. If the file is one large list, set `STRIP_OUTER_ARRAY = TRUE`, or the whole list goes into one row and may be too large.

```sql
COPY INTO raw_events (body, file_name)
FROM (SELECT $1, METADATA$FILENAME FROM @lake/events/)
FILE_FORMAT = (TYPE = JSON STRIP_OUTER_ARRAY = TRUE);
```

### How to work with it

Keep the raw document in one table, and build a clean table with typed columns from it. Reports read the clean one. This has three advantages: the load never breaks because of a new field, you can build the clean table again from the raw data, and types are checked in one place.

Snowflake stores fields of a VARIANT that occur often as own columns inside, so queries on them are fast. That does not work well when a field has different types, such as a number in one row and text in another, or when dates are kept as text. For fields that you filter often, use real columns.

To build JSON, use `OBJECT_CONSTRUCT('id', order_id, 'total', total)` and `ARRAY_AGG(...)`.

### Exercise

`raw_carts.body` holds `{"cart": 7, "coupons": ["SPRING", "VIP"]}`, and many carts have no `coupons`. List cart number and coupon, one row for each, and keep carts without coupons.

### Solution

```sql
SELECT r.body:cart::NUMBER AS cart,
       c.value::VARCHAR    AS coupon
FROM raw_carts AS r,
     LATERAL FLATTEN(INPUT => r.body:coupons, OUTER => TRUE) AS c;
```

`c.value` is the text itself, because the elements are not objects. Without `OUTER`, carts with no coupons would be missing.

### Key points

- VARIANT holds JSON; use a colon, dots and a cast with `::`.
- FLATTEN makes one row for each element, and OUTER keeps rows with empty lists.
- Paths respect case, and a wrong path gives NULL without an error.
- Keep raw documents, and build typed tables from them.

### Questions

Question: Why should you cast values that you take from a VARIANT?
Answer: Without a cast the value stays a VARIANT. Text appears with quotes, comparisons and joins can behave in unexpected ways, and a JSON null is not an SQL NULL. The cast gives a normal type and checks the value.

Question: What is the difference between FLATTEN with and without OUTER?
Answer: Without it, rows whose list is empty or missing disappear, as in an inner join. With OUTER => TRUE they stay, with NULL in the columns of the element, as in a left join.

Question: How do you design a pipeline for JSON events whose fields change often?
Answer: Load each event unchanged into a VARIANT column with the file name and load time. Then build a typed table or view with the fields that are needed. New fields do not break the load and can be added later from the raw data.

## Time Travel, clones and kinds of tables
At 14:05 somebody runs `DELETE FROM orders` without a `WHERE`. In many systems this means a restore that takes hours. In Snowflake it takes one statement, because files are never changed in place. Every change writes new files and lets the table point at them. The old files stay for some time.

### Time Travel

```sql
SELECT COUNT(*) FROM orders AT (TIMESTAMP => '2026-03-01 14:00:00'::TIMESTAMP_LTZ);
SELECT COUNT(*) FROM orders AT (OFFSET => -60 * 10);
SELECT COUNT(*) FROM orders BEFORE (STATEMENT => '<query id of the delete>');

DROP TABLE orders;
UNDROP TABLE orders;
```

`AT` includes the changes of that moment, and `BEFORE` stops just before a statement. You find the query id in the query history. To repair the table:

```sql
CREATE TABLE orders_restored CLONE orders
  BEFORE (STATEMENT => '<query id of the delete>');
ALTER TABLE orders SWAP WITH orders_restored;
```

`SWAP WITH` exchanges two tables in one step. The broken state stays available for study. If only some rows are damaged, insert or merge them from the old state.

The setting `DATA_RETENTION_TIME_IN_DAYS` says how long old versions are kept: one day by default, up to 90 days with the Enterprise edition. After that, permanent tables have seven more days of **Fail-safe**. You cannot read these data yourself. Only Snowflake's support can try to restore them after a disaster.

> `CREATE OR REPLACE TABLE` makes a new table. Time Travel on the new one does not reach the old one. Rename the new table and use `UNDROP` to get the old one back.

### Zero copy clones

```sql
CREATE DATABASE shop_test CLONE shop;
```

This takes seconds or minutes, even for terabytes, and needs no extra space at first. A clone copies the list of files and not the files. Both tables then share them. When one side changes, only the new files need space.

```python
class Table:
    def __init__(self, files):
        self.files = list(files)

    def clone(self):
        return Table(self.files)

    def rewrite(self, old, new):
        self.files[self.files.index(old)] = new


orders = Table(["f1", "f2", "f3"])
test = orders.clone()
test.rewrite("f2", "f2-changed")
print(orders.files)
print(test.files)
print("files stored:", len(set(orders.files) | set(test.files)))
```

Output:
```text
['f1', 'f2', 'f3']
['f1', 'f2-changed', 'f3']
files stored: 4
```

Use clones to test a migration on real data, to give each developer a database, or to keep a state before a risky change. Remember that a clone also contains the personal data of the original. When you clone a table, rights on it are not copied. When you clone a schema or database, the rights on the objects inside are, but not those on the database itself. Tasks inside a clone are suspended at first.

### Kinds of tables

| Kind | Time Travel | Fail-safe | Lives | Use |
|---|---|---|---|---|
| permanent | up to 90 days | 7 days | until dropped | data that you cannot get again |
| transient | 0 or 1 day | none | until dropped | staging tables that can be rebuilt |
| temporary | 0 or 1 day | none | until the session ends | steps in one job |
| external | none | none | files stay in your bucket | rare reads without loading |
| Iceberg | by snapshots of the format | none | open files in your bucket | data shared with other engines |

A large table that is built new each night as a permanent table keeps many old versions: one for each day of retention, and seven days of Fail-safe. It can take ten times its own size. Make such tables transient.

`SELECT table_name, active_bytes, time_travel_bytes, failsafe_bytes FROM snowflake.account_usage.table_storage_metrics` shows where the space goes.

### Exercise

A developer ran `UPDATE customers SET city = 'Pune'` without a condition 20 minutes ago. Since then, new customers were added. Repair the cities without losing the new customers.

### Solution

```sql
UPDATE customers AS c
SET city = old.city
FROM customers BEFORE (STATEMENT => '<query id of the update>') AS old
WHERE c.customer_id = old.customer_id
  AND c.city IS DISTINCT FROM old.city;
```

A full restore would remove the new customers. Joining with the old state repairs only the rows that existed. If somebody corrected a city by hand after the mistake, that correction would be overwritten too, so look at the changed rows first.

### Key points

- Old versions of a table can be read, cloned and restored within the retention time.
- A clone shares files with its source, so it is fast and takes space only for changes.
- Staging tables that can be rebuilt should be transient.
- CREATE OR REPLACE hides the old table from Time Travel on the new one; use rename and UNDROP.

### Questions

Question: Why can Snowflake clone a very large table in a short time and with almost no extra storage?
Answer: The clone only copies the list of stored files, not the files. Both tables share the same data until one of them changes, and only the changed parts need new storage.

Question: What is the difference between Time Travel and Fail-safe?
Answer: Time Travel is for you: you query, clone or restore old states yourself within the retention time. Fail-safe is seven more days after that for permanent tables, only Snowflake's support can use it, and there is no promise about how fast. Both cost storage.

Question: Storage is five times larger than the data in the tables. What do you look for?
Answer: Old versions. I compare active, Time Travel and Fail-safe bytes for each table. Usually large tables that are rebuilt or updated all day are permanent with a long retention. I make them transient or shorten the retention, and drop clones that nobody uses.

## Streams and tasks: processing only changes
A table of raw orders grows by a million rows a day. The report table is built from it. Reading everything each time wastes work. You want "what changed since I last looked", and you want it to run by itself. Snowflake has an object for each: **streams** and **tasks**.

### A stream is a bookmark

```sql
CREATE STREAM raw_orders_changes ON TABLE raw_orders;

SELECT order_id, status, METADATA$ACTION, METADATA$ISUPDATE
FROM raw_orders_changes;
```

A stream stores no copy of the data. It stores a position in the version history of the table. A query on it compares the table at that position with now, and returns the difference. The extra columns say what happened:

| METADATA$ACTION | METADATA$ISUPDATE | Meaning |
|---|---|---|
| INSERT | FALSE | new row |
| DELETE | FALSE | deleted row |
| DELETE and INSERT | TRUE | one updated row: old and new version |

You see the net change. A row that was added and deleted between two readings does not appear at all.

The position moves only when a statement that writes data uses the stream and its transaction is committed. A plain `SELECT` does not move it. So if your job fails, the changes are still there at the next run. Python can show the rule:

```python
class Stream:
    def __init__(self, table):
        self.table, self.position = table, len(table)

    def read(self):
        return self.table[self.position:]

    def consume(self, target, fail=False):
        rows, end = self.read(), len(self.table)
        if fail:
            return "failed, position kept"
        target.extend(rows)
        self.position = end
        return f"wrote {len(rows)}"


raw, report = [], []
stream = Stream(raw)
raw += ["o1", "o2"]
print(stream.read(), stream.consume(report, fail=True))
print(stream.consume(report), stream.read())
```

Output:
```text
['o1', 'o2'] failed, position kept
wrote 2 []
```

Each consumer needs its own stream. If two jobs use the same one, the first takes the changes away from the second. For tables where rows are only added, `APPEND_ONLY = TRUE` is cheaper.

A stream becomes **stale**, unusable, if it is not consumed for longer than the retention of the table allows. Snowflake extends it up to 14 days by default for tables with streams. `SHOW STREAMS` has a column `stale_after`. A stale stream must be created again, and you must process the full table once.

### A task runs SQL on a schedule

```sql
CREATE TASK load_orders
  WAREHOUSE = etl_wh
  SCHEDULE = '5 MINUTE'
  WHEN SYSTEM$STREAM_HAS_DATA('raw_orders_changes')
AS
MERGE INTO orders AS t
USING (
  SELECT * FROM raw_orders_changes
  WHERE METADATA$ACTION = 'INSERT'
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY order_id ORDER BY updated_at DESC) = 1
) AS s
ON t.order_id = s.order_id
WHEN MATCHED THEN UPDATE SET status = s.status, updated_at = s.updated_at
WHEN NOT MATCHED THEN INSERT (order_id, status, updated_at)
  VALUES (s.order_id, s.status, s.updated_at);

ALTER TASK load_orders RESUME;
```

`WHEN` is checked without starting the warehouse, so an empty run costs nearly nothing. A new task is **suspended**. Forgetting `RESUME` is the most common reason why "the task does not run". Without `WAREHOUSE`, Snowflake chooses the compute itself, which is called a serverless task.

A schedule can also be a cron line with a time zone: `USING CRON 0 6 * * * Asia/Kolkata`. Be careful with zones that change to summer time: a task at 2:30 may run twice or not at all on that day.

### Chains of tasks

`CREATE TASK build_report AFTER load_orders AS ...` starts when the first one is finished. Such a **task graph** has one root with a schedule. Resume the children first and the root last. If a run is still going when the next one is due, the next is skipped by default, so runs do not overlap.

```sql
SELECT name, state, error_message, scheduled_time
FROM TABLE(information_schema.task_history(
  scheduled_time_range_start => DATEADD('hour', -24, CURRENT_TIMESTAMP())))
WHERE state = 'FAILED'
ORDER BY scheduled_time DESC;
```

Nobody looks at this every day, so set up a message: a task can have an `ERROR_INTEGRATION` that sends failures to the notification service of your cloud.

For pipelines over many systems, teams use a separate scheduler such as Airflow. Tasks are good for work that stays inside Snowflake.

### Exercise

Two teams want the changes of `raw_orders`: one updates the report table, the other sends mails. How many streams, and what happens if the mail job is broken for three weeks?

### Solution

Two streams, one for each consumer, since using a stream moves its position. The report is not affected by the broken mail job. The stream of the mail job becomes stale after its limit, about 14 days by default. Then it must be created again, and the job must find the missing orders by comparing the tables, for example with a column `mail_sent_at`.

### Key points

- A stream is a position in the history of a table and returns the net changes since then.
- The position moves only with a committed write that uses the stream.
- One stream for each consumer, and consume it before it becomes stale.
- New tasks are suspended; resume children first and the root last.

### Questions

Question: What happens to the data in a stream when the consuming job fails?
Answer: Nothing is lost. The offset moves only when the transaction that writes from the stream commits. The next run sees the same changes and the new ones. That makes the job safe to repeat.

Question: How does an update appear in a standard stream?
Answer: As two rows: a DELETE with the old version and an INSERT with the new one, both with METADATA$ISUPDATE set to TRUE. A job that only needs the newest state uses the INSERT rows.

Question: A task was created, but it never runs. What do you check?
Answer: Whether it was resumed, because new tasks are suspended. Then whether the role has the right to execute tasks, whether the WHEN condition is ever true, and the task history for errors. In a graph, the root must be resumed as well.

## Continuous loading and dynamic tables
A nightly load is too slow for some teams. They want data that is a few minutes old. You could run `COPY` every minute, but a warehouse would then never sleep. Snowflake offers services that load and transform in the background.

### Snowpipe

**Snowpipe** loads files as soon as they arrive.

```sql
CREATE PIPE orders_pipe AUTO_INGEST = TRUE AS
COPY INTO raw_orders FROM @lake/orders/;
```

With `AUTO_INGEST`, the cloud storage sends a message for each new file, and Snowflake loads it, usually within a minute or so. It uses compute managed by Snowflake and not one of your warehouses, and you pay for what is loaded.

Differences from a normal COPY that interviewers like:

| Point | COPY INTO | Snowpipe |
|---|---|---|
| starts | you or a scheduler | a new file |
| compute | your warehouse | managed by Snowflake |
| memory of loaded files | 64 days | 14 days |
| default for a bad file | stop the statement | skip the file |
| transaction | one for the statement | several, files may appear in any order |

Because bad files are skipped silently, you must look. `SELECT SYSTEM$PIPE_STATUS('orders_pipe')` shows whether it runs and how many files wait, and the table function `COPY_HISTORY` lists files with errors. Files that were there before the pipe are not loaded by themselves. `ALTER PIPE orders_pipe REFRESH` loads files of the last seven days, and a COPY loads older ones.

Files that arrive every second with a few kilobytes are expensive. Collect them for about a minute first.

**Snowpipe Streaming** goes without files. A program or a Kafka connector sends rows directly into the table, and they can be queried after seconds.

### Dynamic tables

With streams and tasks you describe **how** to update a result. A **dynamic table** describes only **what** the result is and how old it may be.

```sql
CREATE DYNAMIC TABLE daily_sales
  TARGET_LAG = '15 minutes'
  WAREHOUSE = etl_wh
AS
SELECT DATE_TRUNC('day', o.ordered_at) AS day,
       c.country,
       SUM(o.total) AS revenue
FROM orders AS o
JOIN customers AS c ON c.customer_id = o.customer_id
GROUP BY ALL;
```

Snowflake refreshes the table so that it is at most about 15 minutes behind its sources. Where the query allows it, only changes are processed, an **incremental refresh**. Otherwise, the result is computed again in full. The mode is shown by `SHOW DYNAMIC TABLES`. Functions such as `CURRENT_TIMESTAMP` or some complex constructs prevent the incremental mode, and then each refresh can be as expensive as building the whole table.

Dynamic tables can build on each other. In the middle of a chain, write `TARGET_LAG = DOWNSTREAM`. Then a table is refreshed only when a later one needs it.

### Views and materialized views

- A normal **view** stores only the text of a query. Every reader pays for the work.
- A **materialized view** stores the result of a query over **one** table and is always up to date for the reader. It allows no joins and needs the Enterprise edition. It suits a small, often used part of a huge table.
- A dynamic table allows joins and chains, but is behind by its lag.

### Choosing

| Need | Choice |
|---|---|
| files every night | COPY in a task or scheduler |
| files all day, fresh within minutes | Snowpipe |
| single events, fresh within seconds | Snowpipe Streaming |
| transformed tables, fresh within minutes, only SQL | dynamic tables |
| own logic, calls of procedures, MERGE with special rules | streams and tasks |
| many models with tests and documentation | a tool such as dbt |

Ask what "real time" means for the person who asks. A dashboard that is opened once a morning does not need data from the last minute. Each step toward zero delay costs more compute.

### Exercise

A manager wants "live" sales on a screen in the office. Orders arrive as small JSON files, about 20 each minute. Suggest a pipeline and name the delay.

### Solution

Let the source collect orders for one minute into one file. Snowpipe loads the file into a raw table with a VARIANT column, about one or two minutes after the order. A dynamic table with a lag of two minutes builds the sums by country. The screen shows numbers that are about five minutes old. Show the time of the last order on the screen, so that people see when the flow stops. If five minutes are not acceptable, use Snowpipe Streaming, and compare the cost with the benefit.

### Key points

- Snowpipe loads files as they arrive, on compute managed by Snowflake, and skips bad files by default.
- A dynamic table states the result and its maximum age, and Snowflake does the refresh.
- Check whether a dynamic table refreshes incrementally, since full refreshes cost more.
- Ask for the needed freshness first, because each step to less delay costs more.

### Questions

Question: What is the difference between COPY INTO and Snowpipe?
Answer: COPY runs when you start it, on your warehouse, as one statement. Snowpipe reacts to new files, runs on compute managed by Snowflake, and loads in small steps. It remembers files for 14 days and not 64, and by default skips files with errors, so it needs monitoring.

Question: When do you use a dynamic table and when streams with tasks?
Answer: A dynamic table when the result can be written as one query and a target age is enough. Streams and tasks when I need control: special rules for updates, procedures, several targets, or steps outside of a query.

Question: A dynamic table with a lag of one minute causes high cost. What do you check?
Answer: Whether it refreshes incrementally or in full, and how much the sources change. Then whether anybody needs one minute. A longer lag, DOWNSTREAM for tables in the middle, or a query that allows incremental refresh usually solves it.

## Roles and privileges
Everybody can read the salaries, or nobody can read anything. Both happen when rights are given without a plan. In Snowflake, rights are never given to a table for a person directly. They go to a **role**, and people get roles.

### The basic rules

1. Every object, such as a table or a warehouse, is **owned** by one role, normally the one that created it.
2. The owner grants **privileges** on it to other roles.
3. Roles are granted to users and to other roles. The upper role then has everything the lower one has.
4. A session has one primary role. By default it can also use the user's other roles as **secondary roles** for reading and writing, but new objects belong to the primary role.

```sql
USE ROLE useradmin;
CREATE ROLE sales_reader;
CREATE ROLE analyst;
GRANT ROLE sales_reader TO ROLE analyst;
GRANT ROLE analyst TO USER mina;
GRANT ROLE analyst TO ROLE sysadmin;

USE ROLE securityadmin;
GRANT USAGE ON DATABASE shop TO ROLE sales_reader;
GRANT USAGE ON SCHEMA shop.sales TO ROLE sales_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA shop.sales TO ROLE sales_reader;
GRANT SELECT ON FUTURE TABLES IN SCHEMA shop.sales TO ROLE sales_reader;
GRANT USAGE ON WAREHOUSE reporting_wh TO ROLE analyst;
```

To read one table, a role needs four things: `USAGE` on the database, `USAGE` on the schema, `SELECT` on the table, and `USAGE` on a warehouse. If one is missing, the error says that the object does not exist or is not authorized.

`ON ALL TABLES` covers only those that exist now. `ON FUTURE TABLES` covers later ones. You usually need both. Without the second, a table that is rebuilt with `CREATE OR REPLACE` loses its readers each night.

### The built-in roles

| Role | For |
|---|---|
| `ACCOUNTADMIN` | everything, including the bill; for very few people |
| `SECURITYADMIN` | can manage all grants; includes USERADMIN |
| `USERADMIN` | creates users and roles |
| `SYSADMIN` | creates databases and warehouses |
| `PUBLIC` | everybody has it; grant nothing important to it |

Do not create tables as `ACCOUNTADMIN`. They would belong to it, and nobody else could manage them. Grant your own roles to `SYSADMIN` in the end, so that administrators can reach all objects.

### Two levels of roles

A pattern that works in most companies has two kinds:

- **Access roles** describe a right on data: `sales_reader`, `sales_writer`.
- **Functional roles** describe a job: `analyst`, `loader`. They get access roles and warehouses.

```python
grants = {
    "analyst": ["sales_reader", "web_reader"],
    "loader": ["sales_writer"],
    "sales_writer": ["sales_reader"],
}


def all_roles(role):
    found = {role}
    for child in grants.get(role, []):
        found |= all_roles(child)
    return found


print(sorted(all_roles("analyst")))
print(sorted(all_roles("loader")))
```

Output:
```text
['analyst', 'sales_reader', 'web_reader']
['loader', 'sales_reader', 'sales_writer']
```

When a person changes the team, you change one grant. When a new schema appears, you add one access role. `SHOW GRANTS TO ROLE analyst` and `SHOW GRANTS ON TABLE orders` answer "what can this role do?" and "who can read this?".

### Logging in

- People log in with the single sign-on of the company, or with a password and a second factor.
- Programs get a user of the type `SERVICE`, which cannot use a password. They log in with a **key pair** or with short-lived tokens. Each program has its own user.
- A **network policy** limits the addresses from which a login is possible.
- Turn off users of people who leave. With an identity system connected by SCIM this happens by itself.

### Exercise

A new analyst sees the database but gets "not authorized" on the table `orders_daily`, which is built each night with `CREATE OR REPLACE`. Yesterday it worked for others. Find the reason and a lasting fix.

### Solution

The table is new each night, and grants on the old one are gone. `SHOW GRANTS ON TABLE shop.sales.orders_daily` shows only the owner. The lasting fix is `GRANT SELECT ON FUTURE TABLES IN SCHEMA shop.sales TO ROLE sales_reader`, together with a grant for the present table. Another way is `CREATE OR REPLACE TABLE ... COPY GRANTS` in the job.

### Key points

- Rights go to roles, roles go to users and other roles.
- Reading a table needs USAGE on database, schema and warehouse, and SELECT on the table.
- Use future grants for tables that are created later or rebuilt.
- Keep ACCOUNTADMIN for few people and never for daily work.

### Questions

Question: What does a role need to run SELECT on a table?
Answer: USAGE on the database and the schema, SELECT on the table, and USAGE on a warehouse that runs the query. The message is the same when the table is missing and when a right is missing, so I check all of them.

Question: What are future grants?
Answer: A rule that gives a privilege on objects that will be created later in a schema or database. Without it, each new or rebuilt table must be granted by hand, and readers lose access after CREATE OR REPLACE.

Question: Why should objects not be created with ACCOUNTADMIN?
Answer: The role that creates an object owns it. Objects owned by ACCOUNTADMIN can be managed only with this very powerful role, so people start to use it every day. SYSADMIN or a role below it should own them.
