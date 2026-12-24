---
title: Performance, protection and cost
level: advanced
---

## Micro-partitions, pruning and clustering
Snowflake has no indexes on standard tables that you create for each query. Still, a query for one day in a table of 10 TB can finish in a second. The reason is that it does not read most of the table.

### How a table is stored

Rows are cut into **micro-partitions**, files that hold between 50 and 500 MB of data before compression. Inside, each column is stored on its own, so a query reads only the columns that it names. For each micro-partition and column, the services layer keeps the smallest and the largest value, the number of different values, and more.

When a query has a filter, Snowflake first compares it with these ranges. Partitions that cannot contain a match are skipped. This is **pruning**.

```python
partitions = [
    {"days": (1, 3), "customers": (2, 980)},
    {"days": (3, 6), "customers": (1, 995)},
    {"days": (6, 9), "customers": (5, 990)},
    {"days": (9, 12), "customers": (3, 999)},
]


def scanned(column, low, high):
    hits = [p for p in partitions
            if p[column][0] <= high and p[column][1] >= low]
    return f"{len(hits)} of {len(partitions)}"


print("day 7:        ", scanned("days", 7, 7))
print("customer 500: ", scanned("customers", 500, 500))
```

Output:
```text
day 7:         1 of 4
customer 500:  4 of 4
```

The data arrived day by day, so each partition covers few days. But each one has customers from the whole range, so a filter on the customer excludes nothing. Pruning works for columns whose similar values are stored close together.

### Writing filters that prune

| Filter | Effect |
|---|---|
| `ordered_at >= '2026-03-01' AND ordered_at < '2026-04-01'` | prunes well |
| `DATE_TRUNC('month', ordered_at) = '2026-03-01'` | often prunes, since Snowflake understands simple functions |
| `TO_VARCHAR(ordered_at, 'YYYY-MM') = '2026-03'` | reads much or everything |
| `email LIKE '%example.com'` | cannot prune |
| a number column compared with text | a conversion for each row can stop pruning |

Keep the column alone on one side, and compare it with values of the same type. In the query profile, compare **partitions scanned** with **partitions total**.

`LIMIT 10` without `ORDER BY` can stop early. With `ORDER BY ... LIMIT`, Snowflake keeps the best values so far and skips partitions that cannot beat them.

### Clustering keys

Updates and loads in mixed order destroy the natural order over time. For very large tables you can define a **clustering key**:

```sql
ALTER TABLE events CLUSTER BY (country, TO_DATE(event_at));
SELECT SYSTEM$CLUSTERING_INFORMATION('events', '(country, TO_DATE(event_at))');
```

A background service then sorts rows into better partitions, again and again as data changes. The work costs credits. So a clustering key pays off only if all of these are true:

- The table is large, a terabyte or more as a rough guide.
- Most important queries filter or join on the key.
- The table does not change all over the place all day.

Choose at most three or four columns. As a rule of thumb, the one with fewer different values comes first. For a time stamp, use the day, `TO_DATE(event_at)`. A column with a different value in each row, such as an order id, is expensive to keep sorted. A cheaper first step is to load or rebuild the table sorted: `CREATE TABLE ... AS SELECT ... ORDER BY event_date`.

### Finding single rows

For lookups such as `WHERE email = ?` in a huge table there is the **search optimization service**, in the Enterprise edition. It builds a helper structure that says in which partitions a value may be. It costs storage and upkeep, so estimate first with `SYSTEM$ESTIMATE_SEARCH_OPTIMIZATION_COSTS`. If you need thousands of such lookups per second, the data belongs in another database.

### Exercise

A table of 5 TB with web visits is loaded by the hour. Reports filter by day and shop. Support staff look for single `session_id` values some times a day. A colleague suggests `CLUSTER BY (session_id)`. What do you say?

### Solution

No. The session id is different in nearly each row and arrives in random order, so the sorting would never end, and it would destroy the good order by time that all reports use. The data is already near the order of the day. If reports read too many partitions, `CLUSTER BY (visit_date, shop_id)` is a candidate with many thousand shops, after a look at the clustering information. For the support staff, search optimization on `session_id` fits, or simply a condition on the day in addition, which makes the search small.

