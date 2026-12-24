---
title: Project: a sales warehouse
level: advanced
---

## From raw files to a trusted report
A shop exports its orders each hour as JSON files into a bucket. The management wants one table with the revenue for each day and country, fresh every morning and correct. We build it in layers, with checks, rights and a way to repeat every step.

### Step 1: layers

| Schema | Holds | Kind of table |
|---|---|---|
| `raw` | files as they came, one row for each document | permanent; the source may be gone |
| `clean` | typed, without duplicates | transient; can be rebuilt |
| `mart` | tables for reports | transient or permanent |

Each layer reads only from the one before. If a rule was wrong, you correct it and build `clean` and `mart` again from `raw`.

```sql
USE ROLE sysadmin;
CREATE DATABASE sales;
CREATE SCHEMA sales.raw;
CREATE TRANSIENT SCHEMA sales.clean;
CREATE TRANSIENT SCHEMA sales.mart;
CREATE WAREHOUSE etl_wh WAREHOUSE_SIZE = 'XSMALL'
  AUTO_SUSPEND = 60 INITIALLY_SUSPENDED = TRUE
  STATEMENT_TIMEOUT_IN_SECONDS = 1800;
```

### Step 2: load

```sql
CREATE TABLE sales.raw.orders (
  body VARIANT, file_name VARCHAR, loaded_at TIMESTAMP_NTZ
);

COPY INTO sales.raw.orders
FROM (
  SELECT $1, METADATA$FILENAME, SYSDATE()
  FROM @sales.raw.lake/orders/
)
FILE_FORMAT = (TYPE = JSON)
ON_ERROR = 'SKIP_FILE';
```

The file name and the load time look unimportant until something is wrong. Then they answer "where does this row come from?" in one query. Skipped files are checked in step 5.

### Step 3: clean

```sql
CREATE OR REPLACE TABLE sales.clean.orders AS
SELECT body:id::NUMBER                AS order_id,
       body:customer.country::VARCHAR AS country,
       LOWER(body:status::VARCHAR)    AS status,
       TRY_TO_NUMBER(body:total::VARCHAR, 12, 2) AS total,
       TRY_TO_TIMESTAMP_NTZ(body:at::VARCHAR)    AS ordered_at,
       loaded_at
FROM sales.raw.orders
WHERE body:id IS NOT NULL
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY body:id::NUMBER ORDER BY loaded_at DESC, file_name DESC
) = 1;
```

An order appears in several files, because its status changes. The newest version stays. While the table is small, build it new each time. This is simple and always right. When it takes too long, change to a stream and a `MERGE`, as you saw before.

### Step 4: the mart

Write the meaning of a row first: "one row for each day and country, with paid orders, days in UTC". Then the logic, here tried out with a few rows:

```sql
CREATE TABLE orders (order_id INTEGER, country TEXT, status TEXT,
                     total REAL, day TEXT);
INSERT INTO orders VALUES
  (1, 'IN', 'paid', 20.0, '2026-03-01'),
  (2, 'IN', 'cancelled', 90.0, '2026-03-01'),
  (3, 'DE', 'paid', 50.0, '2026-03-01'),
  (4, 'IN', 'paid', 30.0, '2026-03-02');

SELECT day, country, COUNT(*) AS orders, SUM(total) AS revenue
FROM orders
WHERE status = 'paid'
GROUP BY day, country
ORDER BY day, country;
```

Output:
```text
day | country | orders | revenue
2026-03-01 | DE | 1 | 50.0
2026-03-01 | IN | 1 | 20.0
2026-03-02 | IN | 1 | 30.0
```

In Snowflake the statement begins with `CREATE OR REPLACE TABLE sales.mart.daily_revenue COPY GRANTS AS`, and the day is `ordered_at::DATE`.

### Step 5: checks

A check is a query that returns bad rows. None is good.

| Check | Query returns |
|---|---|
| key is unique | orders with more than one row in `clean` |
| values are readable | rows with `total IS NULL` or `ordered_at IS NULL` |
| data is fresh | a row if the newest order is older than 3 hours |
| nothing is lost | the difference between ids in `raw` and in `clean` |
| files were skipped | files with errors in `COPY_HISTORY` |

```sql
SELECT file_name, status, first_error_message
FROM TABLE(sales.information_schema.copy_history(
  TABLE_NAME => 'sales.raw.orders',
  START_TIME => DATEADD('hour', -24, CURRENT_TIMESTAMP())))
WHERE status <> 'Loaded';
```

Build the mart under another name, run the checks, and only then exchange it with `ALTER TABLE ... SWAP WITH`. So readers never see a wrong table. They see yesterday's, which is better.

### Step 6: run it

A root task with `SCHEDULE = 'USING CRON 15 * * * * UTC'` calls the load, the next one builds `clean`, and the last one builds and checks the mart. When a check fails, the procedure raises an error, the task is marked as failed, and a message goes out.

### Step 7: rights

The role `loader` owns the tables. The role `report_reader` gets `USAGE` on the database and the schema `mart`, and `SELECT` on current and future tables there. Nobody except the loader reads `raw`, because it has personal data. Reports use their own warehouse with a resource monitor.

### Exercise

Two weeks after the start, somebody notices that "revenue" includes the shipping fee and should not. The documents have a field `shipping`. How do you correct the numbers, including the past?

### Solution

The raw layer has every document, so nothing has to be fetched again. Add `TRY_TO_NUMBER(body:shipping::VARCHAR, 12, 2) AS shipping` to the clean step, and in the mart use `SUM(total - COALESCE(shipping, 0))`. Build both into new tables, and compare old and new for some days with the person who reported it. Then swap, and tell the readers that past numbers have changed and why. Without a raw layer you would have to ask the shop for all old files.

### Key points

- Keep raw data unchanged, and make every later layer something that you can rebuild.
- Write down what one row means before you write the query.
- Run the checks on a new table, and swap it in only when they pass.
- Readers get rights on the mart only.

### Questions

Question: Why do you keep a raw layer if it repeats data?
Answer: It lets me correct rules and rebuild everything without asking the source again, and it proves where a value came from. Storage is a small part of the cost. It must be protected, because it may hold personal data, and needs a retention time.

Question: How do you publish a table without readers seeing a half finished or wrong state?
Answer: I build it under another name, run the checks, and exchange the names with SWAP WITH, which happens in one step. If a check fails, the old table stays in place and an alert goes out.

Question: When do you change from a full rebuild to incremental processing?
Answer: When the full build takes too long or costs too much for the needed freshness. Until then the full build is safer, since it has no state that can drift. After the change I still run a full rebuild now and then and compare the results.
