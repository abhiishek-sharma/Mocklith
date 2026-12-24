---
title: Performance, streaming, security and cost
level: advanced
---

## Stages, slots and shuffle: why a query is slow
Two queries read the same number of bytes. One takes 3 seconds, the other 10 minutes and then fails with "Resources exceeded during query execution". Bytes tell you the cost. For the time, you must know how the work is spread.

### How a query runs

BigQuery turns the SQL into **stages**. Each stage is done by many **workers** at the same time, and each worker uses a **slot**, a unit of processor and memory. The first stages read columns, filter, and aggregate their own piece. Between stages, rows must be sorted into groups: all rows with the same key have to meet on the same worker. This exchange is the **shuffle**.

```python
from collections import Counter


def shuffle(rows, workers):
    load = Counter()
    for key in rows:
        load[sum(key.encode()) % workers] += 1
    return sorted(load.values(), reverse=True)


even = [f"customer-{n}" for n in range(1000)]
skewed = ["guest"] * 700 + even[:300]
print("even:  ", shuffle(even, 4))
print("skewed:", shuffle(skewed, 4))
```

Output:
```text
even:   [251, 251, 249, 249]
skewed: [775, 76, 75, 74]
```

In the second case one worker has three quarters of the rows. The query is as slow as this worker. This is **skew**, and it is the most common reason why a join hangs at 99 percent.

### Reading the execution details

The console shows each stage with its rows in and out and four times: wait, read, compute, write. For each there is an average and a maximum over the workers.

| Sign | Meaning | Do |
|---|---|---|
| maximum far above the average | skew | treat the frequent key apart |
| more rows out than in at a join | duplicates in the key | make the key unique first |
| long wait | too few slots | see below |
| large shuffle, data spilled to disk | too much data between stages | filter, fewer columns, aggregate earlier |
| last stage with one worker | `ORDER BY` over everything, or a window without `PARTITION BY` | add `LIMIT`, or partition |

### Repairs that work

**Make the data small before it moves.** Filter and name columns early. Aggregate before a join if you only need sums:

```sql
WITH spent AS (
  SELECT customer_id, SUM(total) AS spent
  FROM shop.orders
  WHERE ordered_at >= '2026-01-01' AND customer_id IS NOT NULL
  GROUP BY customer_id
)
SELECT c.country, SUM(s.spent) AS spent
FROM spent AS s
JOIN shop.customers AS c USING (customer_id)
GROUP BY c.country;
```

**Remove empty and default keys.** `NULL`, `''`, `'unknown'` or `0` are often the keys with most rows. They never match anything useful, so filter them or handle them in a separate query joined with `UNION ALL`.

**Join large with small.** If one side is small, BigQuery sends it to all workers. This is a **broadcast join**, and the large side is not shuffled. Put the largest table first and the smaller ones after it. The planner often finds the order itself, but not always.

**Equal types on both sides.** Joining a `STRING` with a number through `CAST` prevents clustering from helping.

**Avoid a cross join with a condition**, such as `ON a.time BETWEEN b.start AND b.end` over large tables. Add an equal condition, for example on the day, so that rows are divided first.

**Split a giant.** Write a result that is used many times into a table, partitioned and clustered for the next step.

### Slots

On-demand, a project can use up to about 2,000 slots at a time from a shared pool. That is a limit and not a guarantee. With capacity pricing you create a **reservation** with a minimum (baseline) and a maximum to which it grows by itself (autoscaling), and you assign projects to it. One reservation for loads and one for people keeps them from disturbing each other. Idle slots of one can be used by others.

The number that counts is **slot time**. A query with 600,000 slot milliseconds that ran for 10 seconds used 60 slots on average. If queries wait although each is well written, you need more slots, or you move batch work into the night. If one query alone is slow with many free slots, more slots do not help. It has skew or too much shuffle.

### Exercise

A join of `events` (2 billion rows) with `users` (10 million rows) on `user_id` runs for 20 minutes. In one stage the average worker needs 5 seconds and the slowest 18 minutes. 30 percent of the events have `user_id = ''`, from visitors who are not logged in. Improve it.

### Solution

