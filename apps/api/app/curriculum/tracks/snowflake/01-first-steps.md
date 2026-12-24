---
title: First steps in the warehouse
level: basic
---

## Three layers: storage, compute and services
The database behind a web shop is built for small, fast changes: one order, one payment. When the finance team asks for the revenue of three years by region, the same server reads millions of whole rows and slows down the shop. A **data warehouse** is a separate database for such questions. It stores tables by column, holds data from many systems, and is made for reading much at once.

**Snowflake** is a data warehouse that runs as a service on the clouds of AWS, Azure and Google. You install nothing and see no servers. To understand its behavior and its bill, you need to know its three layers.

### The layers

1. **Storage.** Tables are kept as compressed files, ordered by column, in the object storage of the cloud. You pay for the space.
2. **Compute.** Queries run on **virtual warehouses**. The name is misleading: a virtual warehouse holds no data. It is a group of servers that you start, use and stop. You pay for the time it runs.
3. **Cloud services.** This layer takes the login, plans queries, manages rights and transactions, and knows for each table which files belong to it.

Because storage and compute are separate, many warehouses can work on the same tables at the same time without slowing each other down. The nightly load has one, the reports have another, and the data scientists a third. In an older system with shared servers, they would fight for the same processors.

```sql
CREATE WAREHOUSE reporting_wh
  WAREHOUSE_SIZE = 'XSMALL'
  AUTO_SUSPEND = 60
  AUTO_RESUME = TRUE
  INITIALLY_SUSPENDED = TRUE;

USE WAREHOUSE reporting_wh;
SELECT COUNT(*) FROM shop.public.orders;
```

### How a warehouse behaves

- **Size** goes from `XSMALL` over `SMALL`, `MEDIUM` and `LARGE` to several sizes above. Each step doubles the servers and also what it uses for each hour. Use is counted in **credits**.
- **Auto suspend** stops it after so many seconds without a query. **Auto resume** starts it with the next one, usually within a second or two.
- Time is counted by the second, but at least 60 seconds for each start. A warehouse that starts and stops all the time is therefore not cheaper.
- A running warehouse without queries costs the same as a busy one.
- While it runs, its servers keep recently read files on local disks. This **warehouse cache** is lost when it stops.

So 60 seconds is a good value for batch work, and some minutes for a dashboard with many small queries, which profits from the cache.

Start with `XSMALL`. A query that reads a few million rows runs well on it. If it is too slow, you will learn in the advanced part to find out why before you choose a larger size.

### What Snowflake is not

It is not the database for your web application. A single row insert or lookup takes far longer than in PostgreSQL, since every statement goes through planning for large data. For a mix of both, Snowflake has **hybrid tables** with indexes for access to single rows. They are a special case, and most data is in standard tables.

Compared with a warehouse on your own servers, you give up control over hardware and version, and you get storage without a limit, a separate compute group for each team, and no maintenance.

### Key points

- Data lives in shared storage, and virtual warehouses are only compute that you start and stop.
- Different teams use different warehouses on the same tables and do not disturb each other.
- You pay for the running time of a warehouse, busy or not, with a minimum of 60 seconds for each start.
- It is made for reading much data at once and not for single row work.

### Questions

Question: Heavy nightly loads slow down the reports. How does Snowflake's design help you fix this?
Answer: Give loading and reporting separate warehouses. They read the same stored tables but use different servers, so one cannot take compute power from the other. No data has to be copied.

Question: What does the cloud services layer do?
Answer: It handles login, rights, query planning, transactions and the metadata of all tables, such as which files belong to a table and the value ranges in them. This metadata lets Snowflake skip files and even answer some counts without a warehouse.

Question: Is it always best to suspend a warehouse as fast as possible?
Answer: No. Each start is counted as at least a minute, and the local cache is lost, so the next queries read from remote storage. For batch jobs a short time is right. For a dashboard with a steady flow of queries, a few minutes are better.

