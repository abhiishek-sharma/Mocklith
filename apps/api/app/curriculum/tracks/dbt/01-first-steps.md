---
title: First steps with dbt
level: basic
---

## What dbt does and your first project
A company copies its raw data into a warehouse: orders, customers, payments. Then somebody writes a SQL script that builds the report tables. A year later there are 80 scripts. Nobody knows which must run first, one of them has a hard coded test schema, and a change breaks a report that nobody thought of. **dbt**, short for data build tool, brings the habits of software work to this step: files in Git, dependencies, tests, documentation and separate environments.

### Where it fits

Data work has three parts: **extract** it from a source, **load** it into the warehouse, and **transform** it there. This order is called ELT. dbt does only the T. It does not copy data from other systems, and it does not store or compute anything itself. It turns your files into SQL, sends the SQL to the warehouse in the right order, and reports what happened.

You write a **model**: a file with one `SELECT`. dbt wraps it into the statement that creates a view or a table. You never write `CREATE TABLE`, `DROP` or `INSERT`.

dbt works with most warehouses and databases through **adapters**, such as Snowflake, BigQuery, Redshift, Databricks and PostgreSQL. **dbt Core** is the free command line tool. There is also a paid hosted service with an editor, a scheduler and more, and a newer engine called Fusion, which is faster and understands SQL better. The project files are nearly the same for all, so what you learn here applies everywhere.

### Setting up a project for practice

You do not need a cloud account. **DuckDB** is a small database that lives in one file, and dbt can use it.

```bash
python -m venv .venv
source .venv/bin/activate
pip install dbt-core dbt-duckdb
dbt init shop
cd shop
```

`dbt init` asks for the adapter and creates the folders. The important ones are:

```text
shop/
  dbt_project.yml     settings of the project
  models/             your SELECT files and YAML files
  seeds/              small CSV files
  macros/             reusable pieces of SQL
  tests/              your own checks
  snapshots/          definitions for keeping history
  target/             what dbt generates; not in Git
```

The connection is not in the project. It is in a file `profiles.yml`, normally in the folder `.dbt` of your home directory, because each person has another login.

```yaml
shop:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: shop.duckdb
      threads: 4
```

`shop` is the name of the **profile**, and `dbt_project.yml` refers to it with `profile: shop`. A profile can have several **targets**, for example `dev` and `prod`. `dbt debug` checks the files and the connection. Run it first when something does not work.

### The first model

Put this into `models/hello_orders.sql`, and delete the example models:

```sql
SELECT 1 AS order_id, 'paid' AS status, 55.0 AS total
UNION ALL
SELECT 2, 'open', 20.5
```

```bash
dbt run
dbt show --select hello_orders
```

The name of the file is the name of the model and of the view that is created. There is no semicolon at the end, because dbt puts the text inside another statement. `dbt show` runs the model and prints the first rows.

After the run, look into two folders. `target/compiled` has your SQL with everything filled in. `target/run` has the complete statement that was sent. When something surprises you, read these files. For this model, the statement looks similar to this:

```sql
create view "shop"."main"."hello_orders" as (
  SELECT 1 AS order_id, 'paid' AS status, 55.0 AS total
  UNION ALL
  SELECT 2, 'open', 20.5
);
```

### Commands of the first week

| Command | Does |
|---|---|
| `dbt debug` | checks the setup |
| `dbt run` | builds the models |
| `dbt test` | runs the checks |
| `dbt build` | builds and tests everything in order |
| `dbt show --select name` | shows rows of a model |
| `dbt compile` | only creates the SQL |

### When you do not need dbt

For five queries that one person runs, a scheduled query of the warehouse is enough. dbt is also not the right tool for data that must be ready within seconds, or for logic that SQL cannot express. It pays off as soon as tables build on each other and more than one person changes them.

### Key points

- dbt does the transform step: it turns SELECT files into views and tables inside the warehouse.
- The data and the computing stay in the warehouse, and dbt only sends SQL.
- The project is in Git, and the connection is in profiles.yml outside of it.
- The folder target shows exactly what SQL was sent.

### Questions

Question: What is dbt, and what is it not?
Answer: It is a tool that builds tables and views in a warehouse from SELECT statements, in the right order, with tests and documentation. It is not a loader for data from other systems, not a database and not a general scheduler.

Question: What is the difference between ETL and ELT?
Answer: In ETL, data is changed on a separate server before it is loaded. In ELT, raw data is loaded first and changed inside the warehouse with SQL. ELT keeps the raw data, so rules can be corrected later, and it uses the power of the warehouse. dbt does the T of ELT.

Question: Why is profiles.yml not part of the repository?
Answer: It holds the connection of a person or a server, often with secrets, and it differs for each of them. The project holds only the logic. On a server, the file reads secrets from environment variables.

