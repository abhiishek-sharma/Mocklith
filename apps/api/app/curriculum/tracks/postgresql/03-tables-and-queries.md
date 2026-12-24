---
title: Tables, constraints and PostgreSQL's own SQL
level: basic
---

## Constraints, defaults and generated columns
An application checks its input. So does the import script, the admin tool and the service that a colleague wrote last week, each a little differently. The database is the only place that all of them pass through. Rules that must always hold belong there.

### A table with its rules

```sql
CREATE TABLE invoices (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number     text NOT NULL,
  net        numeric(12, 2) NOT NULL CHECK (net >= 0),
  tax_rate   numeric(4, 3) NOT NULL DEFAULT 0.180,
  gross      numeric(12, 2) GENERATED ALWAYS AS (net * (1 + tax_rate)) STORED,
  issued_on  date NOT NULL DEFAULT current_date,
  due_on     date NOT NULL,
  note       text,
  CONSTRAINT invoices_number_key UNIQUE (number),
  CONSTRAINT due_after_issue CHECK (due_on >= issued_on)
);
INSERT INTO invoices (number, net, issued_on, due_on)
VALUES ('A-1', 100, '2026-05-01', '2026-05-31')
RETURNING id, gross;

INSERT INTO invoices (number, net, issued_on, due_on)
VALUES ('A-2', 50, '2026-05-10', '2026-05-01');
```

The result is:

```text
 id | gross
----+--------
  1 | 118.00

ERROR:  new row for relation "invoices" violates check constraint "due_after_issue"
DETAIL:  Failing row contains (2, A-2, 50.00, 0.180, 59.00, 2026-05-10, 2026-05-01, null).
```

`gross` is a **generated column**. Nobody can write it, so it always fits the other values. Its expression may use only columns of the same row and functions that always give the same result for the same input. `STORED` means that it is kept on disk and can be indexed. PostgreSQL 18 added virtual columns, which are worked out when you read them, and made them the default if you write neither word.

A **default** is used when the insert leaves the column out. It can be a function, such as `now()` or `gen_random_uuid()`. Inserting NULL on purpose does not use the default.

### Names

If you give no name, PostgreSQL makes one from the table, the column and the kind, such as `invoices_net_check`. A name that says the rule, like `due_after_issue`, helps your program to turn an error into a friendly message. Each error also has a five character code called **SQLSTATE**. Programs should test the code and not the text.

| Code | Meaning |
|---|---|
| `23502` | NOT NULL violated |
| `23503` | foreign key violated |
| `23505` | unique violated |
| `23514` | CHECK violated |
| `40001` | serialization failure, try again |
| `40P01` | deadlock detected, try again |

### Unique and NULL

NULL values are not equal, so a unique column can hold many of them. For a pair such as `UNIQUE (user_id, deleted_at)`, this means that the rule does not hold for rows where `deleted_at` is NULL. Since version 15, `UNIQUE NULLS NOT DISTINCT` treats them as equal. In older versions, use a partial unique index, such as `CREATE UNIQUE INDEX ON users (email) WHERE deleted_at IS NULL`.

### Limits of CHECK

A `CHECK` sees one row. It cannot look into other tables. You can call a function that does so, but PostgreSQL will not check again when the other table changes, and a restore from a backup may fail. Use foreign keys, exclusion constraints or triggers for rules that cross rows or tables.

A check also passes when its result is unknown, so `CHECK (net >= 0)` allows NULL. That is why the column has `NOT NULL` as well.

### Changing constraints

```sql
ALTER TABLE invoices ADD CONSTRAINT note_short CHECK (length(note) <= 200);
ALTER TABLE invoices ALTER COLUMN note SET DEFAULT '';
ALTER TABLE invoices DROP CONSTRAINT note_short;
ALTER TABLE invoices ALTER COLUMN due_on DROP NOT NULL;
```

