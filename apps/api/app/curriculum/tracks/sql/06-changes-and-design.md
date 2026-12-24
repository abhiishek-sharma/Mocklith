---
title: Changing data and designing tables
level: intermediate
---

## Inserting, updating and deleting rows
Reading is safe. Changing is not: one forgotten line can overwrite a whole table in a second. This lesson shows the three statements that change rows, and the habits that keep you out of trouble.

### INSERT

You already know `INSERT ... VALUES`. Always name the columns. Without the list, the statement breaks when a column is added, or puts values into the wrong ones. Columns that you leave out get their default value, or NULL.

You can also insert the result of a query. This is the way to copy or archive rows without sending them through your program.

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY, status TEXT DEFAULT 'open', total INTEGER
);
CREATE TABLE old_orders (id INTEGER PRIMARY KEY, total INTEGER);
INSERT INTO orders (total) VALUES (40), (90);
INSERT INTO orders (status, total) VALUES ('closed', 15);

INSERT INTO old_orders (id, total)
SELECT id, total FROM orders WHERE status = 'closed';

SELECT * FROM orders;
SELECT * FROM old_orders;
```

Output:
```text
id | status | total
1 | open | 40
2 | open | 90
3 | closed | 15
id | total
3 | 15
```

One `INSERT` with many rows is much faster than many inserts with one row, because the database does the fixed work of a statement only once. For very large loads, use the bulk loader of your product, such as `COPY` in PostgreSQL or `LOAD DATA` in MySQL.

### UPDATE

`UPDATE` names the table, `SET` gives the new values and `WHERE` chooses the rows. The right side of `SET` sees the **old** values of the row, for all columns.

```sql
CREATE TABLE stock (item TEXT PRIMARY KEY, qty INTEGER, price INTEGER);
INSERT INTO stock VALUES ('pen', 10, 5), ('cup', 0, 40), ('mat', 3, 25);

UPDATE stock
SET qty = qty - 1,
    price = price + 1
WHERE item = 'pen'
RETURNING item, qty, price;

UPDATE stock SET price = price / 2 WHERE qty = 0;

SELECT * FROM stock ORDER BY item;
```

Output:
```text
item | qty | price
pen | 9 | 6
item | qty | price
cup | 0 | 20
mat | 3 | 25
pen | 9 | 6
```

`RETURNING` gives back the changed rows, so you do not need a second query. PostgreSQL and SQLite have it, SQL Server has `OUTPUT` for the same job, and MySQL has nothing like it.

To set values from another table, a correlated subquery works in every product: `SET price = (SELECT new_price FROM changes c WHERE c.item = stock.item)`. Be careful. Rows without a partner get NULL, so add a `WHERE EXISTS` with the same condition. PostgreSQL, SQL Server and SQLite also allow `UPDATE ... SET ... FROM changes c WHERE c.item = stock.item`, and MySQL allows a join after `UPDATE`.

### DELETE and TRUNCATE

`DELETE FROM stock WHERE qty = 0` removes rows. Without `WHERE` it removes all of them. To empty a big table, `TRUNCATE TABLE logs` is much faster, because it drops the storage rather than visiting each row.

| Question | DELETE | TRUNCATE | DROP TABLE |
|---|---|---|---|
| Removes | chosen rows | all rows | rows and the table itself |
| WHERE possible | yes | no | no |
| Row triggers run | yes | no | no |
| Can be rolled back | yes | PostgreSQL and SQL Server yes, MySQL and Oracle no | depends in the same way |

Many systems do not delete at all. They set a column `deleted_at` and hide such rows, which is called a **soft delete**. You can restore a row, and history stays. The price is that every query must remember the filter, unique rules must ignore deleted rows, and privacy laws may still require a real delete.

### Habits that prevent accidents

1. Write the `WHERE` first as a `SELECT`, look at the rows and the count, and then turn it into an `UPDATE` or `DELETE`.
2. On a server, start a transaction with `BEGIN`, run the change, check the number of rows, and then `COMMIT` or `ROLLBACK`.
3. Never run a change on production by typing from memory. Have a second person read it.
4. Change huge tables in batches, for example 5000 rows at a time. One statement over fifty million rows holds locks for a long time and is slow to undo.

### Exercise

`accounts(id, plan, credits)` has (1, 'free', 5), (2, 'pro', 50), (3, 'free', 0). Give every free account 10 more credits, delete accounts on the plan 'pro', and show what remains.

### Solution

```sql
CREATE TABLE accounts (id INTEGER PRIMARY KEY, plan TEXT, credits INTEGER);
INSERT INTO accounts VALUES (1, 'free', 5), (2, 'pro', 50), (3, 'free', 0);

