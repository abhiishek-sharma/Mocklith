---
title: Joining tables
level: basic
---

## Inner joins
A shop could write the customer's name, city and phone into every order. When the customer moves, you would have to change a hundred rows, and one would be missed. So related facts live in separate tables, and each order only stores the id of its customer. A **join** puts the facts back together when you ask a question.

### Keys connect the tables

The column `customers.id` identifies one customer. It is the **primary key** of that table. The column `orders.customer_id` holds the id of a row in another table. It is a **foreign key**. Most joins compare a foreign key with a primary key.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers (id),
  total INTEGER
);
INSERT INTO customers VALUES
  (1, 'Asha', 'Pune'), (2, 'Ben', 'Goa'), (3, 'Chitra', 'Pune');
INSERT INTO orders VALUES (10, 1, 40), (11, 1, 15), (12, 2, 90), (13, NULL, 5);

SELECT o.id AS order_id, c.name, o.total
FROM orders AS o
INNER JOIN customers AS c ON c.id = o.customer_id
ORDER BY o.id;
```

Output:
```text
order_id | name | total
10 | Asha | 40
11 | Asha | 15
12 | Ben | 90
```

`FROM orders AS o` gives the table a short alias, and `o.total` means the column `total` of that table. The word `ON` starts the **join condition**: the test that decides which rows belong together. `INNER` is the default, so `JOIN` alone means the same.

### How to think about it

Take each row of the first table. Look for all rows in the second table that pass the `ON` test. For each match, output one combined row. This picture explains everything about the result.

- Asha has two orders, so she appears twice.
- Chitra has no order, so she does not appear.
- Order 13 has no customer. Its `customer_id` is NULL, which is equal to nothing, so it does not appear.

The database may work in a different and faster way, but the result is always the same as this picture. An **inner join** returns only the pairs that match.

### Filtering and calculating after the join

The joined rows act like one wide table. You can filter on columns of both sides, calculate and sort.

```sql
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price INTEGER);
CREATE TABLE lines (order_id INTEGER, product_id INTEGER, qty INTEGER);
INSERT INTO products VALUES (1, 'Pen', 15), (2, 'Lamp', 900), (3, 'Mat', 50);
INSERT INTO lines VALUES (10, 1, 4), (10, 2, 1), (11, 3, 2);

