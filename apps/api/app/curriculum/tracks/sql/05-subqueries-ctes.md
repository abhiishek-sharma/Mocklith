---
title: Queries inside queries
level: intermediate
---

## Subqueries and derived tables
Which products cost more than the average? You need the average first, and then the comparison. You could run two queries and copy the number. A **subquery**, a query in parentheses inside another query, does it in one step, and the answer is right even when the data changes.

### Three shapes of a result

What a subquery returns decides where you can use it.

| Shape | Name | Where |
|---|---|---|
| One row, one column | scalar subquery | wherever a value is allowed |
| One column, many rows | list | after `IN`, `ANY` or `ALL` |
| Many columns and rows | derived table | in `FROM` or `JOIN` |

### A scalar subquery

```sql
CREATE TABLE products (name TEXT, kind TEXT, price INTEGER);
INSERT INTO products VALUES
  ('Pen', 'office', 10), ('Stapler', 'office', 70),
  ('Lamp', 'home', 90), ('Rug', 'home', 200), ('Vase', 'home', 30);

SELECT name, price,
       price - (SELECT AVG(price) FROM products) AS over_average
FROM products
WHERE price > (SELECT AVG(price) FROM products)
ORDER BY name;
```

Output:
```text
name | price | over_average
Lamp | 90 | 10.0
Rug | 200 | 120.0
```

The inner query returns 80 for the whole table. It does not depend on the outer row, so the database can run it once. If a scalar subquery returns no row, its value is NULL. If it returns more than one row, most products stop with an error. SQLite silently takes the first row, so check that the inner query can only return one.

### A list with IN

`WHERE city IN (SELECT city FROM offices)` keeps the rows whose city is in the list. The list may contain repeats, and they do no harm. This is one advantage over a join: `IN` never multiplies the rows of the outer table.

`price > ALL (SELECT ...)` means larger than every value of the list, and `price > ANY (...)` means larger than at least one. SQLite does not have them. Most people compare with `MAX` or `MIN` instead. There is a difference: over an empty list, `> ALL` is true and a comparison with `MAX` is unknown.

### A derived table

A subquery in `FROM` acts like a table that exists only for this query. Use it when you need a second step on the result of a first one, for example the average of totals.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, total INTEGER);
INSERT INTO orders VALUES
  (1, 'Asha', 40), (2, 'Asha', 60), (3, 'Ben', 20), (4, 'Chitra', 90);

SELECT COUNT(*) AS customers,
       AVG(t.spent) AS mean_spent,
       MAX(t.spent) AS top_spent
FROM (
  SELECT customer, SUM(total) AS spent
  FROM orders
  GROUP BY customer
) AS t;
```

Output:
```text
customers | mean_spent | top_spent
3 | 70.0 | 100
```

You cannot write `AVG(SUM(total))`, because one query level groups once. The inner query makes one row per customer, and the outer one summarizes these rows. Give the derived table an alias. Several products demand it.

A derived table is also the usual way to filter on something that is worked out in `SELECT`, such as an alias or a window function: compute it inside, filter outside.

### Subquery or join?

If you need columns from the other table in the result, use a join. If you only ask whether something exists or is in a list, `IN` or `EXISTS` says it better and cannot duplicate rows. Modern planners often run both forms in the same way, so choose the one that reads best and check the plan when it is slow.

A subquery in the `SELECT` list that depends on the row, such as `(SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id)`, is easy to read. It may run once for each outer row, though. For many rows, a grouped derived table with a left join is usually faster.

### Exercise

With the table `products` above, find the products that cost more than the average **of their own kind**. Join the products with a derived table that holds the average per kind.

### Solution

```sql
CREATE TABLE products (name TEXT, kind TEXT, price INTEGER);
INSERT INTO products VALUES
  ('Pen', 'office', 10), ('Stapler', 'office', 70),
  ('Lamp', 'home', 90), ('Rug', 'home', 200), ('Vase', 'home', 30);