You cannot edit a constraint. Drop it and add the new one, both in one transaction, so that there is no moment without a rule. In PostgreSQL, changes to the schema are transactional, which is a great help. On large live tables, adding a constraint needs the two steps that the lesson on migrations shows.

### Exercise

Create a table `ratings` for products. A user can rate a product once, with 1 to 5 stars. A comment is optional, but if there is one, it must not be empty or only spaces. Show what happens with a comment of two spaces.

### Solution

```sql
CREATE TABLE ratings (
  user_id    bigint NOT NULL,
  product_id bigint NOT NULL,
  stars      smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment    text CONSTRAINT comment_not_blank CHECK (trim(comment) <> ''),
  PRIMARY KEY (user_id, product_id)
);
INSERT INTO ratings VALUES (1, 10, 5, NULL);
INSERT INTO ratings VALUES (2, 10, 4, '  ');
```

```text
ERROR:  new row for relation "ratings" violates check constraint "comment_not_blank"
DETAIL:  Failing row contains (2, 10, 4,   ).
```

The first insert works, because the check on a NULL comment is unknown, and that passes. Here this is exactly what you want.

### Key points

- A generated column is calculated from its row and cannot get out of step.
- Give important constraints names, and test the SQLSTATE code in programs.
- UNIQUE allows many NULL values unless you write NULLS NOT DISTINCT or use a partial index.
- A CHECK sees one row and passes when the result is unknown.

### Questions

Question: How can you allow an email to be used again after an account was soft deleted, but only once among active accounts?
Answer: Create a partial unique index: CREATE UNIQUE INDEX ON users (email) WHERE deleted_at IS NULL. It covers only active accounts. A normal unique constraint on email would block the reuse, and one on (email, deleted_at) would not prevent two active accounts, because NULL values are not equal.

Question: Which SQLSTATE do you handle in the application for a duplicate email, and why not read the message text?
Answer: 23505, unique violation, together with the constraint name. The text of the message can change with the version and the language of the server, while the code is stable.

Question: Can a CHECK constraint compare a value with another table?
Answer: Not directly, because subqueries are not allowed in it. A function could hide such a query, but the check is not repeated when the other table changes, so the rule is not guaranteed. Use a foreign key, an exclusion constraint or a trigger.

## Foreign keys, deferred checks and exclusion constraints
A meeting room must not be booked twice for the same time. A unique constraint cannot say this, because 9:00 to 11:00 and 10:00 to 12:00 are different values that still clash. PostgreSQL has a constraint for exactly this problem. This lesson covers the rules that reach beyond one row.

### Foreign keys in detail

```sql
CREATE TABLE authors (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE books (
  id        int PRIMARY KEY,
  title     text NOT NULL,
  author_id int NOT NULL REFERENCES authors (id) ON DELETE RESTRICT,
  editor_id int REFERENCES authors (id) ON DELETE SET NULL
);
CREATE INDEX ON books (author_id);
CREATE INDEX ON books (editor_id);

INSERT INTO authors VALUES (1, 'Rao'), (2, 'Kim');
INSERT INTO books VALUES (1, 'Maps', 1, 2);
DELETE FROM authors WHERE id = 2;
SELECT * FROM books;
DELETE FROM authors WHERE id = 1;
```

The result is:

```text
 id | title | author_id | editor_id
----+-------+-----------+-----------
  1 | Maps  |         1 |      NULL

ERROR:  update or delete on table "authors" violates foreign key constraint "books_author_id_fkey" on table "books"
DETAIL:  Key (id)=(1) is still referenced from table "books".
```

The choices are `NO ACTION` (the default), `RESTRICT`, `CASCADE`, `SET NULL` and `SET DEFAULT`. `NO ACTION` and `RESTRICT` both refuse. The difference is the time: `NO ACTION` can be checked at the end of the transaction, and `RESTRICT` cannot.

PostgreSQL does **not** create an index on the referencing column. Without one, each delete of an author reads the whole table `books`. This is the most common cause of a slow delete. Create the index yourself, unless the parent rows are never deleted or changed and you never join from that side.

