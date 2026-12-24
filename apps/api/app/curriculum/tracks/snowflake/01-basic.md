---
title: The basics
level: basic
---

## Storage and compute are separate
Snowflake is a cloud data warehouse. Tables live in shared storage, and queries run on virtual warehouses, which are groups of servers that you start when you need them. Because the two parts are separate, the loading team and the reporting team can each use their own warehouse on the same tables without slowing each other down. You pay for a warehouse while it runs, even if it is idle, so let it suspend itself after a short time and resume on the next query. Do not suspend too eagerly for a busy dashboard, because a stopped warehouse loses its local cache and the next queries are slower.

```sql
CREATE WAREHOUSE reporting
  WAREHOUSE_SIZE = 'SMALL'
  AUTO_SUSPEND = 120
  AUTO_RESUME = TRUE
  INITIALLY_SUSPENDED = TRUE;

USE WAREHOUSE reporting;
SELECT COUNT(*) FROM sales.public.orders;
```

### Key points

- Give loading and reporting separate warehouses.

### Questions

Question: Heavy nightly loads slow down the reports. How does Snowflake's design help you fix this?
Answer: Give loading and reporting separate warehouses. They read the same stored tables but use different servers, so one cannot take compute power from the other.

## Loading files with copy into
Large data arrives as files. You put them in a stage, which is a named place for files inside Snowflake or in your own cloud storage, and then `COPY INTO` loads them into a table. This is far faster than many single row inserts. Snowflake remembers which files it loaded into a table for 64 days, so running the same command again skips them. That makes retries safe. Many medium files load faster than one huge file, since they are read in parallel. Use `VALIDATION_MODE` to look for errors first, and choose with `ON_ERROR` whether one bad row stops the load.

```sql
CREATE FILE FORMAT csv_file TYPE = CSV SKIP_HEADER = 1;
CREATE STAGE incoming FILE_FORMAT = csv_file;

COPY INTO orders
FROM @incoming/orders/
ON_ERROR = 'ABORT_STATEMENT';
```

### Key points

- Snowflake keeps a record of the files already loaded into that table, for 64 days, and skips them.

### Questions

Question: A load job crashed and you do not know if the files were loaded. Why is it normally safe to run COPY INTO again?
Answer: Snowflake keeps a record of the files already loaded into that table, for 64 days, and skips them. Only files that were not loaded are read, unless you force a reload.