SELECT p.name, p.kind, p.price
FROM products p
JOIN (
  SELECT kind, AVG(price) AS mean_price
  FROM products
  GROUP BY kind
) k ON k.kind = p.kind
WHERE p.price > k.mean_price
ORDER BY p.name;
```

Output:
```text
name | kind | price
Rug | home | 200
Stapler | office | 70
```

The average for office is 40 and for home about 106.7. The lamp is above the average of the whole table but not above that of its kind.

### Key points

- A scalar subquery returns one value, and more than one row is an error in most products.
- IN with a subquery never duplicates outer rows, while a join can.
- A derived table in FROM lets you aggregate or filter the result of another query.
- You cannot nest aggregates like AVG(SUM(x)) in one level.

### Questions

Question: How do you compute the average order total per customer, averaged over all customers?
Answer: It needs two levels. The inner query groups the orders by customer and works out each customer's value. The outer query takes the average of these rows. Aggregates cannot be nested in one level, so you use a derived table or a CTE.

Question: When would you use IN with a subquery and not a join?
Answer: When you only need to know whether a match exists and take no columns from the other table. IN keeps each outer row at most once, while a join repeats it for every match and may then need a DISTINCT that hides the reason.

Question: What happens when a scalar subquery returns two rows, or none?
Answer: With two rows, most databases stop with an error, and SQLite takes the first row. With none, the value is NULL, so a comparison with it is unknown. Make sure the inner query is limited to one row by a unique key or an aggregate.

## Correlated subqueries, EXISTS and NOT EXISTS
"Customers who have at least one unpaid invoice." You do not need the invoices themselves, only a yes or no for each customer. SQL has a test for that: `EXISTS`.

### A subquery that looks at the outer row

A **correlated subquery** uses a column of the outer query. In thought, it runs again for each outer row.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE invoices (id INTEGER PRIMARY KEY, customer_id INTEGER, paid INTEGER);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chitra');
INSERT INTO invoices VALUES (10, 1, 0), (11, 1, 0), (12, 2, 1);

SELECT c.name
FROM customers c
WHERE EXISTS (
  SELECT 1
  FROM invoices i
  WHERE i.customer_id = c.id AND i.paid = 0
);
```

Output:
```text
name
Asha
```

`EXISTS` is true if the inner query returns at least one row. What it selects does not matter, so people write `SELECT 1`. The database can stop at the first match. Asha has two unpaid invoices and still appears once. This is called a **semi join**: keep the left row if there is a match, and do not repeat it.

### Rows with no match

`NOT EXISTS` keeps the rows for which nothing is found. Compare it with `NOT IN`, which looks shorter and hides a serious trap.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben');
INSERT INTO orders VALUES (10, 1), (11, NULL);

SELECT COUNT(*) AS found_by_not_in
FROM customers
WHERE id NOT IN (SELECT customer_id FROM orders);

SELECT c.name AS found_by_not_exists
FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

Output:
```text
found_by_not_in
0
found_by_not_exists
Ben
```

Ben has no orders, yet `NOT IN` finds nobody. Work it out for Ben: `2 NOT IN (1, NULL)` means `2 <> 1 AND 2 <> NULL`. The second part is unknown, so the whole is unknown, and `WHERE` drops the row. One single NULL in the list empties the result, without any error. `NOT EXISTS` compares row by row and does not have this problem. Make it your habit for "has no".

You now know three ways to find rows without a match: `LEFT JOIN ... IS NULL`, `NOT IN` and `NOT EXISTS`. In PostgreSQL, `NOT EXISTS` and the left join are planned as an efficient anti join, while `NOT IN` with a large list can be very slow.

### Comparing with the group of the row

Correlated subqueries can also return a value for each outer row. "The latest order of each customer" is a typical use.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, customer TEXT, day TEXT, total INTEGER
);
INSERT INTO orders VALUES
  (1, 'Asha', '2026-01-05', 40), (2, 'Asha', '2026-02-01', 25),
  (3, 'Ben', '2026-01-20', 90);