## Databases, tables and types
After the login you see an empty worksheet in the web interface, called Snowsight. Every query there runs in a **context** of four things: a role, a warehouse, a database and a schema. Many first errors, such as "object does not exist or not authorized", only mean that one of them is wrong.

```sql
USE ROLE sysadmin;
CREATE DATABASE shop;
CREATE SCHEMA shop.sales;
USE SCHEMA shop.sales;
USE WAREHOUSE reporting_wh;

CREATE TABLE orders (
  order_id    NUMBER(38,0) NOT NULL,
  customer_id NUMBER(38,0) NOT NULL,
  status      VARCHAR,
  total       NUMBER(12,2),
  ordered_at  TIMESTAMP_NTZ,
  loaded_at   TIMESTAMP_NTZ DEFAULT CURRENT_TIMESTAMP(),
  CONSTRAINT orders_pk PRIMARY KEY (order_id)
);

INSERT INTO orders (order_id, customer_id, status, total, ordered_at)
VALUES (1, 42, 'paid', 55.00, '2026-03-01 18:30:00'),
       (1, 42, 'paid', 55.00, '2026-03-01 18:30:00');

SELECT COUNT(*) AS n FROM orders;
```

The answer is 2. The table has a primary key, and still both rows with the same key were stored.

> In standard tables, Snowflake does not enforce primary keys, unique keys and foreign keys. They are only notes for people, tools and the planner. `NOT NULL` is enforced. Test for duplicates yourself.

A full name has three parts, `database.schema.table`. Names without quotes are stored in upper case and compared without regard to case, so `orders`, `Orders` and `ORDERS` are the same. A name in double quotes keeps its case, and then you must always write it with quotes. Some tools create tables with quoted lower case names. Then `SELECT * FROM orders` finds nothing, while `"orders"` works. Avoid quoted names.

### Types with surprises

| Type | Note |
|---|---|
| `NUMBER(p,s)` | exact; `NUMBER` alone means `NUMBER(38,0)`, so decimals are rounded away |
| `FLOAT` | not exact, not for money |
| `VARCHAR` | length is only a limit; short and long declarations perform the same |
| `BOOLEAN`, `DATE`, `TIME` | as expected |
| `TIMESTAMP_NTZ` | no time zone; the meaning of plain `TIMESTAMP` by default |
| `TIMESTAMP_LTZ` | a moment, shown in the time zone of the session |
| `TIMESTAMP_TZ` | a moment together with its offset |
| `VARIANT`, `ARRAY`, `OBJECT` | JSON and similar data |

The first line has cost many people money: `total NUMBER` turns 19.99 into 20 without a warning.

For times, choose one rule for the whole company. A common one is `TIMESTAMP_NTZ` with all values in UTC. `CURRENT_TIMESTAMP()` returns the time in the session's zone, so set the parameter `TIMEZONE` of the account to UTC, or write `SYSDATE()`, which always gives UTC.

### Handy statements

```sql
SHOW TABLES IN SCHEMA shop.sales;
DESCRIBE TABLE orders;
SELECT GET_DDL('table', 'shop.sales.orders');

CREATE OR REPLACE TABLE orders_2026 AS
SELECT * FROM orders WHERE ordered_at >= '2026-01-01';

SELECT * EXCLUDE (loaded_at) FROM orders LIMIT 10;
SELECT * FROM orders SAMPLE (1);
```

`CREATE TABLE ... AS SELECT`, CTAS for short, creates and fills a table in one step. This is the normal way to build tables here, faster than creating and inserting. `CREATE OR REPLACE` swaps the old table for the new one in one step. It also drops the rights on the old one, unless you add `COPY GRANTS`.

`TRY_CAST('abc' AS NUMBER)`, or `TRY_TO_NUMBER`, returns `NULL` in place of an error. Use it to find bad values in raw data.

### Exercise