SELECT l.order_id, p.name, l.qty * p.price AS amount
FROM lines l
JOIN products p ON p.id = l.product_id
WHERE p.price < 500
ORDER BY amount DESC;
```

Output:
```text
order_id | name | amount
11 | Mat | 100
10 | Pen | 60
```

### Other ways to write it

`USING (customer_id)` is a short form when the column has the same name in both tables. The result then contains that column once.

`NATURAL JOIN` joins on all columns that happen to share a name. Avoid it. When both tables later get a column `created_at`, the join silently starts to compare that too, and rows disappear.

You will also see the old form: `FROM orders o, customers c WHERE c.id = o.customer_id`. It means the same as an inner join. The danger is that you can forget the condition in `WHERE`, and then every order is paired with every customer. With `JOIN ... ON`, the condition stands next to the table it belongs to.

### Always say where a column comes from

If both tables have a column `id`, then `SELECT id` fails, because the name is ambiguous. Put the alias before every column in a query with a join, even when it is not needed. A reader then sees at once where the value comes from, and the query does not break when a table gets a new column.

### Exercise

`teams` has (1, 'Red') and (2, 'Blue'). `players` has names with a `team_id`: Asha 1, Ben 2, Dev 1, Elif NULL. List each player who has a team, with the team name, sorted by player.

### Solution

```sql
CREATE TABLE teams (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE players (name TEXT, team_id INTEGER REFERENCES teams (id));
INSERT INTO teams VALUES (1, 'Red'), (2, 'Blue');
INSERT INTO players VALUES ('Asha', 1), ('Ben', 2), ('Dev', 1), ('Elif', NULL);

SELECT p.name AS player, t.name AS team
FROM players p
JOIN teams t ON t.id = p.team_id
ORDER BY p.name;
```

Output:
```text
player | team
Asha | Red
Ben | Blue
Dev | Red
```

Both tables have a column `name`, so the aliases are needed for the database and for the reader.

### Key points

- An inner join returns one row for each pair of rows that passes the ON test.
- Rows without a match on either side disappear, and so do rows whose key is NULL.
- A row with three matches appears three times.
- Write JOIN ... ON, use short aliases and put them before every column.

### Questions

Question: What does an inner join return?
Answer: Every combination of a row from the left table and a row from the right table for which the join condition is true. Rows without a partner are left out on both sides. If one row has several partners, it appears once for each of them.

Question: Why is NATURAL JOIN considered dangerous?
Answer: It joins on every column name that both tables share, without showing which ones. When someone adds a column such as created_at to both tables, the join condition changes silently and rows go missing. An explicit ON condition stays correct.

Question: An order has customer_id NULL. Does it appear in an inner join with customers?
Answer: No. The condition compares NULL with an id, which gives unknown, and only true pairs are returned. To keep such orders you need a left join from orders to customers.

## Outer joins
"List all customers with their orders, also those who have never ordered." An inner join cannot answer this, because it drops customers without a match. An **outer join** keeps them.

### LEFT JOIN

`A LEFT JOIN B` returns every row of A, the table on the left. Where B has matches, you get them. Where it has none, you still get one row, and the columns of B are filled with NULL.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, total INTEGER);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chitra');
INSERT INTO orders VALUES (10, 1, 40), (11, 1, 15), (12, 2, 90), (13, NULL, 5);

SELECT c.name, o.id AS order_id, o.total
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
ORDER BY c.name, o.id;

SELECT c.name
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.id IS NULL;
```

Output:
```text
name | order_id | total
Asha | 10 | 40
Asha | 11 | 15
Ben | 12 | 90
Chitra | NULL | NULL
name
Chitra
```

The second query is a useful pattern: keep only the rows where the right side is empty, and you have the customers without orders. Test a column that can never be NULL in a real row, such as the primary key. This is called an **anti join**.

### The four kinds

| Join | Keeps rows without a match from |
|---|---|
| `INNER JOIN` | neither side |
| `LEFT JOIN` | the left table |
| `RIGHT JOIN` | the right table |
| `FULL JOIN` | both tables |

A `RIGHT JOIN` is a left join with the tables swapped. Most people write only left joins, because a query is easier to read from top to bottom when the main table comes first. A `FULL JOIN` is useful to compare two lists. MySQL does not have it, and there you combine a left and a right join with `UNION`.

```sql
CREATE TABLE bank (ref TEXT, amount INTEGER);
CREATE TABLE books (ref TEXT, amount INTEGER);
INSERT INTO bank VALUES ('A1', 100), ('A2', 50), ('A4', 70);
INSERT INTO books VALUES ('A1', 100), ('A2', 55), ('A3', 20);

SELECT COALESCE(b.ref, k.ref) AS ref, b.amount AS bank, k.amount AS books
FROM bank b
FULL JOIN books k ON k.ref = b.ref
WHERE b.amount IS DISTINCT FROM k.amount
ORDER BY ref;
```

Output:
```text
ref | bank | books
A2 | 50 | 55
A3 | NULL | 20
A4 | 70 | NULL
```

This is a small reconciliation: it lists payments that are missing on one side or have a different amount. `COALESCE` takes the reference from the side that has it.

### ON and WHERE are not the same here

For an inner join it makes no difference whether a condition is in `ON` or in `WHERE`. For an outer join it does. `ON` decides which rows match. A left row that finds no match is still kept. `WHERE` runs after the join and removes rows from the finished result.

```sql
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, status TEXT);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chitra');
INSERT INTO orders VALUES (10, 1, 'paid'), (11, 2, 'open');

SELECT c.name, o.id AS paid_order
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'
ORDER BY c.name;

SELECT c.name, o.id AS paid_order
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'paid'
ORDER BY c.name;
```

Output:
```text
name | paid_order
Asha | 10
Ben | NULL
Chitra | NULL
name | paid_order
Asha | 10
```

The first query answers "all customers, with their paid orders if any". In the second, the status of Chitra's empty row is NULL, so the test is not true, and the row goes. Ben's row goes too. The left join has turned into an inner join. This is one of the most common mistakes in real reports, and a favorite in interviews.

The rule is short. Conditions on the right table of a left join belong in `ON`. Conditions on the left table belong in `WHERE`.

### Chains of outer joins

In `A LEFT JOIN B ... JOIN C ON C.id = B.c_id`, the last inner join drops every row where B was empty, since `B.c_id` is NULL there. If the rows must stay, use a left join for C as well.

### Exercise

With `rooms` (1 'Oak', 2 'Elm') and `bookings` with `room_id` and `day` ((1, '2026-05-01'), (2, '2026-05-02')), list all rooms and show the booking day if the room is booked on 2026-05-01, and otherwise the text 'free'.

### Solution

```sql
CREATE TABLE rooms (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE bookings (room_id INTEGER, day TEXT);
INSERT INTO rooms VALUES (1, 'Oak'), (2, 'Elm');
INSERT INTO bookings VALUES (1, '2026-05-01'), (2, '2026-05-02');

SELECT r.name, COALESCE(b.day, 'free') AS state
FROM rooms r
LEFT JOIN bookings b ON b.room_id = r.id AND b.day = '2026-05-01'
ORDER BY r.name;
```

Output:
```text
name | state
Elm | free
Oak | 2026-05-01
```

With the day in `WHERE`, the room Elm would be missing, although it is the free room you were looking for.

### Key points

- A left join keeps every row of the left table and fills the right side with NULL.
- `LEFT JOIN` plus `WHERE right.id IS NULL` finds rows without a match.
- A test on the right table in WHERE turns a left join into an inner join, so put it in ON.
- A full join keeps both sides and suits the comparison of two lists.

### Questions

Question: What is the difference between putting a condition in ON and in WHERE with a LEFT JOIN?
Answer: ON decides which right rows match, and a left row without a match is kept with NULL values. WHERE filters the finished result. So a test on the right table in WHERE removes the unmatched rows and makes the query act like an inner join.

Question: How do you find all customers who have never placed an order?
Answer: Left join orders to customers and keep the rows where the order id is NULL. NOT EXISTS with a subquery on orders gives the same result and says the intent more directly. NOT IN is risky when the inner column can hold NULL.

Question: When would you use a FULL OUTER JOIN?
Answer: When you compare two sets and need the rows that are missing on either side, such as payments in the bank and payments in the books. Rows that exist on one side only appear with NULL on the other side.

Question: Why do most teams avoid RIGHT JOIN?
Answer: It does nothing that a left join with the tables swapped cannot do. Using only left joins lets the reader start with the main table and go down the query without turning the picture around.

## Joining many tables and the fan-out trap
Real questions often need four or five tables: which customer bought which product from which supplier? You join them one after another. The method is simple. The danger is in the totals.

### One join after another

Each `JOIN` adds one table to the result built so far. Follow the keys from one table to the next.

```sql
CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE enrollments (student_id INTEGER, course_id INTEGER, grade INTEGER);
INSERT INTO students VALUES (1, 'Asha'), (2, 'Ben');
INSERT INTO courses VALUES (1, 'Algebra'), (2, 'Biology');
INSERT INTO enrollments VALUES (1, 1, 90), (1, 2, 75), (2, 1, 60);

SELECT s.name, c.title, e.grade
FROM enrollments e
JOIN students s ON s.id = e.student_id
JOIN courses c ON c.id = e.course_id
ORDER BY s.name, c.title;
```

Output:
```text
name | title | grade
Asha | Algebra | 90
Asha | Biology | 75
Ben | Algebra | 60
```

One student takes many courses, and one course has many students. This is a **many-to-many** relationship. It always needs a table in the middle, here `enrollments`, with one row for each pair. It is called a **junction table**. Facts about the pair, such as the grade, belong in it.

### The grain of a result

Before you add up anything, ask: what does one row of this result stand for? This is the **grain**. A row of `orders` stands for an order. After a join with order lines, one row stands for one line of an order, and the columns of the order are repeated on each line.

Now see how a total goes wrong. An order has a shipping fee, and it also has lines and payments.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, shipping INTEGER);
CREATE TABLE lines (order_id INTEGER, amount INTEGER);
CREATE TABLE payments (order_id INTEGER, paid INTEGER);
INSERT INTO orders VALUES (1, 10);
INSERT INTO lines VALUES (1, 100), (1, 200), (1, 50);
INSERT INTO payments VALUES (1, 180), (1, 180);

