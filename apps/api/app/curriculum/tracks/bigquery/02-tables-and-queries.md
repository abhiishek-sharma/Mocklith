---
title: Table design and analytic SQL
level: intermediate
---

## Partitioned tables
A table of events holds three years. Most queries look at the last week and still read, and pay for, three years. The solution is to cut the table into **partitions**, parts that BigQuery can skip.

```sql
CREATE TABLE shop.events (
  event_time TIMESTAMP NOT NULL,
  user_id    STRING,
  name       STRING,
  value      NUMERIC
)
PARTITION BY DATE(event_time)
OPTIONS (
  require_partition_filter = TRUE,
  partition_expiration_days = 400
);

SELECT COUNT(*) FROM shop.events
WHERE event_time >= '2026-03-01' AND event_time < '2026-03-08';
```

Each day is one partition. The filter tells BigQuery which days can hold matching rows. It reads seven partitions and not the other thousand. The dry run already shows the smaller number.

### Kinds of partitioning

| Kind | Example |
|---|---|
| by a date or time column | `PARTITION BY DATE(event_time)` |
| by hour, month or year | `PARTITION BY TIMESTAMP_TRUNC(event_time, MONTH)` |
| by the time of loading | `PARTITION BY _PARTITIONDATE` |
| by ranges of whole numbers | `PARTITION BY RANGE_BUCKET(shop_id, GENERATE_ARRAY(0, 1000, 10))` |

Use a time column of the data if there is one. The time of loading is a way out when there is none, but then late data ends in the wrong day. Text columns cannot be used for partitioning. Rows with `NULL` go into a partition called `__NULL__`.

A table can have some thousand partitions, up to ten thousand. Daily partitions suit most event tables. Hourly ones suit only very large streams with a short life. A small table with a long history should have monthly partitions, or none. Many tiny partitions make queries slower, because each has its own metadata.

### Filters that work and filters that do not

```python
partitions = {f"2026-03-{d:02d}": 10 for d in range(1, 32)}


def scan(first=None, last=None):
    return sum(gb for day, gb in partitions.items()
               if (first or "") <= day <= (last or "9"))


print("one week:       ", scan("2026-03-01", "2026-03-07"), "GB")
print("no usable filter:", scan(), "GB")
```

Output:
```text
one week:        70 GB
no usable filter: 310 GB
```

BigQuery must know the partitions **before** it runs the query. So the filter must compare the partition column with something constant.

| Filter | Skips partitions? |
|---|---|
| `event_time >= '2026-03-01'` | yes |
| `event_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)` | yes |
| `DATE(event_time) = '2026-03-01'` | yes |
| `event_time >= (SELECT MAX(...) FROM ...)` | no |
| `FORMAT_TIMESTAMP('%Y-%m', event_time) = '2026-03'` | no |
| `event_time > other_column` | no |

For a limit that comes from another table, read it first into a variable, and use the variable in the second statement:

```sql
DECLARE since TIMESTAMP DEFAULT (SELECT MAX(loaded_until) FROM shop.state);
SELECT COUNT(*) FROM shop.events WHERE event_time >= since;
```

With `require_partition_filter`, a query without a filter on the column is refused. That is the best protection for large tables.

### Working with whole partitions

- **Expiration**: old partitions vanish by themselves, without a delete job.
- **Replacing one day**: `bq load --replace 'shop.events$20260301' ...` writes exactly this partition. A repeated run gives the same result.
- **Deleting** all rows of a day with `DELETE ... WHERE DATE(event_time) = '2026-03-01'` is free, if it removes complete partitions.

### Changing an existing table

You cannot turn a normal table into a partitioned one in place. Create a new one with `CREATE TABLE ... PARTITION BY ... AS SELECT ...`, compare the counts, and rename.

Older projects use one table for each day, `events_20260301`, and query them with a wildcard: `` FROM `shop.events_*` WHERE _TABLE_SUFFIX BETWEEN '20260301' AND '20260307' ``. You will meet this in exports of some products. For your own data, one partitioned table is faster and easier to manage.

