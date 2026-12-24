---
title: Window functions
level: intermediate
---

## Partitions and ranking functions
Who earns the most in each team? `GROUP BY` gives you the highest pay of each team, but not the name, because the group has become one row. You need a function that looks at a group of rows and still keeps every row. That is a **window function**.

### OVER opens the window

```sql
CREATE TABLE staff (name TEXT, team TEXT, pay INTEGER);
INSERT INTO staff VALUES
  ('Asha', 'web', 90), ('Ben', 'web', 70), ('Chitra', 'data', 80),
  ('Dev', 'data', 100);

SELECT name, team, pay,
       SUM(pay) OVER (PARTITION BY team) AS team_total,
       pay - AVG(pay) OVER (PARTITION BY team) AS over_mean
FROM staff
ORDER BY team, name;
```

Output:
```text
name | team | pay | team_total | over_mean
Chitra | data | 80 | 180 | -10.0
Dev | data | 100 | 180 | 10.0
Asha | web | 90 | 160 | 10.0
Ben | web | 70 | 160 | -10.0
```

`SUM(pay)` with `OVER` is no longer a normal aggregate. For each row it looks at a set of rows, the **window**, and adds its result next to the row. `PARTITION BY team` says that the window of a row holds the rows of the same team. With empty parentheses, `OVER ()`, the window is the whole result. All four rows are still there.

| Point | GROUP BY | Window function |
|---|---|---|
| Rows in the result | one per group | all rows stay |
| Other columns | only grouped or aggregated | all available |
| Filter on the value | HAVING | outer query |

### Ranking

`ORDER BY` inside `OVER` puts the rows of the window in order. The ranking functions need it. They differ only when values are equal.

```sql
CREATE TABLE results (name TEXT, points INTEGER);
INSERT INTO results VALUES ('Asha', 90), ('Ben', 90), ('Chitra', 80), ('Dev', 70);

SELECT name, points,
       ROW_NUMBER() OVER (ORDER BY points DESC, name) AS row_num,
       RANK()       OVER (ORDER BY points DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY points DESC) AS dense
FROM results
ORDER BY row_num;
```

Output:
```text
name | points | row_num | rnk | dense
Asha | 90 | 1 | 1 | 1
Ben | 90 | 2 | 1 | 1
Chitra | 80 | 3 | 3 | 2
Dev | 70 | 4 | 4 | 3
```

- `ROW_NUMBER` counts 1, 2, 3 and never repeats. With ties, the order is random unless you add a tie breaker, as `name` here.
- `RANK` gives equal rows the same number and then leaves a gap, as in sports: two winners and then place 3.
- `DENSE_RANK` leaves no gap. Use it for "the second highest value".

`NTILE(4)` cuts the ordered rows into four groups of nearly equal size, for example quartiles. `PERCENT_RANK()` and `CUME_DIST()` give the position as a fraction between 0 and 1.

### Filtering on a window function

Window functions run after `WHERE`, `GROUP BY` and `HAVING`. So `WHERE RANK() OVER (...) = 1` is an error. Compute the rank in a CTE or derived table and filter outside.

```sql
CREATE TABLE staff (name TEXT, team TEXT, pay INTEGER);
INSERT INTO staff VALUES
  ('Asha', 'web', 90), ('Ben', 'web', 70), ('Chitra', 'data', 80),
  ('Dev', 'data', 100);

WITH ranked AS (
  SELECT name, team, pay,
         RANK() OVER (PARTITION BY team ORDER BY pay DESC) AS place
  FROM staff
)
SELECT team, name, pay
FROM ranked
WHERE place = 1
ORDER BY team;
```

Output:
```text
team | name | pay
data | Dev | 100
web | Asha | 90
```

This is the answer to the first question of the lesson, and the most asked window function task of all. `RANK` returns both people when two share the first place. `ROW_NUMBER` would pick one. Ask the interviewer what should happen with ties.

Some warehouses and newer engines have `QUALIFY`, a clause that filters on window functions directly. PostgreSQL, MySQL and SQL Server do not.

### A window over groups

