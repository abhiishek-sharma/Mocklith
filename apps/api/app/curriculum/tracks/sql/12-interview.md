---
title: Interview queries and preparation
level: advanced
---

## Query bank 1: people, pay and departments
The next three lessons are a bank of interview queries. The questions use small tables, so you can check a result by hand. This first one uses the classic pair of tables: staff and departments. Interviewers like it because it needs joins, NULL, self joins, grouping and ranking.

### How to use the bank

Read the task, close the solution, and write your query. Run it on the given data. Then compare the result, not the text: there are often three good ways. For each task, also ask yourself what happens with ties, with NULL and with an empty table. Those are the follow-up questions you will hear.

### The data

| id | name | dept_id | manager_id | pay | hired |
|---|---|---|---|---|---|
| 1 | Asha | 1 | NULL | 120 | 2023-03-01 |
| 2 | Ben | 1 | 1 | 90 | 2024-01-15 |
| 3 | Chitra | 1 | 1 | 90 | 2024-06-01 |
| 4 | Dev | 2 | 1 | 110 | 2023-02-10 |
| 5 | Elif | 2 | 4 | 110 | 2025-02-01 |
| 6 | Femi | 2 | 4 | 70 | 2025-05-20 |
| 7 | Goran | NULL | 1 | 60 | 2025-08-01 |

The departments are 1 Web, 2 Data and 3 Legal. The data has traps on purpose: Goran has no department, Legal has no people, Asha has no manager, and two pairs have equal pay.

### What each task trains

| Task | Main tool |
|---|---|
| Above the average of the department | derived table or window |
| Department without people | outer join or NOT EXISTS |
| Second highest pay | DISTINCT with OFFSET, or DENSE_RANK |
| Managers with several reports | self join with HAVING |
| Hires per year and so far | window over groups |

### Follow-up questions to expect

After a right answer, the interviewer changes one detail. Prepare for these.

- **"What if two people share the top pay?"** `RANK` and `DENSE_RANK` return both. `ROW_NUMBER` and `LIMIT 1` return one of them, and you cannot say which without a tie breaker.
- **"What if the department is unknown?"** An inner join drops the person. A left join from the staff table keeps the person, with NULL as the department name.
- **"What if the average should ignore the person itself?"** Then subtract the own pay: `(SUM(pay) OVER w - pay) / (COUNT(*) OVER w - 1)`. A department with one person divides by zero, so protect it with `NULLIF`.
- **"Can you do it without a window function?"** Yes, with a grouped derived table that you join back, or with a correlated subquery. It is good to know one older way, since some systems have old versions.
- **"Does it still work with a million people?"** The window needs a sort by department, and an index on `(dept_id, pay)` can deliver that order.

Answer the changed question by changing your query step by step. Do not start from an empty page.

### Exercise

1. List people who earn more than the average of their department, with that average.
2. List each department with its number of people and total pay, including Legal.
3. Find departments without people.

### Solution

```sql
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, dept_id INT, pay INT);
INSERT INTO departments VALUES (1, 'Web'), (2, 'Data'), (3, 'Legal');
INSERT INTO staff VALUES
  (1, 'Asha', 1, 120), (2, 'Ben', 1, 90), (3, 'Chitra', 1, 90), (4, 'Dev', 2, 110),
  (5, 'Elif', 2, 110), (6, 'Femi', 2, 70), (7, 'Goran', NULL, 60);

SELECT name, pay, ROUND(mean_pay, 1) AS mean_pay
FROM (
  SELECT name, pay, dept_id, AVG(pay) OVER (PARTITION BY dept_id) AS mean_pay
  FROM staff
) AS s
WHERE pay > mean_pay
ORDER BY name;

SELECT d.name, COUNT(s.id) AS people, COALESCE(SUM(s.pay), 0) AS total_pay
FROM departments d
LEFT JOIN staff s ON s.dept_id = d.id
GROUP BY d.id, d.name
ORDER BY d.name;

SELECT d.name AS empty_department
FROM departments d
WHERE NOT EXISTS (SELECT 1 FROM staff s WHERE s.dept_id = d.id);
```

Output:
```text
name | pay | mean_pay
Asha | 120 | 100.0
Dev | 110 | 96.7
Elif | 110 | 96.7
name | people | total_pay
Data | 3 | 290
Legal | 0 | 0
Web | 3 | 300
empty_department
Legal
```

In the first query, Goran is in a partition of his own, since a window puts NULL values together, and he is not above his own average. In the second, `COUNT(s.id)` gives 0 for Legal, where `COUNT(*)` would give 1. In the third, `NOT IN` would return nothing, because Goran's `dept_id` is NULL.

### Exercise

1. Find the second highest distinct pay in the company. If it does not exist, return NULL.
2. List the best paid people of each department, with ties.
3. List the two highest distinct pay levels of each department with the people on them.

### Solution

