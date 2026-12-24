---
title: First steps in BigQuery
level: basic
---

## A warehouse without servers
A company collects clicks, orders and support tickets. The questions are large: "How did the return rate change in three years, by country?" The database behind the shop would read whole rows for hours and slow down the checkout. A **data warehouse** is a separate system for such questions. **BigQuery** is the data warehouse of Google Cloud. You write SQL, and the service finds thousands of processors for some seconds, reads the data, and gives the machines back. You never choose, start or stop a server.

### How it is built

Three facts explain nearly everything in this course.

1. **Storage and compute are separate.** Tables lie in shared storage. Any number of queries can read them at the same time.
2. **Tables are stored by column.** A query reads only the columns that it names.
3. **A query is split into many small pieces** that run at the same time on units of compute called **slots**.

So a scan over a terabyte takes seconds. And finding a single row by its id also takes about a second, because there is no index as in a normal database. BigQuery is made for reading much at once, not for the many small reads and writes of an application.

### Projects, datasets, tables, jobs

| Term | Meaning |
|---|---|
| project | the container for everything, with its rights and its bill |
| dataset | a group of tables in one location; similar to a schema |
| table, view | the data, or a stored query |
| job | every query, load, copy or export |

A full name is `project.dataset.table`. If the project's name has a hyphen, as most have, write the name in backticks: `` `my-shop-123.sales.orders` ``.

A dataset has a **location**, such as `EU` or `asia-south1`, which you choose when you create it and cannot change later. A query can join only tables in the same location. Choose it once, by law and by distance to your other data, and use it everywhere.

### First steps

There is a console in the browser with an editor. The command line tool `bq` comes with the Google Cloud CLI.

```bash
bq mk --dataset --location=EU shop
bq query --use_legacy_sql=false '
CREATE TABLE shop.orders (
  order_id    INT64 NOT NULL,
  customer_id INT64,
  status      STRING,
  total       NUMERIC,
  ordered_at  TIMESTAMP
)'
bq query --use_legacy_sql=false '
INSERT INTO shop.orders VALUES
  (1, 42, "paid", 55.00, TIMESTAMP "2026-03-01 18:30:00"),
  (2, 57, "open", 20.50, TIMESTAMP "2026-03-01 19:10:00")'
bq head -n 5 shop.orders
bq show --schema --format=prettyjson shop.orders
```

BigQuery had an older SQL language, now called legacy SQL. The `bq` tool still uses it unless you say otherwise, and that is why the option is there. You can write `use_legacy_sql=false` once into the file `.bigqueryrc`. The language of this course is **GoogleSQL**, which follows the SQL standard closely.

`bq head`, like the preview in the console, shows rows without running a query, so it costs nothing.

Google also offers public datasets, and a free mode called the sandbox with limits on storage and data read. Both are enough to follow this course.

### From a program

```python
from google.cloud import bigquery

client = bigquery.Client(location="EU")
job = client.query(
    "SELECT status, COUNT(*) AS n FROM shop.orders "
    "WHERE ordered_at >= @since GROUP BY status",
    job_config=bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter("since", "TIMESTAMP", "2026-03-01"),
        ]
    ),
)
for row in job.result():
    print(row.status, row.n)
```

`client.query` starts a job and returns at once. `result` waits for it. `@since` is a **query parameter**. Never build a query by joining text from users, for the same reason as in any database: they could change the query.

### Key points

- BigQuery runs SQL on shared storage with compute that it assigns for each query.
- Tables are stored by column, so reading few columns of many rows is fast.
- A dataset has a fixed location, and joined tables must be in the same one.
- Everything is a job, and values from outside go into query parameters.

### Questions

Question: What does "serverless" mean for BigQuery?
Answer: You do not create or size any machines. For each query the service assigns slots from a large pool and takes them back afterwards. You still decide how much data is read, how much capacity may be used, and who has access.

Question: Why is BigQuery not suited as the database behind a web shop?
Answer: Each query is a job that is planned and spread over many workers, so even a lookup of one row takes a noticeable part of a second or more. There are no normal indexes, and single row changes are expensive. A relational database handles the shop, and its data is copied to BigQuery for analysis.

