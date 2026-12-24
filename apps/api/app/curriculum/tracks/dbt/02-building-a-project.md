---
title: Building a real project
level: intermediate
---

## Layers: staging, intermediate and marts
After twenty models, the question is no longer how to write one, but where it belongs. Without a plan, reports read raw tables, two people clean the same column in two ways, and every model depends on every other. Most teams use three layers.

| Layer | Prefix | Task | Normally stored as |
|---|---|---|---|
| staging | `stg_` | one model for each source table: rename, convert types and units | view |
| intermediate | `int_` | steps that several marts need, such as joins and sums | view or not at all |
| marts | `fct_`, `dim_` or plain names | tables that people and tools read | table |

```text
models/
  staging/
    shop/
      _shop__sources.yml
      _shop__models.yml
      stg_shop__orders.sql
      stg_shop__customers.sql
    pay/
      stg_pay__payments.sql
  intermediate/
    int_payments_per_order.sql
  marts/
    sales/
      _sales__models.yml
      fct_orders.sql
      dim_customers.sql
```

The staging folder is arranged by source system, and the marts by business area.

### The rules between the layers

1. Only staging models use `source`. All others use `ref`.
2. Staging models do not join and do not group. They keep the rows of the source.
3. Marts read staging and intermediate models, and other marts if needed. Nothing in staging reads a mart.
4. Reports read only marts.

With these rules you can guess where a thing is, and a change in a source stops at the border.

### Grain: what is one row?

Before you write a mart, say what one row means: "one row for each order". This is the **grain**. A **fact table** (`fct_`) holds events with numbers: orders, payments, visits. A **dimension table** (`dim_`) describes things: customers, products. The most common mistake is to join two tables of different grain and then to sum.

```sql
CREATE TABLE orders (order_id INTEGER, total INTEGER);
CREATE TABLE payments (payment_id INTEGER, order_id INTEGER, amount INTEGER);
INSERT INTO orders VALUES (1, 100), (2, 50);
INSERT INTO payments VALUES (10, 1, 60), (11, 1, 40), (12, 2, 50);

SELECT SUM(o.total) AS wrong
FROM orders o JOIN payments p ON p.order_id = o.order_id;

WITH paid AS (
  SELECT order_id, SUM(amount) AS paid FROM payments GROUP BY order_id
)
SELECT SUM(o.total) AS total, SUM(p.paid) AS paid
FROM orders o LEFT JOIN paid p ON p.order_id = o.order_id;
```

Output:
```text
wrong
250
total | paid
150 | 150
```

Order 1 has two payments, so its total was counted twice. The step `paid` brings the payments to the grain of orders first. This is a typical intermediate model, `int_payments_per_order`. The `unique` test on `order_id` in `fct_orders` would have found the mistake.

### The shape of a model

Give all models the same form, and everybody can read them:

```sql
-- models/marts/sales/fct_orders.sql
WITH orders AS (
  SELECT * FROM {{ ref('stg_shop__orders') }}
),

payments AS (
  SELECT * FROM {{ ref('int_payments_per_order') }}
),

joined AS (
  SELECT
    orders.order_id,
    orders.customer_id,
    orders.ordered_at,
    orders.total,
    COALESCE(payments.paid, 0) AS paid
  FROM orders
  LEFT JOIN payments ON payments.order_id = orders.order_id
)

SELECT * FROM joined
```

The inputs stand at the top, then one step after the other, and a plain last line. While you look for an error, change the last line to another step, and `dbt show` displays that one. Modern warehouses read only the columns that are used in the end, so the `SELECT *` at the top costs nothing.

### Settings by folder

```yaml
# dbt_project.yml
models:
  shop:
    staging:
      +materialized: view
    marts:
      +materialized: table
      sales:
        +schema: sales
```

The first level under `models` is the name of the project. A plus sign marks a setting, so it is not taken for a folder. A model can override it with `{{ config(materialized='table') }}` at its top.

### Names

Decide once and write it down: columns in lower case with underscores, `_id` for keys, `_at` for moments in UTC, `_on` or `_date` for days, `is_` for true or false, and the unit in the name if it is not clear, as in `weight_kg`.

### Exercise

You have the sources `shop.orders`, `shop.order_lines` and `erp.products` (with the cost of each product). The goal is a table with one row for each order and its profit. List the models with their layer.

### Solution

