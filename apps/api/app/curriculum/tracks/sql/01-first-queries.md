---
title: First steps with tables and queries
level: basic
---

## Tables, rows and your first query
Imagine a shop that keeps its orders in a text file. Two programs write to the file at once and one order is lost. Somebody types "Pune" in one line and "pune " in the next, so the city report is wrong. Finding one order means reading the whole file. A **relational database** exists to solve these problems. It stores data in tables, checks every change against rules you set, lets many programs work at the same time, and answers questions quickly.

### The parts of a table

A **table** holds facts about one kind of thing, such as products. A **row** is one of those things, and a **column** is one property that every row has. Each column has a name and a **data type**, such as INTEGER for whole numbers or TEXT for words. The description of all the tables, their columns and their rules is called the **schema**.

**SQL** is the language you use to talk to the database. It is **declarative**: you describe the result you want, and the database works out the steps. In Python you would write a loop to find cheap products. In SQL you say "the products with a price below 100", and the database picks the way to find them.

### Creating, filling and reading a table

```sql
CREATE TABLE products (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  price INTEGER NOT NULL
);

INSERT INTO products (id, name, price) VALUES
  (1, 'Notebook', 60),
  (2, 'Pen', 15),
  (3, 'Desk lamp', 900);

SELECT name, price
FROM products
WHERE price < 100
ORDER BY price;
```

Output:
```text
name | price
Pen | 15
Notebook | 60
```

Read it one statement at a time. Every statement ends with a semicolon.

- `CREATE TABLE` makes an empty table with three columns. `PRIMARY KEY` says that `id` identifies a row, so two rows can never have the same id. `NOT NULL` says that the column must always have a value.
- `INSERT INTO` adds rows. You list the columns, and then one group of values in parentheses for each row, in the same order.
- `SELECT` lists the columns you want back, `FROM` names the table, `WHERE` keeps only the rows that pass a test, and `ORDER BY` sorts the result.

The result of a query looks like a table too: it has columns and rows. This matters later, because you can use the result of one query inside another.

### Kinds of statements

People group SQL statements by what they do. You will meet these names in interviews and in documentation.

| Group | Statements | Purpose |
|---|---|---|
| DDL, data definition | CREATE, ALTER, DROP, TRUNCATE | change the schema |
| DML, data manipulation | INSERT, UPDATE, DELETE, MERGE | change the rows |
| DQL, data query | SELECT | read rows |
| DCL, data control | GRANT, REVOKE | give and take permissions |
| TCL, transaction control | BEGIN, COMMIT, ROLLBACK | group changes together |

### Rules of writing

- Keywords can be in any case. `select` and `SELECT` are the same. Many teams write keywords in capitals so that names stand out.
- Text values go in **single quotes**: `'Pen'`. Double quotes are for names of tables and columns, and you rarely need them.
- To put a single quote inside a text, double it: `'It''s late'`.
- `--` starts a comment that runs to the end of the line. `/* ... */` can cover several lines.
- Line breaks and spaces do not matter to the database, so use them to make the query easy to read.

> `WHERE name = "Pen"` is a common first mistake. In most databases it means "the column called Pen" and fails. SQLite and MySQL may accept it as text, which hides the mistake until you move to another database.

### Exercise

Create a table `cities` with the columns `id`, `name` and `people` (the number of people in thousands). Add Lima 10000, Oslo 700 and Accra 2600. Then list the names of the cities with more than 1000 thousand people, in alphabetical order.

### Solution

```sql
CREATE TABLE cities (
  id     INTEGER PRIMARY KEY,
  name   TEXT NOT NULL,
  people INTEGER NOT NULL
);
INSERT INTO cities (id, name, people) VALUES
  (1, 'Lima', 10000), (2, 'Oslo', 700), (3, 'Accra', 2600);

SELECT name
FROM cities
WHERE people > 1000
ORDER BY name;
```

Output:
```text
name
Accra
Lima
```

You can test and sort by a column that you do not select. `people` is used in `WHERE` but does not appear in the result.

### Key points

- A table holds one kind of thing, a row is one thing, and a column is one property with a type.
- SQL is declarative: you describe the result, and the database chooses the steps.
- Text values use single quotes, and double quotes are for names.
- DDL changes the structure, DML changes the rows, and SELECT reads them.

### Questions

Question: What does it mean that SQL is a declarative language?
Answer: You describe which rows and columns you want, not how to find them. The database has a planner that chooses the steps, such as whether to read the whole table or use an index. So the same query can run in a different way when the data grows, without a change in your code.

