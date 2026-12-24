---
title: Patterns for analytics
level: advanced
---

## Top N per group and removing duplicates
"The three best products of each category." "The newest address of each customer." "Delete the double rows." These sound different, and one pattern solves them all: number the rows inside each group, and keep the ones you want.

### Top N per group

```sql
CREATE TABLE sales (category TEXT, product TEXT, units INTEGER);
INSERT INTO sales VALUES
  ('Tea', 'Green', 50), ('Tea', 'Black', 80), ('Tea', 'Mint', 50),
  ('Tea', 'White', 5),
  ('Cup', 'Blue', 20), ('Cup', 'Red', 35);

WITH ranked AS (
  SELECT category, product, units,
         RANK() OVER (PARTITION BY category ORDER BY units DESC) AS place
  FROM sales
)
SELECT category, product, units, place
FROM ranked
WHERE place <= 2
ORDER BY category, place, product;
```

Output:
```text
category | product | units | place
Cup | Red | 35 | 1
Cup | Blue | 20 | 2
Tea | Black | 80 | 1
Tea | Green | 50 | 2
Tea | Mint | 50 | 2
```

Green and Mint share place 2, so three teas appear. That is what "the best two" means with `RANK`. With `ROW_NUMBER`, exactly two teas would appear, and one of the equal ones would be left out. With `DENSE_RANK`, you get all products with the two highest values. The choice is a business question. In an interview, ask it aloud.

### Other ways to the same result

- A correlated subquery: keep a row if fewer than two rows in its category have more units. It works without window functions, but it is slow for large groups.
- `LATERAL` in PostgreSQL and MySQL, or `CROSS APPLY` in SQL Server, runs a small query with `LIMIT 2` for each category. With a few groups, many rows in each and an index on `(category, units DESC)`, this is the fastest way, since it reads only two entries per group.
- PostgreSQL has `SELECT DISTINCT ON (category) ...` for the case of exactly one row per group.

### The latest row per key

Many tables keep history: a status log, prices, addresses. The current state is the last row for each key. Partition by the key, sort by time from new to old, and keep number 1. Add the id as a tie breaker, because two rows can have the same time.

Compare this with `GROUP BY customer` and `MAX(changed_at)`: you get the time, but not the other columns of that row.

### Removing duplicates

First decide what makes two rows duplicates, and which one stays. In the next example the email decides, capitals do not matter, and the oldest row stays.

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, phone TEXT);
INSERT INTO users VALUES
  (1, 'asha@example.com', NULL), (2, 'ben@example.com', '222'),
  (3, 'Asha@example.com', '111'), (4, 'asha@example.com', '111');

WITH numbered AS (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY lower(email) ORDER BY id) AS copy_no
  FROM users
)
DELETE FROM users
WHERE id IN (SELECT id FROM numbered WHERE copy_no > 1);

SELECT * FROM users ORDER BY id;
```

Output:
```text
id | email | phone
1 | asha@example.com | NULL
2 | ben@example.com | 222
```

Something is lost here: the phone number was only in the copies. In real work, merge the values first. For example, set the phone of the row that stays to the first known phone of the group. Then point the foreign keys of other tables, such as orders, at the row that stays. Only then delete.

Steps for a live table:

1. Count the duplicates, and look at some groups by eye.
2. Save the rows that you will delete in a separate table.
3. Merge values and move the references, in one transaction with the delete.
4. Add a `UNIQUE` constraint or a unique index on `lower(email)` at once, or the duplicates return.

### Rows without any key

If two rows are completely equal and there is no id, nothing in SQL can tell them apart. SQLite has the hidden `rowid`, and PostgreSQL has `ctid`, the place of the row. In other products, copy the distinct rows into a new table and swap the tables.

### Exercise

`prices(item, changed_at, price)` has pen (2026-01-01, 10), pen (2026-02-01, 12), cup (2026-01-15, 40). Return the current price of each item.

### Solution

```sql
CREATE TABLE prices (item TEXT, changed_at TEXT, price INTEGER);
INSERT INTO prices VALUES
  ('pen', '2026-01-01', 10), ('pen', '2026-02-01', 12), ('cup', '2026-01-15', 40);