All events with the empty id go to one worker, and they match no user. Filter them with `WHERE user_id != ''` before the join. If the report needs them as "guest", count them in a separate `SELECT` without a join and add the result with `UNION ALL`. Also aggregate events by user first, if single events are not needed. Then check the stage again: maximum and average should be close.

### Key points

- A query is split into stages, and the shuffle between them brings equal keys to one worker.
- A maximum far above the average means skew, often from empty or default keys.
- Filter and aggregate before a join, and make sure that the key is unique on one side.
- More slots help waiting queries and not a single skewed one.

### Questions

Question: One worker in a join stage runs for ten minutes while the others finish in seconds. What does that suggest?
Answer: Skew: one key value holds a very large share of the rows, and they all go to one worker. Filter out or treat that value separately, or aggregate before the join so that fewer rows are moved.

Question: What causes "Resources exceeded" and what do you do?
Answer: One worker got more data than fits into its memory, for example by a global ORDER BY, a huge ARRAY_AGG, a window without PARTITION BY, or a skewed join. I add a LIMIT or a partition, aggregate first, or remove the heavy key. More slots do not solve it.

Question: What is a slot?
Answer: A unit of compute with processor and memory that does one piece of a query stage. A query uses many at the same time. With on-demand pricing the pool is assigned automatically, and with capacity pricing I pay for the number of slots that are assigned.

## Streaming data and near real time
A fraud team cannot wait until tomorrow, and a delivery screen must be a few seconds old. BigQuery can take single rows all the time. The difficult parts are duplicates, late events and cost.

### Ways in

| Way | Rows visible | Delivery | Use |
|---|---|---|---|
| load job every few minutes | after the job | exactly once | "a few minutes old" is enough |
| Pub/Sub subscription to a table | in seconds | at least once | messages without a transformation |
| Storage Write API, default stream | in seconds | at least once | simple, high volume |
| Storage Write API, own stream with offsets | in seconds, or on commit | exactly once | when duplicates do harm |
| older `insertAll` streaming | in seconds | duplicates possible | existing programs |

**At least once** means that a row can arrive twice after a retry. With an own stream, the program numbers its rows with an **offset**. If it sends offset 500 again, the service knows that it has it already. Tools such as Dataflow and the connectors for Kafka use this mode for you.

First ask whether seconds are needed. A load job from files every five minutes is simpler and cheaper.

### Living with duplicates

Give each event an id when it is created, at the source. Then you can remove repeats when reading:

```python
events = [
    {"id": "e1", "at": 100, "arrived": 101, "amount": 20},
    {"id": "e2", "at": 105, "arrived": 106, "amount": 30},
    {"id": "e1", "at": 100, "arrived": 109, "amount": 20},
    {"id": "e3", "at": 95, "arrived": 190, "amount": 50},
]


def total(rows, start, end):
    unique = {row["id"]: row for row in rows}
    return sum(r["amount"] for r in unique.values() if start <= r["at"] < end)


early = [e for e in events if e["arrived"] < 120]
print("with duplicate:", sum(e["amount"] for e in early))
print("at 120:        ", total(early, 90, 110))
print("at 200:        ", total(events, 90, 110))
```

Output:
```text
with duplicate: 70
at 120:         50
at 200:         100
```

In SQL, the view for readers uses `QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY arrived_at) = 1` on the last days, and a nightly job writes a clean table for older ones.

### Late events

The last line of the output shows a second problem. Event `e3` happened at 95 and arrived at 190. A phone was offline. So every event needs two times: when it happened (**event time**) and when it arrived (**processing time**). Reports group by event time. A number for yesterday can therefore still change today. Decide on a rule, for example that the last three days are computed again each night, and tell the readers that newer numbers are preliminary.

Partition by event time, since reports filter by it. Keep the arrival time as a column. It finds what is new since the last run.

### Changes from another database

With **change data capture**, a tool such as Datastream reads the changes of a running database and writes them to BigQuery. If the table has a declared primary key, the Storage Write API can apply inserts, updates and deletes by key. The table option `max_staleness` says how old a result may be, so that not each query must merge the newest changes. If you only need a copy each night, an export is simpler.

### Reading live data