Question: A join of two tables fails because of the location. What does that mean?
Answer: The datasets are in different places, for example EU and US, and a query runs in one location only. One of the tables must be copied to a dataset in the other location. It is better to agree on one location from the start.

## Bytes read decide cost and speed
In the normal **on-demand** model you pay for the bytes that a query reads. The number of result rows and the running time do not matter. So the first skill in BigQuery is to know what a query reads before you run it.

### Columns, not rows

```python
table = {"order_id": 8, "customer_id": 8, "status": 7, "note": 300, "total": 16}
rows = 50_000_000


def gigabytes(*columns):
    names = columns or table
    return round(sum(table[c] for c in names) * rows / 10**9, 2)


print("SELECT *:                 ", gigabytes())
print("SELECT status, total:     ", gigabytes("status", "total"))
print("SELECT status, total WHERE customer_id:",
      gigabytes("status", "total", "customer_id"))
```

Output:
```text
SELECT *:                  16.95
SELECT status, total:      1.15
SELECT status, total WHERE customer_id: 1.55
```

The table has a long text column `note`, and `SELECT *` pays for it. Columns in `WHERE`, `JOIN` and `ORDER BY` count as well, because they must be read. The size is that of the data before compression: 8 bytes for an `INT64`, 2 bytes plus the text for a `STRING`.

### The trap with LIMIT

`SELECT * FROM shop.orders LIMIT 10` reads the whole table. `LIMIT` cuts the result, but the columns were read before. A `WHERE` on a normal column does not help either: to know which rows fit, BigQuery reads the complete column.

What does reduce the bytes:

- naming fewer columns, or `SELECT * EXCEPT (note)`;
- a filter on the partition column, or on a clustering column, which come in the next chapter;
- a smaller summary table that is built once and read often;
- the preview for a first look.

Each table in a query counts with at least 10 MB. For thousands of tiny queries this matters.

### Look first: the dry run

```bash
bq query --use_legacy_sql=false --dry_run \
  'SELECT customer_id, total FROM shop.orders WHERE status = "paid"'
```

A **dry run** checks the query and tells how many bytes it would process, without running it and without cost. The console shows the same number next to the editor while you type. Make it a habit to look there before you click.

A limit protects you against mistakes:

```bash
bq query --use_legacy_sql=false --maximum_bytes_billed=2000000000 \
  'SELECT * FROM shop.events'
```

If the query would read more than 2 GB, it fails at once and costs nothing. In programs the same setting is `maximum_bytes_billed` in the job configuration. Set it as a default for every tool that runs queries.

### The cache

If you run exactly the same query again, the result comes from a **cache** and costs nothing. The cache lasts about 24 hours. It is not used when a table has changed, when the text differs, or when the query has a function that gives a new value each time, such as `CURRENT_TIMESTAMP()`. In the job information, `cache_hit` tells you. Turn the cache off with `--nouse_cache` when you measure speed.

### Two ways to pay

| On-demand | Capacity |
|---|---|
| for bytes read | for slots while they are assigned |
| no planning | you set a minimum and a maximum of slots |
| one bad query is expensive | one bad query is slow for all |
| small or uneven use | large, steady use |

With capacity pricing, bytes no longer cost money directly, but a query that reads less still uses fewer slots and finishes sooner. So the same habits pay off in both models. Storage is paid separately. A table or partition that has not been changed for 90 days becomes cheaper by itself.

### Exercise

A table has the columns `id INT64`, `sent_at TIMESTAMP`, `country STRING` with two letters, and `body STRING` with about 1,000 bytes, and 100 million rows. How many GB does `SELECT country, COUNT(*) FROM t WHERE sent_at >= '2026-03-01' GROUP BY country` read? How many does `SELECT * FROM t LIMIT 100` read?

### Solution