SELECT COUNT(*) AS row_count,
       SUM(o.shipping) AS shipping,
       SUM(l.amount) AS amount,
       SUM(p.paid) AS paid
FROM orders o
JOIN lines l ON l.order_id = o.id
JOIN payments p ON p.order_id = o.id;
```

Output:
```text
row_count | shipping | amount | paid
6 | 60 | 700 | 1080
```

The truth is shipping 10, amount 350 and paid 360. The join paired each of the three lines with each of the two payments, so there are six rows. Shipping was counted six times, each amount twice, and each payment three times. This is the **fan-out** trap: two independent "many" sides joined to the same row multiply each other. No error appears.

### The fix: total first, then join

Bring each side to one row per order before you join. A query in parentheses in `FROM` acts like a table. It is called a derived table, and a later lesson covers it.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, shipping INTEGER);
CREATE TABLE lines (order_id INTEGER, amount INTEGER);
CREATE TABLE payments (order_id INTEGER, paid INTEGER);
INSERT INTO orders VALUES (1, 10);
INSERT INTO lines VALUES (1, 100), (1, 200), (1, 50);
INSERT INTO payments VALUES (1, 180), (1, 180);

SELECT o.id, o.shipping, l.amount, p.paid
FROM orders o
JOIN (SELECT order_id, SUM(amount) AS amount
      FROM lines GROUP BY order_id) l ON l.order_id = o.id
JOIN (SELECT order_id, SUM(paid) AS paid
      FROM payments GROUP BY order_id) p ON p.order_id = o.id;
```