## Connecting models with ref
A single model is only a view. The value begins when models build on each other. You could write the name of the table, `FROM analytics.stg_orders`. dbt gives you something better: `ref`.

```sql
-- models/customer_orders.sql
SELECT
  c.customer_id,
  c.name,
  COUNT(o.order_id) AS orders,
  COALESCE(SUM(o.total), 0) AS spent
FROM {{ ref('stg_customers') }} AS c
LEFT JOIN {{ ref('stg_orders') }} AS o
  ON o.customer_id = c.customer_id
GROUP BY c.customer_id, c.name
```

The double braces belong to **Jinja**, a template language. dbt replaces what is inside before the SQL is sent. `ref('stg_orders')` does two things.

1. It puts in the full name of the table for the present target. On your computer it may be `dev_mina.stg_orders`, and in production `analytics.stg_orders`.
2. It tells dbt that this model depends on `stg_orders`.

You can imitate the first part with the same template library that dbt uses:

```python
from jinja2 import Template

model = Template(
    "SELECT status, COUNT(*) FROM {{ ref('stg_orders') }} GROUP BY status"
)

for schema in ["dev_mina", "analytics"]:
    print(model.render(ref=lambda name: f"{schema}.{name}"))
```

Output:
```text
SELECT status, COUNT(*) FROM dev_mina.stg_orders GROUP BY status
SELECT status, COUNT(*) FROM analytics.stg_orders GROUP BY status
```

One file, two environments, and nobody has to edit names before a release.

### The graph

From all `ref` calls dbt builds a **DAG**, a directed acyclic graph. That is a plan with arrows from each model to those that use it, and without circles. From it follows the order of work.

```python
from graphlib import TopologicalSorter

depends_on = {
    "stg_customers": [],
    "stg_orders": [],
    "stg_payments": [],
    "order_payments": ["stg_orders", "stg_payments"],
    "customer_orders": ["stg_customers", "order_payments"],
}
sorter = TopologicalSorter(depends_on)
sorter.prepare()
step = 1
while sorter.is_active():
    ready = sorted(sorter.get_ready())
    print(step, ready)
    sorter.done(*ready)
    step += 1
```

Output:
```text
1 ['stg_customers', 'stg_orders', 'stg_payments']
2 ['order_payments']
3 ['customer_orders']
```

Models in the same step do not depend on each other and can be built at the same time. The setting `threads` in the profile says how many at once. If a model fails, dbt skips everything that depends on it and continues with the rest. The final line shows the numbers:

```text
Done. PASS=3 WARN=0 ERROR=1 SKIP=1 TOTAL=5
```

If two models refer to each other, dbt stops with an error about a cycle. The way out is a third model with the part that both need.

### Building only a part

With hundreds of models you do not build all of them each time. `--select` takes a name, and a plus sign adds neighbors.

| Selection | Builds |
|---|---|
| `--select stg_orders` | only this model |
| `--select +customer_orders` | the model and all that it needs |
| `--select stg_orders+` | the model and all that need it |
| `--select +order_payments+` | both directions |
| `--select models/staging` | a folder |
| `--exclude customer_orders` | everything but this |

While you work on `order_payments`, use `dbt build --select +order_payments` the first time, and then only `order_payments`. Before you finish, run `order_payments+`, to see whether you broke something behind it.

### Rules

- Always use `ref` for models. A fixed name works at first, but dbt does not know the dependency. The model may then run before its input, and in development it reads production.
- The name of a model must be unique in the project, even in different folders.
- One model, one file, one `SELECT`. Common table expressions with `WITH` are welcome.

### Exercise

A project has these models: `a` uses nothing, `b` uses `a`, `c` uses `a`, `d` uses `b` and `c`. Which models does `dbt run --select b+` build? What does `+b` build? What happens to `d` in a full run if `c` fails?

### Solution

`b+` builds `b` and `d`. It does not build `c`, although `d` needs it. `d` then uses the `c` that already exists in the warehouse. `+b` builds `a` and `b`. If `c` fails, `d` is skipped, while `b` is still built, because it does not depend on `c`.

### Key points

- ref puts in the right name for the environment and records the dependency.
- dbt orders the models by the graph and builds independent ones at the same time.
- When a model fails, everything that depends on it is skipped.
- `+` in front selects what a model needs, and behind it what depends on it.

### Questions

Question: What do you gain by writing ref('stg_orders') and not the real table name?
Answer: dbt knows that this model depends on stg_orders and builds it first. It also uses the right schema for each environment, so development and production stay separate. The documentation can show the lineage from it.

Question: What is the DAG in dbt?
Answer: The graph of all models with their dependencies, built from the ref and source calls. It has no cycles. dbt uses it to find the order, to run independent models in parallel, and to select parts of the project.

