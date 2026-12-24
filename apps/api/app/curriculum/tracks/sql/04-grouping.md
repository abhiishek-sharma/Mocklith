---
title: Grouping and summarizing
level: basic
---

## Aggregates and GROUP BY
Nobody wants to read a million rows. People ask for the number of orders, the total per city and the average per month. **Aggregate functions** turn many rows into one value, and `GROUP BY` does this once for each group.

### The aggregate functions

| Function | Result |
|---|---|
| `COUNT(*)` | number of rows |
| `COUNT(col)` | number of rows where `col` is not NULL |
| `COUNT(DISTINCT col)` | number of different values |
| `SUM(col)` | total |
| `AVG(col)` | mean |
| `MIN(col)`, `MAX(col)` | smallest and largest, also for text and dates |

Without `GROUP BY`, all rows form one group, and the result is one row.

```sql
CREATE TABLE ratings (product TEXT, stars INTEGER);
INSERT INTO ratings VALUES
  ('Lamp', 5), ('Lamp', 4), ('Lamp', NULL), ('Pen', 2), ('Pen', 5);

SELECT COUNT(*) AS row_count,
       COUNT(stars) AS rated,
       COUNT(DISTINCT stars) AS different,
       SUM(stars) AS total,
       AVG(stars) AS mean
FROM ratings;

SELECT COUNT(*) AS row_count, SUM(stars) AS total
FROM ratings WHERE product = 'Mat';
```

Output:
```text
row_count | rated | different | total | mean
5 | 4 | 3 | 16 | 4.0
row_count | total
0 | NULL
```

All aggregates except `COUNT(*)` skip NULL. The mean is 16 divided by 4, not by 5. If a missing rating should count as zero, say so with `AVG(COALESCE(stars, 0))`. These are different questions, so decide which one you are asked.

The second result surprises people. Over no rows, `COUNT` is 0 but `SUM` is NULL. Use `COALESCE(SUM(stars), 0)` when a report needs a number.

### One result row per group

`GROUP BY city` puts rows with the same city together, and the aggregates are worked out for each group.

```sql
CREATE TABLE sales (city TEXT, channel TEXT, amount INTEGER);
INSERT INTO sales VALUES
  ('Pune', 'web', 50), ('Pune', 'shop', 70), ('Pune', 'web', 30),
  ('Goa', 'web', 90), ('Delhi', 'shop', 20);

SELECT city, COUNT(*) AS sales, SUM(amount) AS total
FROM sales
GROUP BY city
ORDER BY total DESC;

SELECT city, channel, SUM(amount) AS total
FROM sales
GROUP BY city, channel
ORDER BY city, channel;
```

Output:
```text
city | sales | total
Pune | 3 | 150
Goa | 1 | 90
Delhi | 1 | 20
city | channel | total
Delhi | shop | 20
Goa | web | 90
Pune | shop | 70
Pune | web | 80
```

With two columns, each different pair is a group. Pune now has two rows. A pair that has no rows, such as Goa and shop, does not appear at all. SQL does not invent groups. To show a zero there, you need the grid from the lesson on cross joins.

### The rule about the SELECT list

Each column you select must either be in the `GROUP BY` or be inside an aggregate. The group has only one output row, so a column with several values has no single value to show.

```sql
SELECT city, channel, SUM(amount)
FROM sales
GROUP BY city;
```

PostgreSQL, SQL Server, Oracle and MySQL in its default mode reject this query. SQLite and old MySQL settings accept it and show the channel of some row in the group. That answer is not wrong in an obvious way, which makes it worse than an error. Never rely on it.

There is one sensible relaxation. If you group by the primary key of a table, the other columns of that table are fixed too. PostgreSQL and MySQL let you select them.

### Grouping by an expression

You can group by a computed value, such as the month of a date.

```sql
CREATE TABLE orders (created_at TEXT, total INTEGER);
INSERT INTO orders VALUES
  ('2026-01-05', 100), ('2026-01-20', 50), ('2026-02-02', 80);

SELECT strftime('%Y-%m', created_at) AS month, SUM(total) AS total
FROM orders
GROUP BY strftime('%Y-%m', created_at)
ORDER BY month;
```

Output:
```text
month | total
2026-01 | 150
2026-02 | 80
```

Many products allow `GROUP BY month`, using the alias, and SQL Server and older Oracle versions do not. Take the year along with the month, or January 2025 and January 2026 become one group.

### Exercise

`calls` has `agent` and `seconds`: Asha 60, Asha 180, Ben 30, Ben NULL. For each agent show the number of calls, the number of calls with a known length, and the longest call.

### Solution