```sql
CREATE TABLE staff (name TEXT, dept TEXT, pay INTEGER);
INSERT INTO staff VALUES
  ('Asha', 'Web', 120), ('Ben', 'Web', 90), ('Chitra', 'Web', 90),
  ('Dev', 'Data', 110), ('Elif', 'Data', 110), ('Femi', 'Data', 70);

SELECT MAX(pay) AS second_pay
FROM staff
WHERE pay < (SELECT MAX(pay) FROM staff);

WITH ranked AS (
  SELECT name, dept, pay,
         DENSE_RANK() OVER (PARTITION BY dept ORDER BY pay DESC) AS level
  FROM staff
)
SELECT dept, name, pay FROM ranked WHERE level = 1 ORDER BY dept, name;

WITH ranked AS (
  SELECT name, dept, pay,
         DENSE_RANK() OVER (PARTITION BY dept ORDER BY pay DESC) AS level
  FROM staff
)
SELECT dept, level, group_concat(name, ', ' ORDER BY name) AS people
FROM ranked
WHERE level <= 2
GROUP BY dept, level
ORDER BY dept, level;
```

Output:
```text
second_pay
110
dept | name | pay
Data | Dev | 110
Data | Elif | 110
Web | Asha | 120
dept | level | people
Data | 1 | Dev, Elif
Data | 2 | Femi
Web | 1 | Asha
Web | 2 | Ben, Chitra
```

The first form returns NULL by itself when everybody earns the same, because `MAX` over no rows is NULL. With `LIMIT 1 OFFSET 1` you would get no row at all, and you would need to wrap the query as a scalar subquery.

### Exercise

1. List managers with at least two direct reports, and the number of reports.
2. List people who were hired before their manager.
3. For each year, show the number of people hired and the number of people hired so far.

### Solution

```sql
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, manager_id INT, hired TEXT);
INSERT INTO staff VALUES
  (1, 'Asha', NULL, '2023-03-01'), (2, 'Ben', 1, '2024-01-15'),
  (3, 'Chitra', 1, '2024-06-01'), (4, 'Dev', 1, '2023-02-10'),
  (5, 'Elif', 4, '2025-02-01'), (6, 'Femi', 4, '2025-05-20'),
  (7, 'Goran', 1, '2025-08-01');

SELECT m.name AS manager, COUNT(*) AS reports
FROM staff e
JOIN staff m ON m.id = e.manager_id
GROUP BY m.id, m.name
HAVING COUNT(*) >= 2
ORDER BY reports DESC;

SELECT e.name AS employee, m.name AS manager
FROM staff e
JOIN staff m ON m.id = e.manager_id
WHERE e.hired < m.hired;

SELECT substr(hired, 1, 4) AS year,
       COUNT(*) AS hired,
       SUM(COUNT(*)) OVER (ORDER BY substr(hired, 1, 4)) AS so_far
FROM staff
GROUP BY substr(hired, 1, 4)
ORDER BY year;
```

Output:
```text
manager | reports
Asha | 4
Dev | 2
employee | manager
Dev | Asha
year | hired | so_far
2023 | 2 | 2
2024 | 2 | 4
2025 | 3 | 7
```

Dev was hired in February 2023, a few weeks before Asha. The last query uses a window function over a grouped result: the inner `COUNT` belongs to the year, and `SUM ... OVER` adds up the years.

### Exercise

1. Which department has the highest total pay? Show all of them if there is a tie.
2. Show each person with the difference to the next higher pay in the same department.
3. List pairs of people in the same department with equal pay.

### Solution

```sql
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, dept TEXT, pay INTEGER);
INSERT INTO staff VALUES
  (1, 'Asha', 'Web', 120), (2, 'Ben', 'Web', 90), (3, 'Chitra', 'Web', 90),
  (4, 'Dev', 'Data', 110), (5, 'Elif', 'Data', 110), (6, 'Femi', 'Data', 80);

WITH totals AS (
  SELECT dept, SUM(pay) AS total FROM staff GROUP BY dept
)
SELECT dept, total FROM totals
WHERE total = (SELECT MAX(total) FROM totals)
ORDER BY dept;

SELECT dept, name, pay,
       (SELECT MIN(x.pay) FROM staff x
        WHERE x.dept = s.dept AND x.pay > s.pay) - pay AS to_next
FROM staff s
ORDER BY dept, pay DESC, name;

SELECT a.name AS one, b.name AS two, a.pay
FROM staff a
JOIN staff b ON b.dept = a.dept AND b.pay = a.pay AND a.id < b.id
ORDER BY a.name;
```

Output:
```text
dept | total
Data | 300
Web | 300
dept | name | pay | to_next
Data | Dev | 110 | NULL
Data | Elif | 110 | NULL
Data | Femi | 80 | 30
Web | Asha | 120 | NULL
Web | Ben | 90 | 30
Web | Chitra | 90 | 30
one | two | pay
Ben | Chitra | 90
Dev | Elif | 110
```

`ORDER BY total DESC LIMIT 1` would show one department and hide the tie. In the second query, `LAG(pay)` would give Elif a difference of 0 to Dev, because it looks at the row before and not at the next higher value. The subquery says exactly what the task asks.

