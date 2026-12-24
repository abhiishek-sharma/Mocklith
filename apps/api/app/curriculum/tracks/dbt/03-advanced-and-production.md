---
title: Inside dbt and in production
level: advanced
---

## What happens in a run, and how to select work
In a project with 600 models, `dbt run` is not what you type during the day. To choose the right part, and to understand errors, you should know the steps inside.

### The steps of a command

1. **Parse.** dbt reads all files, finds every `ref`, `source` and `config`, and builds the graph. No connection is needed. Mistakes in YAML or a `ref` to a missing model stop here, a **compilation error**.
2. **Select.** The flags `--select` and `--exclude` choose nodes from the graph.
3. **Compile.** Jinja is filled in for each chosen node. `this`, `is_incremental()` and `run_query` ask the warehouse now.
4. **Execute.** The SQL is sent, in the order of the graph, on as many **threads** as set. Errors here come from the warehouse, a **database error**.
5. **Write results** into files.

The two kinds of errors need different work. For a compilation error, look at Jinja and YAML. For a database error, run the file in `target/compiled` in your SQL editor.

### The files in target

| File | Holds | Used for |
|---|---|---|
| `manifest.json` | the whole project: nodes, graph, compiled SQL | comparison, lineage, other tools |
| `run_results.json` | status and time of each node in the last command | alerts, finding slow models |
| `catalog.json` | columns and types from the warehouse | the documentation page |
| `sources.json` | result of the freshness check | selection by freshness |

These files are called **artifacts**. A small program can find the slowest models:

```python
import json

run_results = json.loads("""{"results": [
 {"unique_id": "model.shop.stg_orders",
  "status": "success", "execution_time": 1.2},
 {"unique_id": "model.shop.fct_orders",
  "status": "success", "execution_time": 84.0},
 {"unique_id": "model.shop.dim_dates",
  "status": "error", "execution_time": 0.4}
]}""")

results = run_results["results"]
for r in sorted(results, key=lambda r: -r["execution_time"])[:2]:
    print(f"{r['execution_time']:>6} s  {r['unique_id'].split('.')[-1]}")
print("failed:", [r["unique_id"] for r in results if r["status"] == "error"])
```

Output:
```text
  84.0 s  fct_orders
   1.2 s  stg_orders
failed: ['model.shop.dim_dates']
```

### Selection in detail

| Selector | Chooses |
|---|---|
| `fct_orders`, `+fct_orders`, `fct_orders+` | the model, with its parents, with its children |
| `2+fct_orders` | only two levels of parents |
| `@fct_orders` | the model, its children, and all parents of those children |
| `tag:nightly` | nodes with a tag |
| `path:models/marts` | a folder |
| `source:shop+` | all that depends on a source |
| `config.materialized:incremental` | by a setting |
| `state:modified+` | what changed against another manifest, and what is behind it |
| `result:error+` | what failed in the last run, with children |

A space between two selectors means "or", a comma means "and": `--select tag:nightly,path:models/marts` chooses models that fulfill both. `dbt ls --select ...` shows the list without running anything. Use it before each unusual command. Combinations that you need often go into `selectors.yml` with a name.

### State and defer

Keep the `manifest.json` of the last production run. Then dbt can compare your branch with it.

```bash
dbt build --select "state:modified+" --defer --state ./prod-artifacts
```

`state:modified+` builds only changed models and everything behind them. `--defer` solves the other half: your model reads `ref('stg_orders')`, which you did not build in your schema. With defer, the reference points to the table in production. So you build three models and not three hundred.

```python
modified = {"int_payments"}
children = {
    "stg_orders": ["fct_orders"],
    "int_payments": ["fct_orders"],
    "fct_orders": ["daily_sales"],
    "daily_sales": [],
}


def with_children(nodes):
    found = set(nodes)
    for node in nodes:
        found |= with_children(children[node])
    return found


built = with_children(modified)
for name in sorted(children):
    print(f"{name:13} -> {'my schema' if name in built else 'production'}")
```

Output:
```text
daily_sales   -> my schema
fct_orders    -> my schema
int_payments  -> my schema
stg_orders    -> production
```

`dbt clone` is a further help. On warehouses with cheap copies, such as Snowflake and BigQuery, it copies production tables into your schema without copying data. With this you can test the second run of an incremental model.

### Exercise

Give the commands for: (1) all marts with the tag `finance`, without the model `fct_costs`; (2) the list of everything that depends on the source table `shop.orders`; (3) repeating what failed or was skipped in the last run.