A raw table has a text column `amount` with the values `'10.5'`, `'n/a'` and `'7'`. Write a query that lists the values that are not numbers, and one that sums the good ones with two decimals.

### Solution

```sql
SELECT amount FROM raw_amounts
WHERE amount IS NOT NULL AND TRY_TO_NUMBER(amount, 12, 2) IS NULL;

SELECT SUM(TRY_TO_NUMBER(amount, 12, 2)) AS total FROM raw_amounts;
```

The first query returns `n/a`, and the second 17.50. Without the precision and scale, `TRY_TO_NUMBER('10.5')` would round to a whole number.

### Key points

- A session has a role, a warehouse, a database and a schema, and most first errors come from a wrong one.
- Primary and foreign keys are not enforced in standard tables.
- `NUMBER` without a scale rounds decimals away.
- Names without quotes are upper case, so avoid quoted lower case names.

### Questions

Question: You defined a primary key, and the table still has duplicates. Why?
Answer: In standard tables Snowflake stores the constraint but does not check it. Only NOT NULL is enforced. Loads must remove duplicates, for example with MERGE or a window function, and a test should check uniqueness.

Question: What is the difference between TIMESTAMP_NTZ, LTZ and TZ?
Answer: NTZ stores a date and time without any zone. LTZ stores a moment and shows it in the session's zone. TZ stores the moment with the offset it came with. A common rule is NTZ with all values in UTC.

Question: A query says that the table does not exist, but a colleague can read it. What do you check?
Answer: The role first, because missing rights give the same message. Then the database and schema of the session, and then whether the name was created with quotes in lower case.

## Loading files with stages and COPY INTO
Data comes from other systems as files: CSV, JSON, Parquet. Single `INSERT` statements for millions of rows would take days. Snowflake loads files in bulk in two steps: put the files into a **stage**, then run `COPY INTO`.

### Stages

A stage is a named place for files.

| Kind | Name | Use |
|---|---|---|
| user stage | `@~` | private files of one user |
| table stage | `@%orders` | files for one table |
| internal named stage | `@incoming` | storage managed by Snowflake |
| external named stage | `@lake` | your own bucket in S3, Google Cloud Storage or Azure |

For an external stage, create a **storage integration**. It lets Snowflake use a role of your cloud account, so no secret key is written into SQL.

```sql
CREATE FILE FORMAT csv_gz
  TYPE = CSV
  SKIP_HEADER = 1
  FIELD_OPTIONALLY_ENCLOSED_BY = '"'
  NULL_IF = ('', 'NULL');

CREATE STAGE lake
  URL = 's3://example-shop-exports/'
  STORAGE_INTEGRATION = shop_s3
  FILE_FORMAT = csv_gz;

LIST @lake/orders/;

SELECT $1, $2, METADATA$FILENAME
FROM @lake/orders/ LIMIT 5;
```

You can query files before you load them. `$1` is the first column of the file. For an internal stage, the command `PUT file://orders.csv @incoming` in the command line client uploads a local file. It does not run in the web interface, which has its own upload dialog.

### COPY INTO

```sql
COPY INTO orders (order_id, customer_id, status, total, ordered_at)
FROM (
  SELECT $1, $2, LOWER($3), $4, $5
  FROM @lake/orders/
)
PATTERN = '.*2026-03-.*[.]csv[.]gz'
ON_ERROR = 'ABORT_STATEMENT';
```

The inner `SELECT` can choose, reorder and change columns. It cannot join or group. Keep changes small, and do the real work later in SQL.

What happens with a bad row is decided by `ON_ERROR`:

| Value | Effect |
|---|---|
| `ABORT_STATEMENT` | stop and load nothing; the default for COPY |
| `SKIP_FILE` | leave out files with errors |
| `CONTINUE` | leave out bad rows and load the rest |