### Key points

- For each task, say what happens with ties, with NULL and with empty groups.
- The largest value below the maximum gives the second highest and returns NULL when there is none.
- Use COUNT of a column from the right table after a left join.
- A window function can run over the results of GROUP BY.

### Questions

Question: How would you find the third highest salary if there may be fewer than three different salaries?
Answer: Use DENSE_RANK over the salaries in descending order and keep rank 3. If there are fewer levels, the result is empty. If the caller needs NULL in that case, take MAX(salary) over the filtered rows, because an aggregate always returns one row.

Question: Why does the count of people per department differ from the number of rows in the staff table?
Answer: People without a department do not appear when you start from the departments. If they must be shown, start from the staff table, or use a full join, and label the missing department as "none".

Question: Which index would help a query that compares each employee with their manager?
Answer: The join looks up the manager by id, and the primary key index already serves that. An index on manager_id helps the other direction, such as finding all reports of one manager, or checking a delete.

## Query bank 2: customers, orders and products
The second set comes from a shop. The typical tasks are "bought both", "bought everything", "came back", and "bought together". They look like word puzzles. Each has a known shape, and once you see the shape, the query is short.

### Recognize the shape

| Words in the question | Shape |
|---|---|
| "both A and B" | filter to the list, group, count distinct equals 2 |
| "all products" | group, count distinct equals the number of products |
| "A but not B" | EXISTS and NOT EXISTS, or conditional counts in HAVING |
| "first", "latest", "second" | ROW_NUMBER per customer |
| "bought together" | self join on the order, with `a.product < b.product` |
| "share", "percent of" | window total as divisor |

### Say the grain before you write

Before each query, finish the sentence "one row of my result is ...". For "customers who bought both", it is a customer. For "products bought together", it is a pair of products. If you know the grain, you know the `GROUP BY`. If you join, say what one joined row is, and you will notice a fan-out before it happens.

### Work from the inside out

In an interview, write the first CTE, say what it returns, and check it on two or three rows in your head. Then write the next step. An interviewer who can follow you will help you when you are stuck. One who sees a silent block of forty lines cannot.

### Definitions hide in ordinary words

Business questions sound exact and are not. Before you write, ask about the words that can change the number.

| Word | It may mean |
|---|---|
| active customer | ordered in the last 30 days, or logged in, or has not cancelled |
| revenue | with or without tax, shipping, discounts and refunds |
| order | every order, or only paid ones, or only delivered ones |
| month | a calendar month in the shop's time zone, or the last 30 days |
| new customer | first order ever, or first order this year |
| average | per order, per customer or per day |

One question of this kind shows more experience than a clever window function. State your choice in a comment in the query, so that the reader can disagree with it: `-- revenue: paid orders, without tax`.

### Exercise

Data: customers Asha, Ben, Chitra. Products pen, cup, mat. Purchases: Asha bought pen, cup, mat and pen again. Ben bought pen and cup. Chitra bought mat.

1. Who bought both a pen and a cup?
2. Who bought every product?
3. Who bought a pen but never a mat?

### Solution

```sql
CREATE TABLE products (name TEXT PRIMARY KEY);
CREATE TABLE purchases (customer TEXT, product TEXT);
INSERT INTO products VALUES ('pen'), ('cup'), ('mat');
INSERT INTO purchases VALUES
  ('Asha', 'pen'), ('Asha', 'cup'), ('Asha', 'mat'), ('Asha', 'pen'),
  ('Ben', 'pen'), ('Ben', 'cup'), ('Chitra', 'mat');

SELECT customer AS bought_both
FROM purchases
WHERE product IN ('pen', 'cup')
GROUP BY customer
HAVING COUNT(DISTINCT product) = 2
ORDER BY customer;

SELECT customer AS bought_all
FROM purchases
GROUP BY customer
HAVING COUNT(DISTINCT product) = (SELECT COUNT(*) FROM products);

SELECT customer AS pen_no_mat
FROM purchases
GROUP BY customer
HAVING SUM(CASE WHEN product = 'pen' THEN 1 ELSE 0 END) > 0
   AND SUM(CASE WHEN product = 'mat' THEN 1 ELSE 0 END) = 0;
```

Output:
```text
bought_both
Asha
Ben
bought_all
Asha
pen_no_mat
Ben
```

Without `DISTINCT`, Asha's second pen would count, and somebody with two pens and no cup would pass the first test. `WHERE product = 'pen' AND product <> 'mat'` is a common wrong answer to the third task: it only filters pens and says nothing about the other purchases.

### Exercise

`orders(id, customer, day, total)`: (1, Asha, 2026-01-03, 50), (2, Ben, 2026-01-10, 20), (3, Asha, 2026-01-23, 70), (4, Asha, 2026-02-02, 10), (5, Chitra, 2026-02-05, 90), (6, Ben, 2026-03-01, 30).