### Solution

1. `dbt build --select tag:finance,path:models/marts --exclude fct_costs`
2. `dbt ls --select source:shop.orders+`
3. `dbt retry`

In the first command, the comma means that both conditions must hold. With a space, all finance models and all marts would be built.

### Key points

- Parse finds the graph, compile fills in the SQL, execute sends it; the kind of error tells you where to look.
- manifest.json and run_results.json describe the project and the last run and can be used by programs.
- A comma between selectors means and, and a space means or.
- State plus defer builds only what changed and reads the rest from production.

### Questions

Question: What does the plus sign after state:modified add, and why do you want it?
Answer: It also selects every model that depends on the changed ones. A change can break a model further down that you did not edit, so those must be built and tested as well.

Question: What does --defer do?
Answer: References to models that are not part of the present selection point to the tables of another environment, usually production, which is described by a saved manifest. So a developer or a test job does not have to build all parents first.

Question: What is the difference between a compilation error and a database error?
Answer: A compilation error comes from dbt before SQL is sent: wrong YAML, a missing ref, or a mistake in Jinja. A database error comes from the warehouse that refuses the SQL, for example because of a missing column. For the second, I open the compiled file and run it directly.

## Unit tests, contracts and test settings
Data tests check the data of today. They do not check the logic with cases that have not happened yet. And they do not protect other teams from a renamed column. dbt has a tool for each.

### Unit tests: fixed input, expected output

A **unit test** runs a model on rows that you write yourself:

```yaml
unit_tests:
  - name: discount_is_never_above_total
    description: A voucher larger than the order gives a total of zero.
    model: fct_orders
    given:
      - input: ref('stg_shop__orders')
        rows:
          - {order_id: 1, total: 50, voucher: 10}
          - {order_id: 2, total: 20, voucher: 30}
          - {order_id: 3, total: 40, voucher: null}
    expect:
      rows:
        - {order_id: 1, to_pay: 40}
        - {order_id: 2, to_pay: 0}
        - {order_id: 3, to_pay: 40}
```

dbt replaces the inputs with these rows, runs the SQL of the model and compares. You list only the columns that matter. `dbt test --select fct_orders,test_type:unit` runs it, and `dbt build` runs unit tests **before** it builds the model. The direct parents must already exist in the warehouse, because dbt reads the column types from them. Empty ones are enough, which `dbt run --empty` creates cheaply.

The rows show the value of the method: normal case, limit, missing value. The same logic on SQLite:

```sql
CREATE TABLE stg_orders (order_id INTEGER, total INTEGER, voucher INTEGER);
INSERT INTO stg_orders VALUES (1, 50, 10), (2, 20, 30), (3, 40, NULL);

SELECT order_id, total - voucher AS careless,
       CASE WHEN total > COALESCE(voucher, 0)
            THEN total - COALESCE(voucher, 0) ELSE 0 END AS to_pay
FROM stg_orders
ORDER BY order_id;
```

Output:
```text
order_id | careless | to_pay
1 | 40 | 40
2 | -10 | 0
3 | NULL | 40
```

The careless version is right for the first row only. No data test finds this until such an order arrives.

For an incremental model you can test both branches: `overrides: macros: is_incremental: true` switches the branch on, and `input: this` gives the rows that are already in the table.

Write unit tests for formulas, date rules, `CASE` with many branches, and every bug that you fix. Do not write them for a model that only renames columns. They cost time and run on fixed data, so run them in development and in the pull request, and exclude them in production with `--exclude-resource-type unit_test`.

### Contracts: a promise about the shape

If other teams build on `fct_orders`, a column that changes its type breaks their work. A **contract** fixes names and types:

```yaml
models:
  - name: fct_orders
    config:
      contract: {enforced: true}
    columns:
      - name: order_id
        data_type: bigint
        constraints:
          - type: not_null
      - name: to_pay
        data_type: numeric(12, 2)
```

If the `SELECT` gives other columns or types, the build stops **before** the table is replaced. A test runs after. Whether the warehouse really checks constraints such as a primary key depends on the warehouse. Most cloud warehouses enforce only `not_null`.

For larger organizations there is more: `access: private` or `public` says which groups may use a model with `ref`, and **versions** let `fct_orders` v1 and v2 exist side by side while others move over.

### Settings for data tests