- New rows are in a **streaming buffer** at first. They can be queried at once, but may not be in the storage estimate yet, and some changes on them must wait.
- The result cache is of little use when a table changes every second.
- A dashboard that refreshes every ten seconds and reads the raw table will be the most expensive query in the company. Use a materialized view, or a small table that is updated each minute, and a partition filter.

### Exercise

Sensors send 50,000 events per second. The operations team wants an alarm within ten seconds if a value is too high. Management wants daily averages. What belongs in BigQuery?

### Solution

The alarm does not. A stream processor or a simple consumer on the message queue checks each value and reacts in milliseconds, without a query on a warehouse. BigQuery gets the events for history: from the queue into files and load jobs every few minutes, or with the Storage Write API. The table is partitioned by event time and clustered by sensor. A nightly job writes the averages for each sensor and day, and computes the last three days again for late events.

### Key points

- Ask first whether data must be seconds or minutes old, since load jobs are simpler and cheaper.
- At least once delivery brings duplicates, so each event needs an id from its source.
- Keep event time and arrival time, and compute the last days again for late events.
- Alarms on single events belong in a stream processor and not in a warehouse.

### Questions

Question: What is the difference between at least once and exactly once?
Answer: With at least once, a retry can store a row twice, and the reader must remove duplicates by an id. With exactly once, the service recognizes repeated rows, in the Storage Write API by an offset in the stream. It needs more work in the program.

Question: Yesterday's revenue was higher in the evening than in the morning. Is the pipeline broken?
Answer: Not necessarily. Events can arrive late, for example from phones that were offline, and reports by event time then change. I check how much came late, define how long a day is open, and mark new numbers as preliminary.

Question: How do you design a dashboard on data that arrives all the time?
Answer: It should not read raw events. I keep a materialized view or a summary table for each minute, partitioned by time, and the dashboard reads the last hours from it. I limit the refresh rate to what people need and set a maximum for bytes billed.

## Access control and data protection
A warehouse collects data from the whole company, so a mistake in the rights shows everything. BigQuery uses IAM, the rights system of Google Cloud, and adds rules for rows and columns.

### Roles

Rights are given as roles to people, groups or service accounts, on a project, a dataset or a table. A right on a project holds for all that is in it.

| Role | Allows |
|---|---|
| `roles/bigquery.jobUser` | start queries in a project, and nothing about data |
| `roles/bigquery.dataViewer` | read tables |
| `roles/bigquery.dataEditor` | read, write and create tables |
| `roles/bigquery.dataOwner` | also share them and delete the dataset |
| `roles/bigquery.admin` | everything |

A person needs **two** rights for a query: `jobUser` on the project that pays, and `dataViewer` on the data. They can be in different projects. This separation is useful: a central project holds the data, and each team runs and pays for its queries in its own project.

```sql
GRANT `roles/bigquery.dataViewer`
ON SCHEMA `shop-data.sales`
TO 'group:analysts@example.com';
```

Give rights to groups and not to single people. Give them on datasets and not on the whole project. Never use the broad basic roles Editor and Owner for data work.

### Showing a part: authorized views

Analysts should see revenue by city, but not the customers table. Create a view in another dataset and make it an **authorized view** of the source dataset. Then the view may read the source, and its readers need rights only on the view. The same works for whole datasets of views and for functions.

### Rows and columns

```sql
CREATE ROW ACCESS POLICY india_only
ON sales.orders
GRANT TO ('group:sales-india@example.com')
FILTER USING (country = 'IN');

CREATE ROW ACCESS POLICY all_rows
ON sales.orders
GRANT TO ('group:finance@example.com')
FILTER USING (TRUE);
```

As soon as a table has one row policy, everybody who is not named in any policy sees no rows, without an error. So create the policy for people who may see everything at the same time.

For columns, you create **policy tags** such as "personal data" in a central list and attach them to columns. Only people with the reader role for this tag can use the column. Others get an error, or a masked value if a rule for **data masking** exists: `NULL`, a hash, or the last four signs. A hash keeps joins and counts possible.

With a column that is not allowed, `SELECT *` fails. `SELECT * EXCEPT (email)` works.

### Personal data