1. For each customer with at least two orders, show the days between the first and the second.
2. Per month, show the revenue from new customers and from returning ones.
3. Show each customer's share of the total revenue in percent.

### Solution

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, day TEXT, total INTEGER
);
INSERT INTO orders VALUES
  (1, 'Asha', '2026-01-03', 50), (2, 'Ben', '2026-01-10', 20),
  (3, 'Asha', '2026-01-23', 70), (4, 'Asha', '2026-02-02', 10),
  (5, 'Chitra', '2026-02-05', 90), (6, 'Ben', '2026-03-01', 30);

WITH numbered AS (
  SELECT customer, day,
         ROW_NUMBER() OVER (PARTITION BY customer ORDER BY day, id) AS n,
         LAG(day) OVER (PARTITION BY customer ORDER BY day, id) AS previous
  FROM orders
)
SELECT customer, CAST(julianday(day) - julianday(previous) AS INTEGER) AS days
FROM numbered
WHERE n = 2
ORDER BY customer;

WITH tagged AS (
  SELECT substr(day, 1, 7) AS month, total,
         ROW_NUMBER() OVER (PARTITION BY customer ORDER BY day, id) AS n
  FROM orders
)
SELECT month,
       SUM(CASE WHEN n = 1 THEN total ELSE 0 END) AS from_new,
       SUM(CASE WHEN n > 1 THEN total ELSE 0 END) AS from_returning
FROM tagged
GROUP BY month
ORDER BY month;

SELECT customer,
       ROUND(100.0 * SUM(total) / SUM(SUM(total)) OVER (), 1) AS percent
FROM orders
GROUP BY customer
ORDER BY percent DESC;
```

Output:
```text
customer | days
Asha | 20
Ben | 50
month | from_new | from_returning
2026-01 | 70 | 70
2026-02 | 90 | 10
2026-03 | 0 | 30
customer | percent
Asha | 48.1
Chitra | 33.3
Ben | 18.5
```

"New" is defined here as the first order of a customer. Another definition calls all orders in the first month new. Ask which one is meant.

### Exercise

`lines(order_id, product, category, amount)`: order 1 has pen (office, 10), cup (kitchen, 40), mat (home, 30). Order 2 has pen (office, 10), cup (kitchen, 40). Order 3 has pan (kitchen, 90), pen (office, 20).

1. Which pairs of products were bought together in at least two orders?
2. Which product brought the most money in each category?
3. What is the average value of an order?

### Solution

```sql
CREATE TABLE lines (order_id INT, product TEXT, category TEXT, amount INT);
INSERT INTO lines VALUES
  (1, 'pen', 'office', 10), (1, 'cup', 'kitchen', 40), (1, 'mat', 'home', 30),
  (2, 'pen', 'office', 10), (2, 'cup', 'kitchen', 40),
  (3, 'pan', 'kitchen', 90), (3, 'pen', 'office', 20);

SELECT a.product AS one, b.product AS two, COUNT(DISTINCT a.order_id) AS orders
FROM lines a
JOIN lines b ON b.order_id = a.order_id AND a.product < b.product
GROUP BY a.product, b.product
HAVING COUNT(DISTINCT a.order_id) >= 2;

WITH totals AS (
  SELECT category, product, SUM(amount) AS total,
         RANK() OVER (PARTITION BY category ORDER BY SUM(amount) DESC) AS place
  FROM lines
  GROUP BY category, product
)
SELECT category, product, total FROM totals WHERE place = 1 ORDER BY category;

SELECT ROUND(AVG(order_total), 1) AS mean_order,
       ROUND((SELECT AVG(amount) FROM lines), 1) AS mean_line
FROM (SELECT SUM(amount) AS order_total FROM lines GROUP BY order_id) AS o;
```

Output:
```text
one | two | orders
cup | pen | 2
category | product | total
home | mat | 30
kitchen | pan | 90
office | pen | 40
mean_order | mean_line
80.0 | 34.3
```

The last query shows why the grain matters. The average of the lines is a different number from the average of the orders, and mixing them up is the usual mistake in this task.

### Exercise

`products(name)`: pen, cup, mat, rug. `orders(customer, month, product, amount)`: Asha 1 pen 10, Asha 2 cup 40, Ben 1 cup 40, Ben 2 pen 20, Chitra 2 mat 30.

1. Which products were never sold?
2. Which customers spent more in month 2 than in month 1? Somebody without orders in month 1 spent 0.
3. Who was the best customer of each month?

### Solution

```sql
CREATE TABLE products (name TEXT PRIMARY KEY);
CREATE TABLE orders (customer TEXT, month INTEGER, product TEXT, amount INTEGER);
INSERT INTO products VALUES ('pen'), ('cup'), ('mat'), ('rug');
INSERT INTO orders VALUES
  ('Asha', 1, 'pen', 10), ('Asha', 2, 'cup', 40), ('Ben', 1, 'cup', 40),
  ('Ben', 2, 'pen', 20), ('Chitra', 2, 'mat', 30);