The target of a foreign key must be a primary key or have a unique constraint.

### Checking at the end of the transaction

Sometimes a rule is broken for a moment. Two rows swap their positions, or two tables point at each other. A **deferrable** constraint can wait until the commit.

```sql
CREATE TABLE steps (
  id  int PRIMARY KEY,
  pos int NOT NULL,
  CONSTRAINT steps_pos_key UNIQUE (pos) DEFERRABLE INITIALLY IMMEDIATE
);
INSERT INTO steps VALUES (1, 1), (2, 2);

BEGIN;
SET CONSTRAINTS steps_pos_key DEFERRED;
UPDATE steps SET pos = 2 WHERE id = 1;
UPDATE steps SET pos = 1 WHERE id = 2;
COMMIT;
SELECT * FROM steps ORDER BY pos;
```

The result is:

```text
 id | pos
----+-----
  2 |   1
  1 |   2
```

After the first update, both rows have position 2, and only the second makes them different again. `INITIALLY IMMEDIATE` means that the check normally happens at once, and the transaction asks for the delay. Unique, primary key, foreign key and exclusion constraints can be deferrable. `CHECK` and `NOT NULL` cannot. A deferrable unique constraint cannot be used by `ON CONFLICT`.

### Exclusion constraints

An **exclusion constraint** says: for any two rows, not all of these comparisons may be true. With a range and the overlap operator `&&`, this forbids double bookings.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE bookings (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room   text NOT NULL,
  during tstzrange NOT NULL,
  CONSTRAINT no_double_booking EXCLUDE USING gist (room WITH =, during WITH &&)
);
INSERT INTO bookings (room, during) VALUES
  ('Oak', '[2026-05-01 09:00+00, 2026-05-01 11:00+00)'),
  ('Oak', '[2026-05-01 11:00+00, 2026-05-01 12:00+00)'),
  ('Elm', '[2026-05-01 10:00+00, 2026-05-01 12:00+00)');

INSERT INTO bookings (room, during)
VALUES ('Oak', '[2026-05-01 10:30+00, 2026-05-01 10:45+00)');
```

The result is:

```text
ERROR:  conflicting key value violates exclusion constraint "no_double_booking"
DETAIL:  Key (room, during)=(Oak, [10:30, 10:45)) conflicts with
  existing key (room, during)=(Oak, [09:00, 11:00)).   (times shortened)
```

Read the constraint as "no two rows with the same room and overlapping times". It is enforced by a **GiST index**, which can compare ranges. The extension `btree_gist` teaches that index the plain `=` for text and numbers. The booking at 11:00 is fine, because the ranges are half open.

This is safe when a hundred people book at the same moment. A check in the application with a `SELECT` first is not. Add `WHERE (NOT cancelled)` to the constraint when cancelled bookings should not block a room. PostgreSQL 18 also lets you write `WITHOUT OVERLAPS` in a primary key or unique constraint for the same purpose.

### Rules over many rows

"At most three open loans per member" cannot be written as a constraint. Two ways work. Lock the member row first with `SELECT ... FOR UPDATE`, count, and then insert, so that all loans of one member go one after another. Or give each loan a slot number from 1 to 3 with `UNIQUE (member_id, slot)` for open loans.

### Exercise

Prices of a product are valid for a period. Create a table `product_prices` in which two periods of the same product cannot overlap. Add a price of 10 for the year 2026 up to June 30 and a price of 12 from July 1 without an end. Then read the price on 2026-08-15.

### Solution

```sql
CREATE TABLE product_prices (
  product_id int NOT NULL,
  price      numeric(10, 2) NOT NULL,
  valid      daterange NOT NULL,
  EXCLUDE USING gist (product_id WITH =, valid WITH &&)
);
INSERT INTO product_prices VALUES
  (1, 10, '[2026-01-01, 2026-07-01)'), (1, 12, '[2026-07-01,)');