Output:
```text
id | shipping | amount | paid
1 | 10 | 350 | 360
```

Now every join is one row to one row, and nothing repeats. `SUM(DISTINCT amount)` is not a fix. It would merge the two equal payments of 180 into one and give another wrong number.

### Checks that catch the trap

- Count the rows before and after you add a join. If the count grows and you did not expect it, look at the keys.
- Check one order by hand.
- Know which columns are unique. A join on a unique column of the new table can never add rows. A join on a column that is not unique can.
- Join on the whole key. If the key of the other table is `(country, code)`, a join on `code` alone brings rows from other countries.

### Exercise

Authors and books are many-to-many through `book_authors`. With authors (1 'Rao', 2 'Kim'), books (1 'Maps', 2 'Tides') and pairs (1,1), (1,2), (2,2) as (book, author), list each book with its number of authors.

### Solution

```sql
CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE book_authors (book_id INTEGER, author_id INTEGER);
INSERT INTO authors VALUES (1, 'Rao'), (2, 'Kim');
INSERT INTO books VALUES (1, 'Maps'), (2, 'Tides');
INSERT INTO book_authors VALUES (1, 1), (1, 2), (2, 2);

SELECT b.title, COUNT(*) AS author_count
FROM books b
JOIN book_authors ba ON ba.book_id = b.id
GROUP BY b.id, b.title
ORDER BY b.title;
```

Output:
```text
title | author_count
Maps | 2
Tides | 1
```