| Setting | Effect |
|---|---|
| `severity: warn` | reports, but does not stop the build |
| `warn_if: ">0"`, `error_if: ">100"` | depends on the number of bad rows |
| `where: "ordered_at >= current_date - 7"` | tests only a part |
| `store_failures: true` | writes the bad rows to a table |

```yaml
- name: customer_id
  data_tests:
    - relationships:
        arguments:
          to: ref('dim_customers')
          field: customer_id
        config:
          severity: error
          error_if: ">50"
          warn_if: ">0"
          where: "ordered_at >= current_date - 3"
```

A few orders without a customer are normal, because the two tables arrive at different times. More than 50 are a problem. Such a test is respected, while one that fails every morning is ignored.

### Which check where?

| Question | Tool |
|---|---|
| is my formula right? | unit test |
| is today's data right? | data test |
| did the source stop? | freshness |
| do others still get the same columns? | contract |
| did my change alter numbers? | comparison of old and new table |

The last one is done by a query or a package that compares the table of your branch with production: rows only here, rows only there, and columns that differ.

### Exercise

A model computes the age group from the birthday and the order date: below 18, 18 to 64, 65 and above. Name the rows for a unit test.

### Solution

At least: an order on the day before the 18th birthday, one on the birthday, one at 64 years, one on the 65th birthday, a birthday on 29 February with an order on 28 February of a normal year, a missing birthday, and a birthday after the order. For the last two, the test forces a decision: `NULL` or "unknown". Borders and missing values are where such formulas are wrong.

### Key points

- A unit test checks logic with fixed rows, before the model is built.
- A contract fixes names and types of columns and stops the build before readers are hurt.
- Use thresholds and warnings, so that a failing test always means work.
- Unit tests belong in development and pull requests, and data tests in every run.

### Questions

Question: What is the difference between a data test and a unit test in dbt?
Answer: A data test runs on the real data after a model was built and looks for rows that break a rule. A unit test gives the model a few invented input rows and compares the result with expected rows, before the model is built. The first finds bad data, the second finds bad logic.

Question: What does a model contract guarantee?
Answer: That the table has exactly the declared columns with the declared types. If the query gives something else, the build fails before the table is replaced. It does not say that the values are right, which is the task of tests.

Question: A test fails every day because of three known bad rows. What do you do?
Answer: I do not leave it red. Either the rows are corrected at the source, or excluded with a documented condition, or the test gets a threshold with warn_if and error_if. A test that always fails hides the day when three rows become three thousand.

## Environments, CI and deployment
You change a model at eleven in the morning, and the board sees a wrong number at noon. This must not be possible. dbt gives you the parts: targets, tests and state. You connect them to a safe way into production.

### Everybody gets a schema

| Environment | Schema | Who writes |
|---|---|---|
| development | `dev_mina`, `dev_omar` | each person, from their computer |
| CI | `ci_pr_214` | the test job of a pull request |
| production | `analytics` | only the production job |

The code is the same. Only the target differs. People have no right to write into the production schema. Then a wrong `--target prod` fails and does no harm.

A model with `+schema: sales` does not go to the schema `sales`, as many expect, but to `dev_mina_sales`: dbt joins the target schema and the custom one. In production you usually want only `sales`. So most teams write their own version of the macro that decides this:

```sql
{% macro generate_schema_name(custom_schema_name, node) -%}
  {%- if custom_schema_name is none -%}
    {{ target.schema }}
  {%- elif target.name == 'prod' -%}
    {{ custom_schema_name | trim }}
  {%- else -%}
    {{ target.schema }}_{{ custom_schema_name | trim }}
  {%- endif -%}
{%- endmacro %}
```

The logic with values filled in:

```python
from jinja2 import Template

macro = Template(
    "{% if not custom %}{{ schema }}"
    "{% elif target == 'prod' %}{{ custom }}"
    "{% else %}{{ schema }}_{{ custom }}{% endif %}"
)
for target, schema in [("dev", "dev_mina"), ("prod", "analytics")]:
    print(target, macro.render(target=target, schema=schema, custom=None),
          macro.render(target=target, schema=schema, custom="sales"))
```

Output:
```text
dev dev_mina dev_mina_sales
prod analytics sales
```

Without the `else` branch, two developers would overwrite each other's tables in `sales`. This is a frequent and unpleasant mistake.

### The pull request