UPDATE accounts SET credits = credits + 10 WHERE plan = 'free';
DELETE FROM accounts WHERE plan = 'pro';

SELECT * FROM accounts ORDER BY id;
```

Output:
```text
id | plan | credits
1 | free | 15
3 | free | 10
```

`credits = credits + 10` works from the current value inside the database. Reading the value into a program, adding there and writing it back can lose a change made by somebody else in between.

### Key points

- Name the columns in every INSERT, and use INSERT ... SELECT to copy rows.
- In UPDATE, the right side of SET sees the old values.
- Test the WHERE of a change with a SELECT first, and use a transaction.
- DELETE removes chosen rows, TRUNCATE empties the table, and DROP removes the table.

### Questions

Question: What is the difference between DELETE, TRUNCATE and DROP?
Answer: DELETE removes the rows that match a condition and runs row triggers. TRUNCATE removes all rows at once by releasing the storage, so it is fast and cannot filter. DROP removes the table itself with its data and indexes. Whether TRUNCATE can be rolled back depends on the product.

Question: You ran an UPDATE and forgot the WHERE. What do you do?
Answer: If the transaction is still open, roll it back. If it is committed, stop further damage, find the time of the mistake and restore the old values from a backup or a point in time copy of the table. For the future, use a transaction and check the row count before the commit.

Question: How do you delete ten million old rows without hurting a live system?
Answer: In batches: delete a few thousand rows chosen by the key, commit, pause and repeat. Each step holds locks for a short time and keeps the log small. If the table is partitioned by date, dropping an old partition is far cheaper.

Question: What are the drawbacks of soft deletes?
Answer: Every query must filter out the deleted rows, and one that forgets shows wrong data. The table and its indexes keep growing, and unique constraints need a condition so that a deleted email can be used again. Laws that give people a right to erasure may still need a real delete.

## Upserts and MERGE
A program receives prices from a supplier each night. Some products are new and some exist. For each one you must insert or update. Checking first with a `SELECT` and then deciding looks fine in a test and fails in production.

### Why check first is not safe

Two workers process the same new product. Both select, both find nothing, and both insert. One fails with a duplicate key, or, without a unique key, you now have two rows. The time between the check and the write is the problem. This is called a **race condition**.

An **upsert** is one statement that inserts a row, or updates it if it already exists. The database does the check and the write together. It needs a unique key that decides what "already exists" means.

### ON CONFLICT

PostgreSQL and SQLite use `ON CONFLICT`.

```sql
CREATE TABLE prices (
  sku   TEXT PRIMARY KEY,
  price INTEGER NOT NULL,
  seen  INTEGER NOT NULL DEFAULT 1
);
INSERT INTO prices (sku, price) VALUES ('A1', 100), ('B2', 50);

INSERT INTO prices (sku, price) VALUES ('B2', 55), ('C3', 10)
ON CONFLICT (sku) DO UPDATE
SET price = excluded.price,
    seen = prices.seen + 1;

INSERT INTO prices (sku, price) VALUES ('A1', 999)
ON CONFLICT (sku) DO NOTHING;

SELECT * FROM prices ORDER BY sku;
```

Output:
```text
sku | price | seen
A1 | 100 | 1
B2 | 55 | 2
C3 | 10 | 1
```

`ON CONFLICT (sku)` names the column with the unique key. `excluded` is the row that you tried to insert. `prices.seen` is the value that is already stored. `DO NOTHING` keeps the old row and reports no error, which is useful when the same message may arrive twice.

You can add a condition: `DO UPDATE SET ... WHERE excluded.price <> prices.price` skips rows that would not change. This saves writes and triggers.

### The other dialects

MySQL writes `INSERT ... ON DUPLICATE KEY UPDATE price = VALUES(price)`, and newer versions prefer an alias for the new row. It reacts to any unique key of the table, not to one that you name. MySQL also has `REPLACE`, and SQLite has `INSERT OR REPLACE`. These are different: they **delete** the old row and insert a new one. Columns that you did not give are lost and go back to their defaults, and rows that depend on the old one may be deleted too.

```sql
CREATE TABLE prices (
  sku TEXT PRIMARY KEY, price INTEGER, note TEXT DEFAULT 'none'
);
INSERT INTO prices VALUES ('A1', 100, 'ask the boss');