```sql
CREATE TABLE calls (agent TEXT, seconds INTEGER);
INSERT INTO calls VALUES ('Asha', 60), ('Asha', 180), ('Ben', 30), ('Ben', NULL);

SELECT agent,
       COUNT(*) AS calls,
       COUNT(seconds) AS known,
       MAX(seconds) AS longest
FROM calls
GROUP BY agent
ORDER BY agent;
```

Output:
```text
agent | calls | known | longest
Asha | 2 | 2 | 180
Ben | 2 | 1 | 30
```

`COUNT(*)` and `COUNT(seconds)` differ for Ben because one length is missing.

### Key points

- Aggregates turn many rows into one value, and GROUP BY gives one row per group.
- All aggregates except COUNT(*) skip NULL, and SUM over no rows is NULL.
- Every selected column must be in GROUP BY or inside an aggregate.
- Groups without rows do not appear in the result.

### Questions

Question: What does SUM return when no rows match, and how do you handle it?
Answer: It returns NULL, while COUNT returns 0. Wrap it as COALESCE(SUM(amount), 0) when the caller expects a number, because arithmetic with NULL would also give NULL.

Question: Why must a selected column appear in GROUP BY or in an aggregate?
Answer: The query returns one row per group. A column that is not grouped can have many values inside the group, so the database would not know which one to show. Strict databases reject such a query, and loose ones pick a value from some row, which hides a mistake.

Question: A table has 100 users and AVG(age) looks too high compared with SUM(age) divided by 100. Why?
Answer: AVG ignores rows where age is NULL, so it divides by the number of known ages, not by 100. Check with COUNT(age). Neither number is wrong in itself. You must decide how to treat the missing ages.

Question: How do you count the number of different customers who ordered in each month?
Answer: Group the orders by year and month and select COUNT(DISTINCT customer_id). A plain COUNT would count orders, so a customer with three orders would count three times.

## HAVING and the logical order of a query
You want the cities whose total sales are at least 100. Writing `WHERE SUM(amount) >= 100` fails, because `WHERE` looks at single rows, and a single row has no total. Filtering groups needs its own clause, `HAVING`.

### WHERE filters rows, HAVING filters groups

```sql
CREATE TABLE sales (city TEXT, amount INTEGER, refunded INTEGER);
INSERT INTO sales VALUES
  ('Pune', 50, 0), ('Pune', 70, 0), ('Pune', 500, 1),
  ('Goa', 90, 0), ('Delhi', 60, 0), ('Delhi', 45, 0);

SELECT city, COUNT(*) AS sales, SUM(amount) AS total
FROM sales
WHERE refunded = 0
GROUP BY city
HAVING SUM(amount) >= 100
ORDER BY total DESC;
```

Output:
```text
city | sales | total
Pune | 2 | 120
Delhi | 2 | 105
```

First the refunded row is removed. Then the remaining rows are grouped. Then groups with a total below 100 are removed, so Goa goes. Each clause has its own moment.

When a test does not need a total, put it in `WHERE`. `HAVING city <> 'Goa'` would work, but the database would have to group the rows of Goa first and then throw the result away. Some planners move such a test by themselves, but the reader still expects it in `WHERE`.

### The logical order

You write `SELECT` first, but the database treats the clauses in another order. Knowing it answers a large part of the interview questions about SQL.

1. `FROM` and `JOIN` build the rows.
2. `WHERE` removes rows.
3. `GROUP BY` forms groups.
4. `HAVING` removes groups.
5. `SELECT` works out the columns, and window functions run here.
6. `DISTINCT` removes duplicate result rows.
7. `ORDER BY` sorts.
8. `LIMIT` and `OFFSET` cut.

This is the **logical** order. It fixes what the result means. The planner may do the work in any other order, as long as the result is the same.

Now several rules make sense.

- `WHERE` cannot use an aggregate, because groups do not exist yet.
- `WHERE` cannot use an alias from `SELECT`, because the list has not been worked out.
- `ORDER BY` can use an alias, because it comes later.
- You cannot filter on a window function in `WHERE` or `HAVING`, because it runs later. You need an outer query.
- `LIMIT` applies to groups in a grouped query, not to the rows that were read.

### A condition on the group that is not a total

`HAVING` can use any aggregate, also one that you do not show. Some questions become easy this way: customers with at least two orders, products that were never rated below 3, students who passed all exams.

```sql
CREATE TABLE exams (student TEXT, subject TEXT, points INTEGER);
INSERT INTO exams VALUES
  ('Asha', 'Math', 80), ('Asha', 'Art', 65), ('Ben', 'Math', 90),
  ('Ben', 'Art', 40), ('Chitra', 'Math', 70);

SELECT student
FROM exams
GROUP BY student
HAVING MIN(points) >= 50
ORDER BY student;

SELECT student
FROM exams
WHERE subject IN ('Math', 'Art') AND points >= 50
GROUP BY student
HAVING COUNT(DISTINCT subject) = 2;
```