SELECT price FROM product_prices
WHERE product_id = 1 AND valid @> date '2026-08-15';
```

```text
 price
-------
 12.00
```

The query can return at most one row, because the constraint guarantees it. Nobody needs `ORDER BY ... LIMIT 1` to be safe.

### Key points

- PostgreSQL does not index foreign key columns for you, and slow deletes are the usual sign.
- DEFERRABLE constraints can be checked at the commit.
- An exclusion constraint with a range and && makes overlapping bookings impossible.
- Rules that count rows need a lock on a parent row or a clever key.

### Questions

Question: How do you prevent double bookings of a room in PostgreSQL?
Answer: Store the time as a tstzrange and add an exclusion constraint with the room compared by = and the range by &&, using a GiST index and the btree_gist extension. The database then refuses overlaps, also when requests arrive at the same moment, which a check in the application cannot guarantee.

Question: Deleting a few rows from a small parent table takes minutes. What do you look for?
Answer: Large child tables with a foreign key to it and no index on the referencing column. For each deleted row, PostgreSQL searches the child table, and without an index that is a full scan. Create the index with CREATE INDEX CONCURRENTLY.

Question: What does DEFERRABLE INITIALLY DEFERRED do?
Answer: The constraint is checked at the commit and not after each statement. This allows a temporary violation inside the transaction, such as two rows that swap a unique position, or two tables that refer to each other. The price is that errors appear only at the commit.

Question: What is the difference between NO ACTION and RESTRICT?
Answer: Both refuse to delete a parent that still has children. NO ACTION is checked at the end of the statement, or at the commit if the constraint is deferred, so another action may have removed the children by then. RESTRICT is checked at once and cannot be deferred.

## Writing data: RETURNING, ON CONFLICT and changes in a CTE
A good statement does its job in one trip to the server: it changes rows, tells you what it changed, and does not break when somebody else writes at the same time. PostgreSQL has strong tools for this.

### RETURNING

`INSERT`, `UPDATE`, `DELETE` and, since version 17, `MERGE` can return the rows they touched. You get the new id without a second query.

```sql
CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0));
INSERT INTO stock VALUES ('pen', 5), ('cup', 1);

UPDATE stock SET qty = qty - 1 WHERE sku = 'cup' AND qty >= 1 RETURNING sku, qty;
UPDATE stock SET qty = qty - 1 WHERE sku = 'cup' AND qty >= 1 RETURNING sku, qty;
```

Output:
```text
sku | qty
cup | 0
sku | qty
```

The second update finds nothing left, and the empty result tells the program that the item is sold out. In PostgreSQL 18 you can also return the values before the change, with `old.qty` and `new.qty`.

### ON CONFLICT

An upsert inserts a row or changes the existing one, in one step that is safe under load.

```sql
CREATE TABLE page_views (
  page text, day text, views int NOT NULL DEFAULT 1, PRIMARY KEY (page, day)
);
INSERT INTO page_views (page, day) VALUES ('/home', '2026-05-01')
ON CONFLICT (page, day) DO UPDATE SET views = page_views.views + 1;
INSERT INTO page_views (page, day) VALUES ('/home', '2026-05-01')
ON CONFLICT (page, day) DO UPDATE SET views = page_views.views + 1;

SELECT * FROM page_views;
```

Output:
```text
page | day | views
/home | 2026-05-01 | 2
```

- The columns after `ON CONFLICT` must match a unique constraint or unique index. For a partial index, repeat its `WHERE`.
- `excluded` is the row you tried to insert.
- `DO NOTHING` skips the row. `RETURNING` then returns nothing for it, because no row was touched. A program that needs the id must run a `SELECT` after it.
- One statement cannot change the same row twice. If your list contains the key two times, you get the error `ON CONFLICT DO UPDATE command cannot affect row a second time`. Remove duplicates first, for example with `DISTINCT ON`.
- Each attempt takes a number from the identity sequence, so upserts make many gaps in the ids.

### UPDATE with FROM and DELETE with USING

To change rows with values from another table, PostgreSQL has its own form of a join.

```sql
CREATE TABLE accounts (id int PRIMARY KEY, plan text, seats int);
CREATE TABLE changes (account_id int, new_seats int);
INSERT INTO accounts VALUES (1, 'pro', 5), (2, 'pro', 3);
INSERT INTO changes VALUES (1, 8);