INSERT OR REPLACE INTO prices (sku, price) VALUES ('A1', 120);

SELECT * FROM prices;
```

Output:
```text
sku | price | note
A1 | 120 | none
```

The note is gone. Nobody asked for that.

### MERGE

The SQL standard has `MERGE`. It compares a target table with a source and says what to do in each case. SQL Server and Oracle have had it for a long time, and PostgreSQL since version 15.

```sql
MERGE INTO prices AS t
USING new_prices AS s
  ON t.sku = s.sku
WHEN MATCHED AND s.price IS NULL THEN DELETE
WHEN MATCHED THEN UPDATE SET price = s.price
WHEN NOT MATCHED THEN INSERT (sku, price) VALUES (s.sku, s.price);
```

It fits loads where the source is a whole table and you need inserts, updates and deletes in one step. The source must not match one target row twice, or the statement fails. `MERGE` does not protect against two sessions that insert the same new key at the same moment. One of them can still get a duplicate key error. For single rows under heavy traffic in PostgreSQL, `ON CONFLICT` is the safer tool.

### Idempotent writes

Networks fail, and programs send a request again. An operation is **idempotent** when doing it twice has the same effect as doing it once. An upsert with a fixed value (`price = 55`) is idempotent. One that adds (`seen = seen + 1`) is not. To make adding safe, store the id of each request in a table with a unique key, and use `DO NOTHING` when it was already there.

### Exercise

`counters(page, views)` holds ('home', 5). Record one more view for 'home' and the first view for 'about' with one statement form that works for both.

### Solution

```sql
CREATE TABLE counters (page TEXT PRIMARY KEY, views INTEGER NOT NULL);
INSERT INTO counters VALUES ('home', 5);

INSERT INTO counters (page, views) VALUES ('home', 1), ('about', 1)
ON CONFLICT (page) DO UPDATE SET views = counters.views + excluded.views;

SELECT * FROM counters ORDER BY page;
```

Output:
```text
page | views
about | 1
home | 6
```

Using `excluded.views` in place of a fixed 1 lets the same statement add larger numbers, so a program can collect views and write them in groups.

### Key points

- "Select first, then insert or update" has a race condition between two sessions.
- An upsert needs a unique key and does the check and the write in one step.
- `INSERT OR REPLACE` and MySQL's `REPLACE` delete the old row, so other columns are lost.
- MERGE handles whole tables with inserts, updates and deletes.

### Questions

Question: Why is it not safe to check with SELECT whether a row exists and then insert it?
Answer: Another session can insert the same key between the two statements. Then you get a duplicate key error, or duplicate rows if there is no unique key. A unique constraint with an upsert lets the database do both in one atomic step.

Question: What does `excluded` mean in an ON CONFLICT clause?
Answer: It is the row that the INSERT wanted to add but could not because of the conflict. SET price = excluded.price takes the new value, while the table name refers to the row that is already stored.

Question: Why can INSERT OR REPLACE lose data?
Answer: It removes the existing row and inserts a new one. Columns that are not in the insert get their default values, and foreign keys with cascade may delete rows that pointed to it. An upsert with DO UPDATE changes only the columns that you name.

Question: A payment message may be delivered twice. How do you make sure it is booked once?
Answer: Give each message a unique id and store it in a table with a unique constraint, in the same transaction as the booking. If the insert of the id conflicts, the message was handled before, and you skip the booking. This makes the handling idempotent.

## Creating tables with constraints
Every program that writes to your database can have a bug. If the database itself refuses wrong data, a bug becomes an error message and not a silent mess that you find a year later. The rules you give a table are called **constraints**.

### The constraints

| Constraint | Rule |
|---|---|
| `NOT NULL` | there must be a value |
| `UNIQUE` | no two rows with the same value |
| `PRIMARY KEY` | unique and not null, and the identity of the row |
| `FOREIGN KEY` | the value must exist in another table |
| `CHECK (...)` | a condition on the row must not be false |
| `DEFAULT value` | not a rule, but the value used when none is given |

```sql
CREATE TABLE bookings (
  id        INTEGER PRIMARY KEY,
  room      TEXT    NOT NULL,
  day       TEXT    NOT NULL,
  guests    INTEGER NOT NULL CHECK (guests BETWEEN 1 AND 8),
  status    TEXT    NOT NULL DEFAULT 'held'
            CHECK (status IN ('held', 'confirmed', 'cancelled')),
  price     INTEGER NOT NULL,
  discount  INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT discount_fits CHECK (discount >= 0 AND discount <= price),
  CONSTRAINT one_booking_per_day UNIQUE (room, day)
);
INSERT INTO bookings (room, day, guests, price) VALUES ('Oak', '2026-05-01', 2, 80);
INSERT OR IGNORE INTO bookings (room, day, guests, price)
VALUES ('Oak', '2026-05-01', 4, 90);

