---
title: SQL
group: languages
summary: Ask precise questions of relational data, protect it with constraints and keep queries fast.
aliases: Structured Query Language, ANSI SQL, T-SQL
---

# Basic

## Choosing rows and columns
A table holds rows, and every row has the same columns. A query describes the result you want, and the database decides how to find it. `FROM` names the table, `WHERE` keeps the rows that pass a test, `SELECT` picks the columns, and `ORDER BY` sorts what is left. The trap is trusting the order without asking for it. A query with no `ORDER BY` may return rows in any order, and that order can change after an update or an upgrade.

```sql
CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, price INTEGER);
INSERT INTO books VALUES (1, 'Maps', 30), (2, 'Tea', 12), (3, 'Rivers', 25);

SELECT title, price
FROM books
WHERE price > 20
ORDER BY price;
```

Output:
```text
Rivers|25
Maps|30
```

Question: A report always showed the newest rows last, and one day it did not. The query has no ORDER BY. What went wrong?
Answer: Without ORDER BY the database may return rows in any order, so the old order was only luck. Add an ORDER BY on the column that defines the order you need.

## Joining two tables
Related facts live in separate tables, and a join puts them back together by matching a column. An inner join returns only pairs that match. A left join returns every row from the left table and fills the right side with `NULL` when nothing matches, so use it to keep customers who have no orders. The trap is that a join returns one row per match. A customer with three orders appears three times, so adding up a customer column after the join counts it three times.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, total INTEGER);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben');
INSERT INTO orders VALUES (10, 1, 40), (11, 1, 15);

SELECT c.name, COALESCE(o.total, 0) AS total
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
ORDER BY c.name, o.id;
```

Output:
```text
Asha|40
Asha|15
Ben|0
```

Question: You need a list of all customers with their orders, including customers who never ordered. Which join do you use, and why?
Answer: A left join from customers to orders. It keeps every customer and puts NULL in the order columns when there is no match, while an inner join would drop customers without orders.

## Grouping rows into totals
`GROUP BY` collects rows that share a value, and functions such as `COUNT` and `SUM` turn each group into one row. Every column you select must be in the `GROUP BY` or inside one of those functions, because the group has only one row to show. There are two places to filter. `WHERE` removes single rows before grouping, and `HAVING` removes whole groups afterwards. Put a test in `WHERE` when it does not need a total, because the database then has fewer rows to group.

```sql
CREATE TABLE sales (city TEXT, amount INTEGER);
INSERT INTO sales VALUES
  ('Pune', 50), ('Pune', 70), ('Delhi', 20), ('Delhi', -5), ('Goa', 90);

SELECT city, COUNT(*) AS sale_count, SUM(amount) AS total
FROM sales
WHERE amount > 0
GROUP BY city
HAVING SUM(amount) >= 50
ORDER BY total DESC;
```

Output:
```text
Pune|2|120
Goa|1|90
```

Question: What is the difference between WHERE and HAVING?
Answer: WHERE filters single rows before they are grouped, so it cannot test a total. HAVING filters groups after the totals are worked out, so it is the place for conditions such as a sum above 50.

## NULL means unknown
`NULL` marks a value that is missing or unknown. It is not zero and not an empty string. Comparing anything with `NULL` gives unknown rather than true or false, and `WHERE` keeps only rows where the test is true. So `phone = NULL` never matches. Write `phone IS NULL` instead. The quiet trap is a test like `phone <> '111'`, which also skips the rows where the phone is missing. `COUNT(phone)` counts only the values that are present, while `COUNT(*)` counts rows.

```sql
CREATE TABLE people (name TEXT, phone TEXT);
INSERT INTO people VALUES ('Asha', '111'), ('Ben', '222'), ('Chitra', NULL);

SELECT COUNT(*), COUNT(phone) FROM people;
SELECT name FROM people WHERE phone <> '111' ORDER BY name;
SELECT name FROM people WHERE phone IS NULL;
```

Output:
```text
3|2
Ben
Chitra
```

Question: Why does a filter like phone <> '111' leave out people who have no phone at all?
Answer: Comparing NULL with any value gives unknown, not true, and WHERE keeps only rows where the test is true. To include them you must add OR phone IS NULL.

# Intermediate

## Constraints protect the data
A constraint is a rule that the database checks on every write, whichever program does the writing. A primary key identifies each row and is never `NULL`. A foreign key makes sure the row you point at exists. `UNIQUE`, `NOT NULL` and `CHECK` cover duplicates, missing values and bad ranges. Checks in the application are still useful for friendly messages, but they cannot stop two requests that check at the same moment and then both insert. Only the database sees both writes. One trap in PostgreSQL is that a foreign key does not create an index on the column that holds it, so you often add one yourself.

```sql
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE
);

CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id),
  amount INTEGER NOT NULL CHECK (amount > 0)
);

CREATE INDEX payments_account_idx ON payments (account_id);
```

Question: Your code checks that an email is free before it inserts a new account. Why do you still need a UNIQUE constraint?
Answer: Two requests can both check, both see that the email is free, and both insert it. The UNIQUE constraint is checked by the database on every write, so one of the two inserts fails.

## Finding rows with no match
To find customers without orders, you ask for rows that have no partner. `NOT EXISTS` says this directly: keep the customer if the inner query finds nothing. `NOT IN` looks shorter but has a serious trap. If the inner list contains one `NULL`, the test can never be true, because the database cannot know whether the unknown value is the one you are looking for. The query then returns no rows and no error. `NOT EXISTS` does not have this problem, so make it your habit.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben');
INSERT INTO orders VALUES (10, 1), (11, NULL);

SELECT COUNT(*) FROM customers
WHERE id NOT IN (SELECT customer_id FROM orders);

SELECT name FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

Output:
```text
0
Ben
```

Question: A NOT IN query suddenly returns no rows, although you know there are customers without orders. What is the likely cause?
Answer: The inner query returned a NULL. Comparing with NULL gives unknown, so NOT IN can never be true for any row. Use NOT EXISTS, or remove the NULL values from the inner query.

## Window functions keep every row
`GROUP BY` folds a group into one row. A window function also looks at a group of rows, but it leaves every row in the result and adds a value beside it. `PARTITION BY` sets the group, and `ORDER BY` inside `OVER` sets the order within it. This suits ranks, running totals and comparing a row with the one before it. The trap is that window functions run after `WHERE`, so you cannot filter on them there. Put the query in a common table expression, a named query that starts with `WITH`, and filter outside it.

```sql
CREATE TABLE staff (name TEXT, team TEXT, pay INTEGER);
INSERT INTO staff VALUES
  ('Asha', 'web', 90), ('Ben', 'web', 70), ('Chitra', 'data', 80), ('Dev', 'data', 95);