SELECT p.name AS never_sold
FROM products p
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.product = p.name);

SELECT customer,
       SUM(CASE WHEN month = 1 THEN amount ELSE 0 END) AS first_month,
       SUM(CASE WHEN month = 2 THEN amount ELSE 0 END) AS second_month
FROM orders
GROUP BY customer
HAVING SUM(CASE WHEN month = 2 THEN amount ELSE 0 END)
     > SUM(CASE WHEN month = 1 THEN amount ELSE 0 END)
ORDER BY customer;

SELECT month, customer, spent
FROM (
  SELECT month, customer, SUM(amount) AS spent,
         RANK() OVER (PARTITION BY month ORDER BY SUM(amount) DESC) AS place
  FROM orders
  GROUP BY month, customer
) AS r
WHERE place = 1
ORDER BY month;
```

Output:
```text
never_sold
rug
customer | first_month | second_month
Asha | 10 | 40
Chitra | 0 | 30
month | customer | spent
1 | Ben | 40
2 | Asha | 40
```

For the second task, a self join of month 1 with month 2 would lose Chitra, who has no row for month 1. Conditional totals handle a missing month without extra care.

### Key points

- "Both" and "all" are counts of distinct values in HAVING.
- "A but not B" needs a look at all rows of the customer, not at one row.
- Say what one row of the result stands for before you write the query.
- Clear up definitions such as "new customer" before you write.

### Questions

Question: Why is `WHERE product = 'A' AND product = 'B'` wrong for customers who bought both?
Answer: WHERE tests one row at a time, and one row has one product, so the condition is never true. You need to look at all rows of a customer: filter to both products, group by customer and demand two distinct products, or use two EXISTS tests.

Question: How do you find products that are often bought together?
Answer: Join the order lines to themselves on the order id with the condition that the first product name is smaller than the second. Then group by the pair and count the distinct orders. The smaller-than condition removes the pairs of a product with itself and the reversed pairs. On large data, limit it to popular products first.

Question: Is the average order value the average of the order line amounts?
Answer: No. First sum the lines of each order, and then take the average of those sums. The average of the lines answers how much one line costs, and orders with many lines would count more.

## Query bank 3: logs, sequences and harder tasks
The third set is for the last part of an interview. These tasks need the patterns from the analytics chapter, and a new idea or two. Do not learn them by heart. Learn the idea behind each one.

### Three ideas to add to your tools

**Turn an interval into two events.** To count how many sessions are open at the same time, write each session as a `+1` at its start and a `-1` at its end. Sort by time, and the running total is the number of open sessions. The highest value is the peak. The same idea answers "how many rooms do we need?".

**Count known values to carry the last one forward.** A sensor sends a value only when it changes, and the rows between are NULL. `COUNT(value) OVER (ORDER BY time)` stays the same until a new value arrives, so it numbers the groups. Inside each group, the first value is the one to repeat.

**Use CASE to change several rows at once.** Swapping two values with two updates fails, because after the first update both are equal. One `UPDATE` with `CASE` sees the old values of all rows.

### When you do not see the solution

Say what you would do by hand with ten rows. "I would sort them, walk down, and note where it changes." That sentence is already the plan: sort is `ORDER BY` in a window, looking at the row before is `LAG`, and the notes are a flag that you add up. Interviewers give credit for this step, even if the syntax is not perfect.

### Which pattern fits?

| The question says | Think of |
|---|---|
| "in a row", "streak", "consecutive" | date minus row number |
| "at the same time", "peak", "overlap" | +1 and -1 events, running total |
| "since the last", "within 30 minutes" | LAG, a flag, a running total |
| "missing", "gap", "not present" | LEAD, or a complete list with a left join |
| "last known value" | running COUNT of the known values |
| "friends of friends", "all levels below" | a self join for a fixed depth, a recursive CTE for any depth |
| "until the budget is used up" | running total, and a filter outside |

The last one deserves a word. "Accept applicants by score until 100 seats are full" is a running sum of seats, ordered by score, and an outer filter `total <= 100`. Ask what should happen with a large group that does not fit any more: does the list stop there, or may a smaller group behind it move up? The running total stops. The second rule needs a loop, in a recursive CTE or in a program.

### Exercise

`sessions(id, start_at, end_at)`: (1, 0, 10), (2, 5, 15), (3, 8, 9), (4, 15, 20), (5, 9, 12). A session that ends at 15 and one that starts at 15 do not overlap. What is the largest number of sessions open at the same time, and when was it reached first?

### Solution

```sql
CREATE TABLE sessions (id INTEGER PRIMARY KEY, start_at INTEGER, end_at INTEGER);
INSERT INTO sessions VALUES
  (1, 0, 10), (2, 5, 15), (3, 8, 9), (4, 15, 20), (5, 9, 12);