SELECT id, room, day, guests, status, discount FROM bookings;
```

Output:
```text
id | room | day | guests | status | discount
1 | Oak | 2026-05-01 | 2 | held | 0
```

A constraint on one column can stand next to it. A rule about several columns stands at the end. `UNIQUE (room, day)` means that the pair is unique: the same room on another day is fine. The second insert breaks this rule. `OR IGNORE` is a SQLite form that skips the row without an error, so that you can see the result here. A normal `INSERT` would fail.

Give important constraints a name. The name appears in the error message and helps your program to show a friendly text.

### NULL and CHECK

A `CHECK` rejects a row only when the condition is **false**. If a value is NULL, the condition is unknown, and the row is accepted. So `CHECK (guests > 0)` allows a missing number of guests. Combine it with `NOT NULL` when a value is required.

### Default to NOT NULL

For each column, ask: can this really be unknown? If not, write `NOT NULL`. Each column that allows NULL needs care in every query, as you have seen. A `DEFAULT` is good when there is one true starting value, such as a status. Do not use a default to hide missing data, such as the birthday 1900-01-01.

### Generated values

- **Automatic ids.** The standard form is `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`. Gaps in the numbers are normal, for example after a rollback. Do not use such an id as an invoice number that must have no gaps.
- **Generated columns** are calculated from others: `total INTEGER GENERATED ALWAYS AS (qty * price) STORED`. They can never get out of step, because nobody can write them directly.

### Changing a table

`ALTER TABLE` changes an existing table.

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
INSERT INTO users (name) VALUES ('Asha'), ('Ben');

ALTER TABLE users ADD COLUMN country TEXT NOT NULL DEFAULT 'IN';
ALTER TABLE users RENAME COLUMN name TO full_name;

SELECT * FROM users;
```

Output:
```text
id | full_name | country
1 | Asha | IN
2 | Ben | IN
```

The new column is `NOT NULL`, so existing rows need a value, and the default gives it to them. On a big live table, some changes lock the table or rewrite every row. Test the change on a copy of the same size first. Keep every change in a file with a number, called a **migration**, and store it with your code. Then each environment gets the same changes in the same order.

### Names

Use lower case with underscores. Choose singular or plural table names and stay with it. Name a foreign key after the table it points at, such as `customer_id`. Add the unit when it is not clear: `weight_grams`, `price_cents`. Avoid words that SQL uses, such as `order` and `user`.

### Exercise

Create a table `seats` for a theater. A seat has a `show_id`, a `row_letter` and a `seat_number` from 1 to 40. The same seat cannot exist twice for one show. The `state` is 'free' or 'sold', and it is free at first. Add one seat and show it.

### Solution

```sql
CREATE TABLE seats (
  show_id     INTEGER NOT NULL,
  row_letter  TEXT    NOT NULL,
  seat_number INTEGER NOT NULL CHECK (seat_number BETWEEN 1 AND 40),
  state       TEXT    NOT NULL DEFAULT 'free' CHECK (state IN ('free', 'sold')),
  PRIMARY KEY (show_id, row_letter, seat_number)
);
INSERT INTO seats (show_id, row_letter, seat_number) VALUES (7, 'C', 12);

SELECT * FROM seats;
```