The first query reads `country` with 4 bytes (2 plus 2) and `sent_at` with 8 bytes, so 12 bytes for each row, which is 1.2 GB. The second reads all columns: 8 + 8 + 4 + 1,002 = 1,022 bytes for each row, about 102 GB, to show 100 rows. The free preview shows rows for nothing.

### Key points

- On-demand cost follows the bytes of all columns that a query names, not the rows it returns.
- LIMIT and a filter on a normal column do not reduce the bytes.
- Use the dry run, and set maximum_bytes_billed in every tool.
- An unchanged query on unchanged tables is answered from the cache.

### Questions

Question: Why does adding LIMIT 10 usually not make a query on a large table cheaper?
Answer: BigQuery reads the full columns that the query names and only then returns ten rows. To pay less, select fewer columns or filter on a partition or clustering column.

Question: How do you find out what a query will cost before you run it?
Answer: With a dry run, which returns the bytes that would be processed. The console shows the same estimate. I also set maximum_bytes_billed, so that a query above the limit fails without cost.

Question: The same dashboard query is sometimes free and sometimes not. Why?
Answer: An identical query on unchanged tables is served from the result cache for about a day. New data in the table, another text or a function such as CURRENT_TIMESTAMP prevents that. I can round times in the query or build a summary table.

## Types and the SQL dialect
GoogleSQL is close to the standard, so most of what you know works. This lesson collects the types and the habits that differ, and that cause errors in the first weeks.

### Types

| Type | Note |
|---|---|
| `INT64` | the only whole number type |
| `FLOAT64` | not exact, not for money |
| `NUMERIC`, `BIGNUMERIC` | exact decimals; `NUMERIC` has 9 digits after the point |
| `STRING`, `BYTES`, `BOOL` | no length is needed |
| `DATE`, `TIME` | without a zone |
| `DATETIME` | date and time without a zone |
| `TIMESTAMP` | a fixed moment, shown in UTC |
| `ARRAY`, `STRUCT` | lists and groups of fields inside a row |
| `JSON`, `GEOGRAPHY` | documents, places on earth |

`TIMESTAMP` and `DATETIME` are mixed up most. A purchase happened at one moment, so it is a `TIMESTAMP`. "The shop opens at 9:00" is a `DATETIME` or `TIME`. To turn a moment into a local day, name the zone:

```sql
SELECT DATE(ordered_at, 'Asia/Kolkata') AS day, SUM(total) AS revenue
FROM shop.orders
GROUP BY day
ORDER BY day;
```

Without the zone the day is cut at midnight UTC, which is 5:30 in the morning in India. Reports then differ from those of the shop, and nobody knows why.

You may use the alias `day` in `GROUP BY` and `ORDER BY`, but not in `WHERE`.

### Casting without breaking

`CAST('abc' AS INT64)` stops the query. `SAFE_CAST` returns `NULL` instead. The prefix `SAFE.` does the same for many functions, and `SAFE_DIVIDE(a, b)` returns `NULL` when `b` is zero.

```sql
SELECT raw_total
FROM shop.orders_raw
WHERE raw_total IS NOT NULL
  AND SAFE_CAST(raw_total AS NUMERIC) IS NULL;
```

This finds all values that cannot be read as a number. Run it before you decide what to do with them.

`5 / 2` is 2.5, a `FLOAT64`, also for whole numbers. For whole division use `DIV(5, 2)`.

### Handy forms

| Form | Does |
|---|---|
| `SELECT * EXCEPT (note)` | all columns but this |
| `SELECT * REPLACE (UPPER(country) AS country)` | all columns, one changed |
| `COUNTIF(status = 'paid')` | counts rows with a condition |
| `IF(total > 100, 'large', 'small')` | short form of CASE |
| `GROUP BY ALL` | groups by all columns that are not aggregated |
| `ANY_VALUE(name HAVING MAX updated_at)` | the name from the newest row |
| `STRING_AGG(sku, ', ' ORDER BY sku)` | joins texts |
| `FORMAT('%05d', id)` | text with leading zeros |
| `GENERATE_DATE_ARRAY('2026-03-01', '2026-03-31')` | a list of days |

