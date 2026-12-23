---
title: dbt
group: data
summary: Build tested, documented warehouse tables from SQL select statements.
aliases: dbt Core, dbt Cloud, data build tool
---

# Basic

## Models are select statements
dbt handles the transform step inside your data warehouse. You write a `SELECT` in a file, called a model, and dbt creates the table or view for you. You refer to another model with `ref()` and not with a fixed table name. That does two things: dbt learns the order in which to build models, and it fills in the right schema, so your test copy does not touch production. dbt does not load data from other systems, and the SQL runs in the warehouse, not in dbt. A fixed table name works at first, but it hides the dependency, so the models may be built in the wrong order.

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

Question: What do you gain by writing ref('stg_orders') and not the real table name?
Answer: dbt knows that this model depends on stg_orders and builds it first. It also uses the right schema for each environment, so development and production stay separate.

## Sources and tests
Raw tables that another tool loads are declared as sources in a YAML file, and you read them with `source()`. Then a renamed raw table is changed in one place, and `dbt source freshness` can warn when data stops arriving. Tests are checks on data. A test is a query that looks for bad rows, and it passes when none are found. Built-in ones check that a column is unique, not null, limited to a list, or matches a key in another model. `dbt build` runs models and tests in order, and by default skips the models below a failed test. Start with a test for the unique key of every model.

```yaml
sources:
  - name: shop
    tables:
      - name: orders

models:
  - name: stg_orders
    columns:
      - name: order_id
        data_tests:
          - unique
          - not_null
```

Question: How does a dbt test decide whether it passes?
Answer: It runs a query that selects rows that break the rule, such as duplicate ids. The test passes when the query returns no rows and fails when it finds any.

# Intermediate

## Choosing a materialization
A materialization says how a model is stored. A `view` holds only the query: it is always up to date and quick to build, but every reader pays for the work. A `table` is built again on each run, so reading is fast but the data is as old as the last run. `ephemeral` creates nothing and puts the SQL into the models that use it, which can make errors hard to follow. `incremental` processes only new rows. A sensible path is to begin with views, change to a table when reading is slow, and go to incremental when building is slow. Set defaults per folder, and change single models only when needed.

```yaml
# in dbt_project.yml
models:
  shop:
    staging:
      +materialized: view
    marts:
      +materialized: table
```

Question: Dashboards that read a view are slow, although dbt finishes in seconds. Why, and what do you change?
Answer: A view stores no results, so each dashboard query runs the whole transformation. Materialize the model as a table, so that the work is done once per run.

## Incremental models
An incremental model builds the full table on the first run and after that handles only new rows. Inside `is_incremental()` you filter the source, often by comparing a timestamp with the highest one in the existing table, written as `{{ this }}`. Give a `unique_key`, so that changed rows replace the old version and are not added again. The risk is drift. Rows that arrive late are missed by a strict filter, so read again a few days back. A change in logic touches only new rows, so run `dbt run --full-refresh` for that model afterwards. Use this type only when a full build is too slow, because it is harder to keep correct.

```sql
{{ config(materialized='incremental', unique_key='event_id') }}

SELECT event_id, user_id, event_time, amount
FROM {{ ref('stg_events') }}
{% if is_incremental() %}
WHERE event_time >= (
  SELECT MAX(event_time) - INTERVAL '3 days' FROM {{ this }}
)
{% endif %}
```

Question: Why does this model read the last three days again and not only rows newer than the maximum?
Answer: Some events arrive late with an old timestamp, and a strict filter would miss them forever. Reading a few days again picks them up, and the unique key stops duplicates.

# Advanced

## Snapshots keep history
Source tables often hold only the present state: when a customer moves, the old city is gone. A snapshot saves each version. On every run dbt compares the source with what it saved, closes the old row by setting `dbt_valid_to`, and adds a new row with `dbt_valid_from`. This is known as a type 2 slowly changing dimension. The `timestamp` strategy trusts an update column, while `check` compares chosen columns and works when no such column can be trusted. Snapshots see only the state at run time, so two changes between runs become one. The history cannot be built again from the source, so protect that table and never drop it as you would a normal model.

```yaml
snapshots:
  - name: customers_history
    relation: source('shop', 'customers')
    config:
      unique_key: customer_id
      strategy: timestamp
      updated_at: updated_at
```

Question: Why is it dangerous to delete a snapshot table when a normal dbt model can be deleted safely?
Answer: A normal model can be built again from its sources. A snapshot holds past versions that no longer exist in the source, so deleting it loses that history for good.

## Testing only what changed
In a large project, building every model for each pull request takes too long. dbt writes a `manifest.json` that describes the whole project. If you keep the one from production, `--select state:modified+` builds only the changed models and everything below them. With `--defer`, references to models you did not build point to the production tables, so nothing else has to be copied. This check has limits. Tests on a small or old development data set can pass and still fail in production, and an incremental model behaves differently on its first build. Unit tests, which give fixed input rows and expected output, cover logic without using real data. Contracts fix the column names and types that other teams rely on.

```bash
dbt build --select "state:modified+" --defer --state ./prod-artifacts
```

Question: What does the plus sign after state:modified add, and why do you want it?
Answer: It also selects every model that depends on the changed ones. A change can break a model further down that you did not edit, so those must be built and tested as well.
