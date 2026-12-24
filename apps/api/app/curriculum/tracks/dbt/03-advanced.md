---
title: In depth
level: advanced
---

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

### Key points

- A normal model can be built again from its sources.

### Questions

Question: Why is it dangerous to delete a snapshot table when a normal dbt model can be deleted safely?
Answer: A normal model can be built again from its sources. A snapshot holds past versions that no longer exist in the source, so deleting it loses that history for good.

## Testing only what changed
In a large project, building every model for each pull request takes too long. dbt writes a `manifest.json` that describes the whole project. If you keep the one from production, `--select state:modified+` builds only the changed models and everything below them. With `--defer`, references to models you did not build point to the production tables, so nothing else has to be copied. This check has limits. Tests on a small or old development data set can pass and still fail in production, and an incremental model behaves differently on its first build. Unit tests, which give fixed input rows and expected output, cover logic without using real data. Contracts fix the column names and types that other teams rely on.

```bash
dbt build --select "state:modified+" --defer --state ./prod-artifacts
```

### Key points

- It also selects every model that depends on the changed ones.

### Questions

Question: What does the plus sign after state:modified add, and why do you want it?
Answer: It also selects every model that depends on the changed ones. A change can break a model further down that you did not edit, so those must be built and tested as well.