Strings may stand in single or double quotes. Names with special signs stand in backticks. This differs from standard SQL, where double quotes mark names.

### Days without data

A report by day leaves out days without sales. Create the days first:

```sql
SELECT day, COALESCE(SUM(o.total), 0) AS revenue
FROM UNNEST(GENERATE_DATE_ARRAY('2026-03-01', '2026-03-07')) AS day
LEFT JOIN shop.orders AS o ON DATE(o.ordered_at) = day
GROUP BY day
ORDER BY day;
```

`UNNEST` turns a list into rows. You will use it a lot.

### Reading from top to bottom

GoogleSQL also has a **pipe syntax**. The query begins with the table, and each step works on the result of the one before:

```text
FROM shop.orders
|> WHERE status = 'paid'
|> AGGREGATE SUM(total) AS revenue GROUP BY customer_id
|> ORDER BY revenue DESC
|> LIMIT 10
```

It does the same as the classic form and has the same cost. For long queries many people find it easier to read. In an interview, use the classic form unless you are asked.

### NULL and duplicates

`NULL` is not equal to anything, not even to `NULL`. `IS NOT DISTINCT FROM` compares two values and treats two `NULL`s as equal. `NOT IN (subquery)` returns no rows at all if the subquery contains a `NULL`. Use `NOT EXISTS` instead. BigQuery does not check for duplicates: you can declare a primary key, but it is not enforced.

### Exercise

`signups(email STRING, sent_at TIMESTAMP, age STRING)` comes from a form. Write one query with: the number of signups for each day in Berlin time, how many have an age that is not a number, and the average age.

### Solution

```sql
SELECT DATE(sent_at, 'Europe/Berlin') AS day,
       COUNT(*) AS signups,
       COUNTIF(age IS NOT NULL AND SAFE_CAST(age AS INT64) IS NULL) AS bad_ages,
       AVG(SAFE_CAST(age AS INT64)) AS average_age
FROM signups
GROUP BY day
ORDER BY day;
```

`AVG` ignores `NULL`, so bad values do not break the average, and their number stands beside it.

### Key points

- TIMESTAMP is a moment and DATETIME is a reading of a clock; name the zone when you cut days.
- SAFE_CAST and SAFE_DIVIDE give NULL where the normal forms stop the query.
- SELECT * EXCEPT keeps queries short without reading a wide column.
- Declared keys are not enforced, and NOT IN fails with NULL.

### Questions

Question: What is the difference between TIMESTAMP and DATETIME in BigQuery?
Answer: A TIMESTAMP is a fixed moment, independent of any zone, and is shown in UTC. A DATETIME is a date and time as on a wall clock, without a zone. Events are stored as TIMESTAMP and converted with a named zone when a report needs local days.

Question: A daily report differs from the one of the shop system by a few orders each day. What is the first idea?
Answer: The days are cut in different time zones. DATE(ordered_at) uses UTC, and the shop uses local time. I pass the zone to the DATE function and compare again. After that I check the status filter and late orders.

Question: How do you load a text column with numbers when some values are broken?
Answer: I keep the raw text and convert with SAFE_CAST. Values that become NULL although the text is not empty are written to a list or counted. So the job does not fail because of one row, and no error is hidden.

## Getting data in and out
Data arrives as files, as single events, or from other databases. BigQuery has a way for each. The choice decides how fresh the data is and what it costs.

### Load jobs

The normal way for files is a **load job** from Cloud Storage, the object storage of Google Cloud.

```bash
bq load --source_format=PARQUET \
  shop.orders 'gs://example-shop-exports/orders/2026-03-01/*.parquet'
```

```sql
LOAD DATA OVERWRITE shop.countries
FROM FILES (
  format = 'CSV',
  uris = ['gs://example-shop-exports/countries.csv'],
  skip_leading_rows = 1
);
```

Load jobs do not cost anything for compute in the normal shared pool. They are atomic: all files are loaded, or none. By default rows are added. `--replace`, or `OVERWRITE`, replaces the content.

