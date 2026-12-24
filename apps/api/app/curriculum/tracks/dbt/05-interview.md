---
title: Interview preparation
level: advanced
---

## Core questions and typical traps
Interviews for analytics engineers mix three things: SQL, data modeling and dbt. The dbt part asks less about commands than about reasons. Why ref, why layers, why not incremental everywhere?

### The first answer

"dbt does the transformation step inside the warehouse. I write models as SELECT statements in Git. Through ref, dbt knows the dependencies, builds everything in order, and separates development from production. Tests check each model right after it is built, and documentation and lineage come from the same files. It does not load data and does not compute anything itself."

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| `ref`, `source` | built by dbt; loaded by others |
| `run`, `build` | only models; seeds, snapshots, models and tests in order |
| view, ephemeral | exists in the warehouse; only text inside other models |
| incremental, snapshot | adds new rows of a model; keeps versions of a source's rows |
| data test, unit test | real data after the build; invented rows before it |
| test, contract | values, after the build; columns and types, before |
| macro, model | returns text; creates a table or view |
| seed, source | small file in Git; table from another system |
| `var`, `env_var` | setting of the project; from the environment, for secrets |
| `--defer`, `--state` | read missing parents from there; which manifest to compare with |

### Traps

- "Does a failed test undo the table?" No. The table is already replaced. Only what depends on it is stopped.
- "Does dbt delete the table of a removed model?" No.
- "Does `unique` also check for `NULL`?" No. Use `not_null` as well.
- "Is `is_incremental()` true on the first run?" No, and not with `--full-refresh`.
- "Does `--full-refresh` rebuild a snapshot?" No. History cannot be rebuilt.
- "Does Jinja know the data?" No. It writes SQL before the query runs.
- "Does `dbt build` check freshness?" No, that is a command of its own.

### Live SQL

You will be asked to write SQL. The three classics are the newest row for each key, a join that multiplies rows, and a running sum. A typical task: "customers with their first order and the days until the second one".

```sql
CREATE TABLE orders (customer_id INTEGER, ordered_on TEXT);
INSERT INTO orders VALUES
  (7, '2026-01-05'), (7, '2026-01-20'), (7, '2026-03-01'),
  (8, '2026-02-10');

WITH numbered AS (
  SELECT customer_id, ordered_on,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ordered_on) AS n,
         LEAD(ordered_on) OVER (PARTITION BY customer_id ORDER BY ordered_on)
           AS next_on
  FROM orders
)
SELECT customer_id, ordered_on AS first_order,
       CAST(julianday(next_on) - julianday(ordered_on) AS INTEGER) AS days
FROM numbered
WHERE n = 1
ORDER BY customer_id;
```

Output:
```text
customer_id | first_order | days
7 | 2026-01-05 | 15
8 | 2026-02-10 | NULL
```

Say aloud what one row means, which rows could be missing, and what happens with two orders on the same day. In a warehouse the difference of days is written with `DATEDIFF` or `DATE_DIFF`.

### Exercise

Look at this model and name all problems.

```sql
{{ config(materialized='incremental') }}
SELECT o.id, c.name, SUM(p.amount) AS paid, CURRENT_TIMESTAMP AS built_at
FROM raw.orders o
JOIN {{ ref('stg_customers') }} c ON c.customer_id = o.customer
LEFT JOIN {{ ref('stg_payments') }} p ON p.order_id = o.id
WHERE o.created > (SELECT MAX(created) FROM {{ this }})
GROUP BY o.id, c.name
```

### Solution

1. `raw.orders` is a fixed name: no lineage, no order, and wrong in other environments.
2. The filter has no `is_incremental()` block, so the first run fails, because the table does not exist.
3. The model has no column `created`, so the filter also fails later.
4. There is no `unique_key`, so rows that come again are added twice.
5. A payment that arrives after the order was processed is never counted, because the filter looks only at new orders.
6. The inner join drops orders without a customer without a message.

