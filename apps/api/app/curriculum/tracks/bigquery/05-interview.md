---
title: Interview preparation
level: advanced
---

## Core questions and common traps
BigQuery interviews are usually practical: explain why something is expensive, choose between two designs, read a query and find the mistake. This lesson trains the short questions.

### The first answer

"BigQuery is a serverless warehouse. Data is stored by column in shared storage, and queries run as stages on many slots at the same time. With on-demand pricing I pay for the bytes of the columns that I read. So the design is about reading less: partition by time, cluster by filter columns, nest what belongs together, and build summary tables. It is not made for single row access."

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| partitioning, clustering | parts by time or number, exact estimate; sorted blocks, any type, upper estimate |
| on-demand, capacity | pay for bytes; pay for slots |
| view, materialized view | query text; stored result kept up to date |
| load job, streaming | files, atomic; rows within seconds |
| external table, native table | files stay outside; data in BigQuery storage |
| snapshot, clone, time travel | read only copy; copy that can change; old states for up to seven days |
| TIMESTAMP, DATETIME | a moment; a clock reading without a zone |
| budget, quota | a message; a hard stop |
| RANK, DENSE_RANK, ROW_NUMBER | gaps after ties; no gaps; always different numbers |

The last pair is asked in nearly every SQL interview:

```sql
CREATE TABLE scores (name TEXT, points INTEGER);
INSERT INTO scores VALUES ('Ana', 90), ('Ben', 90), ('Lea', 80);

SELECT name, points,
       ROW_NUMBER() OVER (ORDER BY points DESC, name) AS row_num,
       RANK()       OVER (ORDER BY points DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY points DESC) AS dense
FROM scores
ORDER BY points DESC, name;
```

Output:
```text
name | points | row_num | rnk | dense
Ana | 90 | 1 | 1 | 1
Ben | 90 | 2 | 1 | 1
Lea | 80 | 3 | 3 | 2
```

### Traps

- "Does `LIMIT` reduce cost?" On normal tables, no.
- "Does a `WHERE` reduce cost?" Only on partition or clustering columns.
- "Is a primary key enforced?" No.
- "Can I partition by a text column?" No. Cluster by it.
- "Does a `WITH` step run only once?" Not guaranteed. Use a temporary table if it is expensive.
- "Does `NOT IN` work with `NULL`?" It returns nothing when the list has a `NULL`.
- "Is `COUNT(column)` the same as `COUNT(*)`?" No. It leaves out `NULL`.
- "Can I join tables from EU and US?" No, not in one query.

### Finding mistakes in a query

You will be shown a query and asked what is wrong. Go through five points: columns, partition filter, joins, `NULL`, and time zone.

### Exercise

Name four problems in this query. `events` is partitioned by `DATE(event_time)`, and `orders` has several rows for each customer.

```sql
SELECT *
FROM shop.events e
LEFT JOIN shop.orders o ON e.user_id = CAST(o.customer_id AS STRING)
WHERE FORMAT_TIMESTAMP('%Y-%m-%d', e.event_time) = '2026-03-01'
  AND o.status = 'paid'
ORDER BY e.event_time;
```

### Solution

1. `SELECT *` reads all columns of both tables.
2. The filter hides the partition column in a function, so all partitions are read. A range on `event_time` is right, and the day is cut in UTC, which may not be meant.
3. `o.status = 'paid'` in `WHERE` removes the rows where no order was found, since the status is `NULL` there. The `LEFT JOIN` acts like an inner join. The condition belongs into `ON`.
4. The join multiplies events by orders, so any sum on events is wrong.

In addition, `ORDER BY` without `LIMIT` on a large result ends on one worker, and the `CAST` in the join should be solved by equal types in the tables.

### Key points

- Explain cost with columns, partitions and blocks.
- Know the pairs, and give for each a case where you would use it.
- When you check a query, look at columns, partition filter, joins, NULL and time zone.

### Questions

Question: Explain the architecture of BigQuery in one minute.
Answer: Storage and compute are separate services that are connected by a very fast network. Tables are kept as compressed column files. A query is planned as a tree of stages, and each stage runs on many slots, with a shuffle service between the stages. Slots are assigned for each query and returned, so there is no cluster to manage.

Question: You have 5 TB of events and a dashboard that is too expensive. What do you do?
Answer: I look at which columns, days and groups the dashboard needs. I partition the events by day, cluster by the main filter, and build a daily summary table that the dashboard reads. Then I compare the billed bytes in the job history before and after.

Question: What is wrong with a condition on the right table in WHERE after a LEFT JOIN?
Answer: Rows without a partner have NULL in all columns of the right table, so the condition is not true and they disappear. The join becomes an inner join. The condition must be in the ON clause if the left rows should stay.

Question: How does BigQuery differ from Snowflake?
Answer: Both separate storage and compute. In Snowflake I create warehouses of a size and pay for their running time. In BigQuery I pay for bytes read, or for slots from a reservation, and create no compute for each team. BigQuery has partitions that I define, and Snowflake divides tables automatically. BigQuery lives on Google Cloud, and Snowflake runs on three clouds.