- `stg_shop__orders`, `stg_shop__order_lines`, `stg_erp__products`: staging, views, one for each source.
- `int_order_lines_with_cost`: joins lines with products and computes the profit of each line. One row for each line.
- `int_profit_per_order`: sums it. One row for each order. It can also be a step inside the last model if nobody else needs it.
- `fct_orders`: orders joined with the profit, a table, with `unique` and `not_null` on `order_id`.

### Key points

- Staging cleans one source table, intermediate models hold shared steps, and marts are for readers.
- Only staging models read sources, and reports read only marts.
- Say the grain of each model, and bring inputs to the same grain before you join.
- Set defaults for each folder in dbt_project.yml.

### Questions

Question: Why have a staging layer if it only renames columns?
Answer: It is the only place that knows the raw names, types and units. When the source changes, one file changes. Later models use clean names, and the same cleaning is not written twice.

Question: What does the grain of a table mean?
Answer: What exactly one row stands for, such as one order or one order line. It decides the key, the tests and which joins are safe. If a join changes the grain without intention, sums are multiplied.

Question: May a mart read a source directly to save time?
Answer: It works technically, but then the raw names and rules are spread over several layers, and a change in the source breaks the mart. I add a staging model, which takes five minutes, and use ref.

## Materializations: how a model is stored
A **materialization** says what dbt creates from your `SELECT`. The query stays the same. Only the setting changes, so you can decide late and change your mind.

| Kind | Creates | Building | Reading |
|---|---|---|---|
| `view` (the default) | a stored query | instant | runs the whole query each time |
| `table` | a table, built again on each run | full work each run | fast |
| `incremental` | a table to which new rows are added | only new data | fast |
| `ephemeral` | nothing; the SQL is put into the models that use it | none | none |
| `materialized_view` | an object that the warehouse keeps fresh | by the warehouse | fast |

```sql
{{ config(materialized='table') }}

SELECT customer_id, SUM(total) AS spent
FROM {{ ref('stg_shop__orders') }}
GROUP BY customer_id
```

On warehouses with special types, the adapter adds more, such as `dynamic_table` on Snowflake. Settings such as partitions and clusters on BigQuery, or indexes on PostgreSQL, also go into `config`.

### Choosing step by step

1. Begin with a view. It is always up to date and costs nothing to build.
2. If reading is slow, or many people read it, change to a table.
3. If building the table is too slow or too expensive, change to incremental.

Do not skip step 2. An incremental model has a state and can be wrong in ways that a table cannot.

```python
def daily_cost(kind, work, reads, read_table=1, builds=1):
    if kind == "view":
        return work * reads
    return work * builds + read_table * reads


for reads in (1, 10, 500):
    print(f"{reads:>3} reads  view {daily_cost('view', 100, reads):>6}"
          f"  table {daily_cost('table', 100, reads):>4}")
```

Output:
```text
  1 reads  view    100  table  101
 10 reads  view   1000  table  110
500 reads  view  50000  table  600
```

The numbers are units of work. A view is right when the result is read about as often as it would be built. A dashboard that is opened all day needs a table.

### Chains of views

A view that reads a view that reads a view is computed as one large query each time. Five layers of views can be slow or even too complex for the planner. If a dashboard is slow, though dbt finishes in seconds, look for this. Make the last model, or a heavy one in the middle that several others use, a table.

### Ephemeral

An ephemeral model becomes a `WITH` step inside each model that uses it. It keeps the warehouse clean. The price: you cannot query it, errors point at the long joined SQL, and the work is done in each user again. Use it for tiny steps only. When in doubt, take a view.

### What happens when a table is built

dbt does not delete the old table first. It builds the new one under another name or in one replacing statement, depending on the warehouse, and exchanges it at the end. Readers see the old data until then. If the build fails, the old table stays.

Because a table is new each time, rights that somebody gave by hand are lost. Let dbt give them:

```yaml
models:
  shop:
    marts:
      +materialized: table
      +grants:
        select: ['reporter']
```

### Hooks

SQL that must run before or after a model goes into `pre_hook` and `post_hook`, for example to refresh statistics. `on-run-start` and `on-run-end` in the project file run once for each command. Use them rarely. Logic in hooks is not in the graph, and nobody looks for it there.

### Exercise

Choose a materialization: (1) a staging model that renames 12 columns, read by three models; (2) a customer table with sums over 200 million orders, read by dashboards, built in 4 minutes once a day; (3) page views with 3 billion rows, 5 million new ones each day.