The table `authors` is not needed, because the junction table already has one row per pair. Leaving out tables you do not need keeps a query fast and clear. Grouping by the id as well keeps two books with the same title apart.

### Key points

- A many-to-many relationship needs a junction table with one row per pair.
- Know the grain: what does one row of the result stand for?
- Joining two "many" tables to the same parent multiplies rows and inflates sums.
- Aggregate each side to one row per key first, and then join.

### Questions

Question: After you join orders to payments, the total revenue doubles. What happened?
Answer: Some orders have more than one payment, so the join repeats the order row for each payment, and SUM counts the order amount several times. Aggregate the payments to one row per order before the join, or sum a column that belongs to the grain of the joined rows.

Question: Why is SUM(DISTINCT amount) not a correct fix for duplicated rows?
Answer: DISTINCT removes equal amounts, not repeated rows. Two different orders with the same amount would then count once, so the total becomes too small. The right fix is to remove the cause, by aggregating before the join.

Question: How do you model students and courses, where each student takes many courses and each course has many students?
Answer: With a third table that has one row per student and course, holding both foreign keys. The pair is the primary key, so a student cannot enroll twice in the same course. Facts about the enrollment, such as the grade and the date, are columns of this table.

## Self joins, cross joins and range joins
Sometimes the match you need is in the same table, or it is not a simple equality, or you want every combination on purpose. All of these are still joins. Only the condition is different.

### A table joined to itself

An employee has a manager, and the manager is also an employee. So `manager_id` points at another row of the same table. To show both names, use the table twice with two aliases, as if it were two tables. This is a **self join**.

```sql
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, manager_id INT, pay INT);
INSERT INTO staff VALUES
  (1, 'Asha', NULL, 90), (2, 'Ben', 1, 95), (3, 'Chitra', 1, 70), (4, 'Dev', 3, 60);

SELECT e.name AS employee, COALESCE(m.name, 'nobody') AS manager
FROM staff e
LEFT JOIN staff m ON m.id = e.manager_id
ORDER BY e.id;

SELECT e.name AS employee
FROM staff e
JOIN staff m ON m.id = e.manager_id
WHERE e.pay > m.pay;
```

Output:
```text
employee | manager
Asha | nobody
Ben | Asha
Chitra | Asha
Dev | Chitra
employee
Ben
```

Good aliases matter most here: `e` for the employee and `m` for the manager. The left join keeps Asha, who has no manager. The second query, employees who earn more than their manager, is asked in many interviews.

### Pairs without repeats

To find pairs in one table, such as people from the same city, add a condition that puts each pair in one order.

```sql
CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
INSERT INTO people VALUES
  (1, 'Asha', 'Pune'), (2, 'Ben', 'Goa'), (3, 'Chitra', 'Pune'), (4, 'Dev', 'Pune');

SELECT a.name AS one, b.name AS two
FROM people a
JOIN people b ON b.city = a.city AND a.id < b.id
ORDER BY a.id, b.id;
```

Output:
```text
one | two
Asha | Chitra
Asha | Dev
Chitra | Dev
```

Without `a.id < b.id`, each person would be paired with themselves, and every pair would appear twice, once in each direction. With `<>` in place of `<`, only the first problem would go away.

### Every combination: CROSS JOIN

A **cross join** pairs each row with each row and has no condition. Five sizes and four colors give twenty rows. It is useful to build a complete grid, for example every product with every month, so that months without sales show a zero.

```sql
CREATE TABLE shops (name TEXT);
CREATE TABLE months (m TEXT);
CREATE TABLE sales (shop TEXT, m TEXT, amount INTEGER);
INSERT INTO shops VALUES ('North'), ('South');
INSERT INTO months VALUES ('2026-01'), ('2026-02');
INSERT INTO sales VALUES ('North', '2026-01', 50), ('South', '2026-02', 80);

SELECT s.name, m.m AS month, COALESCE(x.amount, 0) AS amount
FROM shops s
CROSS JOIN months m
LEFT JOIN sales x ON x.shop = s.name AND x.m = m.m
ORDER BY s.name, m.m;
```