### Key points

- Tables consist of micro-partitions with stored value ranges, and filters skip those that cannot match.
- Pruning needs similar values close together, which loading by time gives for dates.
- A clustering key costs credits all the time and suits only very large tables with a common filter.
- Compare partitions scanned with partitions total for each slow query.

### Questions

Question: A query filters on customer_id but still scans every micro-partition. Why?
Answer: Rows arrive by date, so each partition holds customers from the whole range, and its lowest and highest values rule nothing out. Pruning helps only when values of the filtered column are stored close together.

Question: How do you choose a clustering key?
Answer: I look at the filters and joins of the most expensive queries and take one to three columns, the one with fewer values first, and dates by day. I check that the table is large enough and does not change too much, and I compare the scanned partitions and the credits for clustering before and after.

Question: Why is SELECT * worse in a column store than in a row store?
Answer: Each column is stored separately, so a query reads only what it names. Naming all columns of a wide table reads many times more data, even if the number of rows is the same.

## Reading a query profile and choosing the size
A report takes four minutes. Somebody suggests a larger warehouse. It may help, or it may only cost twice as much. The **query profile** in Snowsight shows which it is: a tree of steps, with the time and the rows for each.

### Caches first

A repeated query can be fast for three reasons:

| Cache | Holds | Lost when |
|---|---|---|
| result cache | the full result, for 24 hours after its last use | the data changes, the text of the query differs, it has functions such as CURRENT_TIMESTAMP |
| warehouse cache | table files on the disks of the servers | the warehouse stops |
| metadata | counts, smallest and largest values | always up to date |

A result from the cache needs no warehouse at all. If you compare speeds, turn it off with `ALTER SESSION SET USE_CACHED_RESULT = FALSE`, or you measure nothing.

### What to look for in the profile

1. **Partitions scanned near the total**: the filter does not prune.
2. **More rows after a join than before**: the join condition is incomplete, or a key has duplicates on both sides. This is called an exploding join, and it is the most common cause of a query that never ends.
3. **Bytes spilled**: memory was not enough. Data went to the local disk, or worse, to remote storage, which is much slower.
4. **One step takes nearly all of the time**: look at the rows that go in and out.
5. **Time in the queue**: the query waited for a free place and was not slow at all.

The effect of duplicate keys is easy to show in SQL:

```sql
CREATE TABLE sales (sku TEXT, qty INTEGER);
CREATE TABLE prices (sku TEXT, price INTEGER);
INSERT INTO sales VALUES ('A1', 1), ('A1', 2), ('A1', 3);
INSERT INTO prices VALUES ('A1', 10), ('A1', 10), ('A1', 12);

SELECT COUNT(*) AS joined_rows, SUM(s.qty * p.price) AS revenue
FROM sales s JOIN prices p ON p.sku = s.sku;

SELECT COUNT(*) AS joined_rows, SUM(s.qty * p.price) AS revenue
FROM sales s
JOIN (SELECT sku, MAX(price) AS price FROM prices GROUP BY sku) p
  ON p.sku = s.sku;
```

Output:
```text
joined_rows | revenue
9 | 192
joined_rows | revenue
3 | 72
```

Three rows became nine, and the revenue is wrong. With a thousand duplicates on both sides, one key gives a million rows. So a slow join is often a wrong join.

### Better queries before more servers

- Name only the columns that you need, and filter as early as possible.
- Aggregate before you join, when you need only sums.
- Use `UNION ALL` in place of `UNION` if there can be no duplicates. `UNION` must compare all rows.
- Leave out `DISTINCT` that only hides a wrong join.
- Store a result that ten reports need as a table, and do not compute it ten times.

### Up or out

| Problem | Sign | Answer |
|---|---|---|
| one large query is slow | spilling, much data to scan | **scale up**: a larger size |
| many queries wait | queued time | **scale out**: more clusters |
| few queries scan very much, others are small | one user disturbs all | an own warehouse, or query acceleration |