### Solution

1. View. There is no work to save, and the warehouse passes filters through it.
2. Table. Four minutes once a day is fine, and each full build repairs itself.
3. Incremental. Building 3 billion rows again for 5 million new ones is waste.

### Key points

- The materialization is a setting, and the SELECT stays the same.
- Start with a view, use a table when reading is slow, and incremental when building is too slow.
- Long chains of views move the work to every reader.
- Let dbt set the grants, since a rebuilt table loses rights given by hand.

### Questions

Question: Dashboards that read a view are slow, although dbt finishes in seconds. Why, and what do you change?
Answer: A view stores no results, so each dashboard query runs the whole transformation, perhaps through several views. Materialize the model as a table, so that the work is done once for each run.

Question: Why not make every model incremental?
Answer: An incremental table has a state. Late rows, changed logic or a missed run can leave it wrong without an error, while a table that is built again is always the result of the present code and data. The extra care is worth it only when a full build takes too long.

Question: What is the disadvantage of ephemeral models?
Answer: They do not exist in the warehouse, so you cannot look at their rows or test them easily. Their SQL is copied into every model that uses them, so the work is repeated, and error messages refer to a long combined query.

## Jinja and macros: SQL with a little logic
Some SQL repeats itself. Ten columns need the same conversion, or a filter should apply only in development. dbt files are **Jinja** templates, so you can use variables, conditions and loops. The template is filled in **before** the SQL goes to the warehouse. Jinja sees the text of your query, not the data.

### The three kinds of brackets

| Form | Meaning |
|---|---|
| `{{ ... }}` | put a value here |
| `{% ... %}` | do something: `if`, `for`, `set`, `macro` |
| `{# ... #}` | a comment that does not appear in the SQL |

A loop can write columns for you:

```python
from jinja2 import Environment

model = """\
{%- set methods = ['card', 'cash', 'voucher'] -%}
SELECT
  order_id
{%- for m in methods %},
  SUM(CASE WHEN method = '{{ m }}' THEN amount ELSE 0 END) AS {{ m }}_amount
{%- endfor %}
FROM payments
GROUP BY order_id"""

print(Environment().from_string(model).render())
```

Output:
```text
SELECT
  order_id,
  SUM(CASE WHEN method = 'card' THEN amount ELSE 0 END) AS card_amount,
  SUM(CASE WHEN method = 'cash' THEN amount ELSE 0 END) AS cash_amount,
  SUM(CASE WHEN method = 'voucher' THEN amount ELSE 0 END) AS voucher_amount
FROM payments
GROUP BY order_id
```

The part between the first and the last triple quote is what you would write in a dbt model. A minus sign inside the bracket removes empty lines and spaces on that side. The commas are the usual trouble. Here each new column brings its own comma in front.

### Macros

A **macro** is a function that returns text. It is in a file in `macros/`.

```sql
-- macros/cents_to_units.sql
{% macro cents_to_units(column, digits=2) %}
  ROUND({{ column }} / 100.0, {{ digits }})
{% endmacro %}
```

```sql
SELECT order_id, {{ cents_to_units('amount_cents') }} AS total
FROM {{ source('shop', 'orders') }}
```

The name of the column is in quotes, since the macro needs it as text. If the rule for rounding changes, you change one file.

A generic test is a macro too:

```sql
-- tests/generic/not_negative.sql
{% test not_negative(model, column_name) %}
SELECT * FROM {{ model }} WHERE {{ column_name }} < 0
{% endtest %}
```

Now `not_negative` can stand in the YAML next to `unique`.

### Values from outside

| Name | Gives |
|---|---|
| `target.name`, `target.schema` | the present environment |
| `var('start_date', '2026-01-01')` | a project variable with a default |
| `env_var('DBT_USER')` | an environment variable |
| `this` | the table of the present model |

A frequent use is to read less data in development:

```sql
SELECT * FROM {{ source('shop', 'events') }}
{% if target.name == 'dev' %}
WHERE event_time >= CURRENT_DATE - 3
{% endif %}
```

Set variables in `dbt_project.yml`, or for one run with `--vars '{start_date: 2026-03-01}'`.

> Never write a password into a file of the project. Use `env_var` in `profiles.yml`. Names that begin with `DBT_ENV_SECRET` are hidden in the logs.