Output:
```text
name | month | amount
North | 2026-01 | 50
North | 2026-02 | 0
South | 2026-01 | 0
South | 2026-02 | 80
```

The cross join makes all four pairs, and the left join adds the amount where there is one. Do this with care on large tables: 100,000 rows crossed with 100,000 rows are ten billion. An accidental cross join, caused by a missing condition, is a classic reason for a query that never ends.

### Joining on a range

The `ON` test can be any condition. A join that uses something other than equality is a **non-equi join**. A typical case is a price or a rate that was valid for a period.

```sql
CREATE TABLE bands (label TEXT, low INTEGER, high INTEGER);
CREATE TABLE exams (student TEXT, points INTEGER);
INSERT INTO bands VALUES ('C', 0, 60), ('B', 60, 80), ('A', 80, 101);
INSERT INTO exams VALUES ('Asha', 80), ('Ben', 79), ('Chitra', 12);

SELECT e.student, e.points, b.label
FROM exams e
JOIN bands b ON e.points >= b.low AND e.points < b.high
ORDER BY e.student;
```

Output:
```text
student | points | label
Asha | 80 | A
Ben | 79 | B
Chitra | 12 | C
```

The bands are half open: the low end is included and the high end is not. So 80 falls into exactly one band. If bands overlap, a student appears twice. If they leave a gap, a student disappears. Check such tables with a query before you trust them.

### Two time ranges that overlap

Two bookings overlap when each one starts before the other ends: `a.start_at < b.end_at AND b.start_at < a.end_at`. Learn this condition. People often list four separate cases and forget one.

### Exercise

`bookings` has `id`, `room`, `start_hour` and `end_hour`: (1, 'Oak', 9, 11), (2, 'Oak', 10, 12), (3, 'Oak', 12, 13), (4, 'Elm', 9, 12). Find pairs of bookings that clash in the same room.

### Solution

```sql
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY, room TEXT, start_hour INTEGER, end_hour INTEGER
);
INSERT INTO bookings VALUES
  (1, 'Oak', 9, 11), (2, 'Oak', 10, 12), (3, 'Oak', 12, 13), (4, 'Elm', 9, 12);

SELECT a.id AS first_id, b.id AS second_id, a.room
FROM bookings a
JOIN bookings b
  ON b.room = a.room
 AND a.id < b.id
 AND a.start_hour < b.end_hour
 AND b.start_hour < a.end_hour;
```

Output:
```text
first_id | second_id | room
1 | 2 | Oak
```

Booking 3 starts at 12, exactly when booking 2 ends. The strict `<` allows that.

### Key points

- A self join uses one table twice with two aliases.
- Use `a.id < b.id` to get each pair once.
- A cross join makes every combination, which is useful for complete grids and dangerous by accident.
- Two ranges overlap when each starts before the other ends.

### Questions

Question: How do you list employees who earn more than their manager?
Answer: Join the table to itself: one alias for the employee and one for the manager, with the condition that the manager's id equals the employee's manager_id. Then keep the rows where the employee's pay is larger than the manager's pay.

Question: When is a CROSS JOIN useful?
Answer: When you need every combination, for example all shops with all months, so that a report also shows months without sales as zero. You then left join the real data to that grid. By accident, with a missing join condition, it creates a huge number of rows.

Question: Write the condition that tells whether two time ranges overlap.
Answer: a.start < b.end AND b.start < a.end. Each range must start before the other one ends. With strict comparisons, a range that starts exactly when the other ends does not count as an overlap.

Question: What goes wrong if you find pairs with `a.id <> b.id` instead of `a.id < b.id`?
Answer: Every pair appears twice, once as (a, b) and once as (b, a). The smaller-than condition keeps only one direction and also removes the pairing of a row with itself.