Question: What is the difference between DDL and DML?
Answer: DDL statements such as CREATE, ALTER and DROP change the structure of the database. DML statements such as INSERT, UPDATE and DELETE change the rows inside the tables. SELECT only reads, and some people count it as DML and others give it its own group.

Question: Why use a relational database instead of files that your program reads and writes?
Answer: The database enforces rules such as unique ids, lets many programs read and write safely at the same time, survives crashes in the middle of a change, and finds rows quickly with indexes. With files you would have to build all of that yourself.

Question: A query with `WHERE city = "Pune"` works on a developer's machine and fails in production. What is a likely reason?
Answer: Double quotes are for names in standard SQL, so a strict database looks for a column called Pune. Some databases accept double quotes as text, so the mistake stayed hidden. Text values need single quotes.

## Tools, dialects and how to practice
You need somewhere to type SQL. This lesson sets up a free practice database, explains why the same query can look a little different in different products, and shows how to run every example in this course.

### Start with SQLite

**SQLite** is a complete SQL database that lives in one file and needs no server. It is already inside many phones and programs, and Python includes it. The command line tool is called `sqlite3`.

```bash
# Debian or Ubuntu
sudo apt install sqlite3
# macOS usually has it already
# Windows: download the tools package of the SQLite project
sqlite3 practice.db
```

This opens the file `practice.db`, or creates it when you add the first table. Lines that start with a dot are commands of the tool, not SQL, so they have no semicolon.

| Command | What it does |
|---|---|
| `.tables` | lists the tables |
| `.schema products` | shows the CREATE statement of a table |
| `.headers on` and `.mode box` | makes results easy to read |
| `.read setup.sql` | runs a file of SQL statements |
| `.import --csv --skip 1 sales.csv sales` | loads a CSV file into a table |
| `.timer on` | shows how long each query takes |
| `.quit` | leaves |

If you do not write a file name, SQLite works in memory and everything is gone when you quit. That is handy for experiments.

You can also practice from Python without installing anything else:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE fruit (name TEXT, qty INTEGER)")
db.execute("INSERT INTO fruit VALUES ('mango', 4), ('lime', 9)")
for name, qty in db.execute("SELECT name, qty FROM fruit ORDER BY qty"):
    print(name, qty)
```

Output:
```text
mango 4
lime 9
```

### The big products

Most jobs use a **server database**: a program that runs all the time and accepts connections from many clients. PostgreSQL and MySQL are open source. SQL Server and Oracle are common in large companies. Data teams also use warehouses, which are databases built to scan very large tables. All of them speak SQL, because the language has an international standard. If you know one, you know most of the others.

### Dialects

Every product adds its own features and leaves some of the standard out. The result is a **dialect**. The core, which is SELECT, JOIN, GROUP BY, subqueries and window functions, is nearly the same everywhere. The differences are mostly in these places:

| Task | PostgreSQL | MySQL | SQL Server | SQLite |
|---|---|---|---|---|
| First 5 rows | `LIMIT 5` | `LIMIT 5` | `TOP (5)` | `LIMIT 5` |
| Join text | `a \|\| b` | `CONCAT(a, b)` | `a + b` or `CONCAT` | `a \|\| b` |
| Current time | `now()` | `NOW()` | `SYSDATETIME()` | `datetime('now')` |
| Automatic id | `GENERATED ... AS IDENTITY` | `AUTO_INCREMENT` | `IDENTITY(1,1)` | `INTEGER PRIMARY KEY` |
| See the plan | `EXPLAIN` | `EXPLAIN` | graphical plan | `EXPLAIN QUERY PLAN` |

In an interview, ask which dialect to use, or say which one you are writing. Nobody minds a small difference in a function name. They do mind a wrong join.

### How to run the examples

Every example in this course that shows an output starts from an empty database, creates its own small tables and runs in SQLite. Copy the whole block. The output is a line with the column names and then the rows, with ` | ` between the values and `NULL` for a missing value. When a feature works differently in another product, the lesson says so.

The best way to learn is to change each example. Before you run a query, write down what you expect. When the result differs, find out why before you go on. That gap between what you expected and what you got is where the learning is.

> Never practice on a production database. Even a SELECT can put a heavy load on it, and an UPDATE without a WHERE changes every row.

### Exercise

In the `sqlite3` tool or in Python, create a table `notes` with `id` and `body`, add two notes, and read them back with the newest id first.

### Solution

```sql
CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
INSERT INTO notes (body) VALUES ('Buy milk'), ('Call the bank');