WITH changes AS (
  SELECT start_at AS at, 1 AS step FROM sessions
  UNION ALL
  SELECT end_at, -1 FROM sessions
),
per_time AS (
  SELECT at, SUM(step) AS step FROM changes GROUP BY at
),
running AS (
  SELECT at, SUM(step) OVER (ORDER BY at) AS open_count FROM per_time
)
SELECT open_count, MIN(at) AS first_at
FROM running
WHERE open_count = (SELECT MAX(open_count) FROM running)
GROUP BY open_count;
```

Output:
```text
open_count | first_at
3 | 8
```

Adding up the steps per time first makes sure that an end and a start at the same moment cancel out. Without this step, the order of the two rows would decide whether you count one too many.

### Exercise

1. `visitors(day, people)`: days 1 to 7 with 10, 120, 150, 130, 40, 200, 180. Find all runs of at least three days in a row with 100 people or more.
2. `readings(minute, value)`: (1, 20), (2, NULL), (3, NULL), (4, 25), (5, NULL). Fill the missing values with the last known one.

### Solution

```sql
CREATE TABLE visitors (day INTEGER PRIMARY KEY, people INTEGER);
INSERT INTO visitors VALUES
  (1, 10), (2, 120), (3, 150), (4, 130), (5, 40), (6, 200), (7, 180);
CREATE TABLE readings (minute INTEGER PRIMARY KEY, value INTEGER);
INSERT INTO readings VALUES (1, 20), (2, NULL), (3, NULL), (4, 25), (5, NULL);

WITH busy AS (
  SELECT day, day - ROW_NUMBER() OVER (ORDER BY day) AS run
  FROM visitors
  WHERE people >= 100
)
SELECT MIN(day) AS from_day, MAX(day) AS to_day, COUNT(*) AS days
FROM busy
GROUP BY run
HAVING COUNT(*) >= 3;

WITH grouped AS (
  SELECT minute, value, COUNT(value) OVER (ORDER BY minute) AS grp
  FROM readings
)
SELECT minute, MAX(value) OVER (PARTITION BY grp) AS filled
FROM grouped
ORDER BY minute;
```

Output:
```text
from_day | to_day | days
2 | 4 | 3
minute | filled
1 | 20
2 | 20
3 | 20
4 | 25
5 | 25
```

Each group holds exactly one known value, at its start, so `MAX` returns that value. Some products have `LAG(value) IGNORE NULLS` for this job.

### Exercise

`friends(a, b)` holds each friendship once, with the smaller name first: Asha-Ben, Asha-Chitra, Ben-Dev, Chitra-Dev, Dev-Elif. For Asha, suggest people who are not yet friends, ordered by the number of mutual friends.

### Solution

```sql
CREATE TABLE friends (a TEXT, b TEXT, PRIMARY KEY (a, b));
INSERT INTO friends VALUES
  ('Asha', 'Ben'), ('Asha', 'Chitra'), ('Ben', 'Dev'), ('Chitra', 'Dev'),
  ('Dev', 'Elif');

WITH links AS (
  SELECT a AS person, b AS friend FROM friends
  UNION ALL
  SELECT b, a FROM friends
)
SELECT f2.friend AS suggestion, COUNT(*) AS mutual
FROM links f1
JOIN links f2 ON f2.person = f1.friend
WHERE f1.person = 'Asha'
  AND f2.friend <> 'Asha'
  AND NOT EXISTS (
    SELECT 1 FROM links x WHERE x.person = 'Asha' AND x.friend = f2.friend)
GROUP BY f2.friend
ORDER BY mutual DESC, suggestion;
```

Output:
```text
suggestion | mutual
Dev | 2
```

First the friendships are written in both directions, so that a person is always in the same column. Then two steps along the links lead to friends of friends. Elif is three steps away from Asha and does not appear.

### Exercise

1. `seats(seat, student)`: 1 Asha, 2 Ben, 3 Chitra, 4 Dev, 5 Elif. Swap each pair of neighbors: 1 with 2, 3 with 4. The last student stays when the number is odd.
2. `rides(day, status)`: day 1 done, done, cancelled; day 2 done, cancelled. Show the cancel rate per day in percent.

### Solution

```sql
CREATE TABLE seats (seat INTEGER PRIMARY KEY, student TEXT);
INSERT INTO seats VALUES
  (1, 'Asha'), (2, 'Ben'), (3, 'Chitra'), (4, 'Dev'), (5, 'Elif');
CREATE TABLE rides (day INTEGER, status TEXT);
INSERT INTO rides VALUES
  (1, 'done'), (1, 'done'), (1, 'cancelled'), (2, 'done'), (2, 'cancelled');

SELECT CASE
         WHEN seat % 2 = 0 THEN seat - 1
         WHEN seat < (SELECT MAX(seat) FROM seats) THEN seat + 1
         ELSE seat
       END AS seat,
       student
FROM seats
ORDER BY 1;

SELECT day,
       ROUND(100.0 * SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END)
             / COUNT(*), 1) AS cancel_percent