Because window functions run after grouping, you can use them on aggregates. `SUM(amount) / SUM(SUM(amount)) OVER ()` gives the share of each group in the total. The inner `SUM` belongs to the group, and the outer one with `OVER ()` adds up all groups.

```sql
CREATE TABLE sales (city TEXT, amount INTEGER);
INSERT INTO sales VALUES ('Pune', 50), ('Pune', 25), ('Goa', 25);

SELECT city,
       SUM(amount) AS total,
       100.0 * SUM(amount) / SUM(SUM(amount)) OVER () AS percent
FROM sales
GROUP BY city
ORDER BY total DESC;
```

Output:
```text
city | total | percent
Pune | 75 | 75.0
Goa | 25 | 25.0
```

### Exercise

`songs(artist, title, plays)` has Kite: Sun 50, Rain 80, Fog 80 and Lumo: Dune 10, Wave 30. Return the top song per artist. With a tie, take the title that comes first in the alphabet.

### Solution

```sql
CREATE TABLE songs (artist TEXT, title TEXT, plays INTEGER);
INSERT INTO songs VALUES
  ('Kite', 'Sun', 50), ('Kite', 'Rain', 80), ('Kite', 'Fog', 80),
  ('Lumo', 'Dune', 10), ('Lumo', 'Wave', 30);

SELECT artist, title, plays
FROM (
  SELECT artist, title, plays,
         ROW_NUMBER() OVER (PARTITION BY artist ORDER BY plays DESC, title) AS place
  FROM songs
) AS numbered
WHERE place = 1
ORDER BY artist;
```

Output:
```text
artist | title | plays
Kite | Fog | 80
Lumo | Wave | 30
```

`ROW_NUMBER` guarantees one row per artist, and the title in the `ORDER BY` decides the tie.

### Key points

- A window function adds a value to each row and keeps all rows.
- PARTITION BY sets the group, and ORDER BY inside OVER sets the order in it.
- ROW_NUMBER never repeats, RANK leaves gaps after ties, and DENSE_RANK does not.
- Filter on a window function in an outer query.

### Questions

Question: What is the difference between ROW_NUMBER, RANK and DENSE_RANK?
Answer: They differ on ties. For the values 90, 90, 80, ROW_NUMBER gives 1, 2, 3, RANK gives 1, 1, 3 and DENSE_RANK gives 1, 1, 2. ROW_NUMBER fits when you need exactly one row, and DENSE_RANK fits the second highest value.

Question: How is a window function different from GROUP BY?
Answer: GROUP BY turns each group into one row. A window function calculates over a group of rows but returns every row with its own columns plus the calculated value. So it can show a person next to the average of the team.

Question: Why can you not use a window function in WHERE?
Answer: In the logical order, window functions are worked out in the SELECT step, after WHERE, GROUP BY and HAVING. The value does not exist when WHERE runs. Put the query in a CTE or derived table and filter in the outer query.

Question: Find the second highest salary in each department, and say what happens with ties.
Answer: Use DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) in a CTE and keep rank 2. DENSE_RANK counts distinct salaries, so if two people share the top salary, rank 2 is still the next lower one, and all people with that salary are returned.

## Running totals and window frames
A bank statement shows the balance after each payment. A sales chart shows the total so far this year, and a line that smooths the daily jumps. These values depend on the rows **before** the current one.

### A running total

Add an `ORDER BY` to the window of an aggregate, and it adds up from the first row to the current one.

```sql
CREATE TABLE payments (
  id INTEGER PRIMARY KEY, account TEXT, day TEXT, amount INTEGER
);
INSERT INTO payments VALUES
  (1, 'A', '2026-01-01', 100), (2, 'A', '2026-01-03', -30),
  (3, 'B', '2026-01-03', 50), (4, 'A', '2026-01-09', 25);

SELECT account, day, amount,
       SUM(amount) OVER (PARTITION BY account ORDER BY day, id) AS balance
FROM payments
ORDER BY account, day, id;
```