### Exercise

A table has 400 GB for four years, partitioned by day. A monthly report runs `WHERE EXTRACT(MONTH FROM day) = 3 AND EXTRACT(YEAR FROM day) = 2026`. The dry run shows 400 GB. Correct it, and estimate the new size.

### Solution

`WHERE day >= '2026-03-01' AND day < '2026-04-01'`. The two `EXTRACT` calls hide the column in functions, so BigQuery cannot derive a range of partitions. With the plain range it reads one of 48 months, about 8 GB.

### Key points

- A filter on the partition column with constant values skips partitions and lowers the cost.
- Values from subqueries and columns inside odd functions do not skip anything.
- Daily partitions are the normal choice, and tiny partitions slow queries down.
- Set require_partition_filter on large tables, and let old partitions expire.

### Questions

Question: How does partitioning by date make a query for one week cheaper?
Answer: The filter tells BigQuery which daily partitions can hold matching rows. It reads only those seven and skips the rest, so fewer bytes are scanned and billed.

Question: A query filters a partitioned table with a subquery for the start date and still reads everything. Why?
Answer: The partitions are chosen before the query runs, and the value of the subquery is not known then. I read the value into a variable first, or pass it as a query parameter, so that the filter is constant.

Question: How do you delete data older than one year from a huge event table?
Answer: With a partition expiration. The old daily partitions disappear by themselves, without a query. If the table is not partitioned by date, I rebuild it once with partitions.

## Clustering inside partitions
Partitions cut by day. But the support team asks for one user in the last 30 days, among millions of users. Each partition would be read completely. **Clustering** sorts the data inside each partition by columns that you choose, so BigQuery can skip most of it.

```sql
CREATE TABLE shop.events_by_user
PARTITION BY DATE(event_time)
CLUSTER BY user_id, name
AS
SELECT event_time, user_id, name, value
FROM shop.events
WHERE event_time >= '2026-01-01';

SELECT name, COUNT(*) AS n
FROM shop.events_by_user
WHERE event_time >= '2026-03-01' AND event_time < '2026-03-31'
  AND user_id = 'u-1042'
GROUP BY name;
```

BigQuery stores the sorted rows in **blocks** and remembers the smallest and largest value in each. A filter on `user_id` reads only the blocks that can contain the user.

```python
users = sorted(f"u-{n:04d}" for n in range(1000))
blocks = [users[i:i + 100] for i in range(0, 1000, 100)]
shuffled = [users[i::10] for i in range(10)]


def blocks_read(layout, user):
    return sum(min(b) <= user <= max(b) for b in layout)


print("clustered:    ", blocks_read(blocks, "u-0542"), "of", len(blocks))
print("not clustered:", blocks_read(shuffled, "u-0542"), "of", len(shuffled))
```

Output:
```text
clustered:     1 of 10
not clustered: 10 of 10
```

### Order matters

You can name up to four columns. The rows are sorted by the first, then by the second within equal values of the first, and so on. A filter on `user_id`, or on `user_id` and `name`, works well. A filter on `name` alone helps little, because each name occurs in all parts of the table. Put the column first that most queries filter with.

### Compared with partitioning

| Point | Partitioning | Clustering |
|---|---|---|
| columns | one | up to four |
| types | time or whole number | also text and more |
| good for | few, large parts | many different values |
| cost known before the run | yes, exactly | only an upper limit |
| can be required in queries | yes | no |
| old data expires | by partition | no |

The dry run of a query on a clustered table shows the most that could be read. The real number is in the job information afterwards.

Use both together for large event tables: partition by day, cluster by the columns of your filters. For a table without dates, clustering alone is fine.

### New data

New rows arrive in blocks of their own that overlap with the old ones. BigQuery sorts them again in the background without cost for you. You can add clustering to an existing table by changing its definition, but only new data is sorted then. To sort old data as well, rewrite it, for example with `UPDATE shop.t SET user_id = user_id WHERE TRUE`, or build the table again.

### When it does not help