Question: One of 200 models fails in the nightly run. What happens to the others?
Answer: Models that depend on it are skipped, so they keep their data of the last run. All others are built. After the fix, dbt retry repeats only the failed and skipped ones.

## Sources and seeds
At the beginning of the graph stand tables that dbt did not build. A loading tool writes them. If you type their names into your models, a renamed schema means changes in thirty files, and nobody sees where data comes from. So you declare them once as **sources**.

```yaml
# models/staging/shop/_shop__sources.yml
sources:
  - name: shop
    description: Tables copied from the shop database each hour
    schema: raw_shop
    config:
      loaded_at_field: loaded_at
      freshness:
        warn_after: {count: 6, period: hour}
        error_after: {count: 24, period: hour}
    tables:
      - name: orders
        description: One row for each order, newest state
        columns:
          - name: id
            data_tests: [unique, not_null]
      - name: customers
```

In a model you read it with the name of the source and the table:

```sql
-- models/staging/shop/stg_shop__orders.sql
SELECT
  id                  AS order_id,
  customer            AS customer_id,
  LOWER(status)       AS status,
  amount_cents / 100.0 AS total,
  created             AS ordered_at
FROM {{ source('shop', 'orders') }}
```

If the raw schema has another name in production, you change it in one place. The file name of the YAML file does not matter. A common habit is a leading underscore, so that it stands at the top of the folder.

### Is the data fresh?

`dbt source freshness` asks each source for the newest value of `loaded_at_field` and compares it with now. Older than 6 hours gives a warning, older than 24 an error. The most frequent reason for wrong reports is not a mistake in SQL. It is a loader that stopped two days ago, and nobody noticed. Run this check before the models. `dbt build` does not do it by itself. In the project files of older versions, `freshness` and `loaded_at_field` stand directly under the source and not under `config`.

### Rename once, at the border

A model that reads a source is called a **staging model**. Read each source table in exactly one model. There you rename columns, convert types and units, and nothing more. All later models use `ref` to it. If the source changes its column `amount_cents`, you fix one file.

### Seeds: small tables in Git

Some data is written by people: country codes, a list of test accounts, a mapping from shop number to region. Put it as a CSV file into `seeds/`:

```text
seeds/regions.csv

country,region
IN,Asia
DE,Europe
BR,South America
```

`dbt seed` loads it as a table, and models use it with `ref('regions')`. A change goes through the same review as code. dbt guesses the types. Set them in `dbt_project.yml` when the guess is wrong:

```yaml
seeds:
  shop:
    regions:
      +column_types:
        country: varchar(2)
```

A classic example is a zip code with a leading zero that becomes a number.

Seeds are for some hundred rows that change rarely. They are not a way to load data. A file with a million rows makes the repository slow, and a file with customer data does not belong in Git at all.

### Which one to use?

| Data | Way |
|---|---|
| comes from another system | a loading tool writes it, and dbt declares a source |
| built by dbt | `ref` |
| short list that people maintain | seed |
| maintained by a business team in a spreadsheet | load the sheet, declare it as a source, and test it well |

### Exercise

A loader writes the tables `payments` and `refunds` into the schema `raw_pay`, with a column `synced_at`. Data should never be older than three hours. Declare both, with an error after three hours, and write the first line of a model that reads refunds.

### Solution

```yaml
sources:
  - name: pay
    schema: raw_pay
    config:
      loaded_at_field: synced_at
      freshness:
        error_after: {count: 3, period: hour}
    tables:
      - name: payments
      - name: refunds
```

The model reads `FROM {{ source('pay', 'refunds') }}`. The settings at the level of the source hold for both tables. A table that is filled only once a day could override them with its own `config`.

### Key points

- Declare raw tables as sources, and read each one in exactly one staging model.
- Freshness checks find a loader that has stopped, and they must be run on their own.
- Seeds are small CSV files in Git for lists that people maintain.
- ref is for what dbt builds, and source for what others build.

### Questions

Question: What is the difference between ref and source?
Answer: ref points to a model, seed or snapshot that dbt builds in this project. source points to a table that another tool loads, declared in YAML. Both put the right name into the SQL and add a line to the graph.

Question: Reports show old numbers, but the dbt run was green. How could you have noticed it?
Answer: With a freshness check on the sources. The loader had stopped, so dbt built correct tables from old data. I run dbt source freshness before the build and send an alert when a limit is passed.

Question: A colleague wants to load a CSV with 2 million rows as a seed. What do you say?
Answer: Seeds are meant for small lists that belong into version control. Loading this file is slow, and it blows up the repository. The file should be loaded with the tools of the warehouse, and then declared as a source.

## Tests on data
A model can run without an error and still be wrong. A duplicate key in the customers table makes every sum too large. The SQL is valid, and the report looks fine. dbt **tests** look at the data after a model was built.

