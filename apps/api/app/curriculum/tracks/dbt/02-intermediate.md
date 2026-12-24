---
title: Going further
level: intermediate
---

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

### Key points

- A view stores no results, so each dashboard query runs the whole transformation.

### Questions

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

### Key points

- Some events arrive late with an old timestamp, and a strict filter would miss them forever.

### Questions

Question: Why does this model read the last three days again and not only rows newer than the maximum?
Answer: Some events arrive late with an old timestamp, and a strict filter would miss them forever. Reading a few days again picks them up, and the unique key stops duplicates.