- Tables or partitions below about 64 MB. There are too few blocks to skip.
- Filters that hide the column: `LOWER(user_id) = 'u-1042'`, or a type that must be converted.
- `LIKE '%42'`. A beginning, `LIKE 'u-10%'`, works.
- Queries that need most rows anyway.

Clustering also makes joins and `GROUP BY` on the clustered columns cheaper, since equal values already lie together.

### Other helpers

For finding words or ids in large text or log tables there is a **search index** with the function `SEARCH`. For questions about similar meaning, there are vector indexes. For small, quick dashboards, **BI Engine** keeps data in memory. First check whether partitioning and clustering are enough, because they need no extra care.

### Exercise

A table of parcel scans, 2 TB: `scan_time`, `parcel_id`, `depot`, `status`. Queries: (1) all scans of one parcel, any time in the last 90 days; (2) number of scans for each depot and day. Design the table.

### Solution

```sql
CREATE TABLE logistics.scans (
  scan_time TIMESTAMP NOT NULL,
  parcel_id STRING,
  depot     STRING,
  status    STRING
)
PARTITION BY DATE(scan_time)
CLUSTER BY parcel_id
OPTIONS (require_partition_filter = TRUE);
```

Query 1 has the filters on 90 days and on the parcel, and reads a few blocks of each day. Query 2 reads the depot column of the days that it needs, which is unavoidable. Since it asks for totals, a small summary table for each day makes it nearly free. With `CLUSTER BY depot, parcel_id`, query 1 would lose most of its advantage, because a parcel can be anywhere in each depot.

### Key points

- Clustering sorts rows into blocks and lets filters skip blocks.
- The first column matters most, so order the columns by your filters.
- Partition for time and clustering for columns with many values work well together.
- The dry run shows only an upper limit for clustered tables.

### Questions

Question: Why would you cluster by user_id and not partition by it?
Answer: There are far too many users. Partitioning works with time or number ranges, and a table has a limited number of partitions. Clustering stores each user's rows close together without separate partitions, and it also works with text.

Question: The dry run shows 50 GB, but the job was billed 2 GB. How is that possible?
Answer: The table is clustered. Before the run BigQuery knows only which partitions are touched. During the run it skips blocks whose value range does not fit the filter. The estimate is an upper limit.

Question: A table is clustered by country and then by city. A query filters only by city. Does it profit?
Answer: Little. The rows are sorted by country first, so a city's rows are found together only within its country, and blocks of large countries may be skipped by chance only. Adding the country to the filter, or another order of the columns, solves it.

## Nested and repeated fields
In a relational design, an order and its lines are two tables, and each report joins them. In BigQuery, a join of two very large tables is one of the most expensive steps. A row can hold the lines inside itself instead.

### STRUCT and ARRAY

A **STRUCT** is a group of named fields. An **ARRAY** is a list of values of one type. A list of structs is the usual form:

```sql
CREATE TABLE shop.orders_nested (
  order_id INT64,
  customer STRUCT<id INT64, country STRING>,
  lines    ARRAY<STRUCT<sku STRING, qty INT64, price NUMERIC>>,
  total    NUMERIC
);

INSERT INTO shop.orders_nested VALUES
  (1, (42, 'IN'), [('A1', 2, 10), ('B7', 1, 35)], 55),
  (2, (57, 'DE'), [], 0);

SELECT order_id, customer.country, ARRAY_LENGTH(lines) AS n
FROM shop.orders_nested;
```

| order_id | country | n |
|---|---|---|
| 1 | IN | 2 |
| 2 | DE | 0 |

Fields of a struct are reached with a dot, and they are stored as own columns. So `customer.country` reads only that field and not the whole struct. In the schema, an array has the mode `REPEATED`.

### UNNEST

`UNNEST` turns the array into rows. Written after a comma, it joins each row with its own elements.

```sql
SELECT o.order_id, line.sku, line.qty
FROM shop.orders_nested AS o, UNNEST(o.lines) AS line;
```

| order_id | sku | qty |
|---|---|---|
| 1 | A1 | 2 |
| 1 | B7 | 1 |