SELECT id, body FROM notes ORDER BY id DESC;
```

Output:
```text
id | body
2 | Call the bank
1 | Buy milk
```

The insert does not mention `id`. In SQLite an `INTEGER PRIMARY KEY` column gets the next free number by itself. `DESC` means descending, from large to small.

### Key points

- SQLite is one file with no server, which makes it a good place to practice.
- Server databases such as PostgreSQL and MySQL accept many clients at once.
- The core of SQL is shared, and dialects differ in functions, limits, automatic ids and tools.
- Predict the result before you run a query.

### Questions

Question: What is a SQL dialect? Give two examples of differences.
Answer: A dialect is the version of SQL that one product understands: most of the standard plus its own additions. For example, PostgreSQL and MySQL limit rows with LIMIT while SQL Server uses TOP or OFFSET with FETCH, and automatic ids are written differently in each product.

Question: When is SQLite a good choice for a real application, and when is it not?
Answer: It fits an application where one program owns the data, such as a mobile app, a desktop tool or a small site, because there is no server to run. It allows one writer at a time and has no user accounts, so a system with many servers writing at once needs a server database.

Question: Why should tests of queries not run only on SQLite when production uses PostgreSQL?
Answer: The dialects differ in types, functions, locking and error rules. A query can pass on SQLite because it accepts loose types and then fail in production. Final tests should run on the same product and version as production.

## Choosing columns and computing values
A table often has twenty columns and you need three of them. Or you need a value that is not stored at all, such as the price with tax. Both happen in the `SELECT` list, the part between `SELECT` and `FROM`.

### Naming the columns you need

`SELECT *` returns every column. It is fine while you explore. In a program or a report, list the columns by name. There are three reasons. The program does not break or change when somebody adds a column. The database sends less data. And a reader sees what the query is for.

### Expressions and aliases

Each item in the list can be an **expression**: a calculation on the columns of the row. The database works it out once for each row. `AS` gives the result a name, called an **alias**.

```sql
CREATE TABLE order_items (
  id       INTEGER PRIMARY KEY,
  product  TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  price    INTEGER NOT NULL
);
INSERT INTO order_items VALUES
  (1, 'Pen', 10, 15), (2, 'Notebook', 3, 60), (3, 'Lamp', 1, 900);

SELECT product,
       quantity * price AS subtotal,
       quantity * price * 18 / 100 AS tax,
       product || ' x' || quantity AS label
FROM order_items;
```

Output:
```text
product | subtotal | tax | label
Pen | 150 | 27 | Pen x10
Notebook | 180 | 32 | Notebook x3
Lamp | 900 | 162 | Lamp x1
```

`||` joins pieces of text. Numbers are turned into text for it. An alias is the name that your program and the reader see. If you leave it out, the column gets a name chosen by the database, and it differs between products. So give every computed column an alias.

### Arithmetic operators

| Operator | Meaning | Example | Result |
|---|---|---|---|
| `+` `-` `*` | add, subtract, multiply | `7 * 3` | 21 |
| `/` | divide | `7 / 2` | 3, or 3.5 in some products |
| `%` | remainder | `7 % 2` | 1 |
| `\|\|` | join text | `'a' \|\| 'b'` | ab |

Watch the division. In PostgreSQL, SQL Server and SQLite, dividing one whole number by another gives a whole number and drops the rest. MySQL and Oracle give 3.5. To be safe in every product, make one side a decimal: `7 * 1.0 / 2`.

Multiplication and division come before addition and subtraction, as in school. Use parentheses when a reader might hesitate.

### You can select without a table

An expression does not need a table. This is the quickest way to try a function.

```sql
SELECT 7 / 2 AS whole, 7 / 2.0 AS exact, 7 % 2 AS remainder;
SELECT upper('ready') AS shout, length('ready') AS letters;
```

Output:
```text
whole | exact | remainder
3 | 3.5 | 1
shout | letters
READY | 5
```

Oracle versions before 23 need `FROM dual` here, which is a small built-in table with one row.

### An alias is not ready in WHERE

This query looks natural and fails in most products:

```sql
SELECT product, quantity * price AS subtotal
FROM order_items
WHERE subtotal > 100;
```

The database handles `WHERE` before it works out the `SELECT` list, so the name `subtotal` does not exist yet. SQLite is generous and accepts it, but PostgreSQL, SQL Server and Oracle report that the column does not exist. The portable way is to repeat the expression: `WHERE quantity * price > 100`. `ORDER BY` runs later, so it can use the alias everywhere.

### Names with spaces or capitals

If you need an alias with a space, put it in double quotes: `AS "Sub total"`. It is better to use simple lower case names with underscores, such as `sub_total`, and leave the nice wording to the report tool.

### Exercise

A table `trips` has `city`, `km` and `minutes`. For Pune (12 km, 30 minutes) and Goa (45 km, 60 minutes), show the city and the average speed in km per hour, as a column named `speed`. The results are 24 and 45.

### Solution

```sql
CREATE TABLE trips (city TEXT, km INTEGER, minutes INTEGER);
INSERT INTO trips VALUES ('Pune', 12, 30), ('Goa', 45, 60);