### Asking the database while compiling

`run_query` runs SQL during the compilation, for example to get a list of payment methods. dbt reads all files once before there is a connection, so the call must be wrapped in `{% if execute %}`. This is powerful and makes a model depend on data in a hidden way. A fixed list in the model, together with an `accepted_values` test, is usually clearer: the test tells you when a new method appears.

### Different databases

If a project must run on two warehouses, `adapter.dispatch` picks a version of a macro for each. dbt also brings macros such as `dbt.date_trunc` and `dbt.datediff` that write the right SQL for each database.

### Keep it readable

SQL with three nested loops is hard to understand. Before you write a macro, ask whether a normal model would solve the repetition. A calculated column in a shared model is better than a macro that computes it in five models. Use macros for small expressions. Look at the result with `dbt compile --select my_model`.

### Exercise

Write a macro `is_test_email(column)` that gives a condition for addresses ending in `@example.com` or beginning with `test+`, and use it to remove these rows.

### Solution

```sql
{% macro is_test_email(column) %}
  (LOWER({{ column }}) LIKE '%@example.com' OR LOWER({{ column }}) LIKE 'test+%')
{% endmacro %}
```

```sql
SELECT * FROM {{ source('shop', 'customers') }}
WHERE NOT {{ is_test_email('email') }}
```

The outer parentheses are important. Without them, `NOT` would apply only to the first condition. Rows with an empty email also disappear, because the condition is `NULL` for them. Add `OR email IS NULL` if they should stay.

### Key points

- Jinja builds the text of the query before it runs, and it does not see the data.
- `{{ }}` puts in a value, and `{% %}` controls the flow.
- A macro returns text; use it for small expressions that repeat.
- Read the compiled SQL when a template does not do what you expect.

### Questions

Question: What does Jinja do in dbt, and when does it run?
Answer: It is a template language that writes parts of the SQL: names of tables, repeated columns, conditions for an environment. It runs in dbt before the query is sent, so it works on text and settings and not on rows.

Question: What is a macro?
Answer: A reusable piece of Jinja that returns text, like a function. Typical uses are conversions that many models need and own generic tests. It is defined once in the folder macros and called in double braces.

Question: A loop in a model produces a syntax error. How do you find it?
Answer: I run dbt compile for the model and read the file in target/compiled. Mostly a comma too many or too few is visible at once. I can also run the compiled SQL directly in the warehouse.

## Incremental models
A table of page views has three billion rows, and each day brings five million. Building all of it again each night takes an hour. An **incremental model** builds the full table on the first run and afterwards works only on new rows.

```sql
{{ config(
    materialized='incremental',
    unique_key='event_id',
    on_schema_change='append_new_columns'
) }}

SELECT event_id, user_id, event_time, amount
FROM {{ ref('stg_web__events') }}
{% if is_incremental() %}
WHERE event_time >= (
  SELECT MAX(event_time) - INTERVAL '3 days' FROM {{ this }}
)
{% endif %}
```

`is_incremental()` is true if the table exists already and the run is not a full refresh. On the first run the condition is left out, and everything is read. `{{ this }}` is the existing table of this model.

`unique_key` says which rows are the same. A row that comes again replaces the old one. Without it, dbt adds rows, and reading three days again would double them.

### Why three days back?

Events arrive late. With the condition "newer than the newest row that I have", an event from yesterday that arrives today is lost forever, without an error.

```python
source = [("e1", 10), ("e2", 11), ("e4", 14)]
table = dict(source)
late = ("e3", 12)
source += [late, ("e5", 15)]


def run(table, look_back):
    newest = max(table.values())
    new = {key: at for key, at in source if at >= newest - look_back}
    return sorted({**table, **new})


print("no look back:", run(table, 0))
print("look back 3: ", run(table, 3))
```

Output:
```text
no look back: ['e1', 'e2', 'e4', 'e5']
look back 3:  ['e1', 'e2', 'e3', 'e4', 'e5']
```

`e3` happened at time 12 and arrived after `e4`. Only the second version finds it. How far to look back depends on your data. Measure the delay between event time and loading time. If the source has a column with the time of loading, filter on that. It is more exact than a guess.

### Strategies

How new rows get into the table is the `incremental_strategy`. Which ones exist, and which is the default, depends on the adapter.