SELECT item, price, changed_at
FROM (
  SELECT item, price, changed_at,
         ROW_NUMBER() OVER (PARTITION BY item ORDER BY changed_at DESC) AS rn
  FROM prices
) AS p
WHERE rn = 1
ORDER BY item;
```

Output:
```text
item | price | changed_at
cup | 40 | 2026-01-15
pen | 12 | 2026-02-01
```

The inner query numbers each item's prices from new to old, so number 1 is the current one.

### Key points

- Number rows per group with a window function and filter outside: this solves top N, latest row and duplicates.
- RANK keeps ties, and ROW_NUMBER returns an exact count.
- Before you delete duplicates, merge their values and move the references.
- Add a unique constraint right after cleaning.

### Questions

Question: How do you get the latest order of each customer with all its columns?
Answer: Number the orders with ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY created_at DESC, id DESC) in a CTE, and keep the rows with number 1. GROUP BY with MAX gives only the date. In PostgreSQL, DISTINCT ON is a short form.

Question: How do you delete duplicate rows but keep one of each?
Answer: Number the rows within each duplicate group, ordered so that the one to keep comes first, and delete those with a number above 1, by their id. Before that, move references from the deleted rows to the kept one. Afterwards add a unique constraint so that the problem cannot return.

Question: Top 3 per group over a table with 50 groups and 100 million rows is slow with ROW_NUMBER. What is an alternative?
Answer: The window function reads and sorts all rows. With an index on the group and the sort column, a lateral join runs a query with LIMIT 3 for each of the 50 groups and reads only about 150 index entries.

## Gaps, islands and missing days
"How many days in a row did each user log in?" "When was the machine down, and for how long?" The data has single points, and you want runs of them. In SQL these runs are called **islands**, and the holes between them are **gaps**.

### Islands of consecutive days

The trick is one of the nicest in SQL. Number the rows by date. In a run without holes, the date and the number both grow by one per row, so their **difference stays the same**. That difference is a name for the island.

```sql
CREATE TABLE logins (user_id INTEGER, day TEXT);
INSERT INTO logins VALUES
  (1, '2026-01-01'), (1, '2026-01-02'), (1, '2026-01-03'),
  (1, '2026-01-07'), (1, '2026-01-08'), (2, '2026-01-02');

WITH marked AS (
  SELECT user_id, day,
         date(day, '-' || ROW_NUMBER() OVER (
           PARTITION BY user_id ORDER BY day) || ' days') AS island
  FROM (SELECT DISTINCT user_id, day FROM logins) AS d
)
SELECT user_id, MIN(day) AS first_day, MAX(day) AS last_day, COUNT(*) AS days
FROM marked
GROUP BY user_id, island
ORDER BY user_id, first_day;
```

Output:
```text
user_id | first_day | last_day | days
1 | 2026-01-01 | 2026-01-03 | 3
1 | 2026-01-07 | 2026-01-08 | 2
2 | 2026-01-02 | 2026-01-02 | 1
```

For user 1, the dates minus 1, 2 and 3 days all give 2025-12-31. January 7 minus 4 and January 8 minus 5 both give January 3. So each run has its own value. The value itself has no meaning. Remove duplicate days first, or a day with two logins breaks the pattern. The longest streak per user is one more `MAX` around this query.

### The general method: mark each start

The trick needs regular steps. A more general method works for any rule: use `LAG` to see whether a row starts a new island, put a 1 there, and add up the marks. The running total is the number of the island.

A common use is building **sessions** from clicks. A new session starts after 30 minutes without a click.

```sql
CREATE TABLE clicks (user_id INTEGER, minute INTEGER);
INSERT INTO clicks VALUES (1, 0), (1, 10), (1, 25), (1, 90), (1, 95), (2, 5);

WITH flagged AS (
  SELECT user_id, minute,
         CASE WHEN minute - LAG(minute) OVER w <= 30 THEN 0 ELSE 1 END AS is_start
  FROM clicks
  WINDOW w AS (PARTITION BY user_id ORDER BY minute)
),
numbered AS (
  SELECT user_id, minute,
         SUM(is_start) OVER (PARTITION BY user_id ORDER BY minute) AS session_no
  FROM flagged
)
SELECT user_id, session_no, COUNT(*) AS clicks,
       MAX(minute) - MIN(minute) AS length