Output:
```text
student
Asha
Chitra
student
Asha
```

The first query keeps students whose lowest result is at least 50. If the lowest passes, all pass. Chitra is included although she took one exam only. The second query asks for students who passed **both** subjects. It keeps the passed rows of the two subjects and then demands two different subjects per student. This pattern is called **relational division**: who has all items of a list?

### Finding duplicates

The most common use of `HAVING` in daily work is the search for duplicates.

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT);
INSERT INTO users VALUES
  (1, 'a@example.com'), (2, 'b@example.com'), (3, 'a@example.com');

SELECT email, COUNT(*) AS copies, MIN(id) AS first_id
FROM users
GROUP BY email
HAVING COUNT(*) > 1;
```

Output:
```text
email | copies | first_id
a@example.com | 2 | 1
```

Run such a query before you add a UNIQUE constraint to a table with old data.

### Exercise

From `orders(customer, total, status)` with ('Asha', 40, 'paid'), ('Asha', 70, 'paid'), ('Ben', 300, 'open'), ('Ben', 20, 'paid'), ('Chitra', 60, 'paid'), find the customers with more than 50 in paid orders, with the total.

### Solution

```sql
CREATE TABLE orders (customer TEXT, total INTEGER, status TEXT);
INSERT INTO orders VALUES
  ('Asha', 40, 'paid'), ('Asha', 70, 'paid'), ('Ben', 300, 'open'),
  ('Ben', 20, 'paid'), ('Chitra', 60, 'paid');

SELECT customer, SUM(total) AS paid_total
FROM orders
WHERE status = 'paid'
GROUP BY customer
HAVING SUM(total) > 50
ORDER BY customer;
```

Output:
```text
customer | paid_total
Asha | 110
Chitra | 60
```

The status belongs to a single row, so it goes in `WHERE`. The limit of 50 belongs to the total, so it goes in `HAVING`.

### Key points

- WHERE filters rows before grouping, and HAVING filters groups after it.
- The logical order is FROM, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT.
- HAVING can use an aggregate that is not in the SELECT list.
- "Has all of these" means: filter to the list, group, and compare the distinct count.

### Questions

Question: What is the difference between WHERE and HAVING?
Answer: WHERE tests single rows before they are grouped, so it cannot use totals. HAVING tests whole groups after the aggregates are known. A condition that does not need an aggregate belongs in WHERE, because then fewer rows must be grouped.

Question: List the logical order in which a SELECT query is processed.
Answer: FROM and joins, WHERE, GROUP BY, HAVING, SELECT with window functions, DISTINCT, ORDER BY, and then LIMIT. The database may run the steps in a different way, but the result must be as if it had used this order.

Question: How do you find customers who bought both product A and product B?
Answer: Filter the purchases to the two products, group by customer, and keep the groups with HAVING COUNT(DISTINCT product) = 2. The DISTINCT is needed because a customer may have bought the same product twice.

Question: How do you find duplicate emails in a table?
Answer: Group by email and keep the groups with HAVING COUNT(*) > 1. If capitals should not matter, group by lower(email). Adding MIN(id) shows which row is the oldest one in each group.

## CASE expressions and conditional totals
A report should say "small", "medium" or "large" in place of a number. Another report needs paid and open totals side by side in one row. Both use `CASE`, the "if" of SQL.

### CASE chooses a value

```sql
CREATE TABLE parcels (id INTEGER PRIMARY KEY, grams INTEGER);
INSERT INTO parcels VALUES (1, 200), (2, 1500), (3, 9000), (4, NULL);

SELECT id,
       CASE
         WHEN grams < 1000 THEN 'small'
         WHEN grams < 5000 THEN 'medium'
         WHEN grams >= 5000 THEN 'large'
         ELSE 'not weighed'
       END AS size
FROM parcels;
```

Output:
```text
id | size
1 | small
2 | medium
3 | large
4 | not weighed
```

The tests are tried from top to bottom, and the first true one wins. So the second line does not need to say `grams >= 1000`. For the missing weight every test is unknown, and `ELSE` catches it. Without `ELSE`, the result would be NULL.

A shorter form compares one value: `CASE status WHEN 'P' THEN 'paid' WHEN 'O' THEN 'open' END`. It uses `=`, so it can never match NULL.

`CASE` is an expression. You can use it wherever a value is allowed: in `SELECT`, `WHERE`, `ORDER BY`, `UPDATE` and inside functions. In `ORDER BY` it gives a sort order of your own: `ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END`. All branches should return the same type.

### Conditional aggregates

Put a `CASE` inside an aggregate, and each column counts something different, in one pass over the table.

```sql
CREATE TABLE orders (city TEXT, status TEXT, total INTEGER);
INSERT INTO orders VALUES
  ('Pune', 'paid', 100), ('Pune', 'open', 40), ('Pune', 'paid', 60),
  ('Goa', 'open', 70), ('Goa', 'open', 30);