Output:
```text
show_id | row_letter | seat_number | state
7 | C | 12 | free
```

The three columns together identify a seat, so they can be the primary key.

### Key points

- Constraints protect the data from every program, also from those written later.
- CHECK accepts a row when the condition is unknown, so add NOT NULL.
- UNIQUE over several columns makes the combination unique.
- Keep schema changes in numbered migration files with the code.

### Questions

Question: Your application checks that an email is free before it creates an account. Why do you still need a UNIQUE constraint?
Answer: Two requests can check at the same moment, both see that the email is free, and both insert it. Other programs and scripts may skip the check completely. The database sees every write, so only the constraint can guarantee uniqueness.

Question: Does CHECK (age >= 18) reject a row with age NULL?
Answer: No. NULL >= 18 is unknown, and a CHECK rejects only when the condition is false. Add NOT NULL if the age must be known.

Question: What is the difference between a primary key and a unique constraint?
Answer: A table has one primary key, its columns cannot be NULL, and foreign keys point at it by default. A table can have many unique constraints, and in most products their columns may hold NULL values. Both prevent duplicates and are backed by an index.

Question: How do you add a required column to a table that already has data?
Answer: The existing rows need a value. Either add it with NOT NULL and a DEFAULT, or add it as nullable, fill it in batches and then set NOT NULL. The second way is safer on large live tables and when there is no single right default.

## Keys and relationships
Asha appears in three tables. How does the database know that it is the same Asha? By a key. Good keys and clear relationships between tables are the center of every database design.

### Natural and surrogate keys

A **natural key** comes from the real world: a country code, an ISBN, an email. A **surrogate key** has no meaning: a number or a random id made by the system.

Natural keys look elegant until the world changes. People change their email. A tax number was typed wrong. If that value is copied into ten other tables as a foreign key, you must change it everywhere. A surrogate key never needs to change. The usual advice is to use a surrogate primary key and to add a `UNIQUE` constraint on the natural key. Stable codes such as currencies (`EUR`) are fine as natural keys.

Forgetting that `UNIQUE` is a common design mistake. With an automatic id alone, you can insert the same customer ten times, with ten ids.

| Surrogate key | For | Against |
|---|---|---|
| Automatic number | small, fast, sorted by age | easy to guess, needs one place that counts |
| Random UUID | any machine can create it, hard to guess | 16 bytes, random order spreads index writes |
| Time-ordered UUID (version 7) | made anywhere, roughly in time order | 16 bytes, shows the creation time |

### Foreign keys and what happens on delete

A foreign key makes sure that the row you point at exists. It also decides what happens when that row is deleted.

| Rule | Effect when the parent is deleted |
|---|---|
| `NO ACTION`, `RESTRICT` | the delete is refused while children exist |
| `CASCADE` | the children are deleted too |
| `SET NULL` | the column of the children becomes NULL |

```sql
PRAGMA foreign_keys = ON;
CREATE TABLE orders (id INTEGER PRIMARY KEY, note TEXT);
CREATE TABLE lines (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  item TEXT
);
INSERT INTO orders VALUES (1, 'gift'), (2, 'office');
INSERT INTO lines VALUES (1, 1, 'pen'), (2, 1, 'cup'), (3, 2, 'mat');

DELETE FROM orders WHERE id = 1;
SELECT * FROM lines;
```

Output:
```text
id | order_id | item
3 | 2 | mat
```

SQLite checks foreign keys only after the `PRAGMA` in the first line, which you need for each connection. Other products always check them.

Use `CASCADE` where the child is a part of the parent, such as the lines of an order. Do not use it where a delete by mistake would remove valuable history. Deleting a customer should not remove invoices.

> Most products do not create an index on a foreign key column for you (MySQL does). Add one yourself in most cases. Joins need it, and without it each delete of a parent must read the whole child table.

### The three relationships

- **One to many.** A customer has many orders. Put the foreign key on the "many" side: `orders.customer_id`.
- **Many to many.** Students and courses. Use a junction table with both foreign keys, and make the pair its primary key.
- **One to one.** A user has one profile. Put a foreign key in one table and make it unique, or use the same primary key in both. Often one table is simpler. Split when the second part is rarely needed, very large, or has stricter access.