I would make it a table first. If it must be incremental, it selects orders that have new or changed payments, and replaces them by key.

### Key points

- Give reasons: ref for order and environments, layers for one place of change, tables before incremental.
- Know what dbt does not do: load, delete old tables, undo failed models, check freshness by itself.
- In live SQL, say the grain and name the odd cases.

### Questions

Question: Explain to a new analyst why we do not write CREATE TABLE in dbt.
Answer: A model describes only the result as a SELECT. How it is stored is a setting. dbt writes the statements that create or replace the table for this warehouse, in the right schema and order. So we can change from view to table or incremental without rewriting the logic.

Question: How do you structure a dbt project with 300 models?
Answer: By layers: staging by source system, with one model for each table, intermediate steps that several marts share, and marts by business area. Names have prefixes, settings and tags are set by folder, and each mart has an owner. Large companies split it into several projects with public models and contracts between them.

Question: Which tests would you require for every model that people read?
Answer: A key with unique and not_null, relationships for important foreign keys, accepted values for status columns, and freshness on the sources. For money, I add a reconciliation of the sums between source and mart.

Question: Why not use stored procedures in place of dbt?
Answer: They work, but order, environments, tests and documentation must be built by hand, and dependencies are hidden in code. In dbt the graph follows from ref, every change goes through Git and review, and parts can be built and tested alone. Procedures remain useful for steps that are not a SELECT.

## Scenarios with full answers
These questions have the form "something is wrong" or "how would you build". There is no single right answer. The interviewer listens for the order of your steps, and for whether you think of the people who read the data.

### The order of an answer

1. **Understand.** Who uses the number, what exactly is wrong, since when, and what changed?
2. **Find the first wrong place.** Follow the lineage backward until a table is right. The error is in the step after it.
3. **Fix it** with the smallest change, and say which old data must be rebuilt.
4. **Prevent it** with the test, the check or the rule that was missing.
5. **Tell people.** Readers should hear about a wrong number from you.

### From symptom to first look

| Symptom | First look | Usual cause |
|---|---|---|
| sums too high | number of rows for each key along the lineage | a join with duplicates, a source loaded twice |
| sums too low | rows that disappear at a join or filter | inner join, a new status, late rows |
| numbers are old | freshness, skipped models in the last run | loader stopped, a failed parent |
| old and new rows follow different rules | the last changes of the model | incremental model without a full refresh |
| works in dev, not in prod | rights, targets, limited data | a filter on the target, a missing grant |
| run is much slower | run results, compared with last week | more data, waiting queries, a lost filter |

Read the left column and say the other two aloud, until you no longer need to look.

### Exercise

"The CEO says that yesterday's revenue on the dashboard is twice as high as usual. Your dbt run was green. Go."

### Solution

I first check whether it is real. I compare with the order count, the shop's own system, and the same weekday before. If it is wrong, I tell the readers now that the number is being checked.

Then I follow the lineage of the dashboard's table backward. For yesterday, I compare the number of rows and the sum in `fct_orders`, the intermediate models and the source. Typical finds: the loader ran twice and the source has each row two times; a dimension got a duplicate key, so a join doubled the rows; an incremental model without a key added the same day again; or a new status, such as "reserved", counts as a sale.

For a doubled source, I remove duplicates in the staging model by key and newest load, and rebuild what is behind it. I run `dbt build --select stg_orders+`, with a full refresh for incremental models that took the wrong rows.

Green only means that no test found something. So the missing test is part of the fix: `unique` on the key of the staging model and the dimension, and a check that compares the revenue of a day with the average of the last weeks and warns at a large difference. At the end, I write a short note on what happened and since when.

### Exercise

"We have 200 SQL scripts in a scheduler. Plan the move to dbt."

### Solution

I do not translate all at once. First I list the scripts with their inputs, outputs, run time and readers, and drop what nobody uses. I set up the project with profiles, layers, naming rules, CI and one production job. Then I take one area with a clear owner, for example sales.