UPDATE accounts AS a
SET seats = c.new_seats
FROM changes AS c
WHERE c.account_id = a.id;

SELECT * FROM accounts ORDER BY id;
```

Output:
```text
id | plan | seats
1 | pro | 8
2 | pro | 3
```

Do not repeat the table `accounts` in `FROM`, or you join it with itself. If several rows of `changes` fit one account, one of them wins, and you cannot say which. `DELETE FROM a USING b WHERE a.id = b.a_id` works in the same way.

### Changes inside a CTE

A CTE in PostgreSQL can hold a change with `RETURNING`. This moves rows in one atomic statement.

```sql
CREATE TABLE jobs (id int PRIMARY KEY, state text NOT NULL);
CREATE TABLE jobs_archive (id int PRIMARY KEY, state text, archived_at timestamptz);
INSERT INTO jobs VALUES (1, 'done'), (2, 'open'), (3, 'done');

WITH moved AS (
  DELETE FROM jobs WHERE state = 'done' RETURNING id, state
)
INSERT INTO jobs_archive
SELECT id, state, now() FROM moved
RETURNING id, state;
```

The result is:

```text
 id | state
----+-------
  1 | done
  3 | done
```

All parts of such a statement see the **same snapshot**, the state before it began. A `SELECT` on `jobs` in the same statement would still show the deleted rows. Use the `RETURNING` data to pass results between the parts.

### Large changes in batches

An update of ten million rows in one statement holds row locks for a long time, writes a lot of WAL and leaves ten million dead rows. Go in steps:

```sql
WITH batch AS (
  SELECT id FROM jobs
  WHERE state = 'open'
  ORDER BY id
  LIMIT 5000
)
UPDATE jobs SET state = 'queued'
FROM batch WHERE jobs.id = batch.id;
```

Repeat until no row is changed, with a commit after each step and a short pause.

### Exercise

`tags(id, name)` has a unique name and contains 'sql'. Write one statement that makes sure 'sql' and 'index' exist, and that returns the id and name of both, also of the one that was there.

### Solution

```sql
CREATE TABLE tags (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE
);
INSERT INTO tags (name) VALUES ('sql');

WITH wanted (name) AS (VALUES ('sql'), ('index')),
added AS (
  INSERT INTO tags (name)
  SELECT name FROM wanted
  ON CONFLICT (name) DO NOTHING
  RETURNING id, name
)
SELECT id, name FROM added
UNION ALL
SELECT t.id, t.name FROM tags t JOIN wanted w ON w.name = t.name
ORDER BY name;
```

```text
 id | name
----+-------
  3 | index
  1 | sql