Whether a relationship is required is a separate question. A `NOT NULL` foreign key means that every order has a customer. A nullable one allows a guest order.

### Trees and shared links

A table can point at itself, as with `manager_id`. You query it with a self join or a recursive CTE.

Sometimes a comment can belong to a post or to a photo. A pair of columns `target_type` and `target_id` is easy to write, but the database cannot check it with a foreign key. A better way is two nullable foreign keys, `post_id` and `photo_id`, and a `CHECK` that exactly one of them is set.

### Exercise

Design the tables for a library: books, members and loans. A member can borrow the same book again later, but a book can be on loan only once at a time. Show that the second open loan for a book is not possible.

### Solution

```sql
CREATE TABLE members (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE);
CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
CREATE TABLE loans (
  id          INTEGER PRIMARY KEY,
  book_id     INTEGER NOT NULL REFERENCES books (id),
  member_id   INTEGER NOT NULL REFERENCES members (id),
  taken_on    TEXT NOT NULL,
  returned_on TEXT
);
CREATE UNIQUE INDEX one_open_loan ON loans (book_id) WHERE returned_on IS NULL;

INSERT INTO members VALUES (1, 'a@example.com'), (2, 'b@example.com');
INSERT INTO books VALUES (1, 'Maps');
INSERT INTO loans VALUES (1, 1, 1, '2026-01-01', '2026-01-09');
INSERT INTO loans VALUES (2, 1, 2, '2026-02-01', NULL);
INSERT OR IGNORE INTO loans VALUES (3, 1, 1, '2026-02-02', NULL);

SELECT id, member_id, returned_on FROM loans ORDER BY id;
```

Output:
```text
id | member_id | returned_on
1 | 1 | 2026-01-09
2 | 2 | NULL
```

The junction table `loans` has its own id, because the pair of book and member can repeat. The unique index with a `WHERE` covers only open loans. It is a **partial index**, and PostgreSQL, SQL Server and SQLite support it.

### Key points

- Use a surrogate primary key, and add UNIQUE for the natural key.
- The foreign key stands on the "many" side, and many-to-many needs a junction table.
- Choose the delete rule on purpose: cascade for parts, refuse for history.
- Index foreign key columns yourself in most products.

### Questions

Question: Natural or surrogate primary key: what do you choose, and why?
Answer: Usually a surrogate key, because it never has to change and stays small in other tables, together with a unique constraint on the natural key to prevent duplicates. A natural key is fine when it is short and truly stable, such as a currency code.

Question: What is referential integrity?
Answer: The guarantee that every foreign key value points at a row that exists. The database enforces it: it refuses a child row without a parent, and on deleting a parent it refuses, cascades or sets NULL, as the constraint says.

Question: What are the pros and cons of UUIDs as primary keys?
Answer: Any server can create them without asking the database, they do not collide in practice, and they do not reveal counts. They take 16 bytes, and random ones scatter inserts over the whole index, which costs speed on large tables. Time-ordered UUIDs reduce that problem.

Question: Deleting one customer takes a minute, although the table is small. What do you check?
Answer: Foreign keys that point at customers from large tables without an index. For each delete, the database must look for child rows, and without an index it reads the whole child table. An index on each foreign key column fixes it.

## Normalization and denormalization
Look at a table that keeps everything in one place.

| order_id | customer | city | items |
|---|---|---|---|
| 1 | Asha | Pune | pen x2, cup x1 |
| 2 | Asha | Goa | mat x1 |

Which city does Asha live in? How many cups were sold? If you delete order 2, do you lose the fact that Asha moved to Goa? **Normalization** is a method to arrange columns so that each fact is stored in exactly one place.

### Three kinds of trouble

- **Update anomaly.** A fact is repeated, and you change only some of the copies.
- **Insert anomaly.** You cannot store a fact alone. A new customer without an order has no place.
- **Delete anomaly.** Removing one fact also removes another.

### The normal forms

The idea behind them is a **functional dependency**: if you know A, there is only one possible B. If you know the customer id, there is only one customer name.