- Collect only what you need. An age group is often enough in place of a birthday.
- Keep personal fields in one table with a key, and use only the key in event tables. A request for deletion then touches one table.
- To delete: remove the rows, and remember that time travel keeps them for up to seven days and fail-safe for seven more. Look also at snapshots, exports and derived tables.
- Set an expiration for raw partitions.

```python
import hashlib
import hmac

SECRET = b"stored-in-a-secret-manager"


def pseudonym(email):
    clean = email.strip().lower().encode()
    return hmac.new(SECRET, clean, hashlib.sha256).hexdigest()[:12]


first = pseudonym("Mina@example.com ")
second = pseudonym("mina@example.com")
print(first == second, len(first), first != pseudonym("omar@example.com"))
```

Output:
```text
True 12 True
```

A plain hash of an email is weak protection, because anybody can hash a list of known addresses and compare. With a secret key, as here, this is not possible without the key. Such data is still personal in the sense of most privacy laws, because the key can lead back.

### Network, keys and proof

- Data is always encrypted. With **customer managed keys**, you control the key and can turn off access by disabling it.
- **VPC Service Controls** draw a border around projects, so that data cannot be copied to a project outside, even with a stolen login.
- Programs on Google Cloud use their attached service account. Avoid key files, since they are copied and forgotten.
- **Audit logs** record who ran which query on which table. Export them to a dataset to answer questions later.

### Exercise

A partner company should see the sales of its brand, for each day, without customers. It has its own Google Cloud project. What do you set up?

### Solution

A dataset `partner_share` with a view that filters by the brand and groups by day. It is an authorized view on the sales dataset. The partner's group gets `dataViewer` on `partner_share` only, and runs the queries in its own project, so it pays for them. If there are many partners, one view with a mapping table and `SESSION_USER()`, or row access policies, avoids a view for each. Sharing through the product for data exchange, formerly called Analytics Hub, is an option, since it lets partners subscribe without a copy.

### Key points

- A query needs jobUser where it runs and dataViewer where the data is.
- Authorized views show a part of the data without rights on the source.
- After the first row access policy, people without a policy see nothing.
- Hash personal values with a secret key, and count time travel and copies when you delete.

### Questions

Question: A colleague has dataViewer on a dataset and still cannot run a query. What is missing?
Answer: The right to create jobs in a project, for example roles/bigquery.jobUser. Reading data and running queries are separate rights, so that the project that pays can differ from the one that owns the data.

Question: How can analysts use a summary of a table that they may not read?
Answer: With an authorized view. The view is in a dataset that the analysts can read, and it is authorized on the source dataset. It reads the source with its own right, and the analysts see only its result.

Question: After a row access policy was added, a report shows zero rows and no error. Why?
Answer: The service account of the report is not named in any policy of the table. With at least one policy, everybody else sees no rows. The account needs a policy with the right filter, for example TRUE for all rows.

## Watching jobs and controlling cost
Anyone with a browser can start a query that reads the whole warehouse. Costs in BigQuery are controlled in three ways: limits, visibility, and tables that make cheap queries the easy way.

### Who used what

Every job is recorded in `INFORMATION_SCHEMA`:

```sql
SELECT user_email,
       COUNT(*) AS jobs,
       ROUND(SUM(total_bytes_billed) / POW(1024, 4), 2) AS tib_billed,
       ROUND(SUM(total_slot_ms) / 1000 / 3600, 1) AS slot_hours,
       COUNTIF(cache_hit) AS from_cache
FROM `region-eu`.INFORMATION_SCHEMA.JOBS
WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
  AND job_type = 'QUERY'
  AND statement_type != 'SCRIPT'
GROUP BY user_email
ORDER BY tib_billed DESC
LIMIT 20;
```

The region in the name must be the one of your datasets. Scripts are left out because their single statements are listed too. To find a query that runs often with other values, group by `query_info.query_hashes.normalized_literals`. `referenced_tables` shows which tables are used, and the ones that never appear are candidates for deletion.

**Labels** make the numbers useful. Set them on datasets and jobs, such as `team:finance` or `dashboard:sales`, and group by them.

### Limits

| Limit | Where | Protects against |
|---|---|---|
| `maximum_bytes_billed` | each job or tool | one careless query |
| custom quota for bytes per day | project, or each user | many queries, loops in code |
| `require_partition_filter` | table | full scans |
| maximum slots of a reservation | capacity pricing | everything, by making it slower |
| table expiration in a test dataset | dataset | forgotten copies |