SELECT o.customer, o.day, o.total
FROM orders o
WHERE o.day = (
  SELECT MAX(x.day) FROM orders x WHERE x.customer = o.customer
)
ORDER BY o.customer;
```

Output:
```text
customer | day | total
Asha | 2026-02-01 | 25
Ben | 2026-01-20 | 90
```

If a customer has two orders on the last day, both appear. Window functions, in a later chapter, solve this family of questions with more control and often faster.

### Every, not just some

SQL has no direct word for "for all". You say it with a double negative. "Students who passed every exam they took" becomes "students for whom there is no failed exam": `WHERE NOT EXISTS (SELECT 1 FROM exams e WHERE e.student_id = s.id AND e.points < 50)`. A student with no exams passes this test too, because no failed exam exists. Add an `EXISTS` for at least one exam when that is not wanted.

### Name mistakes inside a subquery

```sql
DELETE FROM customers
WHERE id IN (SELECT customer_id FROM archived);
```

Suppose the table `archived` has no column `customer_id`, but `customers` does. Then the name refers to the outer table. If `archived` has at least one row, the condition is true for every customer with an id, and all of them are deleted. This is correct SQL and not an error. Put an alias before every column in a subquery, as in `SELECT a.customer_id FROM archived a`. Then the mistake becomes an error.

### Exercise

`authors` has (1, 'Rao'), (2, 'Kim'), (3, 'Diaz') and `books` has (author_id, year): (1, 2020), (1, 2026), (2, 2019). List the authors with no book from 2025 or later, including authors with no books.

### Solution

```sql
CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE books (author_id INTEGER, year INTEGER);
INSERT INTO authors VALUES (1, 'Rao'), (2, 'Kim'), (3, 'Diaz');
INSERT INTO books VALUES (1, 2020), (1, 2026), (2, 2019);

SELECT a.name
FROM authors a
WHERE NOT EXISTS (
  SELECT 1 FROM books b
  WHERE b.author_id = a.id AND b.year >= 2025
)
ORDER BY a.name;
```

Output:
```text
name
Diaz
Kim
```

A join with `WHERE b.year < 2025` would be wrong. It would list Rao, who has an old book and also a new one.

### Key points

- EXISTS asks whether at least one matching row exists, and never repeats the outer row.
- One NULL in the list makes NOT IN return no rows. Use NOT EXISTS.
- "For all" is written as "there is none that fails".
- Put aliases before columns in subqueries, or a wrong name can refer to the outer table.

### Questions

Question: A NOT IN query suddenly returns no rows, although you know there are customers without orders. What is the likely cause?
Answer: The subquery returned a NULL. A comparison with NULL is unknown, so NOT IN can never be true. Use NOT EXISTS, or filter the NULL values out of the inner query.

Question: What is a correlated subquery, and why can it be slow?
Answer: It refers to a column of the outer query, so its result depends on the outer row. If the planner cannot turn it into a join, it runs once for each outer row. An index on the inner join column helps, and rewriting it as a join or a window function often helps more.

Question: What is the difference between EXISTS and a JOIN for checking that a customer has orders?
Answer: EXISTS returns each customer at most once and can stop at the first order. A join returns the customer once per order, so you would need DISTINCT. Use the join only when you need columns from the orders.

Question: How do you express "customers whose orders are all paid"?
Answer: As a double negative: customers for whom no unpaid order exists, with NOT EXISTS. Customers without any order also satisfy this, so add an EXISTS on orders when you want only customers who ordered something.

## Common table expressions
A subquery inside a subquery inside a subquery must be read from the inside out. A **common table expression**, or **CTE**, gives a query a name at the top, and you use the name below. The query then reads from top to bottom, like steps.

### The form

`WITH name AS (query)` stands before the main query. You can define several, separated by commas, and each one can use those before it.

```sql
CREATE TABLE orders (customer TEXT, day TEXT, total INTEGER);
INSERT INTO orders VALUES
  ('Asha', '2026-01-05', 40), ('Asha', '2026-01-20', 90),
  ('Ben', '2026-01-07', 20), ('Ben', '2026-02-11', 200),
  ('Chitra', '2026-02-02', 60);