Order 2 is missing, since it has no lines. To keep it, write `LEFT JOIN UNNEST(o.lines) AS line`. Its fields are then `NULL`.

`UNNEST(o.lines) AS line WITH OFFSET AS position` also gives the position in the list. Rows have no order by themselves.

### The trap: counting twice

After the unnest, `total` stands in each line's row. `SUM(total)` adds the total of order 1 two times.

```python
orders = [
    {"id": 1, "total": 55, "lines": [("A1", 2), ("B7", 1)]},
    {"id": 2, "total": 20, "lines": [("A1", 1)]},
]
unnested = [(o["id"], o["total"], sku, qty)
            for o in orders for sku, qty in o["lines"]]
print("sum after unnest:", sum(row[1] for row in unnested))
print("right sum:       ", sum(o["total"] for o in orders))
```

Output:
```text
sum after unnest: 130
right sum:        75
```

If you need values of the order and of its lines, work on the array inside the row with a subquery:

```sql
SELECT order_id,
       total,
       (SELECT SUM(line.qty) FROM UNNEST(lines) AS line) AS items,
       EXISTS (SELECT 1 FROM UNNEST(lines) AS line
               WHERE line.sku = 'A1') AS has_a1
FROM shop.orders_nested;
```

The subquery runs for each row on its own list. There is no shuffle of data between machines, so it is fast.

### Building arrays

```sql
SELECT customer_id,
       ARRAY_AGG(STRUCT(order_id, total)
                 ORDER BY ordered_at DESC LIMIT 3) AS last_orders
FROM shop.orders
GROUP BY customer_id;
```

`ARRAY_AGG` is the opposite of `UNNEST`. With `ORDER BY` and `LIMIT` it is a short way to "the last three for each customer".

### Rules

- An array cannot contain another array directly. Put a struct in between.
- An array in a table cannot hold `NULL` elements, and a missing array is stored as an empty one.
- To change one element, you write the whole array again: `UPDATE ... SET lines = ARRAY(SELECT AS STRUCT ... FROM UNNEST(lines))`.

### JSON

When the structure is not known, store the document in a column of the type `JSON`. `JSON_VALUE(body, '$.user.city')` returns text, `INT64(body.user.id)` converts, and `JSON_QUERY_ARRAY(body, '$.items')` gives a list for `UNNEST`. Typed structs are faster and safer. Use JSON for raw data, and real columns for what reports use.

### When to nest

Nest what belongs to exactly one parent, is read with it, and is limited in number: lines of an order, addresses of a customer. Keep things apart that live on their own or change often, such as products and customers. A customer with an endless list of events in one row would become too large, since a row has a limit of about 100 MB.

### Exercise

With `orders_nested`, write a query for the quantity sold for each sku, and one that lists orders that contain more than one different sku.

### Solution

```sql
SELECT line.sku, SUM(line.qty) AS sold
FROM shop.orders_nested, UNNEST(lines) AS line
GROUP BY line.sku;

SELECT order_id
FROM shop.orders_nested
WHERE (SELECT COUNT(DISTINCT line.sku) FROM UNNEST(lines) AS line) > 1;
```

The first needs one row for each line, so the unnest in `FROM` is right. The second asks about orders, so the array stays inside the row.

### Key points

- ARRAY of STRUCT keeps children inside the parent row and avoids a large join.
- UNNEST makes one row for each element, and LEFT JOIN keeps parents without elements.
- After UNNEST, parent values repeat, so do not sum them.
- Use a subquery on the array when you need one result for each parent.

### Questions

Question: You unnest the order lines and sum the order total, and revenue is far too high. Why?
Answer: Unnesting repeats the order's fields once for every line, so each total is added once for each line. Sum the line amounts, or compute on the array inside a subquery so that there is one row for each order.

Question: Why does BigQuery recommend nested data where a relational database would use two tables?
Answer: A join of two large tables must move data between many workers. If the lines are stored inside the order, everything that is needed is already in one row, so reading is faster and cheaper. It suits children that belong to one parent and are limited in number.

