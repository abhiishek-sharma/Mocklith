---
title: Project: web events and a funnel report
level: advanced
---

## From raw events to a funnel that people trust
A shop wants to know how many visitors look at a product, put it into the cart and pay, for each day and country. This is a **funnel**. The web servers write events as JSON files into Cloud Storage every five minutes, about 30 GB a day. We build the tables, the query, the checks and the daily job.

### Step 1: decide the meaning first

Three questions must be answered before any SQL, because each changes the numbers.

- What is a visitor? Here: a `visitor_id` from a cookie, for one day.
- Must the steps be in order? Yes: view before cart before pay, on the same day.
- When does a day end? At midnight in the zone `Asia/Kolkata`, where the shop is.

Write the answers into the description of the final table, with `OPTIONS (description = '...')`.

### Step 2: tables

```sql
CREATE TABLE web.events_raw (
  event_id   STRING,
  event_time TIMESTAMP,
  visitor_id STRING,
  name       STRING,
  country    STRING,
  params     JSON,
  loaded_at  TIMESTAMP
)
PARTITION BY DATE(event_time)
CLUSTER BY name, visitor_id
OPTIONS (require_partition_filter = TRUE, partition_expiration_days = 400);

CREATE TABLE web.funnel_daily (
  day DATE, country STRING,
  viewed INT64, added INT64, paid INT64
)
PARTITION BY DATE_TRUNC(day, YEAR);
```

The raw table is clustered by the name of the event, because the funnel needs only three of about eighty names. The result has some hundred rows a day, so partitions by year are enough.

### Step 3: the logic, tried out on a few rows

Build the central query with small data where you know the answer.

```sql
CREATE TABLE events (visitor TEXT, name TEXT, seen_at INTEGER);
INSERT INTO events VALUES
  ('v1', 'view', 1), ('v1', 'add', 2), ('v1', 'pay', 3),
  ('v2', 'view', 1), ('v2', 'add', 5),
  ('v3', 'add', 1), ('v3', 'view', 4),
  ('v4', 'view', 2), ('v4', 'pay', 3);

WITH first_view AS (
  SELECT visitor, MIN(seen_at) AS viewed_at
  FROM events WHERE name = 'view' GROUP BY visitor
), first_add AS (
  SELECT v.visitor, MIN(e.seen_at) AS added_at
  FROM first_view v
  JOIN events e ON e.visitor = v.visitor
    AND e.name = 'add' AND e.seen_at > v.viewed_at
  GROUP BY v.visitor
), first_pay AS (
  SELECT a.visitor, MIN(e.seen_at) AS paid_at
  FROM first_add a
  JOIN events e ON e.visitor = a.visitor
    AND e.name = 'pay' AND e.seen_at > a.added_at
  GROUP BY a.visitor
)
SELECT (SELECT COUNT(*) FROM first_view) AS viewed,
       (SELECT COUNT(*) FROM first_add)  AS added,
       (SELECT COUNT(*) FROM first_pay)  AS paid;
```

Output:
```text
viewed | added | paid
4 | 2 | 1
```

`v3` added before viewing, so only the view counts. `v4` paid without a cart event. Perhaps there is a button "buy now" that sends no `add`. Such a case is a question to the web team and not something to correct silently in SQL.

### Step 4: the same in BigQuery, with one read

The version above reads the events three times. An array for each visitor needs one read:

```sql
CREATE TEMP FUNCTION first_after(
  steps ARRAY<STRUCT<name STRING, seen_at TIMESTAMP>>,
  wanted STRING,
  since TIMESTAMP
) AS (
  (SELECT MIN(s.seen_at) FROM UNNEST(steps) AS s
   WHERE s.name = wanted AND s.seen_at > since)
);

WITH visitors AS (
  SELECT visitor_id,
         ANY_VALUE(country) AS country,
         ARRAY_AGG(STRUCT(name, event_time AS seen_at)) AS steps
  FROM web.events_raw
  WHERE event_time >= TIMESTAMP(@day, 'Asia/Kolkata')
    AND event_time < TIMESTAMP(DATE_ADD(@day, INTERVAL 1 DAY), 'Asia/Kolkata')
    AND name IN ('view', 'add', 'pay')
    AND visitor_id IS NOT NULL
  GROUP BY visitor_id
), timed AS (
  SELECT country, viewed_at,
         first_after(steps, 'add', viewed_at) AS added_at, steps
  FROM visitors,
    UNNEST([(SELECT MIN(s.seen_at) FROM UNNEST(steps) AS s
             WHERE s.name = 'view')]) AS viewed_at
  WHERE viewed_at IS NOT NULL
)
SELECT @day AS day, country,
       COUNT(*) AS viewed,
       COUNT(added_at) AS added,
       COUNTIF(first_after(steps, 'pay', added_at) IS NOT NULL) AS paid
FROM timed
GROUP BY country;
```

The filter uses the start and the end of the local day as moments, so two UTC partitions are read and all others are skipped. Duplicates of events do no harm here, since only the first time of each step counts. A robot with a million events in one array would be a problem, so real code also filters visitors with an unusual number of events.

### Step 5: make it repeatable

The job takes `@day` as a parameter, deletes this day from `funnel_daily` and inserts it again, in one transaction. It runs each morning for each of the last three days, because some events arrive late. A backfill for March is a loop over 31 days with the same job.

### Step 6: checks

| Check | Stop if |
|---|---|
| raw data is there | the day has less than half the rows of the same weekday before |
| order of the steps | `added > viewed` or `paid > added` in any row |
| comparison with the truth | `paid` differs by more than 5 percent from the orders in the shop's database |

The third check is the most valuable. The database of the shop knows the real number of payments. Blockers in browsers stop some events, so the funnel is always lower. A stable difference is fine. A sudden change means that a release broke the tracking.

### Step 7: cost

The query reads four columns of two days, with clustering by name, so some gigabytes and not the full 60. The dashboard reads the small table. Ask with a dry run before the first backfill: the bytes of one day times the number of days.

### Exercise

The product team wants the funnel also for each marketing source, which is in `params.source`, but only in the first event of a visitor. How do you extend it?

### Solution

In `visitors`, take the value of the earliest event: `ARRAY_AGG(JSON_VALUE(params, '$.source') IGNORE NULLS ORDER BY event_time LIMIT 1)[SAFE_OFFSET(0)] AS source`. `SAFE_OFFSET` gives `NULL` when there is none. The filter on three event names would remove the first event if it has another name, so also read its name, for example `visit_start`. Add `source` to the result table and to the grouping, with `'unknown'` for missing values. The number of rows grows by the number of sources, so check that the web team uses a short list and no free text.

### Key points

- Define visitor, order of steps and day before you write SQL, and store the definition with the table.
- Test the logic on a few rows with a known answer.
- One parameter for the day makes the job repeatable and ready for backfills.
- Compare the result with a second source that is independent.

### Questions

Question: How do you compute a funnel in which the steps must be in order?
Answer: For each visitor I take the first time of step one, then the first time of step two after it, and then of step three after that. The visitors with a time at each step are counted. Counting each event name on its own would also count people who did the steps in another order.

Question: Why is the job run for the last three days and not only for yesterday?
Answer: Some events arrive late, for example from phones without a connection. Computing the last three days again replaces preliminary numbers with better ones. This works because the job replaces the result of a day.

Question: How do you notice that a release broke the tracking?
Answer: By comparing with an independent source, such as the number of orders in the shop's database, and by watching the number of events for each name against the same weekday before. A sudden change in the ratio triggers an alert.