FROM rides
GROUP BY day
ORDER BY day;
```

Output:
```text
seat | student
1 | Ben
2 | Asha
3 | Dev
4 | Chitra
5 | Elif
day | cancel_percent
1 | 33.3
2 | 50.0
```

The students keep their names and get new seat numbers. `LAG` and `LEAD` on the student are another good solution.

### Key points

- Write intervals as +1 and -1 events, and the running total shows how many are open.
- A running COUNT of known values numbers the groups for filling gaps.
- Store or build symmetric relations in both directions before you follow them.
- When stuck, describe how you would do it by hand, and translate each step.

### Questions

Question: How do you find the peak number of users online at the same time?
Answer: Turn each session into a +1 at its start and a -1 at its end. Add up the steps for equal times, and take a running sum ordered by time. The maximum of this sum is the peak. A join of each session with all overlapping ones also works, but grows much faster with the data.

Question: How do you fill missing sensor values with the last known value?
Answer: Use COUNT(value) OVER (ORDER BY time), which grows only at known values, to give each gap the number of the value before it. Then take the maximum within each number. In products that support it, a window function with IGNORE NULLS does this directly.

Question: You must swap the values 'a' and 'b' in a column. Why is one UPDATE with CASE better than two updates?
Answer: After the first of two updates, all rows hold the same value, so the second cannot tell them apart. One statement evaluates CASE with the old value of each row, so both changes happen at once.

## Traps, scenarios and how to present an answer
You know the language. This last lesson is about the interview itself: small questions that catch people, longer scenarios, and the way to talk while you write.

### Small results that surprise

| Expression | Result | Reason |
|---|---|---|
| `NULL = NULL` | unknown | nothing is known about either |
| `NULL OR true` | true | one true is enough |
| `1 IN (2, NULL)` | unknown | the missing value might be 1 |
| `COUNT(*)` on an empty table | 0 | a count is always a number |
| `SUM(x)` on an empty table | NULL | there is nothing to add |
| `SELECT COUNT(*) ... GROUP BY x` on an empty table | no rows | there are no groups |
| `UNION` of two tables with equal rows | duplicates removed | also those within one table |
| `COUNT(DISTINCT x)` | ignores NULL | but `SELECT DISTINCT x` shows it |
| `'10' < '9'` | true | text compares letter by letter |

### A method for writing a query live

1. **Repeat the question** in your own words. Name the grain of the result.
2. **Ask about the data.** Can this be NULL? Can there be ties? Is there one row per day or many? Which dialect?
3. **Make a tiny example** with three or four rows and the expected result.
4. **Say the plan** before you write: "I group per customer, rank, and keep the first."
5. **Write in steps** with CTEs and good names.
6. **Test it by hand** on your example, with one edge case.
7. **Talk about speed** at the end: which index helps, and what happens with a hundred million rows.

If you make a mistake, say so and fix it. Interviewers watch how you find errors, because that is the daily work.

### What each level is asked

Junior roles are asked for joins, grouping, HAVING, NULL, and the difference between WHERE and HAVING or DELETE and TRUNCATE. For the middle level, expect window functions, CTEs, indexes, transactions and a small schema design. Senior roles get plans, isolation problems, migrations on live systems, and open questions such as "this report got slow, what do you do?". For analysts, the focus is on metrics, cohorts, and checking whether a number can be right.

### Short questions with short answers

| Asked | A good short answer |
|---|---|
| Primary key or unique key? | one primary key without NULL per table, many unique keys |
| CHAR or VARCHAR? | fixed length with padding, or variable length |
| Can a table have no primary key? | yes, but then you cannot point at one row safely |
| Is a foreign key indexed? | in MySQL yes, in most others you add the index |
| View or table? | a view is a saved query without rows of its own |
| IN or EXISTS? | often the same plan; NOT IN fails with NULL, NOT EXISTS does not |
| Join or subquery? | a join for columns of both tables, a subquery for a yes or no test |
| Does the order of joins matter? | not for the result of inner joins; the planner chooses it |
| Clustered index? | the table itself in key order, so only one per table |
| What does COMMIT promise? | the change survives a crash from then on |
| OLTP or OLAP? | many small changes, or few large reads |

### Check a result before you report it

- Does the number of rows fit what you expected?
- Do the parts add up to a total from a simpler query?
- Take one customer and follow the numbers by hand.
- What would the result be if the data were empty, or had duplicates?

### Exercise

Predict the results of these three queries on `t(x)` with the values 1, 2, 2 and NULL. Then check them.

1. `SELECT COUNT(*), COUNT(x), COUNT(DISTINCT x), SUM(x)`
2. The number of rows where `x <> 2`
3. The number of rows of `t a JOIN t b ON a.x = b.x`

### Solution

```sql
CREATE TABLE t (x INTEGER);
INSERT INTO t VALUES (1), (2), (2), (NULL);