Question: A query with UNNEST loses customers that have no addresses. How do you fix it?
Answer: The comma is a cross join with the elements of the row, so rows without elements vanish. LEFT JOIN UNNEST(addresses) keeps them with NULL in the fields of the address.

## Window functions and analysis patterns
Most analytical questions compare a row with others: the newest version, the previous month, the share of the total. Window functions answer them without joining a table with itself.

### The newest row for each key

```sql
SELECT *
FROM shop.orders_raw
WHERE ordered_at >= '2026-03-01'
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY order_id ORDER BY updated_at DESC
) = 1;
```

`QUALIFY` filters after the window functions, so no subquery is needed. If two rows have the same `updated_at`, add a further column to the order, or the winner may change from run to run.

### Previous rows and running sums

These functions are standard SQL, so the example also runs elsewhere:

```sql
CREATE TABLE monthly (month TEXT, revenue INTEGER);
INSERT INTO monthly VALUES
  ('2026-01', 100), ('2026-02', 120), ('2026-03', 90), ('2026-04', 150);

SELECT month,
       revenue,
       revenue - LAG(revenue) OVER (ORDER BY month) AS change,
       SUM(revenue) OVER (ORDER BY month) AS running,
       AVG(revenue) OVER (
         ORDER BY month ROWS BETWEEN 1 PRECEDING AND CURRENT ROW
       ) AS average_2
FROM monthly
ORDER BY month;
```

Output:
```text
month | revenue | change | running | average_2
2026-01 | 100 | NULL | 100 | 100.0
2026-02 | 120 | 20 | 220 | 110.0
2026-03 | 90 | -30 | 310 | 105.0
2026-04 | 150 | 60 | 460 | 120.0
```

`LAG` looks one row back in the given order. The **frame** `ROWS BETWEEN ...` says which rows are used. With `ORDER BY` and no frame, it goes from the start to the current row, including all rows with an equal sort value. So write `ROWS` when several rows may have the same date.

`LAG` takes the previous row and not the previous month. If March is missing, April is compared with February. Create all months first when gaps are possible.

### Sessions

A classic task: group the clicks of a user into visits, where a pause of more than 30 minutes starts a new one.

```sql
WITH marked AS (
  SELECT user_id, event_time,
    IF(TIMESTAMP_DIFF(
         event_time,
         LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time),
         MINUTE) <= 30, 0, 1) AS is_new
  FROM shop.events
  WHERE event_time >= '2026-03-01' AND event_time < '2026-03-02'
)
SELECT user_id, event_time,
  SUM(is_new) OVER (PARTITION BY user_id ORDER BY event_time) AS visit
FROM marked;
```

First, each event gets a 1 if it starts a visit. For the first event `LAG` is `NULL`, the condition is not true, and the `IF` gives 1. Then a running sum of these marks numbers the visits. The pattern "mark the starts, then sum" solves many tasks about groups in a sequence.

### Large counts

`COUNT(DISTINCT user_id)` over billions of rows must collect all ids. `APPROX_COUNT_DISTINCT(user_id)` gives an estimate with an error of usually about one percent and uses far less memory. For a dashboard it is enough. For invoices it is not.

You also cannot add distinct counts: the users of Monday plus those of Tuesday are not the users of both days. **Sketches** solve it: `HLL_COUNT.INIT(user_id)` stores a small summary for each day, and `HLL_COUNT.MERGE(sketch)` joins them for any period, without reading the raw data again.

### Rows to columns

```sql
SELECT *
FROM (SELECT country, status, total FROM shop.orders)
PIVOT (SUM(total) FOR status IN ('paid', 'open', 'cancelled'));
```

The values must be listed. `UNPIVOT` goes the other way.

### Readable long queries

Break a long query into named steps with `WITH`, each with one purpose. A step that is used twice may be computed twice. Then store it in a **temporary table**, `CREATE TEMP TABLE`, in a script. Also check each step alone with a count of rows. Most errors in long queries are a join that multiplies rows, and a count finds it at once.

### Exercise