```yaml
name: dbt check
on: pull_request
jobs:
  build:
    runs-on: ubuntu-latest
    env:
      DBT_PROFILES_DIR: ./ci
      DBT_SCHEMA: ci_pr_${{ github.event.number }}
      DBT_ENV_SECRET_PASSWORD: ${{ secrets.WAREHOUSE_PASSWORD }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: {python-version: "3.12"}
      - run: pip install -r requirements.txt
      - run: dbt deps
      - run: ./scripts/download_prod_manifest.sh prod-artifacts
      - run: >
          dbt build --select "state:modified+"
          --defer --state prod-artifacts --fail-fast
```

The job builds only what changed and all that depends on it, in its own schema. Parents are read from production. A last step should drop the schema, or a nightly job removes old ones. A linter such as SQLFluff can check the style in the same place, so that people discuss logic and not commas.

What this check does not see: an incremental model is built from zero in a new schema, so its incremental branch does not run. Clone the production table first with `dbt clone`, or write a unit test for the branch.

In the review, ask four questions: Is the grain clear? Are there tests on the key? Does an incremental model need a full refresh after the merge? Do numbers change, and who must know?

### Production

After the merge, a job runs the project on a schedule:

```bash
dbt deps
dbt source freshness
dbt build --target prod --exclude-resource-type unit_test
```

Save the artifacts after a good run, because the next pull request needs the manifest.

Who starts the job? A scheduler: the hosted dbt service, a CI system with a timer, or a workflow tool such as Airflow. The last one can start dbt right after the loader has finished, which is better than hoping that loading is done at five o'clock.

A failure at night follows a simple order: read the first error and not the last one, open the compiled SQL, decide whether it is data, code or the warehouse, correct it, and run `dbt retry`. Tables behind the failed model keep the state of yesterday. Tell the readers when that matters.

### Secrets and rights

The production job uses a technical user with rights to read the raw schema and write its own. The password or key comes from the secret store as an environment variable. Developers can read raw data only if they may see personal data. Otherwise, they get masked columns in the warehouse. Let dbt give reading rights with `grants`, so that they survive a rebuild.

### Exercise

After a merge, the nightly run was green, but the revenue of last year in `fct_sales` still shows the old formula. What happened, and how do you prevent it?

### Solution

`fct_sales` is incremental. The run used the new formula only for new rows. It needs `dbt build --select fct_sales+ --full-refresh --target prod`, after a look at how long that takes. To prevent it, the pull request template asks "does an incremental model change its logic?", and a script in CI can list changed incremental models with `dbt ls --select state:modified,config.materialized:incremental` and leave a comment.

### Key points

- One code, several targets, and only the production job may write to production.
- Override generate_schema_name so that developers never share a schema.
- CI builds changed models and their children with defer, in a schema of its own.
- After a merge, incremental models with changed logic need a full refresh.

### Questions

Question: How do you set up CI for a dbt project?
Answer: Each pull request gets its own schema. The job downloads the manifest of production and runs dbt build with state:modified+ and defer, so that only changed models and their children are built and tested. The schema is dropped afterwards. Merging needs a green check and a review.

Question: Why does a model with schema sales end up in dev_mina_sales?
Answer: By default dbt joins the schema of the target and the custom schema, so that developers do not write into the same place. For production, teams override the macro generate_schema_name and use the custom name alone there.

Question: What does CI in a fresh schema not test?
Answer: The incremental branch, because the table does not exist and the model is built in full. Also the time and memory that the real data needs, if CI uses a sample. A clone of the production table or a unit test with is_incremental set to true covers the first.

## Speed, cost and finding errors
The nightly run took 20 minutes in the first year and now takes four hours. dbt itself does little work. The time is spent in the warehouse. So you make models faster with the methods of your warehouse, and the project faster by building less.

### Find the time first

Look at `run_results.json` or the timeline of the hosted service. Two things decide the total time: the slowest single models, and the **critical path**, the longest chain of models that must wait for each other.

```python
from functools import cache

seconds = {"stg_a": 5, "stg_b": 5, "int_join": 600, "fct_big": 900,
           "dim_c": 700, "report": 20}
needs = {"stg_a": [], "stg_b": [], "int_join": ["stg_a", "stg_b"],
         "fct_big": ["int_join"], "dim_c": ["stg_b"],
         "report": ["fct_big", "dim_c"]}


@cache
def finish(model):
    return seconds[model] + max((finish(n) for n in needs[model]), default=0)


def path(model):
    before = max(needs[model], key=finish, default=None)
    return (path(before) if before else []) + [model]


print("sum:", sum(seconds.values()), "critical path:", finish("report"))
print(" -> ".join(path("report")))
```