| Strategy | Does | Fits |
|---|---|---|
| `append` | only adds | events that never change and never repeat |
| `merge` | updates by key, inserts the rest | changing rows |
| `delete+insert` | deletes the keys of the new rows, then inserts | databases without a good MERGE |
| `insert_overwrite` | replaces whole partitions | large tables by day, on BigQuery and Spark |
| `microbatch` | runs the model once for each time period | very large event tables |

A `merge` must find the existing rows and may read the whole target for that. On large tables, `incremental_predicates` adds a condition on the target, such as the last seven days, so that old partitions are skipped. It must cover all rows that can come again, or they are inserted twice.

With **microbatch**, you give a column for the time, `event_time`, a `batch_size` such as `day`, a `begin` date and a `lookback`. dbt runs the query for each day alone and puts in the filter itself, so there is no `is_incremental()` block. A failed day can be repeated alone, and you can build a past period again with `--event-time-start` and `--event-time-end`.

### What goes wrong

- **Changed logic.** You correct a formula. Old rows keep the old value, because they are not touched. Run `dbt run --select my_model --full-refresh` afterwards. For huge tables, set `full_refresh: false` in the config, so that nobody does this by accident, and plan it.
- **New columns.** By default they are ignored in later runs (`on_schema_change: ignore`). `append_new_columns` adds them, with `NULL` in old rows. `fail` stops.
- **Aggregates.** "Sum for each day" over only the new rows replaces yesterday's sum with a part of it. Always recompute complete groups: filter by whole days and not by the last minute.
- **Deleted rows** in the source stay in your table forever.
- **Drift.** Compare the incremental table with a full build now and then, at least the counts by day.

### Exercise

An incremental model computes `day, SUM(amount)` with `unique_key='day'` and the filter `event_time > (SELECT MAX(...) FROM this)`. It runs each hour. The revenue of today is always far too low. Why, and how do you fix it?

### Solution

Each run reads only the events of the last hour and computes a sum of them. The key `day` then replaces the sum of the whole day by the sum of one hour. The filter must read complete days: `WHERE event_time >= (SELECT MAX(day) FROM {{ this }})`, which begins at the start of the newest day in the table. With two more days back, late events are covered as well.

### Key points

- The first run builds everything, and later runs only what the is_incremental block selects.
- Set a unique_key and look back some days for late rows.
- Changed logic needs a full refresh, since old rows are not touched.
- For sums, always process complete periods again.

### Questions

Question: Why does the model read the last three days again and not only rows newer than the maximum?
Answer: Some events arrive late with an old timestamp, and a strict filter would miss them forever. Reading a few days again picks them up, and the unique key stops duplicates.

Question: You fixed a formula in an incremental model, but old rows still show wrong values. Why?
Answer: The run processes only new rows, so the old ones were never computed again. The model needs a full refresh, or a backfill of the affected period. In a pull request, such a change should come with a note about this.

Question: When does is_incremental() return true?
Answer: When the model is configured as incremental, its table already exists in the target schema, and the command has no full refresh flag. On the first run in a new environment it is false. So the full branch must work too, and tests in a fresh schema do not exercise the incremental branch.

## Snapshots: keeping history
The table `customers` in the shop holds the present state. When Mina moves from Pune to Delhi, the old city is overwritten. A report of last year's sales by city now counts her old orders for Delhi. If the source does not keep history, you must. A **snapshot** looks at a table regularly and stores every version of each row.

```yaml
# snapshots/customers_history.yml
snapshots:
  - name: customers_history
    relation: source('shop', 'customers')
    config:
      schema: history
      unique_key: id
      strategy: timestamp
      updated_at: updated_at
      hard_deletes: invalidate
```

`dbt snapshot`, or `dbt build`, runs it. The result has the columns of the source and some more:

| id | city | dbt_valid_from | dbt_valid_to |
|---|---|---|---|
| 42 | Pune | 2026-01-05 | 2026-03-01 |
| 42 | Delhi | 2026-03-01 | NULL |

The present version has no end. This form is known as a **slowly changing dimension of type 2**. Projects from before version 1.9 define snapshots in SQL files with a `snapshot` block. The idea is the same.

### How it finds changes

| Strategy | A row has changed if | Use |
|---|---|---|
| `timestamp` | `updated_at` is newer than in the stored version | the source has a reliable column |
| `check` | one of the columns in `check_cols` differs | no such column, or it cannot be trusted |