From `monthly`, find the longest row of consecutive months with growth. Describe the steps with the pattern from this lesson.

### Solution

1. With `LAG`, mark each month with 1 if revenue did **not** grow, else 0.
2. The running sum of the marks gives a number for each group of growing months.
3. Group by this number and count the rows where the mark is 0. The largest count is the answer.

With the data above, February grew, March did not, and April did. So the groups have one growing month each, and the longest row is 1.

### Key points

- QUALIFY with ROW_NUMBER keeps one row for each key.
- LAG looks at the previous row and not the previous period, so fill gaps first.
- "Mark the starts, then sum" turns events into sessions.
- Distinct counts cannot be added, but sketches can be merged.

### Questions

Question: How do you find the last order of each customer?
Answer: With QUALIFY ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_at DESC, order_id DESC) = 1. The second column makes the choice clear when two orders have the same time. ARRAY_AGG with ORDER BY and LIMIT 1 is another way.

Question: How do you build sessions from click events?
Answer: With LAG I compute the pause since the previous event of the same user and mark events after a pause of more than 30 minutes, and the first one, with 1. A running sum of the marks for each user gives the number of the session.

Question: The daily numbers of unique users are stored. Can you get the monthly number from them?
Answer: Not by adding, because the same person appears on several days. Either I count again from the raw events, or I store HyperLogLog sketches for each day and merge them for the month, which gives a good estimate.

## Changing data and loads you can repeat
Pipelines fail and run again. A network breaks, somebody starts a job twice, a source sends the same file. A load must give the same result when it runs a second time. This property is called **idempotency**.

### What changes cost

BigQuery supports `INSERT`, `UPDATE`, `DELETE` and `MERGE`. But its files never change in place, so changing one row writes new files for the block around it, and the statement reads the columns that it needs from all partitions it touches. DML is for thousands or millions of rows at once, not for single ones. Statements that change the same table also wait for each other: only a few run at the same time, and others stand in a queue.

### Way 1: replace a partition

If the source can deliver a complete day again, this is the simplest method.

```sql
BEGIN TRANSACTION;
DELETE FROM shop.events_clean WHERE day = @run_day;
INSERT INTO shop.events_clean (day, user_id, name)
SELECT DATE(event_time), user_id, name
FROM shop.events
WHERE event_time >= TIMESTAMP(@run_day)
  AND event_time < TIMESTAMP(DATE_ADD(@run_day, INTERVAL 1 DAY));
COMMIT TRANSACTION;
```

Readers see the old or the new state. The day is a parameter and not `CURRENT_DATE()`. So you can run the job for any past day, which is called a **backfill**.

### Way 2: MERGE by key

If only changes arrive, combine them with the table:

```sql
MERGE shop.orders AS t
USING (
  SELECT * FROM shop.orders_new
  WHERE order_date >= '2026-02-01'
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY order_id ORDER BY updated_at DESC) = 1
) AS s
ON t.order_id = s.order_id AND t.order_date >= '2026-02-01'
WHEN MATCHED AND s.updated_at > t.updated_at THEN
  UPDATE SET status = s.status, updated_at = s.updated_at
WHEN NOT MATCHED THEN
  INSERT ROW;
```

Three details matter:

1. The source has one row for each key. Otherwise the statement stops with an error, because a target row would be updated twice.
2. `s.updated_at > t.updated_at` keeps an old file from replacing newer data.
3. The fixed filter on `t.order_date` lets BigQuery skip old partitions. It must cover every date that the source can contain. An order older than the filter would not be found and would be inserted a second time. So the source has the same filter, and older changes must be handled in a separate run.

The logic in Python:

```python
def merge(target, source):
    for row in source:
        current = target.get(row["id"])
        if current is None or row["updated"] > current["updated"]:
            target[row["id"]] = row
    return target


table = {1: {"id": 1, "status": "new", "updated": 1}}
batch = [
    {"id": 1, "status": "paid", "updated": 3},
    {"id": 2, "status": "new", "updated": 2},
]
once = merge(dict(table), batch)
twice = merge(dict(once), batch)
print(once == twice, [row["status"] for row in twice.values()])
```