A test is a query that searches for bad rows. If it finds none, the test passes. That is all, and it makes tests easy to write and to read.

### Built-in tests

They are declared in YAML next to the model:

```yaml
models:
  - name: orders
    description: One row for each order
    columns:
      - name: order_id
        data_tests:
          - unique
          - not_null
      - name: status
        data_tests:
          - accepted_values:
              arguments:
                values: ['open', 'paid', 'cancelled']
      - name: customer_id
        data_tests:
          - relationships:
              arguments:
                to: ref('customers')
                field: customer_id
```

| Test | Finds |
|---|---|
| `unique` | values that occur more than once |
| `not_null` | empty values |
| `accepted_values` | values outside a list |
| `relationships` | keys without a partner in the other table |

These are called **generic tests**, because they work for any column. You will see two older spellings in other projects: `tests:` in place of `data_tests:`, and the values directly under the name of the test, without `arguments:`. The form above is the one of recent versions.

What does `unique` send to the warehouse? Something like this:

```sql
CREATE TABLE orders (order_id INTEGER, status TEXT);
INSERT INTO orders VALUES (1, 'paid'), (2, 'open'), (2, 'paid'), (3, 'PAID');

SELECT order_id, COUNT(*) AS n
FROM orders
WHERE order_id IS NOT NULL
GROUP BY order_id
HAVING COUNT(*) > 1;

SELECT status, COUNT(*) AS n
FROM orders
WHERE status NOT IN ('open', 'paid', 'cancelled')
GROUP BY status;
```

Output:
```text
order_id | n
2 | 2
status | n
PAID | 1
```

Both queries return a row, so both tests fail. The compiled query is in the folder `target/compiled`. Copy it into your SQL editor to see the bad rows. This is the normal way to examine a failure.

### Your own tests

For a rule of your business, write a file in `tests/`. The query returns rows that break the rule. This is a **singular test**.

```sql
-- tests/orders_paid_have_positive_total.sql
SELECT order_id, status, total
FROM {{ ref('orders') }}
WHERE status = 'paid' AND total <= 0
```

If you need the same rule for many columns, write a generic test of your own, with parameters. That is a macro, which you will learn soon.

### Running

`dbt test` runs all tests. `dbt test --select orders` runs those of one model. `dbt build` mixes both: it builds a model, tests it at once, and goes on. If a test fails, the models that depend on it are skipped. So a wrong table does not spread. For this reason, prefer `dbt build` in production.

One thing people often miss: the failed model itself has already been replaced. A test does not undo it. It stops what comes after.

### Which tests to write

1. Every model: `unique` and `not_null` on the key. This finds most errors, because wrong joins create duplicates.
2. Foreign keys: `relationships`.
3. Columns with a fixed list: `accepted_values`. It tells you when the source invents a new status.
4. A few rules of the business that would be painful if broken.

Do not test everything. A project with 2,000 tests of which 40 fail each day is ignored. A test that nobody acts on should be removed or corrected.

A key made of several columns can be tested with a package, as you will see, or by testing a combined key column.

### Exercise

A model `daily_sales` has one row for each day and shop. Revenue is never negative. Write the tests: a singular test for the uniqueness of the pair, and one for the revenue.

### Solution

```sql
-- tests/daily_sales_one_row_per_day_and_shop.sql
SELECT day, shop_id, COUNT(*) AS n
FROM {{ ref('daily_sales') }}
GROUP BY day, shop_id
HAVING COUNT(*) > 1
```

```sql
-- tests/daily_sales_revenue_not_negative.sql
SELECT day, shop_id, revenue
FROM {{ ref('daily_sales') }}
WHERE revenue < 0
```

Each file searches for bad rows and passes when nothing is found. Ask first whether refunds may make a day negative. If so, the second rule is wrong and not the data.

### Key points

- A test is a query for bad rows, and it passes when there are none.
- Test the key of every model with unique and not_null.
- dbt build tests each model right after it is built and stops the models behind a failure.
- Open the compiled SQL of a failed test to see the rows.

### Questions

Question: How does a dbt test decide whether it passes?
Answer: It runs a query that selects rows that break the rule, such as duplicate ids. The test passes when the query returns no rows and fails when it finds any.

Question: What is the difference between dbt run followed by dbt test and dbt build?
Answer: With run and then test, all models are built first, so wrong data has spread before the first test runs. dbt build goes through the graph and tests each model directly after building it. When a test fails, everything that depends on the model is skipped. It also includes seeds and snapshots.

Question: Which tests do you add to a new model first?
Answer: unique and not_null on its key, because most mistakes in joins show up as duplicates or missing keys. Then relationships for foreign keys and accepted_values for status columns. Further rules only where somebody will act on a failure.