## Case studies with full answers
Longer questions test whether you ask before you answer. Repeat the goal in your own words, ask for sizes and freshness, sketch the tables, and name the risk of your solution.

### A frame

| Step | Ask or say |
|---|---|
| goal | who uses the result, and for which decision? |
| data | rows a day, size of a row, keys, late or repeated data |
| freshness | seconds, minutes, or next morning? |
| tables | grain, partition, cluster, nested parts |
| load | way in, repeatable, backfill |
| checks | freshness, counts, unique keys, comparison with a source |
| access and cost | who may see what; bytes for the main query |

### Exercise

"Design the warehouse for a food delivery app: orders, riders, restaurants. Management wants daily numbers, and operations wants the state of the last hour."

### Solution

I ask for the volume: say 500,000 orders a day, and each order has about ten status changes. The fact table `orders` has one row for each order, partitioned by order day, clustered by city and restaurant, with the dishes as a nested array. The status changes are in `order_events`, one row for each change, partitioned by event time and clustered by order id. Restaurants and riders are dimension tables. For those whose attributes change, such as the city of a rider, I keep a history with `valid_from` and `valid_to`, so old orders are counted for the right city.

Changes come from the app's database by change data capture, or as events through a queue. Management reads daily tables that are built at night, with the last three days computed again. Operations reads a small table for each city and five minutes, updated every few minutes from the events of the last two hours. If they need seconds, this part belongs in a stream processor or the app's own database.

The risk: "delivery time" is defined differently by each team. I would write the definition down with them first. Personal data such as addresses stays in one restricted table.

### Exercise

"A nightly job that took 15 minutes now fails with Resources exceeded." How do you proceed?

### Solution

I open the failed job and look at the stage that failed, and compare it with the last good run: rows in and out, largest worker, shuffled bytes. Then I look for what grew. Often a key such as `NULL` or `'unknown'` got many more rows after a change in the source, or a lookup table has duplicates and multiplies rows. If it is a sort or an `ARRAY_AGG` over everything, the normal growth passed the memory of one worker.

The quick step is to filter the bad key or remove the duplicates and run again. The lasting step depends on the cause: aggregate before the join, split the work by day, or remove the global `ORDER BY`. I add a check for the uniqueness of the lookup key before the join. And I tell the readers of the table that last night's numbers are missing, because they notice it anyway.

### Exercise

"Two dashboards show different numbers of active users for the same month." Resolve it.

### Solution

I get both queries from the job history and compare definitions: which events count as active, which id is used (account, device or cookie), which time zone, whether test accounts are left out, and whether one uses an approximate count or adds up daily numbers. Adding daily users is a frequent mistake, since a person is active on many days. I take one day and list the ids that are in one result and not in the other. With ten examples the reason is usually clear. Then the owners agree on one definition, I put it into one table or view, and both dashboards read it.

### Exercise

"We have 2,000 tables, and nobody knows which are used." What do you suggest?

### Solution

From `INFORMATION_SCHEMA.JOBS` of the last months I collect the referenced tables with the last use and the users. Since the history is limited to about 180 days, I keep a copy of the logs for yearly reports. Tables without use for 90 days go to a list with their owners, taken from labels or from who created them. After a notice I do not delete them, but take away the reading rights for two weeks, which shows hidden users quickly, and keep a snapshot. Then they go. To prevent it from happening again, test datasets get a table expiration, every dataset gets an owner label, and new tables are made only by code from a repository.

### Your own story

The funnel project gives you one. You found visitors who paid without a cart event, asked the web team, and learned of a button that sent no event. You compared the payments with the shop's database and set an alert for the ratio. Tell what you would change at a hundred times the volume: a table with one row for each visitor and day as a middle step, so that new questions do not read the raw events again.

### Key points

- Ask for users, volume, freshness and definitions before you draw tables.
- For failed jobs, compare the failed stage with a good run and look for new keys and duplicates.
- For different numbers, compare definitions first and then single ids.
- Clean up by looking at real use, and take away rights before you delete.

### Questions

Question: How do you keep the history of a dimension, such as the city of a customer?
Answer: With one row for each version and the columns valid_from and valid_to. Facts join on the key and on their own date within this range, so an old order is counted for the old city. This is called a slowly changing dimension of type 2. The rows can be made by comparing daily snapshots or from change events.

Question: How would you migrate 50 TB from another warehouse to BigQuery?
Answer: Export tables as Parquet or Avro to Cloud Storage and load them, the largest ones by partition. I translate the SQL, area by area, and choose new partitions and clusters by the real queries. Old and new run side by side while a script compares counts and sums, and then I switch the reports. Differences usually come from time zones, rounding and duplicate handling.

Question: The team wants all dashboards to be real time. What is your answer?
Answer: I ask which decision needs it. Most reports are read once a day, and for them the nightly load is right and cheaper. For the few cases that act within minutes I build a small, separate path with a summary table. Data that is seconds old but unchecked can also be worse than data from this morning.

Question: How do you make sure that a query change does not alter results by accident?
Answer: I run the old and the new version for the same fixed day and compare them with EXCEPT DISTINCT in both directions, and also compare counts, since that form ignores duplicates. For important logic I keep small test tables with known answers and run them on each change.