WITH monthly AS (
  SELECT customer, substr(day, 1, 7) AS month, SUM(total) AS spent
  FROM orders
  GROUP BY customer, substr(day, 1, 7)
),
best AS (
  SELECT month, MAX(spent) AS top_spent
  FROM monthly
  GROUP BY month
)
SELECT m.month, m.customer, m.spent
FROM monthly m
JOIN best b ON b.month = m.month AND b.top_spent = m.spent
ORDER BY m.month;
```

Output:
```text
month | customer | spent
2026-01 | Asha | 130
2026-02 | Ben | 200
```

Read it as a story. Step one: what each customer spent per month. Step two: the best amount per month. Last: who reached it. `monthly` is used twice, and you wrote it once. With derived tables you would have to repeat it.

### Why teams like CTEs

- Each step has a name that explains it.
- You can test a step alone: change the last query to `SELECT * FROM monthly`.
- A step can be used several times.

A CTE exists only for one statement. If several statements need the same result, use a view or a temporary table.

### A pipeline of clear steps

A good habit for longer reports is to give each CTE one job: select the raw rows, clean them, aggregate them, compare them, format them. Name each after what one row stands for, such as `paid_orders` or `customer_months`. When a number is wrong, look at each step in turn, and you find the wrong one quickly.

```sql
CREATE TABLE events (user_id INTEGER, kind TEXT);
INSERT INTO events VALUES
  (1, 'visit'), (1, 'signup'), (2, 'visit'), (3, 'visit'), (3, 'signup'),
  (3, 'visit');

WITH users AS (
  SELECT user_id,
         MAX(CASE WHEN kind = 'signup' THEN 1 ELSE 0 END) AS signed_up
  FROM events
  GROUP BY user_id
)
SELECT COUNT(*) AS visitors,
       SUM(signed_up) AS signups,
       ROUND(100.0 * SUM(signed_up) / COUNT(*), 1) AS percent
FROM users;
```

Output:
```text
visitors | signups | percent
3 | 2 | 66.7
```

The CTE turns events into one row per user, with a flag. `MAX` over a 0 or 1 gives 1 if the user signed up at least once.

### CTEs and speed

Is a CTE faster than a subquery? In general, no. It is a way to write. Most planners merge a CTE into the main query, as they do with a derived table. Some store the result of the CTE first and then read it, which is called **materializing**.

This matters in one case. If you filter the CTE from outside, a merged CTE lets the filter reach the table and its index. A materialized one works out everything first. PostgreSQL before version 12 always materialized. Since then it merges a CTE that is used once, has no side effects and is not recursive. You can decide yourself with `AS MATERIALIZED` or `AS NOT MATERIALIZED`.

If a CTE is expensive and used several times, a temporary table with an index can be better, because it has real statistics for the planner.

### CTEs with changes

A CTE can also stand before `INSERT`, `UPDATE` and `DELETE`, to work out which rows to change. In PostgreSQL, a data change with `RETURNING` can even be inside the CTE, for example to move rows to an archive table in one statement.

### Exercise

`sales(rep, amount)` has Asha 100, Asha 50, Ben 40, Chitra 200. With CTEs, list the reps whose total is above the average total per rep.

### Solution

```sql
CREATE TABLE sales (rep TEXT, amount INTEGER);
INSERT INTO sales VALUES ('Asha', 100), ('Asha', 50), ('Ben', 40), ('Chitra', 200);

WITH totals AS (
  SELECT rep, SUM(amount) AS total
  FROM sales
  GROUP BY rep
)
SELECT rep, total
FROM totals
WHERE total > (SELECT AVG(total) FROM totals)
ORDER BY rep;
```

Output:
```text
rep | total
Asha | 150
Chitra | 200
```

The CTE is read twice: once for the rows and once for their average, which is 130.

### Key points

- WITH gives a query a name, so that a long query reads from top to bottom.
- A CTE lives for one statement and can be used several times in it.
- Give each step one job and name it after what a row stands for.
- A CTE is mainly for clarity. Whether it is merged or materialized depends on the product.

### Questions

Question: What is a CTE and when do you use it?
Answer: A common table expression is a named query at the start of a statement, written with WITH. It makes multi-step queries readable, avoids repeating a subquery and is required for recursion. It exists only for that one statement.

Question: What is the difference between a CTE, a view and a temporary table?
Answer: A CTE belongs to one statement. A view is a saved query in the schema that everyone with permission can use, and it stores no rows. A temporary table stores rows for the session, can have indexes and statistics, and fits results that several statements reuse.

Question: Are CTEs slower or faster than subqueries?
Answer: Usually neither, because the planner treats a simple CTE like a subquery. If the database materializes the CTE, a filter from outside cannot reach the base table, which may be slower, but an expensive step used several times is then done only once. Look at the plan to know.

## Recursive CTEs
Some data has unknown depth: a manager has people, who have people of their own. Folders contain folders. A join goes one level down, and you do not know how many joins you need. A **recursive CTE** repeats a step until nothing new is found.

### Two parts

```sql
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, manager_id INTEGER);
INSERT INTO staff VALUES
  (1, 'Asha', NULL), (2, 'Ben', 1), (3, 'Chitra', 1), (4, 'Dev', 3), (5, 'Elif', 4);