FROM numbered
GROUP BY user_id, session_no
ORDER BY user_id, session_no;
```

Output:
```text
user_id | session_no | clicks | length
1 | 1 | 3 | 25
1 | 2 | 2 | 5
2 | 1 | 1 | 0
```

For the first click of a user, `LAG` is NULL, the comparison is unknown, and `ELSE 1` marks a start. That is exactly right.

The same method merges a status log into periods: a new island starts when the status differs from the one before.

### Finding gaps

A gap is easy with `LEAD`: compare each value with the next one.

```sql
CREATE TABLE invoices (number INTEGER PRIMARY KEY);
INSERT INTO invoices VALUES (101), (102), (105), (106), (110);

SELECT number + 1 AS gap_from, next_number - 1 AS gap_to
FROM (
  SELECT number, LEAD(number) OVER (ORDER BY number) AS next_number
  FROM invoices
) AS n
WHERE next_number - number > 1;
```

Output:
```text
gap_from | gap_to
103 | 104
107 | 109
```

### Filling missing days

A chart of sales per day must show a zero for a day without sales. The database cannot return a day that is in no table. So build the list of days and left join the data to it.

```sql
CREATE TABLE sales (day TEXT, amount INTEGER);
INSERT INTO sales VALUES ('2026-01-01', 50), ('2026-01-01', 20), ('2026-01-04', 10);

WITH RECURSIVE days (day) AS (
  SELECT '2026-01-01'
  UNION ALL
  SELECT date(day, '+1 day') FROM days WHERE day < '2026-01-04'
)
SELECT d.day, COALESCE(SUM(s.amount), 0) AS total
FROM days d
LEFT JOIN sales s ON s.day = d.day
GROUP BY d.day
ORDER BY d.day;
```

Output:
```text
day | total
2026-01-01 | 70
2026-01-02 | 0
2026-01-03 | 0
2026-01-04 | 10
```

Many teams keep a permanent **calendar table** with one row per day for many years. It also has columns such as the weekday, the fiscal quarter and whether the day is a holiday. It replaces a lot of date arithmetic with a join.

### Exercise

`status(hour, state)` has (1, 'up'), (2, 'up'), (3, 'down'), (4, 'down'), (5, 'up'). Return the periods with state, first hour and last hour.

### Solution

```sql
CREATE TABLE status (hour INTEGER PRIMARY KEY, state TEXT);
INSERT INTO status VALUES (1, 'up'), (2, 'up'), (3, 'down'), (4, 'down'), (5, 'up');

WITH flagged AS (
  SELECT hour, state,
         CASE WHEN state = LAG(state) OVER (ORDER BY hour)
              THEN 0 ELSE 1 END AS is_start
  FROM status
),
numbered AS (
  SELECT hour, state, SUM(is_start) OVER (ORDER BY hour) AS period
  FROM flagged
)
SELECT state, MIN(hour) AS from_hour, MAX(hour) AS to_hour
FROM numbered
GROUP BY period, state
ORDER BY from_hour;
```

Output:
```text
state | from_hour | to_hour
up | 1 | 2
down | 3 | 4
up | 5 | 5
```

Grouping by `state` alone would join hours 1, 2 and 5 into one wrong period. The running number keeps the two "up" periods apart.

### Key points

- For consecutive days, date minus row number is constant inside a run.
- In general: mark each start with LAG, add up the marks, and group by the running total.
- LEAD finds gaps between neighbors.
- To show days without data, left join to a list of days or a calendar table.

### Questions

Question: How do you find the longest streak of consecutive login days per user?
Answer: Take the distinct days per user, number them by date and subtract the number from the date. Rows of one streak share the result. Group by user and that value to count the days, and then take the maximum per user in an outer query.

Question: How would you turn a list of page clicks into sessions with a 30 minute limit?
Answer: Use LAG to get the time of the previous click of the same user. Mark a row with 1 when there is none or the difference is above 30 minutes. A running sum of the marks is the session number, and you group by user and session number.

Question: A daily chart skips days without sales. Why, and how do you fix it?
Answer: The query groups the sales table, and a day without rows forms no group. Create the list of days with a recursive CTE, a series function or a calendar table, left join the sales and replace NULL with 0.

## Funnels, cohorts and retention
A product team asks two questions again and again. Where do people drop out on the way to a purchase? And do people come back? The first is a **funnel** and the second is **retention**. Both start from an event table with a user, an event name and a time.

### A simple funnel

Turn many events into one row per user, with the time of the first event of each step. Then count.

```sql
CREATE TABLE events (user_id INTEGER, name TEXT, at INTEGER);
INSERT INTO events VALUES
  (1, 'view', 1), (1, 'cart', 2), (1, 'buy', 5),
  (2, 'view', 1), (2, 'cart', 4),
  (3, 'view', 3), (4, 'buy', 2), (4, 'view', 6);