I declare its raw tables as sources, write staging models, and turn each script into one or several models: the `INSERT` and `CREATE` parts go away, and the `SELECT` stays. Old and new run side by side for one or two weeks, and a query compares both tables row by row. Differences are discussed: sometimes the old script was wrong. Then the dashboard is switched, and the old script is turned off. I go on area by area.

I teach the team on the way, since a project that only one person understands has moved the problem and not solved it.

### Exercise

"An incremental model with 5 billion rows has drifted from the source by 0.3 percent. A full refresh takes nine hours." What do you do?

### Solution

I first find where the difference is: counts by day in both tables show whether it is in few days or spread. If it is recent days, late rows were missed, and the look back is too short. If it is spread, rows are probably changed or deleted in the source after we read them.

To repair it, I do not rebuild everything. With microbatch or a variable for the period, I rebuild the affected days, some at a time, outside the busy hours, and check the counts after each part. For the lasting fix, I measure the delay between event and load time and set the look back by it, or filter by the load time. For deletions, I process a list of deleted keys, if the source gives one. A weekly test compares counts by day for the last 60 days and warns above a small limit.

### Exercise

"Two teams want to change the same mart in different ways. Marketing counts an order when it is placed, finance when it is paid." Design it.

### Solution

Both are right, so one column cannot serve both. The table `fct_orders` keeps one row for each order with both dates, `ordered_on` and `paid_on`, and both amounts. For the reports I define two metrics with clear names, "ordered value" and "received revenue", with descriptions, and never a plain "revenue". They can be two small models, or two entries in the **semantic layer** of dbt, where a metric is defined once and used by several tools. I write the difference into the documentation and show both numbers side by side to the teams once, so that nobody believes that one of them is wrong.

### Exercise

"The project has 1,200 tests, and 60 fail each day. Nobody looks any more."

### Solution

I sort the failures by age and by model. For tests on models that nobody reads, I delete the test or the model. For each of the others there are three ways: fix the data or the logic, give the test a limit with `warn_if` and `error_if`, or remove it. I aim for zero known failures within some weeks. From then on a red test means work for a named owner, set with a tag or `meta`. Messages go to the team that owns the model and not to one channel for all. The remaining number may be 400 tests, and they protect more than 1,200 did.

### Your own story

Tell the project of the last chapter. You had an order with the status "paid" and only 15 of 20 units received. You showed the conflict and did not hide it, and a test on the sums protected the joins. Then say what you would change with a million orders a day: sources with freshness checks, an incremental `fct_orders` with a look back, and CI with defer.

### Key points

- A green run means only that no test found a problem.
- Follow the lineage backward to the first wrong table, and add the test that was missing.
- Move old scripts area by area, with old and new side by side.
- When two definitions are right, give them two names.

### Questions

Question: How do you handle a source that sometimes delivers the same rows twice?
Answer: In the staging model I number the rows for each key by load time and keep the newest. unique on the key of the staging model shows that it works. I also report it to the owner of the loader, since a doubled load may have other effects.

Question: When would you split a dbt project into several?
Answer: When many teams block each other, runs and CI take too long, or areas have different owners and release rhythms. Then each project publishes a few public models with contracts and versions, and the others use only those. With one team, a single project is simpler.

Question: How do you decide whether a calculation belongs in dbt or in the dashboard tool?
Answer: If more than one report needs it, or if it defines a business term, it belongs in dbt, where it is tested and versioned. Formatting and simple ratios for one chart can stay in the tool. Otherwise, each dashboard has its own revenue.

Question: Your manager wants data every five minutes and not every night. What do you answer?
Answer: I ask which decision depends on it. If it is needed, I look at the whole chain: the loader, the few models behind this screen, and the cost. A small job for these models with incremental or dynamic tables can run each few minutes, while the rest stays nightly. For seconds, dbt is the wrong tool, and a stream processor fits.