| Format | Judgment |
|---|---|
| Parquet, Avro, ORC | best: with types, compressed, read in parallel |
| JSON, one object for each line | fine for nested data; larger and slower |
| CSV | works everywhere, many ways to go wrong |

For CSV, write the schema yourself. **Autodetect** looks at some rows and guesses. A zip code with a leading zero becomes a number, and a column that is empty in the first files becomes text. A compressed CSV file is read by one worker only, so split large ones.

`--max_bad_records=10` allows some broken rows. Then you must check how many were left out. The number of load jobs for a table in one day is limited to 1,500, so one job each minute is the practical limit.

### External tables

You can query files without loading them:

```sql
CREATE EXTERNAL TABLE shop.partner_files
OPTIONS (
  format = 'PARQUET',
  uris = ['gs://example-shop-exports/partner/*.parquet']
);
```

This suits data that you read rarely, or that another system owns. It is slower than a normal table, and the estimate of bytes may be missing. With **BigLake** tables such files get the same rules for rows and columns as other tables, and open formats such as Iceberg can be used by several engines. For databases, `EXTERNAL_QUERY` sends a query to Cloud SQL and uses the result.

### Single events

For events that must be visible within seconds, a program sends rows with the **Storage Write API**. Or a Pub/Sub subscription writes messages into a table without any code. This costs more than loading files. A later lesson goes into detail.

### Writing in small steps is the wrong habit

```python
def statements(rows, batch):
    return -(-rows // batch)


for batch in (1, 1000, 1_000_000):
    print(f"{batch:>9} rows each: {statements(3_000_000, batch):>9} statements")
```

Output:
```text
        1 rows each:   3000000 statements
     1000 rows each:      3000 statements
  1000000 rows each:         3 statements
```

Each `INSERT` is a job of its own and takes a second or more. Three million of them would take weeks. Collect rows in a file and load it.

### Transfers

The **Data Transfer Service** copies data on a schedule from sources such as other storage services, other warehouses, and several advertising and software products. **Datastream** follows the changes of a running database. Look there before you write your own copy job.

### Getting data out

```sql
EXPORT DATA OPTIONS (
  uri = 'gs://example-shop-exports/daily/part-*.parquet',
  format = 'PARQUET',
  overwrite = TRUE
) AS
SELECT day, country, revenue FROM shop.daily_revenue
WHERE day = '2026-03-01';
```

The `*` lets BigQuery write several files. Python programs can read large results quickly with the Storage Read API, which the client library uses for `to_dataframe()` when the extra package is installed. For a result of 100 million rows, that still needs the memory for it. Filter and group in SQL first.

### Exercise

A partner sends a file each night with all current products, about 200,000 rows. Yesterday's products that are missing have been removed from the shop. Which way to load do you choose, and why?

### Solution

A load job with `--replace`, or `LOAD DATA OVERWRITE`. The file is the complete state, so replacing the table removes old products without extra logic, and running it twice gives the same result. The change is atomic, so readers see the old or the new list and never an empty table. Before replacing, load into a second table and check that the number of rows is plausible, since a half-empty file would otherwise delete the catalog.

### Key points

- Load files with load jobs, in Parquet or Avro where possible, and all or nothing.
- Do not trust autodetect for CSV in production; write the schema.
- External tables read files in place, slower and without copying.
- Never insert row by row; collect rows or use the Storage Write API.

### Questions

Question: Which ways of bringing data into BigQuery do you know, and when do you use each?
Answer: Load jobs from Cloud Storage for files, which is the standard and free of compute cost. The Storage Write API or a Pub/Sub subscription for events within seconds. The transfer service or Datastream for other systems. External tables when the files should stay where they are.

Question: Why prefer Parquet to CSV for loading?
Answer: Parquet carries column names and types, so nothing is guessed. It is compressed, stored by column and can be read in parallel. CSV has no types, and quotes, separators and line breaks in text cause errors.

Question: A program inserts rows one at a time and is very slow. What do you change?
Answer: Each INSERT is a separate query job. I collect rows and write them as a file for a load job. If they must be visible at once, I use the Storage Write API, which is made for a stream of rows.