Each size doubles memory, processors and cost for each hour. If the large query takes half the time on the next size, it costs the same and finishes earlier. If the time stays the same, go back. Small queries do not get faster on a large warehouse.

A **multi-cluster warehouse** (Enterprise edition) adds clusters of the same size when queries wait:

```sql
ALTER WAREHOUSE reporting_wh SET
  MIN_CLUSTER_COUNT = 1
  MAX_CLUSTER_COUNT = 4
  SCALING_POLICY = 'STANDARD';
```

`STANDARD` starts a cluster as soon as queries wait. `ECONOMY` waits until there is enough work for some minutes, which saves credits and lets users wait. One query always runs on one cluster, so more clusters never make a single query faster.

### Finding the worst queries

```sql
SELECT query_parameterized_hash,
       COUNT(*) AS runs,
       SUM(total_elapsed_time) / 1000 AS seconds,
       SUM(bytes_spilled_to_remote_storage) AS spilled,
       SUM(queued_overload_time) / 1000 AS waited,
       ANY_VALUE(LEFT(query_text, 80)) AS example
FROM snowflake.account_usage.query_history
WHERE start_time > DATEADD('day', -7, CURRENT_TIMESTAMP())
GROUP BY ALL
ORDER BY seconds DESC
LIMIT 20;
```

The hash groups queries that differ only in their values. A query of two seconds that runs 100,000 times a day matters more than one of an hour each month. The views in `account_usage` are up to some hours behind, 45 minutes for this one.

### Exercise

At nine each morning, 60 small dashboard queries start. Most wait for 40 seconds and then run in 2 seconds. The team wants to go from `SMALL` to `LARGE`. What do you suggest?

### Solution

The time is spent in the queue and not in the work, so size is not the problem. Set `MAX_CLUSTER_COUNT` to 3 or 4 with the size `SMALL`. In addition, let the dashboards share result cache entries by using the same query text and no `CURRENT_TIMESTAMP`, and spread the start times of automatic refreshes.

### Key points

- Look at the profile: pruning, row counts after joins, spilling and waiting time.
- A join on keys with duplicates multiplies rows, which makes it both slow and wrong.
- Scale up for one heavy query that spills, and scale out when many queries wait.
- Turn off the result cache when you measure.

### Questions

Question: At nine every morning, simple dashboard queries wait in a queue. Would you choose a larger warehouse or more clusters, and why?
Answer: More clusters, because the problem is many queries at the same time and not one heavy query. Extra clusters run more queries side by side, while a larger size mainly helps single queries that lack memory.

Question: What does spilling mean?
Answer: A step such as a sort, join or aggregation needs more memory than the warehouse has, so it writes data to local disk and then to remote storage. Remote spilling is very slow. I first reduce the data or fix the join, and then try a larger size.

Question: The same query took 30 seconds yesterday and 0.1 seconds today. What happened?
Answer: Most likely the result cache answered: same text, unchanged data and the result was younger than 24 hours. If it took a few seconds, the files may have come from the warehouse cache. For tests I turn off the result cache.

## Protecting columns and rows, and sharing data
Roles decide who may read a table. Often that is not fine enough: analysts need the customer table, but not the email addresses, and a regional manager should see only one region. Copies of tables for each group would soon differ. Snowflake can apply the rules when a query runs.

### Masking columns

```sql
CREATE MASKING POLICY email_mask AS (val VARCHAR) RETURNS VARCHAR ->
  CASE
    WHEN IS_ROLE_IN_SESSION('PII_READER') THEN val
    ELSE REGEXP_REPLACE(val, '^[^@]+', '*****')
  END;

ALTER TABLE customers MODIFY COLUMN email SET MASKING POLICY email_mask;
```

The query is the same for everybody, `SELECT email FROM customers`. People with the role see the address, and others see `*****@example.com`. The policy also applies in views and joins, and to the owner of the table.