Output:
```text
True ['paid', 'new']
```

### Way 3: only add, choose later

Add every change as a new row, and let a view pick the newest one with `QUALIFY`. Nothing is ever lost, and writing is cheap. Reading costs more, so build a clean table from it now and then.

### When something went wrong

BigQuery keeps old states of a table for up to seven days, **time travel**:

```sql
SELECT COUNT(*) FROM shop.orders
FOR SYSTEM_TIME AS OF TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 2 HOUR);

CREATE OR REPLACE TABLE shop.orders_restored AS
SELECT * FROM shop.orders FOR SYSTEM_TIME AS OF '2026-03-01 11:55:00+00';
```

A deleted table can be brought back by copying it from a moment before the deletion, with `bq cp shop.orders@1772366100000 shop.orders_restored`. The number is the time in milliseconds. Do this before you create a new table with the old name.

For longer periods, use a **snapshot**: `CREATE SNAPSHOT TABLE shop.orders_march CLONE shop.orders`. It can only be read and takes space only for later differences. `CREATE TABLE ... CLONE` gives a copy that you can change, which is good for tests.

### Exercise

A job runs at 2 in the morning with `INSERT INTO daily_sales SELECT CURRENT_DATE() - 1, ...`. Name two problems, and give a better design.

### Solution

If the job runs twice, the day is in the table twice. If it fails and is started a day later, it computes the wrong day. In a better design the day is a parameter that the scheduler passes, and the job first deletes this day or replaces the partition `daily_sales$20260301`. Then it can run for any day as often as needed.

### Key points

- A load should give the same result when it runs twice.
- Replace whole partitions when a full day can be delivered again, and use MERGE when only changes arrive.
- MERGE needs a unique source and a constant filter on the partitions of the target.
- Time travel covers up to seven days; use snapshots for longer.

### Questions

Question: Why do you remove duplicates from the source before running MERGE?
Answer: If two source rows match the same target row, BigQuery cannot know which one to apply, and the statement fails. Keeping the newest row for each key also makes the result the same on every run.

Question: What is a backfill, and what makes a job ready for it?
Answer: Running the job again for past days, for example after a correction. The job must take the day as a parameter, read only the data of this day, and replace the result of the day rather than add to it.

Question: Somebody deleted important rows an hour ago. How do you get them back?
Answer: I query the table with FOR SYSTEM_TIME AS OF a time before the deletion and write the missing rows back, or build a restored copy to compare. Old states are kept for up to seven days, depending on the setting of the dataset.

## Views, scheduled queries and reusable logic
Ten people compute "active customers" in ten ways and get ten numbers. The rule should live in one place. BigQuery offers views, stored results, functions and scripts for this.

### Kinds of stored queries

| Object | Holds | Fresh | Cost when read |
|---|---|---|---|
| view | only the query text | always | the full query each time |
| materialized view | the result, kept up to date | nearly always | small |
| table from a scheduled query | the result of the last run | as old as the last run | small |

```sql
CREATE VIEW shop.paid_orders AS
SELECT * EXCEPT (note) FROM shop.orders WHERE status = 'paid';

CREATE MATERIALIZED VIEW shop.revenue_by_day AS
SELECT DATE(ordered_at) AS day, status, SUM(total) AS revenue, COUNT(*) AS n
FROM shop.orders
GROUP BY day, status;
```

A filter on a view is passed on to the table below, so partitions are still skipped. A chain of ten views on views is hard to follow and can become slow. Keep it short.

A **materialized view** is updated by BigQuery in the background, using only the changes. When you read it, rows that are newer than the last refresh are added from the base table, so the answer is right. There is another advantage: if a query on the base table can be answered from the view, BigQuery may use it by itself. In exchange, only some kinds of queries are allowed, mainly aggregates and inner joins. Functions such as `CURRENT_DATE()` are not.

### Scheduled queries