Output:
```text
account | day | amount | balance
A | 2026-01-01 | 100 | 100
A | 2026-01-03 | -30 | 70
A | 2026-01-09 | 25 | 95
B | 2026-01-03 | 50 | 50
```

### The frame

The part of the partition that the function sees is called the **frame**. You can set it yourself.

`ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` means from the first row to this one. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` means this row and the two before it, which gives a moving average.

```sql
CREATE TABLE daily (day TEXT PRIMARY KEY, sales INTEGER);
INSERT INTO daily VALUES
  ('2026-01-01', 10), ('2026-01-02', 40), ('2026-01-03', 10),
  ('2026-01-04', 70), ('2026-01-05', 40);

SELECT day, sales,
       AVG(sales) OVER (
         ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
       ) AS mean_of_3,
       COUNT(*) OVER (
         ORDER BY day ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
       ) AS rows_used
FROM daily;
```

Output:
```text
day | sales | mean_of_3 | rows_used
2026-01-01 | 10 | 10.0 | 1
2026-01-02 | 40 | 25.0 | 2
2026-01-03 | 10 | 20.0 | 3
2026-01-04 | 70 | 40.0 | 3
2026-01-05 | 40 | 40.0 | 3
```

The first two rows have fewer than three values. Decide whether to show them. You can hide them with a `CASE` on `rows_used`. Also note that the frame counts rows, not days. If a day is missing in the table, the average covers a longer time. Fill the missing days with zero first.

### ROWS and RANGE: the trap of ties

If you write `ORDER BY` without a frame, the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. In a `RANGE` frame, all rows with the same order value as the current row are included. Such rows are called **peers**.

```sql
CREATE TABLE tips (id INTEGER PRIMARY KEY, day TEXT, amount INTEGER);
INSERT INTO tips VALUES
  (1, '2026-01-01', 5), (2, '2026-01-02', 10), (3, '2026-01-02', 20);

SELECT id, day, amount,
       SUM(amount) OVER (ORDER BY day) AS by_range,
       SUM(amount) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS by_rows,
       SUM(amount) OVER (ORDER BY day, id) AS with_id
FROM tips
ORDER BY id;
```

Output:
```text
id | day | amount | by_range | by_rows | with_id
1 | 2026-01-01 | 5 | 5 | 5 | 5
2 | 2026-01-02 | 10 | 35 | 15 | 15
3 | 2026-01-02 | 20 | 35 | 35 | 35
```

Rows 2 and 3 have the same day. In `by_range` both show 35, since each includes the other. `ROWS UNBOUNDED PRECEDING` is a short form for "from the start to the current row" and counts them one by one, but the order between equal days is not fixed. The best way is the last one: add a unique column to the order. Then there are no peers, and the result is clear.

### LAST_VALUE and the default frame

`FIRST_VALUE(x)` gives the value of the first row in the frame, and `LAST_VALUE(x)` that of the last. With the default frame, the last row is the current row (or its last peer), so `LAST_VALUE` seems to do nothing. Give the full frame, `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`, or sort the other way and use `FIRST_VALUE`.

### Naming a window

When several columns use the same window, name it once: `SELECT SUM(x) OVER w, AVG(x) OVER w FROM t WINDOW w AS (PARTITION BY a ORDER BY b)`. PostgreSQL, MySQL, SQLite and SQL Server 2022 support it.

### What it costs

The database sorts the rows by the partition and order columns. With an index on exactly these columns, it can skip the sort. Two windows with different orders need two sorts. The old way of writing a running total, a correlated subquery that adds up all earlier rows, reads the earlier rows again for each row. With 100,000 rows, that is billions of steps, while the window function goes through the data once.

### Exercise

`signups(month, users)` has 2026-01 5, 2026-02 15 and 2026-03 30. Show each month with the running total and the percent of the final total reached so far.

### Solution

```sql
CREATE TABLE signups (month TEXT PRIMARY KEY, users INTEGER);
INSERT INTO signups VALUES ('2026-01', 5), ('2026-02', 15), ('2026-03', 30);