`IS_ROLE_IN_SESSION` respects the hierarchy of roles. `CURRENT_ROLE() = 'PII_READER'` compares only the active role and fails for a role that contains `PII_READER`.

With many tables, attach the policy to a **tag** such as `pii = 'email'`. Each column with this tag is then protected. This feature needs the Enterprise edition, as do the following policies.

### Limiting rows

```sql
CREATE TABLE region_access (role_name VARCHAR, region VARCHAR);

CREATE ROW ACCESS POLICY region_rows AS (r VARCHAR) RETURNS BOOLEAN ->
  IS_ROLE_IN_SESSION('ALL_REGIONS')
  OR EXISTS (
    SELECT 1 FROM region_access AS a
    WHERE a.region = r AND IS_ROLE_IN_SESSION(a.role_name)
  );

ALTER TABLE orders ADD ROW ACCESS POLICY region_rows ON (region);
```

Rows for which the policy is false do not exist for this user, also in counts. The rules are data in a table, so a new region needs no new code. Keep the lookup small, because it runs with each query, and test the speed on large tables.

```python
access = {"north_team": {"north"}, "board": {"north", "south"}}
orders = [("north", 100), ("south", 70), ("north", 30)]


def visible(role):
    return [o for o in orders if o[0] in access.get(role, set())]


for role in ["north_team", "board", "intern"]:
    rows = visible(role)
    print(role, len(rows), sum(total for _, total in rows))
```

Output:
```text
north_team 2 130
board 3 200
intern 0 0
```

The last line shows a danger: a missing rule gives an empty result and no error. Tell people that rows may be hidden, or they will report wrong totals.

### Secure views

A normal view can leak information. The planner may run a user's own function before the filter of the view, and `GET_DDL` shows the text. A **secure view**, `CREATE SECURE VIEW`, prevents both, for some loss of speed. Use it for views that protect data, and always when you share data with others.

### Sharing without copies

Another account can read your tables directly:

```sql
CREATE SHARE partner_share;
GRANT USAGE ON DATABASE shop TO SHARE partner_share;
GRANT USAGE ON SCHEMA shop.shared TO SHARE partner_share;
GRANT SELECT ON VIEW shop.shared.daily_sales TO SHARE partner_share;
ALTER SHARE partner_share ADD ACCOUNTS = partner_org.partner_account;
```

No file is moved. The partner sees changes at once, can only read, and pays for the own compute. When you remove the account, access ends immediately. For somebody without Snowflake there are reader accounts, whose compute you pay. If the partner is in another region, the data must be copied there first, by replication or by a **listing** that does this automatically.

Before you share, check three things: is the view secure, does it show only this partner's rows, and are personal data allowed to leave the company at all?

### Encryption, networks and proof

- All data is encrypted, with keys that change regularly. A further key of your own in your cloud's key service can be added in the highest edition.
- Private connections of the cloud keep traffic off the public internet.
- `snowflake.account_usage.access_history` shows which user read which columns, in the Enterprise edition. It answers the question of an auditor: who has seen the salaries in the last 90 days?
- `login_history` shows failed logins and logins without a second factor.

### Exercise

A partner should see only the sales of its own products, without customer names. What do you build?

### Solution

A secure view in a schema of its own, which joins sales with a table that maps products to partner accounts and filters with `CURRENT_ACCOUNT()`, or one view for each partner. It shows day, product and sums, and no customer columns. Then a share with rights only on this view. Test it with `ALTER SESSION SET SIMULATED_DATA_SHARING_CONSUMER = '...'`, which shows what the partner would see.

### Key points

- Masking policies change what a column shows, and row access policies decide which rows exist, for each role.
- Use IS_ROLE_IN_SESSION, since it respects the hierarchy of roles.
- Use secure views for protection and for sharing.
- A share gives live, read only access without copying data, and the reader pays for compute.

### Questions

Question: How do you hide email addresses from analysts without a second table?
Answer: With a masking policy on the column. It returns the value for roles that may see it and a masked text for others. Queries stay the same, and the rule also holds in views and joins. With a tag I can apply it to all such columns.