WITH RECURSIVE tree (id, name, depth, path) AS (
  SELECT id, name, 0, name
  FROM staff
  WHERE id = 1
  UNION ALL
  SELECT s.id, s.name, t.depth + 1, t.path || ' > ' || s.name
  FROM staff s
  JOIN tree t ON s.manager_id = t.id
)
SELECT depth, name, path FROM tree ORDER BY path;
```

Output:
```text
depth | name | path
0 | Asha | Asha
1 | Ben | Asha > Ben
1 | Chitra | Asha > Chitra
2 | Dev | Asha > Chitra > Dev
3 | Elif | Asha > Chitra > Dev > Elif
```

The part before `UNION ALL` is the **anchor**. It gives the first rows, here Asha. The part after it is the **recursive step**. It refers to `tree` itself, but it sees only the rows that the previous round added.

- Round 0 finds Asha.
- Round 1 finds people whose manager is Asha: Ben and Chitra.
- Round 2 finds people under Ben or Chitra: Dev.
- Round 3 finds Elif, and round 4 finds nobody, so it stops.

The final result is the rows of all rounds together. `depth` counts the level, and `path` collects the names on the way. Sorting by the path prints a tree in natural order.

Going up works the same way. Start with Elif and join `ON s.id = t.manager_id`, and you get all managers above Elif.

SQL Server and Oracle leave out the word `RECURSIVE`. PostgreSQL, MySQL 8 and SQLite use it.

### Generating rows

The step does not need a table. A counter is a handy way to make a list of numbers or days.

```sql
WITH RECURSIVE days (day) AS (
  SELECT '2026-02-26'
  UNION ALL
  SELECT date(day, '+1 day') FROM days WHERE day < '2026-03-02'
)
SELECT day FROM days;
```

Output:
```text
day
2026-02-26
2026-02-27
2026-02-28
2026-03-01
2026-03-02
```

The condition in the step is what stops it. Join your sales to such a list with a left join, and days without sales appear too. PostgreSQL has `generate_series` for this, which is shorter.

### Loops in the data

If the data contains a circle, such as Asha managing Ben and Ben managing Asha, the recursion never ends. In hierarchies a circle is a mistake in the data. In networks, such as roads or friends, circles are normal. There are three protections.

- `UNION` in place of `UNION ALL`, where the product allows it here, drops rows that were already produced. This stops a circle if the rows carry only the id. If they carry a depth or a path, every round makes new rows, and it does not help.
- Keep a path and refuse ids that are already in it.
- Set a limit on the depth: `WHERE t.depth < 20`.

```sql
CREATE TABLE roads (a TEXT, b TEXT);
INSERT INTO roads VALUES ('X', 'Y'), ('Y', 'Z'), ('Z', 'X'), ('Z', 'W');

WITH RECURSIVE reach (place) AS (
  SELECT 'X'
  UNION
  SELECT r.b FROM roads r JOIN reach ON r.a = reach.place
)
SELECT place FROM reach ORDER BY place;
```

Output:
```text
place
W
X
Y
Z
```

The roads X to Y to Z form a circle. When the step finds X again, `UNION` recognizes it and does not add it, so the query ends. SQL Server stops by itself after 100 rounds unless you change `MAXRECURSION`. PostgreSQL 14 and later has a `CYCLE` clause that marks circles for you.

### When to use something else

For a tree that is read very often and rarely changed, you can store the path in a column, or keep a table with every pair of ancestor and descendant. Then reading needs no recursion, but moving a branch means changing many rows. For heavy work on networks, such as shortest paths over millions of links, a graph tool may fit better.

### Exercise

`folders(id, name, parent_id, size)` has (1, 'root', NULL, 5), (2, 'docs', 1, 20), (3, 'pics', 1, 100), (4, 'old', 2, 7). Find the total size of the folder `docs` with everything below it.

### Solution

```sql
CREATE TABLE folders (
  id INTEGER PRIMARY KEY, name TEXT, parent_id INTEGER, size INTEGER
);
INSERT INTO folders VALUES
  (1, 'root', NULL, 5), (2, 'docs', 1, 20), (3, 'pics', 1, 100), (4, 'old', 2, 7);