SELECT city, km * 60 / minutes AS speed
FROM trips;
```

Output:
```text
city | speed
Pune | 24
Goa | 45
```

The order of the steps matters with whole numbers. `km / minutes * 60` would give 0 for both rows, because `12 / 30` is already 0. Multiply first, or use a decimal.

### Key points

- List the columns you need. Keep `SELECT *` for exploring.
- An expression is worked out for each row, and `AS` names it.
- Whole number division drops the rest in several products, so multiply by 1.0 when you need decimals.
- An alias from SELECT works in ORDER BY but not in WHERE in most products.

### Questions

Question: Why is SELECT * a bad idea in application code?
Answer: It returns columns that the program does not need, which costs time and memory. It can also break the program when a column is added, removed or moved, and it can stop the database from answering from an index alone. Naming the columns makes the query clear and stable.

Question: You compute `passed / total * 100` for two integer columns and always get 0. Why, and how do you fix it?
Answer: In several databases, dividing two whole numbers gives a whole number, so any part below one becomes 0 before the multiplication. Multiply first, as in `passed * 100.0 / total`, or cast one side to a decimal type.

Question: Why can ORDER BY use an alias from the SELECT list while WHERE cannot?
Answer: In the logical order of a query, WHERE is handled before the SELECT list, so the alias does not exist yet. ORDER BY is handled after SELECT, so the alias is known. A few products are more relaxed, but portable SQL repeats the expression in WHERE or uses a subquery.

## Filtering rows with WHERE
A table may hold ten million orders, and you want the unpaid ones from one city. `WHERE` keeps the rows for which a **condition** is true and drops the rest. Good filters make a result correct, and they also make a query fast, because the database can skip rows it does not need.

### Comparison and combining

The comparisons are `=`, `<>` (not equal, also written `!=`), `<`, `<=`, `>` and `>=`. They work on numbers, text and dates. You combine conditions with `AND`, `OR` and `NOT`.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, city TEXT, status TEXT, total INTEGER
);
INSERT INTO orders VALUES
  (1, 'Pune', 'paid', 500), (2, 'Pune', 'open', 80),
  (3, 'Goa', 'open', 300), (4, 'Delhi', 'open', 950),
  (5, 'Goa', 'paid', 40);

SELECT id, city FROM orders
WHERE status = 'open' AND total >= 300;

SELECT id FROM orders
WHERE city = 'Pune' OR city = 'Goa' AND status = 'paid';

SELECT id FROM orders
WHERE (city = 'Pune' OR city = 'Goa') AND status = 'paid';
```

Output:
```text
id | city
3 | Goa
4 | Delhi
id
1
2
5
id
1
5
```

The second and third query differ only by parentheses. `AND` binds tighter than `OR`, as multiplication binds tighter than addition. So the second query means "Pune with any status, or paid orders from Goa". Order 2 is open and still appears. Whenever `AND` and `OR` meet in one condition, write the parentheses.

### Shorter ways to say common things

| Condition | Meaning |
|---|---|
| `city IN ('Pune', 'Goa')` | equal to one of the values |
| `total BETWEEN 100 AND 500` | from 100 to 500, both ends included |
| `name LIKE 'A%'` | matches a pattern |
| `phone IS NULL` | the value is missing |
| `NOT (...)` | the opposite |

`BETWEEN` includes both ends. That is easy to forget with dates and times. `BETWEEN '2026-01-01' AND '2026-01-31'` leaves out almost all of January 31 when the column also holds a time, because it stops at midnight. For times, write a half open range: `created_at >= '2026-01-01' AND created_at < '2026-02-01'`.

### Patterns with LIKE

In a `LIKE` pattern, `%` stands for any number of characters, also none, and `_` stands for exactly one.