WITH steps AS (
  SELECT user_id,
         MIN(CASE WHEN name = 'view' THEN at END) AS viewed,
         MIN(CASE WHEN name = 'cart' THEN at END) AS carted,
         MIN(CASE WHEN name = 'buy'  THEN at END) AS bought
  FROM events
  GROUP BY user_id
)
SELECT COUNT(viewed) AS viewed,
       COUNT(CASE WHEN carted > viewed THEN 1 END) AS carted,
       COUNT(CASE WHEN carted > viewed AND bought > carted THEN 1 END) AS bought
FROM steps;
```

Output:
```text
viewed | carted | bought
4 | 2 | 1
```

User 4 bought before the first view, so the purchase does not belong to this path. A funnel that only counts the names of events would report two buyers and hide the problem.

Agree on these rules before you write a funnel, because each one changes the numbers.

- Must the steps happen in order?
- How much time may pass between them, for example seven days?
- Do you count users, sessions or attempts?

Using the first event of each kind is a simplification. If a user added to the cart, viewed later and added again, the first cart is before the first view, and the user is not counted. For exact results, find for each step the first event **after** the time of the step before, with one CTE per step.

### Cohorts

A **cohort** is a group of users who started in the same period. Retention asks what share of a cohort is active after one month, two months and so on. An average over all users hides change: if new users leave faster than old ones, the cohort table shows it.

```sql
CREATE TABLE activity (user_id INTEGER, month TEXT);
INSERT INTO activity VALUES
  (1, '2026-01'), (1, '2026-02'), (1, '2026-03'),
  (2, '2026-01'), (3, '2026-01'), (3, '2026-03'),
  (4, '2026-02'), (4, '2026-03'), (5, '2026-02');

WITH first_month AS (
  SELECT user_id, MIN(month) AS cohort
  FROM activity
  GROUP BY user_id
),
ages AS (
  SELECT DISTINCT a.user_id, f.cohort,
         (substr(a.month, 1, 4) - substr(f.cohort, 1, 4)) * 12
         + substr(a.month, 6, 2) - substr(f.cohort, 6, 2) AS age
  FROM activity a
  JOIN first_month f ON f.user_id = a.user_id
)
SELECT cohort,
       COUNT(CASE WHEN age = 0 THEN 1 END) AS m0,
       COUNT(CASE WHEN age = 1 THEN 1 END) AS m1,
       COUNT(CASE WHEN age = 2 THEN 1 END) AS m2
FROM ages
GROUP BY cohort
ORDER BY cohort;
```

Output:
```text
cohort | m0 | m1 | m2
2026-01 | 3 | 1 | 2
2026-02 | 2 | 1 | 0
```

Read it in three steps. The first CTE gives each user a start month. The second gives each active month an age: the number of months since the start. The last query counts users per cohort and age. Divide by `m0` to get percentages.

The zero in the row for February under `m2` is not bad news. That would be April, and April has not happened yet. Show such cells as empty, or people will read them as a total loss.

### Definitions matter more than SQL

What is an "active" user? Somebody who opened the app, or somebody who did something useful? Is "month 1" the next calendar month or the days 30 to 59 after the start? Calendar months are simple but unfair: a user who joined on January 31 has one day in January. Day-based retention compares equal time spans.

### Active users

`COUNT(DISTINCT user_id)` per day gives the **daily active users**, and per month the monthly active users. You cannot add up daily numbers to get the monthly number, because the same person counts on several days. This is called a **non-additive** measure. Each period must be counted from the events.

### Exercise

`orders(customer, day)` has Asha 2026-01-02 and 2026-01-20, Ben 2026-01-05 and 2026-03-01, Chitra 2026-01-09. How many customers placed a second order within 30 days of their first one, and out of how many?

### Solution

```sql
CREATE TABLE orders (customer TEXT, day TEXT);
INSERT INTO orders VALUES
  ('Asha', '2026-01-02'), ('Asha', '2026-01-20'), ('Ben', '2026-01-05'),
  ('Ben', '2026-03-01'), ('Chitra', '2026-01-09');