SELECT COUNT(*) AS c, COUNT(x) AS cx, COUNT(DISTINCT x) AS cd, SUM(x) AS s FROM t;
SELECT COUNT(*) AS not_two FROM t WHERE x <> 2;
SELECT COUNT(*) AS joined FROM t a JOIN t b ON a.x = b.x;
```

Output:
```text
c | cx | cd | s
4 | 3 | 2 | 5
not_two
1
joined
5
```

The NULL row fails `x <> 2`. In the join, 1 matches once, and the two rows with 2 match each other in all four ways: 1 plus 4 is 5. NULL matches nothing.

### Exercise

Each query has one mistake. Find it and say what the wrong result looks like.

1. All customers with their orders of 2026: `FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.day >= '2026-01-01'`
2. Percent of paid orders: `SELECT COUNT(paid_at) / COUNT(*) * 100 FROM orders`
3. Customers without orders: `WHERE id NOT IN (SELECT customer_id FROM orders)`
4. The newest order per customer: `SELECT customer_id, MAX(day), total FROM orders GROUP BY customer_id`

### Solution

1. The test on `o.day` in `WHERE` removes customers without orders in 2026. Move it into `ON`.
2. Whole number division gives 0 or 100 in many products. Write `100.0 * COUNT(paid_at) / COUNT(*)`.
3. One order with a NULL customer makes the result empty. Use `NOT EXISTS`.
4. `total` is not grouped. Strict products give an error, and loose ones may show the total of some other order. Use `ROW_NUMBER` and keep the first row.

### Exercise

A dashboard query joins `orders` (50 million rows), `customers` and `regions`, filters on the last 7 days and groups by region. It takes 90 seconds. Describe how you would work on it.

### Solution

1. Get the real plan with actual row counts, and find the expensive step.
2. The filter on 7 days keeps a small part of the orders. If the plan reads the whole table, check whether the condition hides the column, for example `date(created_at) >= ...`, and rewrite it as a range on the bare column.
3. Create an index on `orders (created_at)`. If only the customer and the amount are needed, let the index cover them, so the table is not visited.
4. Group the orders by customer first, then join customers and regions. The join then handles thousands of rows, not millions.
5. Compare estimated and actual rows, and refresh the statistics if they are far apart.
6. If many people open the dashboard, store the daily totals per region in a summary table. Past days do not change, so only today must be calculated.
7. Measure after each step, and keep the change that explains the improvement.

### Key points

- Name the grain, the edge cases and the dialect before you write.
- Build the query in named steps and test it on a tiny example.
- Finish with a sentence on indexes and on large data.
- Check a number against a simpler query before you report it.

### Questions

Question: Two reports show different revenue for the same month. How do you find out which is right?
Answer: Compare the definitions first: which states count, whether refunds and tax are included, and which date and time zone cut the month. Then compare totals per day to find where they part, and look at single orders that appear in only one report. Typical technical causes are a join that repeats rows and an inner join that drops orders without a partner.

Question: Design the tables for a ticket shop that must never sell a seat twice.
Answer: Tables for events, seats, customers, orders and tickets. A ticket points to an event and a seat, and UNIQUE (event_id, seat_id) makes a double sale impossible. Holding a seat for ten minutes is a row in the same place with an expiry time, and a sale updates it only if the hold belongs to the buyer or has expired. The purchase runs in one short transaction, with the payment call outside it.

Question: A nightly job deletes old rows and the site is slow while it runs. What do you change?
Answer: Delete in small batches chosen by an index on the date, and commit after each batch, so that locks are short and the log stays small. Check foreign keys that point at the table for missing indexes. In the long run, partition the table by month and drop old partitions, which takes a moment.

Question: Your query returns more rows than the main table has. What are the possible reasons?
Answer: A join on a column that is not unique in the other table, a condition that misses one part of a combined key, or a missing join condition, which gives every combination. Check the uniqueness of the join keys with GROUP BY and HAVING COUNT(*) > 1, and add the joins one by one while you watch the count.

Question: Would you rather solve a problem in SQL or in application code?
Answer: Filtering, joining and aggregating belong in SQL, because the database is built for it and only the result travels over the network. Complex business rules, calls to other systems and formatting belong in the application, where they are easier to test and change. A sign of the wrong choice is a program that loads many rows just to count them.

Question: How do you review a query that a colleague wrote?
Answer: Read what it should return and name the grain. Check the join keys for uniqueness, outer joins with conditions in WHERE, NOT IN with possible NULL values, date ranges at the ends, and integer division. Then look at the plan with realistic data, and compare the total with a simpler query.

Question: What would you do on your first day with an unknown database of 300 tables?
Answer: Find the few central tables by size and by the number of foreign keys that point at them. Read their constraints and some rows, and ask which reports people trust. Look at the most frequent queries in the statistics, since they show how tables are really joined. Write down definitions as you learn them, and work with a read-only account.

Question: How do you make sure that a data fix in production does not go wrong?
Answer: Write the condition as a SELECT first and compare the count with what is expected. Save the affected rows in a backup table. Run the change in a transaction, check the number of changed rows, and commit only when it fits. Have a second person review it, and keep the script with a note on why it was needed.