SELECT city,
       COUNT(*) AS orders,
       SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END) AS paid_total,
       COUNT(CASE WHEN status = 'open' THEN 1 END) AS open_orders,
       ROUND(100.0 * COUNT(CASE WHEN status = 'paid' THEN 1 END) / COUNT(*), 1)
         AS paid_percent
FROM orders
GROUP BY city
ORDER BY city;
```

Output:
```text
city | orders | paid_total | open_orders | paid_percent
Goa | 2 | 0 | 2 | 0.0
Pune | 3 | 160 | 1 | 66.7
```

Look at the difference between the two aggregates. In the `SUM`, an open order adds 0. In the `COUNT`, the `CASE` has no `ELSE`, so other rows give NULL, and `COUNT` skips NULL. A common bug is `COUNT(CASE WHEN status = 'open' THEN 1 ELSE 0 END)`. It counts every row, since 0 is not NULL.

PostgreSQL and SQLite have a clearer way to write the same: `COUNT(*) FILTER (WHERE status = 'open')`.

The percent uses `100.0`, a decimal, so that the division keeps its fraction.

### Totals and subtotals with ROLLUP

A report may need the total per city and channel, then per city, and at the end for everything. You could run three queries. `GROUP BY ROLLUP (city, channel)` returns all three levels in one result, in PostgreSQL, SQL Server and Oracle. MySQL writes `GROUP BY city, channel WITH ROLLUP`. SQLite does not have it.

```sql
SELECT city, channel, SUM(amount) AS total
FROM sales
GROUP BY ROLLUP (city, channel)
ORDER BY city, channel;
```

For three sales, Goa web 90, Pune shop 70 and Pune web 80, PostgreSQL returns:

| city | channel | total |
|---|---|---|
| Goa | web | 90 |
| Goa | NULL | 90 |
| Pune | shop | 70 |
| Pune | web | 80 |
| Pune | NULL | 150 |
| NULL | NULL | 240 |

A NULL here means "all values". If the data can also contain NULL, the function `GROUPING(channel)` tells you which kind it is: it returns 1 for a subtotal row. `CUBE (city, channel)` adds the totals per channel as well. `GROUPING SETS ((city), (channel))` lets you name exactly the groupings you want.

### Exercise

From `tickets(team, hours)` with Red 2, Red 30, Blue 5, Blue 8, Blue 50, show for each team how many tickets were closed within 24 hours, how many took longer, and the share of quick ones in percent with one decimal.

### Solution

```sql
CREATE TABLE tickets (team TEXT, hours INTEGER);
INSERT INTO tickets VALUES
  ('Red', 2), ('Red', 30), ('Blue', 5), ('Blue', 8), ('Blue', 50);

SELECT team,
       COUNT(*) FILTER (WHERE hours <= 24) AS quick,
       COUNT(*) FILTER (WHERE hours > 24) AS slow,
       ROUND(100.0 * COUNT(*) FILTER (WHERE hours <= 24) / COUNT(*), 1)
         AS quick_percent
FROM tickets
GROUP BY team
ORDER BY team;
```

Output:
```text
team | quick | slow | quick_percent
Blue | 2 | 1 | 66.7
Red | 1 | 1 | 50.0
```

In a product without `FILTER`, write `COUNT(CASE WHEN hours <= 24 THEN 1 END)`.

### Key points

- CASE returns the value of the first true WHEN, and NULL when nothing matches and there is no ELSE.
- `SUM(CASE WHEN ... THEN amount ELSE 0 END)` gives a total for part of the rows.
- `COUNT(CASE WHEN ... THEN 1 END)` must not have an ELSE with a value.
- ROLLUP adds subtotals and a grand total to a grouped result.

### Questions

Question: How do you show the number of paid and open orders per city in one row per city?
Answer: Group by city and use one conditional aggregate per column, for example SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) and the same for open. This reads the table once. In PostgreSQL and SQLite, COUNT(*) FILTER (WHERE ...) says the same more clearly.

Question: Why does `COUNT(CASE WHEN active = 1 THEN 1 ELSE 0 END)` return the number of all rows?
Answer: COUNT counts every value that is not NULL, and 0 is a value. Leave out the ELSE, so that other rows give NULL, or use SUM in place of COUNT.

Question: What does CASE return when no condition matches and there is no ELSE?
Answer: NULL. This can be useful inside COUNT, but in a report it can hide a value you did not think of, so an ELSE with a clear label is safer.

Question: What does GROUP BY ROLLUP (a, b) produce?
Answer: One row for each pair of a and b, one subtotal row for each a, and one grand total row. In the subtotal rows the rolled up columns are NULL, and GROUPING(b) tells you that this NULL stands for a total and not for missing data.