```sql
CREATE TABLE files (name TEXT);
INSERT INTO files VALUES
  ('report1.pdf'), ('report22.pdf'), ('photo.png'), ('my_report.pdf'), ('100%.txt');

SELECT name FROM files WHERE name LIKE 'report%';
SELECT name FROM files WHERE name LIKE 'report_.pdf';
SELECT name FROM files WHERE name LIKE '%!%%' ESCAPE '!';
```

Output:
```text
name
report1.pdf
report22.pdf
name
report1.pdf
name
100%.txt
```

The last pattern looks for a real percent sign. `ESCAPE '!'` says that the character after `!` is taken as it is.

Upper and lower case differ by product. In PostgreSQL and Oracle `LIKE` is case sensitive. In SQLite it ignores the case of the letters A to Z, and in MySQL and SQL Server it depends on the settings of the column. When it matters, compare `lower(name) LIKE 'report%'`.

### Conditions on the bare column

Write conditions so that the column stands alone on one side. `price > 100 / 2` is better than `price * 2 > 100`, and a date range is better than `year(created_at) = 2026`. The result is the same, but with a bare column the database can use an index to find the rows. You will see the reason in the lessons on indexes.

### Exercise

From the `orders` table above, list the id and total of orders that are not from Delhi and have a total from 50 to 500, both included.

### Solution

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, city TEXT, status TEXT, total INTEGER
);
INSERT INTO orders VALUES
  (1, 'Pune', 'paid', 500), (2, 'Pune', 'open', 80),
  (3, 'Goa', 'open', 300), (4, 'Delhi', 'open', 950),
  (5, 'Goa', 'paid', 40);

SELECT id, total FROM orders
WHERE city <> 'Delhi' AND total BETWEEN 50 AND 500;
```

Output:
```text
id | total
1 | 500
2 | 80
3 | 300
```

Order 1 has a total of exactly 500 and stays, because `BETWEEN` includes the ends.

### Key points

- WHERE keeps only the rows whose condition is true.
- AND binds tighter than OR, so use parentheses when both appear.
- BETWEEN includes both ends. For times, use `>=` the start and `<` the next start.
- In LIKE, `%` is any number of characters and `_` is exactly one.

### Questions

Question: What does `WHERE a = 1 OR b = 2 AND c = 3` mean?
Answer: AND is evaluated before OR, so it means a = 1, or both b = 2 and c = 3. If you want either a or b together with c, you must write (a = 1 OR b = 2) AND c = 3.

Question: A monthly report uses `created_at BETWEEN '2026-03-01' AND '2026-03-31'` and misses orders. Why?
Answer: When created_at holds a time, the end value means midnight at the start of March 31, so everything later that day is left out. Use created_at >= '2026-03-01' AND created_at < '2026-04-01', which also works for months of any length.

Question: What is the difference between `%` and `_` in LIKE, and how do you search for a real percent sign?
Answer: The percent sign matches any number of characters, including none, and the underscore matches exactly one character. To search for the character itself, choose an escape character, as in LIKE '%!%%' ESCAPE '!'.

## Sorting, limiting and removing duplicates
A table has no order of its own. The rows come back in whatever way was easiest for the database, and that can change after an update, a new index or an upgrade. If the order matters, you must ask for it.

### ORDER BY

`ORDER BY` sorts the result. `ASC`, from small to large, is the default, and `DESC` turns it around. You can sort by several columns: the second one decides only when the first is equal.

```sql
CREATE TABLE players (name TEXT, team TEXT, points INTEGER);
INSERT INTO players VALUES
  ('Asha', 'Red', 40), ('Ben', 'Blue', 55), ('Chitra', 'Red', 55),
  ('Dev', 'Blue', NULL), ('Elif', 'Red', 40);

SELECT name, points FROM players
ORDER BY points DESC, name;
```

Output:
```text
name | points
Ben | 55
Chitra | 55
Asha | 40
Elif | 40
Dev | NULL
```

Ben and Chitra have equal points, so `name` decides. The direction belongs to one column: `points DESC, name` sorts the points down and the names up.

Dev has no points. Where a `NULL` lands depends on the product. PostgreSQL and Oracle treat it as larger than every value, while SQLite, MySQL and SQL Server treat it as smaller. PostgreSQL, Oracle and SQLite let you choose with `ORDER BY points DESC NULLS LAST`.

You can sort by an expression, by an alias, or by a column that you do not select. `ORDER BY 2` sorts by the second item in the SELECT list. That is quick at the keyboard and fragile in saved code, because it changes its meaning when somebody moves a column.

### Taking only some rows

`LIMIT 3` returns at most three rows. `LIMIT 3 OFFSET 6` skips six rows and returns the next three. The SQL standard writes `FETCH FIRST 3 ROWS ONLY`, which PostgreSQL and Oracle accept, and SQL Server uses `SELECT TOP (3)`.

`LIMIT` without `ORDER BY` returns some rows, not the first rows. Together they answer questions like "the two best players".

```sql
CREATE TABLE players (name TEXT, points INTEGER);
INSERT INTO players VALUES
  ('Asha', 40), ('Ben', 55), ('Chitra', 55), ('Elif', 40), ('Femi', 30);