WITH firsts AS (
  SELECT customer, MIN(day) AS first_day
  FROM orders
  GROUP BY customer
)
SELECT COUNT(*) AS customers,
       COUNT(CASE WHEN EXISTS (
         SELECT 1 FROM orders o
         WHERE o.customer = f.customer
           AND o.day > f.first_day
           AND o.day <= date(f.first_day, '+30 days')
       ) THEN 1 END) AS came_back
FROM firsts f;
```

Output:
```text
customers | came_back
3 | 1
```

Customers whose first order is less than 30 days old had no full chance to return yet. In a real report, leave them out of both numbers.

### Key points

- A funnel needs one row per user with the time of each step, and rules for order and time limits.
- A cohort groups users by their start, and retention counts how many are active at each age.
- A cell for the future is empty, not zero.
- Distinct users per day do not add up to distinct users per month.

### Questions

Question: How do you compute monthly retention by signup cohort?
Answer: Find each user's first month. Join the activity to it and compute the age in months of each activity. Count distinct users per cohort and age, and divide by the size of the cohort. Leave cells empty when that age has not been reached yet.

Question: Can you get monthly active users by adding up the daily active users?
Answer: No. A user who is active on ten days would count ten times. Distinct counts are not additive, so you must count the distinct users over the whole month from the events.

Question: Your funnel shows more purchases than carts. What could explain it?
Answer: The query counts events without checking the order or the user, or there is another way to buy that skips the cart, such as a quick buy button. Missing tracking events are also common. Check single users and define the funnel by users who did the steps in order.

## Pivots, unpivots and medians
Reports want months as columns. Imports bring months as columns when you want rows. And managers ask for the typical value, which is not the average. These three small jobs come up all the time.

### Pivot: rows to columns

A **pivot** turns the values of one column into column names. The way that works everywhere is one conditional aggregate per new column, as you saw with `CASE`.

```sql
CREATE TABLE sales (shop TEXT, month TEXT, amount INTEGER);
INSERT INTO sales VALUES
  ('North', 'Jan', 10), ('North', 'Jan', 15), ('North', 'Feb', 20),
  ('South', 'Feb', 40);

SELECT shop,
       SUM(CASE WHEN month = 'Jan' THEN amount ELSE 0 END) AS jan,
       SUM(CASE WHEN month = 'Feb' THEN amount ELSE 0 END) AS feb,
       SUM(amount) AS total
FROM sales
GROUP BY shop
ORDER BY shop;
```

Output:
```text
shop | jan | feb | total
North | 25 | 20 | 45
South | 0 | 40 | 40
```

SQL Server and Oracle have a `PIVOT` clause, and PostgreSQL has a function called `crosstab` in an extension. All share one limit: SQL needs to know the result columns before the query runs. For a list of columns that is not known in advance, a program must read the values first and build the query, or a spreadsheet or report tool should do the pivot. Often it is best to return rows and let the tool that shows them arrange the columns.

### Unpivot: columns to rows

A table with the columns `jan`, `feb` and `mar` is hard to query. "The best month" needs a comparison of three columns, and every new month needs a new column. Turn it into rows with `UNION ALL`.

```sql
CREATE TABLE wide (shop TEXT, jan INTEGER, feb INTEGER);
INSERT INTO wide VALUES ('North', 25, 20), ('South', NULL, 40);

