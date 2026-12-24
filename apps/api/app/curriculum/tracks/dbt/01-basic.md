---
title: The basics
level: basic
---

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

### Key points

- dbt knows that this model depends on stg_orders and builds it first.

### Questions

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

### Key points

- It runs a query that selects rows that break the rule, such as duplicate ids.

### Questions

Question: How does a dbt test decide whether it passes?
Answer: It runs a query that selects rows that break the rule, such as duplicate ids. The test passes when the query returns no rows and fails when it finds any.