Output:
```text
sum: 2230 critical path: 1525
stg_a -> int_join -> fct_big -> report
```

With enough threads the run cannot be faster than the critical path. Making `dim_c` twice as fast changes nothing here. Work on `fct_big` and `int_join`, or cut the dependency between them.

More `threads` help until the warehouse is full. Then queries wait there. Start with 4 to 8, and raise the number while you watch the queue in the warehouse.

### Build less

1. **Is it used?** Models without children and without an exposure are candidates for deletion. Look at the query history of the warehouse.
2. **Is it needed so often?** Tag models with `hourly`, `daily` and `weekly`, and give each its own job. Most runs each hour are read once a day.
3. **Did the source change?** After a freshness check, `dbt build --select "source_status:fresher+" --state ./last-run` builds only what is behind sources that are newer than in the saved results of the last run.
4. **Table or incremental?** Change the largest models on the critical path, not all.
5. **A view in the middle** that five tables read is computed five times. Store it.

### Make the model cheaper

- Filter by partition in the first step, also in incremental models. On BigQuery, `insert_overwrite` with fixed partitions reads less than a `merge` over all.
- Set partition and cluster columns in `config`, by the filters of the readers.
- Aggregate before joining, and check that no join multiplies rows.
- Use a larger warehouse for one heavy model only. On Snowflake: `config(snowflake_warehouse='large_wh')`.
- Limit data in development, with a filter on `target.name` or the flag `--sample` in newer versions. `--empty` builds everything with no rows and checks only that the SQL is valid.

To see what a model costs, let dbt mark its queries. The setting `query-comment` adds a comment with the name of the model to each statement, and warehouses with labels or tags can group by them.

### Errors that you will meet

| Message or symptom | Usual cause |
|---|---|
| `Compilation Error ... depends on a node named 'x' which was not found` | wrong name in `ref`, or the model is disabled |
| `Found a cycle` | two models need each other |
| `Database Error ... already exists` or a wrong type of object | somebody created an object by hand with this name |
| `ref` inside an `if` is not found | dbt could not see the dependency while parsing; add `-- depends_on: {{ ref('x') }}` |
| `unique` test fails on a mart | a join with duplicates on the other side |
| works in dev, fails in prod | rights, limited data in dev, another target setting |
| a deleted model is still in the warehouse | dbt does not drop old tables |

The last point surprises people. dbt creates and replaces, but it never deletes tables of models that you removed or renamed. Reports go on reading the old table, which gets older each day. Clean up with a script that compares the tables of the schema with the manifest.

### A way to search

Take a wrong number in `report`. Go back along the lineage: look at the same day and key in each parent with `dbt show --inline "SELECT * FROM {{ ref('fct_big') }} WHERE order_id = 7"`. The first model in which the value is wrong, while its parents are right, has the mistake. Then write a unit test with this row, see it fail, and correct the model.

### Exercise

A run has 300 models. Two take an hour each and do not depend on each other. All others need ten seconds. The profile has `threads: 1`. What do you do first, and what do you expect?

### Solution

With one thread, the total is 2 hours plus 298 times 10 seconds, about 2 hours and 50 minutes. I set `threads` to 8. The two large models then run side by side, together with the small ones, so the run takes a little more than an hour if the warehouse has enough power. After that, only faster large models help: I look at their query profiles and check whether they can be incremental.

### Key points

- The critical path sets the minimum time, so improve the models on it.
- Building less often and deleting unused models saves more than tuning.
- dbt never drops tables of deleted models, so clean up yourself.
- For a wrong number, follow the lineage back to the first wrong model and write a unit test for it.

### Questions

Question: The dbt run has become too slow. How do you proceed?
Answer: I read the run results for the slowest models and the critical path. Then I check whether each heavy model is used and how often it must be fresh. After that, I tune: threads, partition filters, a stored middle step, and incremental for the largest ones. The query profile of the warehouse tells me what is slow inside a model.

Question: You renamed a model, and the dashboard shows old data. Why?
Answer: dbt created a table with the new name and left the old one, which nobody updates any more. The dashboard still reads it. I change the dashboard, drop the old table, and add an exposure, so that the next rename shows who is affected.

Question: What does --empty do, and when is it useful?
Answer: It builds the models with zero input rows. The warehouse checks names, types and syntax, without cost for data. It is good as a fast first step in CI and to create all tables in a new environment.