A **scheduled query** runs at fixed times and writes to a table. The parameter `@run_date` holds the day of the run, `@run_time` the exact moment. Use them and not `CURRENT_DATE()`, so that a repeated run is right. Let it run with a **service account**, a technical user, and not with a person's login. Otherwise it stops when that person leaves.

For a handful of jobs this is enough. When jobs depend on each other, you want tests, versions in Git and an order of execution. Then use **Dataform**, which is part of Google Cloud, or dbt. For steps outside of BigQuery, use a workflow tool such as Airflow.

### Functions

```sql
CREATE FUNCTION shop.net_price(gross NUMERIC, rate NUMERIC) AS (
  ROUND(gross / (1 + rate), 2)
);

CREATE TABLE FUNCTION shop.orders_of(day DATE) AS
SELECT order_id, total FROM shop.orders WHERE DATE(ordered_at) = day;

SELECT order_id, shop.net_price(total, 0.19) AS net
FROM shop.orders_of('2026-03-01');
```

SQL functions are put into the query like text, so they cost nothing extra. Functions in JavaScript or Python are possible for logic that SQL cannot express, and they are slower. A **remote function** calls a service of yours over HTTPS, in batches. A table function is like a view with parameters.

### Scripts and procedures

Several statements separated by semicolons form a script, with variables and control flow:

```sql
DECLARE run_day DATE DEFAULT '2026-03-01';
DECLARE found INT64;

SET found = (
  SELECT COUNT(*) FROM shop.events WHERE DATE(event_time) = run_day
);
IF found = 0 THEN
  RAISE USING MESSAGE = FORMAT('no events for %t', run_day);
END IF;

CREATE TEMP TABLE day_events AS
SELECT user_id, name FROM shop.events WHERE DATE(event_time) = run_day;

CREATE OR REPLACE TABLE shop.top_events AS
SELECT name, COUNT(*) AS n FROM day_events GROUP BY name;
```

The check at the start stops the script before it replaces a good table with an empty one. A temporary table is worth it if a step is used several times. With `CREATE PROCEDURE` you store a script and run it with `CALL`.

Avoid loops over rows. A `WHILE` loop that runs a query for each customer takes hours, and one `GROUP BY` does the same in seconds.

### Models in SQL

With **BigQuery ML** you can train and use models without another tool:

```sql
CREATE OR REPLACE MODEL shop.churn
OPTIONS (model_type = 'LOGISTIC_REG', input_label_cols = ['has_left']) AS
SELECT orders_90d, days_since_last, country, has_left
FROM shop.customer_features;

SELECT * FROM ML.EVALUATE(MODEL shop.churn);
```

The label is the column to predict. For quick forecasts and classification on data that is already here, this saves an export. Complex models are trained in other tools.

### Exercise

A dashboard shows revenue by day and country for the last two years. It reads a view on the orders table (800 GB) and is opened 300 times a day. The data changes once each night. What do you build?

### Solution

A table `revenue_by_day_country`, written each night after the load by a scheduled query or a tool such as Dataform. It has some hundred thousand rows, so each opening reads a few megabytes and not many gigabytes. A materialized view would also work, and is better if the orders change during the day. The plain view computes the same sums 300 times a day.

### Key points

- A view stores logic, a materialized view or table stores results.
- Give scheduled queries the run date as a parameter and a service account as owner.
- Put rules that everybody uses into one view or SQL function.
- Work on sets, since loops over rows in scripts are slow.

### Questions

Question: What is the difference between a view and a materialized view?
Answer: A view is only a stored query, so each reader pays for the full work. A materialized view stores the result, is updated from the changes in the background, and is combined with new rows when read. It allows only some kinds of queries.

Question: A scheduled query stopped working after a colleague left the company. Why?
Answer: It ran with the credentials of that person, and the account was closed. Jobs should run with a service account that has only the rights that they need.

Question: When do you change from scheduled queries to a tool such as Dataform or dbt?
Answer: When queries depend on each other, or several people change them. Then I need the right order, tests, code review and separate environments. Scheduled queries know nothing about each other, so one that starts too early reads old data.