```

The second part reads the state before the insert, so each tag appears once. The id of `index` is not 2, because the skipped `sql` used up a number. A tag that another session adds at the same moment can be missing from the result, so a careful program tries once more.

### Key points

- RETURNING gives you changed rows without a second query, and an empty result tells you that nothing matched.
- ON CONFLICT needs a unique constraint and cannot touch one row twice.
- UPDATE ... FROM must match each target row at most once.
- All parts of a statement with changes in a CTE see the same snapshot.

### Questions

Question: Why does INSERT ... ON CONFLICT DO NOTHING RETURNING id sometimes return no row?
Answer: RETURNING gives only rows that were inserted or updated. When the row already exists, DO NOTHING touches nothing, so nothing is returned. Select the row afterwards, or combine both in one statement with a CTE and UNION ALL.

Question: How do you move old rows from one table to another without losing any?
Answer: Use a CTE with DELETE ... RETURNING and insert its result into the archive table, in one statement. It is atomic, so a row is never lost or in both tables. For many rows, limit it to a few thousand per step.

Question: What does the error "ON CONFLICT DO UPDATE command cannot affect row a second time" mean?
Answer: The list of rows in the insert contains the same key more than once, so one statement would update the same row twice. Remove the duplicates from the input first, for example with DISTINCT ON the key and an order that keeps the newest.

## Query tools that PostgreSQL adds to SQL
Standard SQL solves most questions, but some solutions are long. PostgreSQL has a few additions that turn twenty lines into three. Learn them well, and know that other databases may not have them.

### DISTINCT ON: the first row per group

`SELECT DISTINCT ON (customer) ...` keeps the first row for each customer, in the order that you give.

```sql
CREATE TABLE orders (id int, customer text, day date, total int);
INSERT INTO orders VALUES
  (1, 'Asha', '2026-01-05', 40), (2, 'Asha', '2026-02-01', 25),
  (3, 'Ben', '2026-01-20', 90);

SELECT DISTINCT ON (customer) customer, day, total
FROM orders
ORDER BY customer, day DESC, id DESC;
```

The result is:

```text
 customer |    day     | total
----------+------------+-------
 Asha     | 2026-02-01 |    25
 Ben      | 2026-01-20 |    90
```

The `ORDER BY` must begin with the columns in `DISTINCT ON`. What follows decides which row is first. To sort the final result in another way, wrap the query. For two or more rows per group, use `ROW_NUMBER` or the next tool.

### LATERAL: a subquery for each row

A normal subquery in `FROM` cannot see the other tables. With `LATERAL` it can. It runs for each row on its left.

```sql
CREATE TABLE teams (id int PRIMARY KEY, name text);
CREATE TABLE goals (team_id int, player text, n int);
INSERT INTO teams VALUES (1, 'Red'), (2, 'Blue'), (3, 'Green');
INSERT INTO goals VALUES
  (1, 'Asha', 9), (1, 'Ben', 4), (1, 'Dev', 7), (2, 'Elif', 3);

SELECT t.name, g.player, g.n
FROM teams t
LEFT JOIN LATERAL (
  SELECT player, n
  FROM goals
  WHERE team_id = t.id
  ORDER BY n DESC
  LIMIT 2
) AS g ON true
ORDER BY t.id, g.n DESC;
```

The result is:

```text
 name  | player |  n
-------+--------+------
 Red   | Asha   |    9
 Red   | Dev    |    7
 Blue  | Elif   |    3
 Green | NULL   | NULL
```

This is the top two per group. With an index on `(team_id, n DESC)`, it reads two entries per team, even if each team has millions of rows. `ON true` is needed because the condition is already inside. `LEFT JOIN` keeps the Green team, which has no goals. `CROSS JOIN LATERAL` would drop it.

`LATERAL` is also useful to name a calculation once and use it several times: `CROSS JOIN LATERAL (SELECT price * qty AS amount) AS x`.

### Aggregates with more control

```sql
CREATE TABLE sales (city text, seller text, amount int);
INSERT INTO sales VALUES
  ('Pune', 'Asha', 50), ('Pune', 'Ben', 20), ('Pune', 'Asha', 90),
  ('Goa', 'Dev', 30), ('Goa', 'Dev', 10);

SELECT city,
       count(*) FILTER (WHERE amount >= 30) AS big,
       string_agg(DISTINCT seller, ', ' ORDER BY seller) AS sellers,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY amount) AS median,
       mode() WITHIN GROUP (ORDER BY seller) AS most_frequent,
       (array_agg(seller ORDER BY amount DESC))[1] AS top_sale_by
FROM sales
GROUP BY city
ORDER BY city;
```

The result is:

```text
 city | big |  sellers  | median | most_frequent | top_sale_by