WITH ranked AS (
  SELECT name, team, pay,
         ROW_NUMBER() OVER (PARTITION BY team ORDER BY pay DESC) AS place
  FROM staff
)
SELECT team, name, pay FROM ranked WHERE place = 1 ORDER BY team;
```

Output:
```text
data|Dev|95
web|Asha|90
```

Question: You need the top earner in each team, with the name. Why does a window function fit better than GROUP BY alone?
Answer: GROUP BY gives one total per team, so it can give the highest pay but not the row it came from. A window function ranks the rows and keeps all their columns, and then you filter for place 1 in an outer query.

## Transactions group changes together
A transaction makes several statements succeed or fail as one. Moving money needs two updates, and a crash between them must not lose the money. After `BEGIN`, your changes are not final until `COMMIT`, and `ROLLBACK` cancels them all. When the database confirms a commit, it has normally written the change so that it survives a crash. The trap is doing slow work inside a transaction, such as calling another service. Changed rows stay locked until the end, so other writers wait for you. Do the slow work first, then open a short transaction.

```sql
CREATE TABLE wallets (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
INSERT INTO wallets VALUES (1, 100), (2, 20);

BEGIN;
UPDATE wallets SET balance = balance - 30 WHERE id = 1;
UPDATE wallets SET balance = balance + 30 WHERE id = 2;
COMMIT;

BEGIN;
UPDATE wallets SET balance = 0;
ROLLBACK;

SELECT id, balance FROM wallets ORDER BY id;
```

Output:
```text
1|70
2|50
```

Question: Why should you not call an outside service in the middle of a database transaction?
Answer: The rows you changed stay locked until the transaction ends, so a slow call makes other writers wait. It can also fail or hang while the transaction stays open. Do the call outside and keep the transaction short.

# Advanced

## Column order in an index
Most indexes are B-trees, which keep values in sorted order so the database can go straight to a range instead of reading the whole table. With several columns, the index is sorted by the first column, then by the second within equal values of the first. So an index on `(customer_id, created_at)` is a good fit for one customer in a date range. It is a poor fit for a date range over all customers, because those rows are spread through the whole index. Put columns you test with equals first and the range column after them. Every index also makes writes slower and takes space, so remove those that no query uses.

```sql
CREATE INDEX orders_customer_date_idx ON orders (customer_id, created_at);

-- Good fit: one customer, then a range of dates.
SELECT id, total FROM orders
WHERE customer_id = 42 AND created_at >= DATE '2026-01-01';

-- Poor fit: the first column of the index is not used.
SELECT id, total FROM orders
WHERE created_at >= DATE '2026-01-01';
```

Question: An index covers customer_id and then created_at. Why does it help little when you filter only on created_at?
Answer: The index is sorted by customer_id first, and dates are sorted only within each customer. Rows for one date range are spread over the whole index, so the database cannot jump to one narrow part of it.

## Reading a query plan
The planner picks a way to run your query by estimating how many rows each step will return. `EXPLAIN` shows the plan. In PostgreSQL, `EXPLAIN ANALYZE` also runs the query and shows real row counts and times next to the estimates. Look for a step where the estimate and the real count are far apart, because a bad estimate often leads to a bad join choice, and `ANALYZE` on the table refreshes the statistics behind it. A full table scan is not always a fault. It is the cheap choice when the table is small or the query needs most of its rows. One common cause of a slow scan is a function around the column, since a plain index on `email` does not help a test on `lower(email)`.

```sql
EXPLAIN ANALYZE
SELECT id FROM accounts WHERE lower(email) = 'asha@example.com';

-- Index the same expression that the query tests.
CREATE INDEX accounts_email_lower_idx ON accounts (lower(email));
ANALYZE accounts;
```

Question: In a query plan, why do you compare the estimated row counts with the real ones?
Answer: The planner chooses its steps from the estimates. When an estimate is far from the real count, it may pick a poor join or scan, and refreshing the statistics or rewriting the condition can fix the plan.

## Isolation levels and lost updates
Transactions that run at the same time can affect each other, and the isolation level sets how much. PostgreSQL uses read committed by default, where each statement sees the data committed before that statement began. That still allows a lost update: two sessions read a stock of 5, both work out 4, and both write 4, so one sale disappears. The simplest fix is one statement that reads and writes together. You can also lock the row first with `SELECT ... FOR UPDATE`, or use a stricter level such as serializable. A stricter level can cancel your transaction when it finds a conflict, so your code must be ready to run it again.

```sql
-- Safe under read committed: the check and the change are one statement.
UPDATE products
SET stock = stock - 1
WHERE id = 7 AND stock > 0;

-- When you must think between the read and the write, lock the row.
BEGIN;
SELECT stock FROM products WHERE id = 7 FOR UPDATE;
UPDATE products SET stock = 4 WHERE id = 7;
COMMIT;
```

Question: Two requests both read a stock of 5 and both write 4. How do you prevent the lost sale?
Answer: Use one UPDATE that subtracts from the current value and checks that stock remains, or lock the row with SELECT ... FOR UPDATE before you read it. A serializable transaction also works if the code runs it again after a conflict.

## Paging through large results
`LIMIT 20 OFFSET 100000` looks harmless, but the database must produce and throw away 100000 rows before it returns 20, so late pages get slower and slower. It also skips or repeats rows when someone inserts while the user is paging. Keyset paging remembers the last row of the page and asks for the rows after it. With an index on the sort columns, page 5000 costs about the same as page 1. The sort must be unique, so add the id as a tie breaker. The price is that users can go to the next page but cannot jump straight to page 5000.

```sql
CREATE TABLE posts (id INTEGER PRIMARY KEY, likes INTEGER NOT NULL);
CREATE INDEX posts_likes_idx ON posts (likes, id);
INSERT INTO posts VALUES (1, 9), (2, 7), (3, 7), (4, 5), (5, 3);

-- The last row on the previous page had 7 likes and id 3.
SELECT id, likes FROM posts
WHERE (likes, id) < (7, 3)
ORDER BY likes DESC, id DESC
LIMIT 2;
```

Output:
```text
2|7
4|5
```

Question: Why do pages get slower with a growing OFFSET, and how does keyset paging avoid that?
Answer: The database must produce and discard every skipped row before it reaches the page. Keyset paging filters for rows after the last one seen, so an index on the sort columns can start right there.