Question: What is special about data sharing in Snowflake?
Answer: The data stays in the storage of the provider and is read by the consumer directly. There are no copies and no exports, changes are visible at once, and access can be removed at any time. The consumer uses own compute.

Question: Why use a secure view for a restricted extract?
Answer: In a normal view the planner may move steps so that a user function sees rows that the view would filter out, and the definition can be read. A secure view blocks these ways. It can be slower, so I use it only where protection is the purpose.

## Procedures, functions and transactions
Some logic does not fit in one query: a loop over tables, a call to a library, several statements that belong together. Snowflake can store and run code next to the data.

### Functions and procedures

| Point | Function (UDF) | Stored procedure |
|---|---|---|
| called | inside a query | with `CALL` |
| returns | a value or a table for the query | one result, optional |
| changes data | no | yes |
| use | reusable calculation | a job with steps |

```sql
CREATE FUNCTION net_price(gross NUMBER(12,2), rate NUMBER(4,2))
RETURNS NUMBER(12,2)
AS
$$
  ROUND(gross / (1 + rate), 2)
$$;

SELECT order_id, net_price(total, 0.19) AS net FROM orders;
```

SQL functions are put into the query and cost nothing extra. Functions in Python, Java or JavaScript run in a separate, closed process. This is slower for each row but allows libraries:

```sql
CREATE FUNCTION slug(title VARCHAR)
RETURNS VARCHAR
LANGUAGE PYTHON
RUNTIME_VERSION = '3.12'
HANDLER = 'make_slug'
AS
$$
import re

def make_slug(title):
    if title is None:
        return None
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
$$;
```

If a built-in function does the job, use it. Snowflake optimizes those, and it cannot look into your Python code.

### A procedure

```sql
CREATE PROCEDURE close_month(month DATE)
RETURNS VARCHAR
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
  changed NUMBER;
BEGIN
  BEGIN TRANSACTION;
  DELETE FROM month_totals WHERE month_start = :month;
  INSERT INTO month_totals
    SELECT :month, customer_id, SUM(total)
    FROM orders
    WHERE DATE_TRUNC('month', ordered_at) = :month
    GROUP BY customer_id;
  changed := SQLROWCOUNT;
  COMMIT;
  RETURN 'rows: ' || changed;
EXCEPTION
  WHEN OTHER THEN
    ROLLBACK;
    RAISE;
END;
$$;

CALL close_month('2026-03-01');
```

Variables inside a statement get a colon. `SQLROWCOUNT` is the number of rows of the last change. The handler cancels the half-finished work and passes the error on. Swallowing the error would let the scheduler believe that all is well.

`EXECUTE AS OWNER`, the default, runs with the rights of the owner. So a user may close a month without a right to delete from the table. `EXECUTE AS CALLER` uses the rights of the person who calls. Be careful when an owner procedure builds SQL from text that it was given. Use bind values, `EXECUTE IMMEDIATE :stmt USING (month)`, and check names of tables against a list.

### Transactions

Each statement is its own transaction unless you write `BEGIN`. The isolation level is **read committed**: each statement sees the data that was committed when the statement began. Two `SELECT`s in one transaction may therefore see different data.

Readers never wait for writers. Two statements that update, delete or merge the same table can wait for each other, because they lock what they change. Many small `UPDATE`s at the same time form a queue. Collect the changes in a table and apply them with one `MERGE`.

> A `CREATE` or `ALTER` ends an open transaction and commits it. So do not put such a statement in the middle of a transaction and expect to roll back.

### Snowpark

**Snowpark** is a library for Python, Java and Scala. You write with data frames, and it creates SQL that runs in the warehouse. The data does not travel to your computer.

```python
from snowflake.snowpark.functions import col, sum as total


def revenue_by_country(session):
    orders = session.table("orders").filter(col("status") == "paid")
    customers = session.table("customers")
    return (
        orders.join(customers, "customer_id")
        .group_by("country")
        .agg(total("total").alias("revenue"))
    )


# revenue_by_country(session).write.save_as_table("country_revenue")
```