SELECT shop, 'jan' AS month, jan AS amount FROM wide WHERE jan IS NOT NULL
UNION ALL
SELECT shop, 'feb', feb FROM wide WHERE feb IS NOT NULL
ORDER BY shop, month DESC;
```

Output:
```text
shop | month | amount
North | jan | 25
North | feb | 20
South | feb | 40
```

This reads the table once per column. PostgreSQL can do it in one pass with `CROSS JOIN LATERAL (VALUES ('jan', jan), ('feb', feb)) AS v(month, amount)`, and SQL Server with `CROSS APPLY (VALUES ...)` or `UNPIVOT`.

### The median

The **average** is pulled by extremes. For the delivery times 1, 2, 2, 3 and 42 days, the average is 10, and no customer had that experience. The **median**, the middle value, is 2.

PostgreSQL and Oracle have a function: `percentile_cont(0.5) WITHIN GROUP (ORDER BY days)`. SQL Server has it as a window function. MySQL and SQLite do not, so you number the rows and take the middle.

```sql
CREATE TABLE deliveries (city TEXT, days INTEGER);
INSERT INTO deliveries VALUES
  ('Pune', 1), ('Pune', 2), ('Pune', 2), ('Pune', 3), ('Pune', 42),
  ('Goa', 4), ('Goa', 7);

WITH numbered AS (
  SELECT city, days,
         ROW_NUMBER() OVER (PARTITION BY city ORDER BY days) AS rn,
         COUNT(*) OVER (PARTITION BY city) AS n
  FROM deliveries
)
SELECT city, AVG(days) AS median
FROM numbered
WHERE rn IN ((n + 1) / 2, (n + 2) / 2)
GROUP BY city
ORDER BY city;
```

Output:
```text
city | median
Goa | 5.5
Pune | 2.0
```

The two positions come from whole number division. For 5 rows, `6 / 2` and `7 / 2` are both 3, so one row is taken. For 2 rows they are 1 and 2, and the average of the two middle values is the median. In MySQL, `/` gives decimals, so write `FLOOR`.

### Percentiles and percent of total

Teams that watch response times use the 95th percentile: the value that 95 percent of the requests do not exceed. The simple form is to number the rows and take the one at position `0.95 * n`, rounded up. Percentiles, like distinct counts, cannot be averaged. The average of the daily 95th percentiles is not the monthly one.

For the share of a group in the total, use `SUM(x) OVER ()` as the divisor, as you saw with window functions.

### Histograms

To see how values are spread, cut them into ranges of equal width: `amount / 10 * 10` puts 37 into the range that starts at 30, thanks to whole number division. Group by that expression and count.

### Exercise

`answers(question, choice)` has q1: yes, yes, no and q2: no, no, no. Show one row per question with the number of yes, the number of no and the percent of yes.

### Solution

```sql
CREATE TABLE answers (question TEXT, choice TEXT);
INSERT INTO answers VALUES
  ('q1', 'yes'), ('q1', 'yes'), ('q1', 'no'), ('q2', 'no'), ('q2', 'no'),
  ('q2', 'no');

SELECT question,
       SUM(CASE WHEN choice = 'yes' THEN 1 ELSE 0 END) AS yes,
       SUM(CASE WHEN choice = 'no' THEN 1 ELSE 0 END) AS no,
       ROUND(AVG(CASE WHEN choice = 'yes' THEN 100.0 ELSE 0 END), 1) AS yes_percent
FROM answers
GROUP BY question
ORDER BY question;
```

Output:
```text
question | yes | no | yes_percent
q1 | 2 | 1 | 66.7
q2 | 0 | 3 | 0.0
```

The average of a column that holds 100 or 0 is a percentage. This short trick avoids a separate division.

### Key points

- Pivot with one conditional aggregate per column. The columns must be known in advance.
- Unpivot with UNION ALL, or with a lateral VALUES list.
- The median is the middle value and is not pulled by extremes.
- Percentiles cannot be averaged over days.

### Questions

Question: How do you turn rows with a month column into one column per month?
Answer: Group by the row key and use one conditional aggregate per month, such as SUM(CASE WHEN month = 'Jan' THEN amount ELSE 0 END). The list of months must be fixed when you write the query. For a changing list, build the SQL in a program or pivot in the report tool.

Question: How do you calculate a median without a built-in function?
Answer: Number the rows by value with ROW_NUMBER and get the count with COUNT(*) OVER (). Keep the row in the middle, or the two middle rows when the count is even, and take their average.

Question: Why is a table with the columns jan, feb and mar a poor design?
Answer: The month is data, but it is stored in column names. Questions over months need long expressions, each new month changes the schema, and a second year does not fit. One row per month is easy to filter, group and join. Wide tables belong in the final report.