WITH RECURSIVE below (id, size) AS (
  SELECT id, size FROM folders WHERE name = 'docs'
  UNION ALL
  SELECT f.id, f.size
  FROM folders f
  JOIN below b ON f.parent_id = b.id
)
SELECT SUM(size) AS total_size FROM below;
```

Output:
```text
total_size
27
```

The recursion collects the rows, and the main query adds them up: 20 plus 7.

### Key points

- A recursive CTE has an anchor query, UNION ALL and a step that refers to the CTE.
- Each round sees only the rows of the round before, and it stops when a round adds nothing.
- Protect against circles with UNION, a path or a depth limit.
- It also generates numbers and days without a table.

### Questions

Question: How does a recursive CTE work?
Answer: The anchor query gives the first rows. The recursive part then runs again and again, each time joining to the rows that the last round produced. When a round returns nothing, it stops, and the result is the rows of all rounds.

Question: How do you find all employees under a given manager, at any depth?
Answer: Use a recursive CTE. The anchor selects the manager, and the step joins the employees whose manager_id equals the id of a row found in the last round. Carry a depth column to show the level, and exclude the manager at the end if needed.

Question: What can make a recursive query run forever, and how do you prevent it?
Answer: A circle in the data, or a counter without a stop condition. Use UNION instead of UNION ALL when rows hold only the id, keep a path and skip ids already in it, or limit the depth. Some products have a built-in limit or a CYCLE clause.

## Set operations: UNION, INTERSECT and EXCEPT
A join puts columns side by side. A **set operation** puts the rows of two queries on top of each other, or compares them. Use it to combine lists that come from different places.

### The rules

Both queries must return the same number of columns, with types that fit. The columns are matched by position, not by name, and the names come from the first query. A single `ORDER BY` stands at the end and sorts the whole result.

| Operation | Keeps |
|---|---|
| `UNION ALL` | all rows of both |
| `UNION` | all rows of both, without duplicates |
| `INTERSECT` | rows that are in both |
| `EXCEPT` | rows of the first that are not in the second |

Older Oracle versions call the last one `MINUS`. MySQL has `INTERSECT` and `EXCEPT` since version 8.0.31.

```sql
CREATE TABLE web (email TEXT);
CREATE TABLE shop (email TEXT);
INSERT INTO web VALUES ('a@example.com'), ('b@example.com'), ('b@example.com');
INSERT INTO shop VALUES ('b@example.com'), ('c@example.com');

SELECT email, 'web' AS source FROM web
UNION ALL
SELECT email, 'shop' FROM shop
ORDER BY email, source;

SELECT email FROM web UNION SELECT email FROM shop ORDER BY email;
SELECT email FROM web INTERSECT SELECT email FROM shop;
SELECT email FROM web EXCEPT SELECT email FROM shop;
```

Output:
```text
email | source
a@example.com | web
b@example.com | shop
b@example.com | web
b@example.com | web
c@example.com | shop
email
a@example.com
b@example.com
c@example.com
email
b@example.com
email
a@example.com
```

### UNION or UNION ALL

`UNION` removes duplicates from the whole result, including duplicates that were inside one of the queries. To do this, the database must sort or hash all rows. `UNION ALL` just puts the results together.

So use `UNION ALL` unless you want duplicates removed. There are two reasons. It is faster, and it is honest: `UNION` can remove two real payments that happen to have the same day and amount, and your total is too small. This is a typical interview question, and the second reason is the one that most candidates forget.

### Labels and totals

A fixed value as an extra column tells you where a row came from, like `source` above. You can also add a total line to a report. It needs a sort key, so that it comes last.

```sql
CREATE TABLE sales (city TEXT, amount INTEGER);
INSERT INTO sales VALUES ('Pune', 50), ('Goa', 90), ('Pune', 30);