| Form | Rule | Typical mistake |
|---|---|---|
| First (1NF) | each cell holds one value, no lists or repeated columns | `items = 'pen, cup'`, or `phone1`, `phone2` |
| Second (2NF) | no column depends on only a part of a combined key | the product name in the table keyed by order and product |
| Third (3NF) | no column depends on another column that is not a key | the city name next to the city id |
| Boyce-Codd (BCNF) | everything that decides another column is a key | rare cases with overlapping keys |

A short way to remember the first three: every column depends on the key, on the whole key, and on nothing but the key.

### Doing it step by step

Split the table above. First, one row per item, so that no cell holds a list. The key is now the order and the product. Second, the product name depends only on the product, so products move into their own table. Third, the name and city of the customer depend on the customer and not on the order, so customers get a table too.

```sql
CREATE TABLE customers (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INT NOT NULL
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  ship_city TEXT NOT NULL
);
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders (id),
  product_id INTEGER NOT NULL REFERENCES products (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
INSERT INTO customers VALUES (1, 'Asha', 'Goa');
INSERT INTO products VALUES (1, 'pen', 12), (2, 'cup', 40);
INSERT INTO orders VALUES (1, 1, 'Pune');
INSERT INTO order_items VALUES (1, 1, 2, 10), (1, 2, 1, 40);

SELECT p.name, i.qty, i.unit_price AS paid, p.price AS price_today
FROM order_items i
JOIN products p ON p.id = i.product_id
ORDER BY p.name;
```

Output:
```text
name | qty | paid | price_today
cup | 1 | 40 | 40
pen | 2 | 10 | 12
```

Is `unit_price` a repeated fact, since products have a price? No. The price today and the price that was paid are two different facts. The same is true for the city where an order was sent. Copying a value because it must **not** change later is correct design. This question comes up often in interviews.

### When to break the rules

Normalized tables are easy to keep correct, but a report may need six joins. **Denormalization** stores a fact twice on purpose to make reading faster: a `comment_count` in the posts table, or a wide table for reports.

You then take over the job of keeping the copies equal, with a trigger, a scheduled job or careful code. So measure first. Try an index, a better query or a materialized view, which is a stored query result, before you copy columns.

Two kinds of systems need different designs. **OLTP** systems, such as a shop, have many small reads and writes, and normalized tables suit them. **OLAP** systems, such as a data warehouse, have few writes and huge reads. They often use a **star schema**: one large fact table with numbers and keys, and small dimension tables around it for products, dates and customers. The dimensions are denormalized on purpose.

### Exercise

A table `lessons(teacher, teacher_phone, room, building, subject)` holds one row per lesson. A teacher has one phone, and a room is in one building. Which dependencies break third normal form, and which tables would you create?

### Solution

`teacher_phone` depends on `teacher`, and `building` depends on `room`. Neither `teacher` nor `room` is the key of the table, so both are violations of third normal form. Create `teachers(id, name, phone)`, `rooms(id, name, building)` and `lessons(id, teacher_id, room_id, subject)`. Now a phone number changes in one row, and a new room can be stored before any lesson uses it.

### Key points

- Normalization stores each fact once, which prevents update, insert and delete anomalies.
- 1NF: no lists in a cell. 2NF: depends on the whole key. 3NF: depends on nothing but the key.
- The price at the time of an order is its own fact, not a repeated one.
- Denormalize only after measuring, and plan how the copies stay equal.

### Questions

Question: Explain the first three normal forms in simple words.
Answer: First: every cell holds one value, and there are no repeated groups of columns. Second: in a table with a combined key, every other column depends on the whole key and not on a part. Third: no column depends on another column that is not a key. In short, each fact has one home.

Question: Why does an order line store the price, although the products table has one?
Answer: They are different facts. The product holds the price today, and the order line holds the price that the customer paid. If you read the price from the product, old invoices would change with each new price.

Question: When would you denormalize?
Answer: When reads are too slow or too complex after good indexes and queries, and reads are far more frequent than writes. Examples are a stored counter or a wide reporting table. The cost is extra work on each write and the risk that the copies differ, so there must be a clear way to refresh them.

Question: What is a star schema?
Answer: A design for analytics with one large fact table, such as sales, that holds numbers and foreign keys, and smaller dimension tables such as product, store and date. Reports join the facts to a few dimensions, so the queries are simple and fast to scan.