The logic of one run in Python:

```python
def snapshot(history, source, now):
    current = {r["id"]: r for r in history if r["to"] is None}
    for row_id, city in source.items():
        old = current.get(row_id)
        if old and old["city"] == city:
            continue
        if old:
            old["to"] = now
        history.append({"id": row_id, "city": city, "from": now, "to": None})
    return history


history = []
snapshot(history, {42: "Pune", 57: "Goa"}, now=1)
snapshot(history, {42: "Delhi", 57: "Goa"}, now=2)
for row in history:
    print(row)
```

Output:
```text
{'id': 42, 'city': 'Pune', 'from': 1, 'to': 2}
{'id': 57, 'city': 'Goa', 'from': 1, 'to': None}
{'id': 42, 'city': 'Delhi', 'from': 2, 'to': None}
```

### Limits

- A snapshot sees only the state at the moment of the run. If a customer moves twice between two runs, the middle city is lost. Run it as often as changes matter, but not more often.
- History begins with the first run. You cannot get older versions. So start a snapshot as soon as you suspect that history will be needed, even before a report uses it.
- Rows that vanish from the source are ignored by default. `hard_deletes: invalidate` closes them, and `new_record` adds a row that marks the deletion.

> A snapshot is the only thing in a dbt project that cannot be built again. Protect its schema: no development target writes there, and it has a backup. `--full-refresh` does not rebuild it, but a dropped table is gone with its history.

### Snapshot the raw table

Take the snapshot from the source, or from a very thin staging model. If you snapshot a model with business logic, then each change of the logic looks like a change of the data, and you cannot correct the past. Do the cleaning in a model that reads the snapshot.

### Using the history

Join on the key and on the time:

```sql
SELECT o.order_id, o.total, c.city
FROM {{ ref('stg_shop__orders') }} AS o
LEFT JOIN {{ ref('customers_history') }} AS c
  ON c.id = o.customer_id
 AND o.ordered_at >= c.dbt_valid_from
 AND (o.ordered_at < c.dbt_valid_to OR c.dbt_valid_to IS NULL)
```

Use `>=` on one side and `<` on the other. With `BETWEEN`, an order exactly at the moment of the change would match two versions. Orders from before the first run find no version, so decide what they should show, for example the first known city.

Some teams set `dbt_valid_to_current` to a date far in the future, so the condition for `NULL` is not needed.

### Exercise

A price list has `sku` and `price`, without any time column. Prices change at most once a day, and products can be removed. Write the snapshot.

### Solution

```yaml
snapshots:
  - name: prices_history
    relation: source('shop', 'prices')
    config:
      schema: history
      unique_key: sku
      strategy: check
      check_cols: ['price']
      hard_deletes: invalidate
```

Without a time column, only `check` is possible. One run each day is enough. `check_cols: all` would also react to columns that do not matter, such as a sorting number.

### Key points

- A snapshot stores each version of a row with the time from and to.
- The timestamp strategy trusts a column, and the check strategy compares values.
- Changes between two runs and before the first run are not visible.
- Snapshots cannot be rebuilt, so take them from raw data and protect the table.

### Questions

Question: Why is it dangerous to delete a snapshot table when a normal dbt model can be deleted safely?
Answer: A normal model can be built again from its sources. A snapshot holds past versions that no longer exist in the source, so deleting it loses that history for good.

Question: When do you use the check strategy?
Answer: When the source has no column that reliably changes with every update. dbt then compares the listed columns with the last stored version. It needs more work, and the time of the change is the time of the run and not the real one.

Question: How do you find out in which city a customer lived when an order was made?
Answer: I join the order with the snapshot on the customer id and with a range: the order time is at or after dbt_valid_from and before dbt_valid_to, or valid_to is empty. That gives exactly one version for each order.

## Documentation, packages and exposures
In a year, somebody will ask what "active customer" means in the column `is_active`. If the answer is only in your head, the project does not scale. dbt keeps descriptions next to the code and builds a web page from them.

### Descriptions

```yaml
models:
  - name: dim_customers
    description: >
      One row for each customer. Test accounts are removed.
    config:
      meta:
        owner: sales-data
    columns:
      - name: customer_id
        description: Key, from the shop database.
        data_tests: [unique, not_null]
      - name: is_active
        description: "{{ doc('is_active') }}"
```

Long texts, or texts that several models share, stand in a Markdown file as a doc block:

