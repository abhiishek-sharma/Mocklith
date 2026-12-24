---
title: Project: order reporting for a shop
level: advanced
---

## A complete small project from seed to CI
We build a working project with DuckDB that you can run on your own computer. A shop has orders and payments. The wanted result is a table with one row for each order, how much was paid, and whether it is settled, and a table with the revenue by country and month.

### Step 1: raw data as seeds

In real life a loader writes these tables. For practice, seeds stand in for it.

```text
seeds/raw_orders.csv
id,customer,country,status,amount_cents,created
1,7,IN,Paid,5500,2026-03-01
2,8,DE,paid,2000,2026-03-02
3,7,IN,cancelled,9900,2026-03-05
4,9,DE,open,4000,2026-04-01

seeds/raw_payments.csv
id,order_id,amount_cents
100,1,3000
101,1,2500
102,2,1500
```

### Step 2: staging

```sql
-- models/staging/stg_orders.sql
SELECT
  id                            AS order_id,
  customer                      AS customer_id,
  UPPER(country)                AS country,
  LOWER(status)                 AS status,
  {{ cents_to_units('amount_cents') }} AS total,
  CAST(created AS DATE)         AS ordered_on
FROM {{ ref('raw_orders') }}
```

The staging model for payments is built the same way. `cents_to_units` is the macro from the Jinja lesson. Note the status `Paid` with a capital letter in the raw data. Lower case is applied here, once.

### Step 3: the core, tried out alone

The logic first, with the staging tables written by hand:

```sql
CREATE TABLE stg_orders (order_id INTEGER, country TEXT, status TEXT,
                         total REAL, ordered_on TEXT);
CREATE TABLE stg_payments (payment_id INTEGER, order_id INTEGER, amount REAL);
INSERT INTO stg_orders VALUES
  (1, 'IN', 'paid', 55.0, '2026-03-01'),
  (2, 'DE', 'paid', 20.0, '2026-03-02'),
  (3, 'IN', 'cancelled', 99.0, '2026-03-05'),
  (4, 'DE', 'open', 40.0, '2026-04-01');
INSERT INTO stg_payments VALUES (100, 1, 30.0), (101, 1, 25.0), (102, 2, 15.0);

WITH payments AS (
  SELECT order_id, SUM(amount) AS paid, COUNT(*) AS payments
  FROM stg_payments
  GROUP BY order_id
)
SELECT o.order_id, o.status, o.total,
       COALESCE(p.paid, 0) AS paid,
       CASE WHEN o.status = 'cancelled' THEN 'cancelled'
            WHEN COALESCE(p.paid, 0) >= o.total THEN 'settled'
            WHEN p.paid > 0 THEN 'partly paid'
            ELSE 'nothing paid' END AS payment_state
FROM stg_orders o
LEFT JOIN payments p ON p.order_id = o.order_id
ORDER BY o.order_id;
```

Output:
```text
order_id | status | total | paid | payment_state
1 | paid | 55.0 | 55.0 | settled
2 | paid | 20.0 | 15.0 | partly paid
3 | cancelled | 99.0 | 0 | cancelled
4 | open | 40.0 | 0 | nothing paid
```

Order 2 has the status "paid" in the shop, but five units are missing. This is a finding for the shop team. The report shows both columns and does not hide the conflict.

In the project, the step `payments` becomes `int_payments_per_order`, and the last `SELECT` becomes `fct_orders`, with `ref` in place of the names. `COALESCE(p.paid, 0) >= o.total` compares decimals, so `total` and `paid` must be exact types and not floating point numbers.

### Step 4: the report

```sql
-- models/marts/monthly_revenue.sql
SELECT
  {{ dbt.date_trunc('month', 'ordered_on') }} AS month,
  country,
  COUNT(*)  AS orders,
  SUM(paid) AS revenue
FROM {{ ref('fct_orders') }}
WHERE payment_state <> 'cancelled'
GROUP BY 1, 2
```

Revenue is what was paid, by the month of the order. Write exactly this into the description, because another person would count by the month of the payment.

### Step 5: checks

```yaml
models:
  - name: fct_orders
    description: One row for each order, with the sum of its payments.
    columns:
      - name: order_id
        data_tests: [unique, not_null]
      - name: payment_state
        data_tests:
          - accepted_values:
              arguments:
                values: ['settled', 'partly paid', 'nothing paid', 'cancelled']

unit_tests:
  - name: two_payments_settle_one_order
    model: fct_orders
    given:
      - input: ref('stg_orders')
        rows:
          - {order_id: 1, status: paid, total: 55}
      - input: ref('int_payments_per_order')
        rows:
          - {order_id: 1, paid: 55}
    expect:
      rows:
        - {order_id: 1, paid: 55, payment_state: settled}
```

And one singular test for the whole: no money may be lost on the way.

```sql
-- tests/all_payments_are_in_fct_orders.sql
SELECT p.total_payments, f.total_paid
FROM (SELECT SUM(amount) AS total_payments FROM {{ ref('stg_payments') }}) AS p
CROSS JOIN (SELECT SUM(paid) AS total_paid FROM {{ ref('fct_orders') }}) AS f
WHERE p.total_payments IS DISTINCT FROM f.total_paid
```

Such a **reconciliation** test finds joins that lose or multiply rows, whatever the reason. A payment for an order that does not exist would make it fail.

### Step 6: run and look

```bash
dbt seed
dbt build
dbt show --select monthly_revenue
dbt docs generate && dbt docs serve
```

`dbt build` already includes the seeds, so the first command is only for looking at them alone. Break something on purpose: add a second line with id 1 to `raw_orders.csv` and run again. The unique test of `fct_orders` fails, and `monthly_revenue` is skipped. Reading a failure once in peace helps when it happens at night.

### Step 7: into a team

Put the project into Git without `target/`, `dbt_packages/` and `shop.duckdb`. Because DuckDB needs no server, the check of a pull request can run the complete project in a minute. For a real warehouse, change the profile and replace the seeds by sources with a freshness check. The models stay as they are, apart from small differences in SQL.

### Exercise

The shop now also has refunds, in a table with `order_id` and `amount_cents`. Revenue must be paid minus refunded. Which files change?

### Solution

New: a source or seed for refunds, `stg_refunds`, and `int_refunds_per_order` with one row for each order. Do not join payments and refunds directly by order, since two payments and two refunds would give four rows. `fct_orders` joins the second intermediate model and gets the columns `refunded` and `paid_net`. `monthly_revenue` sums `paid_net`. The reconciliation test gets a second part for refunds, and a unit test covers an order with two payments and two refunds. `payment_state` needs a decision from the shop: is a fully refunded order "settled"?

### Key points

- Try the central logic on a few rows before you spread it over models.
- Bring each input to one row for each order before joining.
- A reconciliation test compares sums at the start and the end of the pipeline.
- Show conflicts in the data and do not hide them.

### Questions

Question: What is a reconciliation test?
Answer: It compares a total at the beginning of the pipeline with the same total at the end, for example the sum of all payments. If a join loses or doubles rows, the sums differ. It finds mistakes that tests on single columns do not see.

Question: Why aggregate payments and refunds separately before joining them to orders?
Answer: Both have several rows for each order. Joining them directly gives every combination, so two payments and two refunds become four rows, and both sums are doubled. After aggregation, each side has one row for each order.

Question: How would you move this project from DuckDB to a cloud warehouse?
Answer: Install the other adapter, add a target in the profile, and declare the loaded tables as sources in place of the seeds. Most SQL stays the same. I check date functions, types and macros, run the unit tests, and compare results on the same data.