A budget with alerts in the billing account only sends messages. It stops nothing. The quota does: when it is used up, queries fail until the next day. So set it for people and test projects, and be careful with it on production.

### On-demand or capacity?

Compare with your own numbers. Look at the slot hours and the bytes of a month. Queries that read much and compute little are good for capacity pricing. Queries that read little and compute much are good for on-demand. Steady load all day speaks for capacity, some reports in the morning for on-demand. You can choose for each project, so loads can use a reservation while analysts work on-demand with a quota.

```python
from collections import defaultdict

jobs = [
    ("dash", "sales by day", 40, 300),
    ("dash", "sales by day", 40, 300),
    ("mina", "SELECT * FROM events", 9000, 1),
    ("etl", "merge orders", 600, 24),
]
cost = defaultdict(int)
for user, query, gb, runs in jobs:
    cost[(user, query)] += gb * runs
for (user, query), gb in sorted(cost.items(), key=lambda x: -x[1]):
    print(f"{user:5} {query:22} {gb:>6} GB")
```

Output:
```text
dash  sales by day            24000 GB
etl   merge orders            14400 GB
mina  SELECT * FROM events     9000 GB
```

The scary `SELECT *` is only the third. The dashboard with 40 GB for each load is the first, because it runs 600 times. Sort by the total and not by the largest single query.

### Usual savings, in order

1. Dashboards read small summary tables and not events.
2. Large tables are partitioned and clustered, and the filter is required.
3. Jobs that run each hour for a report that is read once a day run once a day.
4. Full rebuilds of large tables become incremental.
5. Old raw data expires, or moves to cheap object storage.
6. Copies for tests become clones or samples.

For storage, look at `INFORMATION_SCHEMA.TABLE_STORAGE`. A dataset can be billed by **logical** size (before compression) or by **physical** size (after compression, but with time travel). For data that compresses well and changes little, physical is usually less. Do not touch old partitions without need, since a change makes them "active" again and ends the reduced rate for unchanged data.

### Quality and freshness

A cheap and wrong table helps nobody. For each important table check after each load: is the newest partition there, is the number of rows within the usual range, is the key unique, are required columns filled? Write failures to a table and send a message. `INFORMATION_SCHEMA.PARTITIONS` shows rows and the time of the last change for each partition without reading data.

### Exercise

The bill for queries tripled this month. The number of users is the same. Describe your steps.

### Solution

I group `JOBS` by day and label or user, for this and the last month, to find the day and the source of the jump. Then I list the top query patterns by total bytes and compare the bytes for each run and the number of runs. More bytes for each run: a table grew, a partition filter was lost, or a column with long text was added to a `SELECT *`. More runs: a new dashboard, a refresh interval of a minute, or a retry loop in a job. I fix the first pattern, which usually explains most of it. As protection I set `maximum_bytes_billed` in the tools, a daily quota for each user, and an alert on the billed bytes of a day.

### Key points

- INFORMATION_SCHEMA.JOBS shows bytes, slots and users for each job; sort by the total of a pattern.
- Quotas and maximum_bytes_billed stop queries, while budgets only send messages.
- Summary tables for dashboards save more than any tuning of single queries.
- Check freshness, row counts and unique keys after each load.

### Questions

Question: How do you stop a new analyst from causing a huge bill by accident?
Answer: Large tables require a partition filter. The tool sets a maximum for billed bytes for each query, and the project has a daily quota for each user. I also show the dry run and the preview, and provide clean summary tables, so that there is little reason to query raw events.

Question: Does a billing budget prevent overspending?
Answer: No. It sends alerts when a share of the budget is reached, and with a delay. Hard limits are custom quotas on bytes per day, maximum_bytes_billed on jobs, and a maximum number of slots with capacity pricing.

Question: Which query do you optimize first?
Answer: The pattern with the largest total of bytes or slot time over a week, not the slowest single one. A dashboard query of 40 GB that runs 600 times costs more than a one-time scan of 9 TB. I find it by grouping the jobs by their normalized query hash.