Nothing runs until you ask for a result with `show`, `collect` or `write`. This is **lazy evaluation**: the steps are joined into one query. `to_pandas()` in contrast loads the result into the memory of your program, so filter and group first.

### Exercise

A procedure loops over 200,000 orders and runs one `UPDATE` for each to set a discount class. It takes hours. Rewrite the idea.

### Solution

```sql
UPDATE orders
SET discount_class = CASE
  WHEN total >= 500 THEN 'A'
  WHEN total >= 100 THEN 'B'
  ELSE 'C'
END
WHERE discount_class IS NULL;
```

Each single `UPDATE` rewrites whole files, so 200,000 of them rewrite the same files again and again. One statement over the set does the work once. If a rule is too complex for SQL, compute it in a Python function inside one `UPDATE` or `CREATE TABLE AS`.

### Key points

- Functions compute inside queries, and procedures run jobs that change data.
- Work on sets, since each small update rewrites whole files.
- In a procedure, roll back in the exception handler and raise the error again.
- DDL statements commit an open transaction.

### Questions

Question: What is the difference between a UDF and a stored procedure?
Answer: A UDF is called inside a query and returns a value or rows, without changing data. A procedure is called on its own, can run many statements, change data and control transactions. It can also run with the rights of its owner.

Question: Why are many single row updates slow in Snowflake?
Answer: Files are never changed in place. Each update writes new micro-partitions for the rows that it touches, takes locks and goes through planning. I collect the changes and apply them in one MERGE or UPDATE.

Question: When do you use Snowpark and not pandas?
Answer: When the data is large. Snowpark turns the data frame steps into SQL that runs in the warehouse, so nothing is moved. pandas needs all of the data in the memory of one machine. After grouping, the small result can go to pandas for a chart.

## Controlling cost and watching the account
The most frequent surprise with Snowflake is the bill, because every user can start work that costs money. You do not need prices to control it. You need to know what uses credits, and to set limits.

### What uses credits

| Source | Typical waste |
|---|---|
| warehouses | long auto suspend, too large sizes, queries that nobody reads |
| serverless services: Snowpipe, clustering, search optimization, serverless tasks | automatic clustering on tables that change all day |
| cloud services | thousands of tiny queries; counted only above 10 percent of the daily warehouse use |
| storage | Time Travel and Fail-safe of tables that are rebuilt, forgotten clones and stages |
| data transfer | copies to other regions or clouds |

For most companies, warehouses are by far the largest part.

### Limits that work

```sql
CREATE RESOURCE MONITOR reporting_limit WITH
  CREDIT_QUOTA = 100
  FREQUENCY = MONTHLY
  START_TIMESTAMP = IMMEDIATELY
  TRIGGERS ON 75 PERCENT DO NOTIFY
           ON 100 PERCENT DO SUSPEND
           ON 110 PERCENT DO SUSPEND_IMMEDIATE;

ALTER WAREHOUSE reporting_wh SET
  RESOURCE_MONITOR = reporting_limit
  AUTO_SUSPEND = 60
  STATEMENT_TIMEOUT_IN_SECONDS = 1800;
```

`SUSPEND` lets running queries finish, and `SUSPEND_IMMEDIATE` cancels them. A **resource monitor** covers warehouses only. For serverless services, use **budgets**, which watch the use and send messages.

By default a query may run for two days. The timeout of 30 minutes stops a forgotten cross join long before that. It is the setting with the best relation of effort and effect.

Think about who is hurt when a limit is reached. Stopping the warehouse of the analysts is annoying. Stopping the one that loads the data for the invoices may be worse than the cost. Use only notices there.

### Who uses what

```sql
SELECT warehouse_name,
       DATE_TRUNC('week', start_time) AS week,
       SUM(credits_used) AS credits
FROM snowflake.account_usage.warehouse_metering_history
WHERE start_time > DATEADD('day', -56, CURRENT_TIMESTAMP())
GROUP BY ALL
ORDER BY week, credits DESC;
```