SELECT month,
       SUM(users) OVER (ORDER BY month) AS so_far,
       100.0 * SUM(users) OVER (ORDER BY month) / SUM(users) OVER () AS percent
FROM signups
ORDER BY month;
```

Output:
```text
month | so_far | percent
2026-01 | 5 | 10.0
2026-02 | 20 | 40.0
2026-03 | 50 | 100.0
```

The window with an order grows row by row, and the empty window always covers all rows.

### Key points

- An aggregate with ORDER BY in OVER gives a running value.
- The frame decides which rows count: `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` is a moving window.
- The default frame is RANGE, which includes all rows with an equal order value.
- Add a unique column to the window order to make running totals exact.

### Questions

Question: How do you compute a running total per account?
Answer: SUM(amount) OVER (PARTITION BY account ORDER BY day, id). The partition starts again for each account, the order adds the rows from the oldest to the current one, and the id makes the order unique so that two payments on one day are added one after the other.

Question: What is the difference between ROWS and RANGE in a window frame?
Answer: ROWS counts physical rows. RANGE works with values, so all rows with the same order value as the current row are in the frame. The default with ORDER BY is RANGE up to the current row, which gives equal running totals for tied rows.

Question: Why does LAST_VALUE often return the value of the current row?
Answer: The default frame ends at the current row, so that row is the last one. Extend the frame to UNBOUNDED FOLLOWING, or use FIRST_VALUE with the opposite order.

Question: A seven day moving average is wrong around holidays. What is the cause?
Answer: The frame counts seven rows, not seven days. On holidays the table has no row, so the frame reaches further back. Build a complete list of days, left join the sales, use zero for missing days, and then apply the window.

## Comparing rows with LAG and LEAD
"How much did sales grow since last month?" "How long after the first order did the second one come?" Both questions compare a row with a neighbor. With a self join this is clumsy. `LAG` and `LEAD` make it one expression.

### Looking back and ahead

`LAG(x)` returns `x` from the row before, and `LEAD(x)` from the row after, in the order of the window.

```sql
CREATE TABLE revenue (month TEXT PRIMARY KEY, amount INTEGER);
INSERT INTO revenue VALUES
  ('2026-01', 100), ('2026-02', 150), ('2026-03', 120), ('2026-04', 120);

SELECT month, amount,
       LAG(amount) OVER (ORDER BY month) AS previous,
       amount - LAG(amount) OVER (ORDER BY month) AS change,
       ROUND(100.0 * (amount - LAG(amount) OVER (ORDER BY month))
             / LAG(amount) OVER (ORDER BY month), 1) AS percent
FROM revenue
ORDER BY month;
```

Output:
```text
month | amount | previous | change | percent
2026-01 | 100 | NULL | NULL | NULL
2026-02 | 150 | 100 | 50 | 50.0
2026-03 | 120 | 150 | -30 | -20.0
2026-04 | 120 | 120 | 0 | 0.0
```

The first month has nothing before it, so `LAG` returns NULL, and so does everything calculated from it. That is right: there is no growth to report. `LAG(amount, 1, 0)` would give 0 in place of NULL. The second argument is the distance, so `LAG(amount, 12)` compares with the same month of last year, if no month is missing.

When the previous amount can be 0, protect the division with `NULLIF`.

### Time between events

Partition by the person, and each row is compared only with rows of the same person.

```sql
CREATE TABLE visits (customer TEXT, day TEXT);
INSERT INTO visits VALUES
  ('Asha', '2026-01-01'), ('Asha', '2026-01-04'), ('Asha', '2026-02-10'),
  ('Ben', '2026-01-15');

SELECT customer, day,
       CAST(julianday(day) - julianday(
         LAG(day) OVER (PARTITION BY customer ORDER BY day)
       ) AS INTEGER) AS days_since_last
FROM visits
ORDER BY customer, day;
```

Output:
```text
customer | day | days_since_last
Asha | 2026-01-01 | NULL
Asha | 2026-01-04 | 3
Asha | 2026-02-10 | 37
Ben | 2026-01-15 | NULL
```

From here, "customers who came back within 7 days" is one filter in an outer query.

### Finding changes

A log often repeats the same status many times. You want only the rows where it changed.

```sql
CREATE TABLE pings (at INTEGER PRIMARY KEY, state TEXT);
INSERT INTO pings VALUES
  (1, 'up'), (2, 'up'), (3, 'down'), (4, 'down'), (5, 'up');