```text
{% docs is_active %}
True if the customer has at least one paid order in the last 90 days,
counted from the time of the run.
{% enddocs %}
```

`dbt docs generate` collects everything, together with column types from the warehouse, and `dbt docs serve` opens the page on your computer. The best part is the **lineage graph**, which shows for each table where it comes from and what depends on it. With the setting `persist_docs`, dbt also writes the descriptions into the warehouse as comments, where people see them in their SQL editor.

Describe what the name does not say: the grain, the filters, the unit, the odd cases. "The id of the customer" for `customer_id` helps nobody.

### Exposures: who uses this?

The graph ends at your last model, but the world does not. An **exposure** declares a dashboard or a program that reads your models:

```yaml
exposures:
  - name: weekly_sales_dashboard
    type: dashboard
    maturity: high
    owner:
      name: Sales data team
      email: sales-data@example.com
    depends_on:
      - ref('fct_orders')
      - ref('dim_customers')
```

Before you change `fct_orders`, the graph now shows who will notice. `dbt build --select +exposure:weekly_sales_dashboard` builds exactly what this dashboard needs.

### Packages

A **package** is a dbt project whose macros and models you use in yours. They are listed in `packages.yml`:

```yaml
packages:
  - package: dbt-labs/dbt_utils
    version: [">=1.3.0", "<2.0.0"]
```

`dbt deps` downloads them and writes the exact versions to `package-lock.yml`. Commit this file, so that everybody has the same versions.

The package `dbt_utils` is in nearly every project:

| Macro or test | Use |
|---|---|
| `generate_surrogate_key(['day', 'shop_id'])` | one key column from several |
| `unique_combination_of_columns` | a test for keys of several columns |
| `date_spine` | one row for each day |
| `star(from=ref('x'), except=['note'])` | a list of columns without some |

A **surrogate key** is a hash of the columns that identify a row. This shows why the separator and the handling of `NULL` matter:

```python
from hashlib import md5


def surrogate_key(*values):
    parts = ["_null_" if v is None else str(v) for v in values]
    return md5("-".join(parts).encode()).hexdigest()


def careless(*values):
    return md5("".join(str(v or "") for v in values).encode()).hexdigest()


print(careless("12", "3") == careless("1", "23"))
print(surrogate_key("12", "3") == surrogate_key("1", "23"))
print(surrogate_key(None, "a") == surrogate_key("", "a"))
```

Output:
```text
True
False
False
```

Packages with more tests, for example for ranges and distributions, are common too. Before you add one, look at whether it is maintained and works with your warehouse and version. Each package is code that runs with your rights.

### Exercise

`fct_daily_sales` has one row for each day, shop and channel. Add a key column and tests with `dbt_utils`.

### Solution

```sql
SELECT
  {{ dbt_utils.generate_surrogate_key(['day', 'shop_id', 'channel']) }}
    AS daily_sales_id,
  day, shop_id, channel, revenue
FROM {{ ref('int_daily_sales') }}
```

```yaml
models:
  - name: fct_daily_sales
    description: One row for each day, shop and channel.
    columns:
      - name: daily_sales_id
        data_tests: [unique, not_null]
```

If two rows have the same three values, their hashes are equal and `unique` fails. The same key can also be the `unique_key` of an incremental model. Without the extra column, `dbt_utils.unique_combination_of_columns` on the model does the same check.

### Key points

- Describe grain, filters and definitions in YAML next to the model.
- Exposures show which dashboards depend on a model before you change it.
- Packages bring tested macros, and the lock file fixes their versions.
- A surrogate key is a hash of several columns with a separator and a fixed text for NULL.

### Questions

Question: What is an exposure, and what is it good for?
Answer: A declaration in YAML of something outside dbt that reads models, such as a dashboard, with its owner. It appears in the lineage graph. So I see who is affected by a change, and I can build only what this dashboard needs.

Question: How do you test the uniqueness of a key made of three columns?
Answer: I build a surrogate key with a macro and test it with unique, or use the test unique_combination_of_columns of dbt_utils. A singular test with GROUP BY and HAVING COUNT(*) > 1 works without a package.

Question: Why commit package-lock.yml?
Answer: packages.yml often allows a range of versions. The lock file records the exact ones, so that my computer, my colleagues and production use the same code. Otherwise, a new release could change results without a change in our repository.