- One warehouse for each team or purpose makes the numbers clear. Do not create one for each person, since many half idle warehouses cost more than one busy one.
- Set `QUERY_TAG` in your tools, such as `ALTER SESSION SET QUERY_TAG = 'dbt:orders'`, to find the source of a query in the history.
- `warehouse_load_history` shows running and waiting queries over time. A warehouse whose load is near zero for most of the day should be joined with another.

```python
def billed_seconds(begins, work, auto_suspend):
    total, start, end = 0, None, None
    for begin in begins:
        if end is not None and begin <= end:
            end = begin + work + auto_suspend
            continue
        if end is not None:
            total += max(60, end - start)
        start, end = begin, begin + work + auto_suspend
    return total + max(60, end - start)


every_ten_minutes = [n * 600 for n in range(6)]
for pause in (60, 300, 900):
    print(pause, billed_seconds(every_ten_minutes, 20, pause))
```

Output:
```text
60 480
300 1920
900 3920
```

Six queries of 20 seconds, one every ten minutes, use between 480 and 3,920 seconds. Only the setting for the pause differs.

### A monthly routine

1. The ten warehouses with the most credits: size, suspend time and load.
2. The twenty query groups with the most time: can they prune better, or run less often?
3. Tables that nobody read in 90 days, from `access_history`.
4. Storage in Time Travel and Fail-safe.
5. Jobs that run each hour although their report is read once a day.

The last point often saves more than all technical changes together.

### Alerts

An **alert** checks a condition on a schedule and acts:

```sql
CREATE ALERT no_new_orders
  WAREHOUSE = etl_wh
  SCHEDULE = '30 MINUTE'
  IF (EXISTS (
    SELECT 1 FROM (SELECT MAX(loaded_at) AS newest FROM orders)
    WHERE newest < DATEADD('hour', -2, SYSDATE())
  ))
  THEN CALL SYSTEM$SEND_EMAIL(
    'mail_int', 'data-team@example.com', 'No new orders', 'Check the pipe');
```

As with tasks, a new alert is suspended until you run `ALTER ALERT no_new_orders RESUME`. Watch three things for each important table: is it fresh, is the number of rows normal, are the keys unique?

### Exercise

The credits of a team doubled in a month without new reports. Name the steps to find the reason.

### Solution

First `warehouse_metering_history` by warehouse and day shows where and when the jump happened. Then I check the history of changes: size, cluster count, auto suspend. Next, I compare query groups before and after that day by their total time: more runs mean a new schedule or a dashboard with automatic refresh, and longer runs mean more data, a lost pruning, or an exploding join. I also look at the serverless views for clustering and pipes. The answer decides what to do: change the schedule, fix the query, or set the size back. Finally, I add a resource monitor with a notice at 75 percent, so that next time we hear about it in the second week.

### Key points

- Most credits go to warehouses, so set auto suspend, a statement timeout and a resource monitor on each.
- Resource monitors do not cover serverless services; budgets do.
- Separate warehouses by purpose and tag queries to see who uses what.
- Ask how often a result is needed, since fewer runs save the most.

### Questions

Question: How do you prevent a single bad query from using a week's credits?
Answer: With STATEMENT_TIMEOUT_IN_SECONDS on the warehouse, since the default is two days. A resource monitor stops the warehouse at a quota. Good roles also help: analysts get a small warehouse of their own and may not change its size.

Question: Which settings of a warehouse do you check first for cost?
Answer: Size, auto suspend, number of clusters and the load over the day. A large warehouse that runs small queries and suspends after ten minutes is the usual find. I reduce the size step by step and compare the run times.

Question: A resource monitor is set, but the credits still go over the quota. How can that be?
Answer: It covers only warehouses, and not Snowpipe, automatic clustering or other serverless services. With the action SUSPEND, running queries may finish first. A monitor is also not exact to the second, so I set the limit a little below what is acceptable.