------+-----+-----------+--------+---------------+-------------
 Goa  |   1 | Dev       |     20 | Dev           | Dev
 Pune |   2 | Asha, Ben |     50 | Asha          | Asha
```

- `FILTER` limits the rows for one aggregate.
- `string_agg` and `array_agg` collect values, with an order.
- `percentile_cont(0.5)` is the median. `percentile_disc` returns a value that really occurs.
- The last line takes the seller of the largest sale, without a window function.

`GROUP BY ROLLUP`, `CUBE` and `GROUPING SETS` add subtotals, as in other large databases.

### VALUES, and tables from functions

`VALUES` can stand alone as a small table: `SELECT * FROM (VALUES (1, 'low'), (2, 'high')) AS v(id, label)`. It is good for tests and for joining with a short list.

Functions that return rows go into `FROM`, such as `generate_series`, `unnest` and `regexp_split_to_table`. `WITH ORDINALITY` adds the position of each row: `FROM unnest(tags) WITH ORDINALITY AS t(tag, pos)`.

### CTEs that are merged or kept

PostgreSQL merges a CTE into the query if it is used once, has no side effects and is not recursive. A filter outside then reaches the table and its index. `AS MATERIALIZED` forces it to be worked out on its own first. Use that when an expensive part is used several times, or to hold the planner back from a bad choice.

### Sampling

`SELECT * FROM big TABLESAMPLE SYSTEM (1)` reads about one percent of the pages of a table. It gives a quick look at a huge table, but the rows are not a fair random sample, since they come in whole pages. `BERNOULLI (1)` is fair and reads the whole table.

### Exercise

`readings(sensor, at, value)` holds: s1 at 1 is 20, s1 at 5 is 22, s2 at 3 is 9. The table `sensors(name)` has s1, s2 and s3. Show the newest value of every sensor, also of s3, which has none.

### Solution

```sql
CREATE TABLE sensors (name text PRIMARY KEY);
CREATE TABLE readings (sensor text, at int, value int);
INSERT INTO sensors VALUES ('s1'), ('s2'), ('s3');
INSERT INTO readings VALUES ('s1', 1, 20), ('s1', 5, 22), ('s2', 3, 9);

SELECT s.name, r.at, r.value
FROM sensors s
LEFT JOIN LATERAL (
  SELECT at, value FROM readings
  WHERE sensor = s.name ORDER BY at DESC LIMIT 1
) AS r ON true
ORDER BY s.name;
```

```text
 name |  at  | value
------+------+-------
 s1   |    5 |    22
 s2   |    3 |     9
 s3   | NULL |  NULL
```

With a few sensors, millions of readings and an index on `(sensor, at DESC)`, this needs one short index lookup per sensor. `DISTINCT ON` over the readings would read far more, and it would not show s3.

### Key points

- DISTINCT ON keeps the first row per group in the order you give.
- LATERAL lets a subquery use the current row, which gives a fast top N per group.
- FILTER, ordered aggregates and percentile_cont replace many CASE expressions.
- A CTE used once is merged into the query unless you write MATERIALIZED.

### Questions

Question: What does DISTINCT ON do, and what must you watch?
Answer: It returns one row for each value of the listed expressions, namely the first in the sort order. So ORDER BY must start with these expressions and continue with the columns that decide which row wins. Without a full order, the chosen row is not predictable.

Question: When is a LATERAL join better than a window function for the top N per group?
Answer: When there are few groups with many rows each, and an index on the group and the sort column exists. LATERAL with LIMIT reads only N index entries for each group, while the window function must number all rows. With many small groups, the window function is usually better.

Question: Did CTEs always act as an optimization barrier in PostgreSQL?
Answer: Before version 12, every CTE was worked out separately. Since then, a CTE that is used once, has no side effects and is not recursive is merged into the outer query. MATERIALIZED and NOT MATERIALIZED let you choose.