WITH steps AS (
  SELECT at, state, LAG(state) OVER (ORDER BY at) AS previous
  FROM pings
)
SELECT at, previous, state
FROM steps
WHERE previous IS DISTINCT FROM state
ORDER BY at;
```

Output:
```text
at | previous | state
1 | NULL | up
3 | up | down
5 | down | up
```

`IS DISTINCT FROM` keeps the first row, where the previous state is NULL. With `<>` it would be lost.

### From points to periods

If each row marks the start of something, `LEAD` gives its end: the start of the next row. This turns a list of price changes into periods that you can join to with a range condition.

```sql
CREATE TABLE price_changes (item TEXT, valid_from TEXT, price INTEGER);
INSERT INTO price_changes VALUES
  ('pen', '2026-01-01', 10), ('pen', '2026-03-01', 12), ('cup', '2026-02-01', 40);

SELECT item, price, valid_from,
       LEAD(valid_from) OVER (PARTITION BY item ORDER BY valid_from) AS valid_to
FROM price_changes
ORDER BY item, valid_from;
```

Output:
```text
item | price | valid_from | valid_to
cup | 40 | 2026-02-01 | NULL
pen | 10 | 2026-01-01 | 2026-03-01
pen | 12 | 2026-03-01 | NULL
```

A NULL in `valid_to` means that the price is still valid. The periods are half open, so there is no gap and no overlap.

### Common mistakes

- Forgetting `PARTITION BY`, so that the first row of Ben is compared with the last row of Asha.
- Filtering in the same query. If `WHERE` removes rows, `LAG` does not see them. To compare with a row that you do not want to show, compute `LAG` first in a CTE and filter outside.
- Assuming that the row before is the month before. If a month is missing, `LAG` jumps over it.

### Exercise

`readings(meter, day, kwh)` holds total counters: M1 on 2026-01-01 100, 2026-01-02 130, 2026-01-03 125. A counter can never go down. Find readings that are lower than the one before.

### Solution

```sql
CREATE TABLE readings (meter TEXT, day TEXT, kwh INTEGER);
INSERT INTO readings VALUES
  ('M1', '2026-01-01', 100), ('M1', '2026-01-02', 130), ('M1', '2026-01-03', 125);

SELECT meter, day, previous, kwh
FROM (
  SELECT meter, day, kwh,
         LAG(kwh) OVER (PARTITION BY meter ORDER BY day) AS previous
  FROM readings
) AS r
WHERE kwh < previous;
```

Output:
```text
meter | day | previous | kwh
M1 | 2026-01-03 | 130 | 125
```

For the first reading `previous` is NULL, so the test is unknown and the row is left out, which is what you want here.

### Key points

- LAG reads an earlier row and LEAD a later one, in the order of the window.
- The first LAG and the last LEAD of a partition are NULL unless you give a default.
- LEAD turns a list of starts into half open periods.
- WHERE runs first, so filter in an outer query when the neighbor must still be visible.

### Questions

Question: How do you calculate month over month growth in SQL?
Answer: First aggregate to one row per month. Then use LAG(amount) OVER (ORDER BY month) for the previous month and compute (amount - previous) / previous. Protect the division with NULLIF, and make sure that months without sales are present, or the comparison skips them.

Question: You filter the last 30 days in WHERE and use LAG. Why is the first LAG value missing?
Answer: WHERE runs before window functions, so the row before the period is already removed. Compute LAG over the full data, or over a slightly longer period, in a CTE, and filter the 30 days in the outer query.

Question: How do you find customers who ordered again within seven days of an earlier order?
Answer: Use LAG on the order date, partitioned by customer and ordered by date, and compute the difference in days. In an outer query keep the rows where the difference is at most 7, and select the distinct customers.