With `CONTINUE` you lose rows, so look at the result each time. `SELECT * FROM TABLE(VALIDATE(orders, JOB_ID => '_last'))` lists the refused rows of the last load. `VALIDATION_MODE = RETURN_ERRORS` checks files without loading them. Both work only for a COPY without an inner `SELECT`. In the other case, the table function `COPY_HISTORY` shows the number of errors and the first one for each file.

### Running it again

Snowflake remembers for 64 days which files were loaded into a table, by name and content mark. The same command a second time skips them. So a job that failed can be started again without doubles.

This program shows the idea and its limit:

```python
loaded = {}


def copy_into(table, files):
    count = 0
    for name, rows in files.items():
        if name in loaded:
            continue
        table.extend(rows)
        loaded[name] = len(rows)
        count += len(rows)
    return count


orders = []
files = {"orders_01.csv": ["o1", "o2"], "orders_02.csv": ["o3"]}
print(copy_into(orders, files), copy_into(orders, files))
files["orders_02_again.csv"] = ["o3"]
print(copy_into(orders, files), orders)
```

Output:
```text
3 0
1 ['o1', 'o2', 'o3', 'o3']
```

The memory is about files and not about rows. If the source sends the same order in a file with another name, you get it twice. `FORCE = TRUE` also loads files again. Protection against repeated rows needs a `MERGE`, which a later lesson shows.

### Size of the files

A warehouse reads several files at the same time, eight on an `XSMALL`, and more on larger ones. One file of 50 GB uses one of these places and leaves the others idle. Ten thousand files of 10 KB waste time with opening files. Aim for 100 to 250 MB compressed. Split large files before you upload them.

Give loading its own small warehouse. A larger one helps only when there are enough files to keep it busy.

### Newer formats

Parquet files carry the names and types of their columns:

```sql
CREATE TABLE visits USING TEMPLATE (
  SELECT ARRAY_AGG(OBJECT_CONSTRUCT(*))
  FROM TABLE(INFER_SCHEMA(
    LOCATION => '@lake/visits/', FILE_FORMAT => 'parquet_format'))
);

COPY INTO visits FROM @lake/visits/
FILE_FORMAT = (FORMAT_NAME = 'parquet_format')
MATCH_BY_COLUMN_NAME = CASE_INSENSITIVE;
```

`INFER_SCHEMA` reads the structure, and `MATCH_BY_COLUMN_NAME` fits columns by name and not by position.

### Unloading

`COPY INTO @lake/export/ FROM (SELECT ...)` writes the result of a query to files. The command works in both directions.

### Exercise

A partner delivers one CSV file of 40 GB each night, and loading takes an hour on a `LARGE` warehouse. What do you change?

### Solution

One file keeps only one loading process busy, so most of the `LARGE` warehouse is idle but counted. Ask for the export in parts of about 200 MB compressed, or split the file in a step before the upload. Then a `SMALL` or `MEDIUM` warehouse loads them in parallel. Until then, use `XSMALL`, which needs about the same time for a single file.

### Key points

- Put files into a stage and load them with COPY INTO, not with single inserts.
- Loaded files are remembered for 64 days, so the same COPY can run again safely.
- Many files of 100 to 250 MB load faster than one large file.
- After ON_ERROR = CONTINUE, always check which rows were refused.

### Questions

Question: A load job crashed and you do not know if the files were loaded. Why is it normally safe to run COPY INTO again?
Answer: Snowflake keeps a record of the files already loaded into that table, for 64 days, and skips them. Only files that were not loaded are read, unless you force a reload. It does not protect against the same rows in a file with another name.

Question: Why does a larger warehouse not speed up the load of one huge file?
Answer: Files are the unit of parallel work. One file is read by one process, and the others have nothing to do. Splitting it into many files of 100 to 250 MB lets all processes work.

Question: What is the difference between an internal and an external stage?
Answer: An internal stage is storage that Snowflake manages, and files are uploaded with PUT. An external stage points at a bucket in your own cloud account. For an external one, a storage integration gives access without keys in the SQL.