SELECT name, points FROM players
ORDER BY points DESC, name
LIMIT 3;

SELECT name, points FROM players
ORDER BY points DESC, name
LIMIT 3 OFFSET 3;
```

Output:
```text
name | points
Ben | 55
Chitra | 55
Asha | 40
name | points
Elif | 40
Femi | 30
```

Look at the third row of the first result. Asha and Elif both have 40 points, but only Asha is shown. The extra sort by `name` makes the choice stable, so the same query gives the same answer each time. Without a **tie breaker**, page two could repeat a person from page one. If ties should both appear, you need a ranking function, which comes in the chapter on window functions.

### DISTINCT removes duplicate rows

`SELECT DISTINCT city` returns each city once. `DISTINCT` looks at the whole row of the result, not only at the first column.

```sql
CREATE TABLE visits (person TEXT, city TEXT);
INSERT INTO visits VALUES
  ('Asha', 'Goa'), ('Asha', 'Goa'), ('Ben', 'Goa'), ('Asha', 'Pune');

SELECT DISTINCT city FROM visits ORDER BY city;
SELECT DISTINCT person, city FROM visits ORDER BY person, city;
```

Output:
```text
city
Goa
Pune
person | city
Asha | Goa
Asha | Pune
Ben | Goa
```

The second query keeps three rows because the pair of person and city is what must be different. A frequent wrong idea is that `DISTINCT(person), city` would remove duplicates by person only. The parentheses do nothing there.

> If a query returns unexpected duplicates, do not reach for DISTINCT at once. Duplicates often come from a wrong join, and DISTINCT hides the mistake while the totals stay wrong.

### The cost

To sort, the database must read all matching rows first, even if you ask for only three. With an index in the right order it can skip the sort and stop early. `DISTINCT` also has a cost, since it must compare rows. So use both when the question needs them, not out of habit.

### Exercise

From a table `scores` with `name` and `points`, return the second best score value, without repeats. For the points 90, 90, 75 and 60 the answer is 75.

### Solution

```sql
CREATE TABLE scores (name TEXT, points INTEGER);
INSERT INTO scores VALUES ('Asha', 90), ('Ben', 90), ('Chitra', 75), ('Dev', 60);

SELECT DISTINCT points
FROM scores
ORDER BY points DESC
LIMIT 1 OFFSET 1;
```

Output:
```text
points
75
```

`DISTINCT` runs before `LIMIT`, so the two rows with 90 count as one value. Without it, the answer would be 90 again.

### Key points

- Without ORDER BY the order of rows is not promised, even if it always looked the same.
- Add a unique column at the end of ORDER BY so that ties and pages are stable.
- The place of NULL in a sort depends on the product, and `NULLS LAST` makes it clear where it is supported.
- DISTINCT compares the whole result row and should not be used to hide a bad join.

### Questions

Question: A query without ORDER BY has returned rows by id for a year. Can you rely on it?
Answer: No. The database may return rows in any order when you do not ask for one. The order was a side effect of the plan it used, and an update, a new index, parallel reading or an upgrade can change it. Add ORDER BY id if you need that order.

Question: What does SELECT DISTINCT a, b do?
Answer: It returns each different combination of a and b once. It does not make a unique alone, so the same a can appear several times with different values of b. To get one row for each a, use GROUP BY or a window function.

Question: Why should a paged query sort by a unique column at the end?
Answer: If the sort columns have ties, the database may order the tied rows differently in each run. A row can then appear on two pages or on none. Adding the id as the last sort column makes the order complete and repeatable.

Question: How do you find the second highest distinct salary?
Answer: Select the distinct salaries, sort them in descending order and take one row after skipping one, with LIMIT 1 OFFSET 1. Without DISTINCT, two people who share the top salary would make the answer wrong. DENSE_RANK in a window function is another way and also returns the people.