SELECT city, total
FROM (
  SELECT city, SUM(amount) AS total, 0 AS sort_key FROM sales GROUP BY city
  UNION ALL
  SELECT 'All cities', SUM(amount), 1 FROM sales
) AS report
ORDER BY sort_key, city;
```

Output:
```text
city | total
Goa | 90
Pune | 80
All cities | 170
```

### Comparing two tables

After a data migration you want to know whether the old and the new table hold the same rows. `EXCEPT` in both directions shows every difference.

```sql
CREATE TABLE old_stock (item TEXT, qty INTEGER);
CREATE TABLE new_stock (item TEXT, qty INTEGER);
INSERT INTO old_stock VALUES ('pen', 5), ('cup', 2), ('mat', NULL);
INSERT INTO new_stock VALUES ('pen', 5), ('cup', 3), ('mat', NULL);

SELECT 'only in old' AS side, * FROM (
  SELECT item, qty FROM old_stock EXCEPT SELECT item, qty FROM new_stock)
UNION ALL
SELECT 'only in new', * FROM (
  SELECT item, qty FROM new_stock EXCEPT SELECT item, qty FROM old_stock);
```

Output:
```text
side | item | qty
only in old | cup | 2
only in new | cup | 3
```

Set operations treat two NULL values as the same, so `mat` is not reported. A join with `=` would have missed that. `EXCEPT` also removes duplicates, so it does not notice that a row exists twice in one table. Compare the row counts too.

### Order of evaluation

`INTERSECT` binds tighter than `UNION` and `EXCEPT` in the standard and in most products. SQLite works strictly from left to right. When you combine more than two queries, use derived tables or parentheses to show what you mean.

### OR or UNION ALL for speed

A condition such as `WHERE phone = '111' OR email = 'a@example.com'` can be hard for some planners, because no single index helps with both parts. Two queries with `UNION`, one for each condition, can each use their own index. Here `UNION` is right, since one row may match both. Try it only when you have seen a slow plan.

### Exercise

`staff_2025(name)` has Asha, Ben, Chitra. `staff_2026(name)` has Ben, Chitra, Dev. Return one result with the columns `name` and `change`, listing who left and who joined, sorted by name.

### Solution

```sql
CREATE TABLE staff_2025 (name TEXT);
CREATE TABLE staff_2026 (name TEXT);
INSERT INTO staff_2025 VALUES ('Asha'), ('Ben'), ('Chitra');
INSERT INTO staff_2026 VALUES ('Ben'), ('Chitra'), ('Dev');

SELECT name, 'left' AS change
FROM (SELECT name FROM staff_2025 EXCEPT SELECT name FROM staff_2026)
UNION ALL
SELECT name, 'joined'
FROM (SELECT name FROM staff_2026 EXCEPT SELECT name FROM staff_2025)
ORDER BY name;
```

Output:
```text
name | change
Asha | left
Dev | joined
```

Some products need an alias after each derived table, for example `) AS gone`.

### Key points

- Set operations match columns by position, and the names come from the first query.
- UNION removes duplicates and costs more. UNION ALL keeps every row and is the right default.
- INTERSECT finds common rows, and EXCEPT finds rows that are missing in the second query.
- Set operations treat NULL values as equal.

### Questions

Question: What is the difference between UNION and UNION ALL, and which do you use by default?
Answer: UNION removes duplicate rows from the combined result and must compare all rows to do it. UNION ALL keeps everything and is faster. Use UNION ALL by default, because UNION can also remove real rows that only look the same, such as two equal payments.

Question: How would you check that two tables contain the same data after a migration?
Answer: Compare the row counts, and then run EXCEPT in both directions, old minus new and new minus old. Both must return nothing. EXCEPT treats NULL values as equal, which a join would not, but it ignores duplicates, so the counts are needed too.

Question: What is the difference between a join and a union?
Answer: A join combines columns from two tables, matching rows by a condition, so rows get wider. A union puts the rows of one query under the rows of another, so the result gets longer. For a union, both queries need the same number of columns with fitting types.
