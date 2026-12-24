---
title: Types, tables and MySQL's own SQL
level: basic
---

## Numbers, dates and strict mode
A column type is a promise about the values in it. Choose it badly, and the shop loses cents, a counter stops at its highest value, or a report shows yesterday's orders. Changing the type of a large table later is slow work, so think about it on the first day.

### Whole numbers

| Type | Bytes | Highest value, signed | Highest value, UNSIGNED |
|---|---|---|---|
| TINYINT | 1 | 127 | 255 |
| SMALLINT | 2 | 32,767 | 65,535 |
| MEDIUMINT | 3 | 8,388,607 | 16,777,215 |
| INT | 4 | 2,147,483,647 | 4,294,967,295 |
| BIGINT | 8 | about 9.2 * 10^18 | about 1.8 * 10^19 |

`UNSIGNED` forbids negative numbers and doubles the upper limit. Use it for ids if you like, but be careful with subtraction: if `stock` is unsigned and holds 3, then `stock - 5` is an error, not -2. In old tables you see `INT(11)`. The number in brackets never limited the values. It was only a display width, and it is deprecated.

`BOOLEAN` is another name for `TINYINT(1)`. `TRUE` is 1 and `FALSE` is 0, and the column accepts 7 as well.

### Money

Use `DECIMAL(10, 2)`: ten digits in total, two of them after the point, stored exactly. `FLOAT` and `DOUBLE` store the nearest binary fraction, so sums drift and `=` can fail. They are fine for measurements, never for money.

### Dates and times

| Type | Holds | Range |
|---|---|---|
| DATE | a day | years 1000 to 9999 |
| DATETIME | day and clock time, no zone | years 1000 to 9999 |
| TIMESTAMP | a moment, stored in UTC | 1970 to January 2038 |
| TIME | a duration or a clock time | -838:59:59 to 838:59:59 |

The difference between `DATETIME` and `TIMESTAMP` is asked in most interviews. `TIMESTAMP` converts from the time zone of the session to UTC when you write, and back when you read. `DATETIME` stores exactly what you typed.

```sql
CREATE TABLE zones (a DATETIME, b TIMESTAMP);
SET time_zone = '+00:00';
INSERT INTO zones VALUES ('2026-03-01 12:00:00', '2026-03-01 12:00:00');
SET time_zone = '+05:30';
SELECT a, b FROM zones;
```

| a | b |
|---|---|
| 2026-03-01 12:00:00 | 2026-03-01 17:30:00 |

A simple and safe rule: run every server and every connection in UTC, store UTC in `DATETIME`, and convert only when you show a time to a person. `DATETIME` has no problem in 2038. Add fractions of a second when you need them: `DATETIME(6)` keeps microseconds. Without the number, MySQL rounds to whole seconds.

```sql
CREATE TABLE notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP
);
```

`ON UPDATE CURRENT_TIMESTAMP` sets the column each time the row really changes. You need no trigger for it.

### Handy date functions

`NOW()` gives the time when the statement began. `created_at + INTERVAL 7 DAY` adds time. `TIMESTAMPDIFF(HOUR, a, b)` counts full hours from a to b. `DATE_FORMAT(created_at, '%Y-%m')` makes a month label. For a range, always write `>=` the start and `<` the day after the end. `BETWEEN '2026-03-01' AND '2026-03-31'` loses almost all of the last day, because the end means midnight.

### Strict mode decides about bad values

Long ago, MySQL accepted nearly everything. A text that was too long was cut, and `'abc'` in a number column became 0, with only a warning. Today **strict mode** is on by default, and such a statement fails. The setting `sql_mode` holds a list of these rules.

```sql
SELECT @@SESSION.sql_mode;
```

| Mode | Effect |
|---|---|
| STRICT_TRANS_TABLES | a value that does not fit is an error |
| ONLY_FULL_GROUP_BY | rejects a selected column that the group does not determine |
| NO_ZERO_DATE, NO_ZERO_IN_DATE | no `0000-00-00` |
| ERROR_FOR_DIVISION_BY_ZERO | in a change, dividing by zero is an error |

Each connection can change its own mode, and some frameworks do so. Check it from inside the application, not only in your terminal. When an old application fails after an upgrade with "Data too long" or "Incorrect date value", fix the data or the code. Turning strict mode off only hides that data is being damaged.

> Strict mode checks changes. In a `SELECT`, `'12abc' + 1` still gives 13 with a warning, and `'abc' = 0` is true. Compare numbers with numbers.

### Other types

- `ENUM('open','paid')` stores a small number and shows the text. It is compact, but it sorts by position in the list, and removing a value rewrites the table. A small lookup table, or a `VARCHAR` with a `CHECK`, is easier to change.
- `BINARY(16)` holds a UUID in 16 bytes, where the text form takes 36. `UUID_TO_BIN` and `BIN_TO_UUID` convert.
- `JSON` holds documents. A later lesson covers it.

### Exercise

A table for payments has the columns `id INT`, `amount FLOAT`, `paid_at TIMESTAMP` and `refunded INT(1)`. The system must work for 20 years and expects 300 million payments a year. Correct the types and say why.

### Solution

```sql
CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  amount DECIMAL(12, 2) NOT NULL,
  paid_at DATETIME(3) NOT NULL,
  refunded BOOLEAN NOT NULL DEFAULT FALSE
);
```

Six billion rows do not fit into `INT`, even without a sign. `FLOAT` cannot hold cents exactly. `TIMESTAMP` ends in 2038. The `1` in `INT(1)` limits nothing.

### Key points

- Money is `DECIMAL`, never `FLOAT`.
- `TIMESTAMP` converts to and from UTC and ends in 2038. `DATETIME` stores what you type.
- Strict mode turns silent damage into errors, so keep it on.
- `INT(11)` does not limit a number to eleven digits.

### Questions

Question: What is the difference between DATETIME and TIMESTAMP in MySQL?
Answer: TIMESTAMP is stored in UTC and converted with the session's time zone on every write and read, and its range ends in January 2038. DATETIME stores the date and time as given, with no zone, up to the year 9999. Many teams store UTC in DATETIME and convert in the application.

Question: What does INT(5) mean?
Answer: It is still a four-byte integer with the full range. The 5 was only a display width, used for padding, and it is deprecated. To limit values, use a smaller type or a CHECK constraint.

Question: After an upgrade, inserts fail with "Data too long for column". Someone suggests switching off strict mode. What do you say?
Answer: Before, the server was cutting the values silently, so data was already being lost. Strict mode only makes it visible. The right fix is a longer column or a check in the application. Switching the mode off brings back the silent damage.

Question: Why is BETWEEN with two dates risky on a DATETIME column?
Answer: The end date means midnight at the start of that day, so everything later on that day is missing. Use a closed start and an open end: `>= '2026-03-01' AND < '2026-04-01'`.

## Text, character sets and collations
A user saves the comment "Great" followed by an emoji, and the insert fails. Another user cannot register as `Ana` because `ana` exists. Both are results of two settings that every text column has: its character set and its collation.

### Character set: which characters fit

A **character set** says how characters become bytes. In MySQL, use `utf8mb4`. It is full UTF-8, with one to four bytes for a character. It has been the default since version 8.0.

The name has a history. MySQL first had a character set called `utf8` that held only three bytes per character. Emoji and some rarer Chinese characters need four, so they did not fit. That old set is now called `utf8mb3`, and `utf8` still means it. So never write plain `utf8`.

```sql
SELECT table_name, column_name, character_set_name, collation_name
FROM information_schema.columns
WHERE table_schema = 'shop' AND character_set_name IS NOT NULL;

ALTER TABLE customers CONVERT TO CHARACTER SET utf8mb4;
```

`CONVERT TO` rewrites the table with all its text columns. `ALTER TABLE ... DEFAULT CHARACTER SET` is something else: it changes only the default for columns that you add later.

The connection has a character set as well. The driver tells the server what encoding it sends, with `SET NAMES utf8mb4` or a connection option. If the two sides disagree, you get broken letters, such as two strange signs in place of one letter with an accent. When you see that, check the table, the connection and the page in this order.

### Collation: how text is compared

A **collation** is a set of rules for comparing and sorting. Its name tells you the rules. The default is `utf8mb4_0900_ai_ci`.

| Part | Meaning |
|---|---|
| `0900` | uses version 9.0 of the Unicode sorting rules |
| `ai`, `as` | accents are ignored, or matter |
| `ci`, `cs` | upper and lower case are the same, or different |
| `bin` | compares the numeric codes of the characters |

```sql
SELECT 'Ana' = 'ana' AS same_case,
       'resume' = 'résumé' AS same_accent,
       'Ana' = 'ana' COLLATE utf8mb4_0900_as_cs AS strict;
```

| same_case | same_accent | strict |
|---|---|---|
| 1 | 1 | 0 |

This matters for more than sorting. `WHERE name = 'ana'` finds `Ana`, `GROUP BY` puts both into one group, and a unique index treats both as the same value. That is good for e-mail addresses and bad for codes and tokens. For values where each letter counts, choose a strict collation in the column:

```sql
CREATE TABLE coupons (
  code VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  percent TINYINT UNSIGNED NOT NULL
);
```

### Different collations in one join

If you compare two columns with different collations, MySQL either raises "Illegal mix of collations" or converts one side. A converted column cannot use its index, so a join over 100,000 rows suddenly takes minutes. This happens often after an upgrade, when old tables have `utf8mb4_general_ci` and new ones have the newer default. Set one collation for the whole database, and convert the old tables.

### VARCHAR, CHAR and TEXT

- `VARCHAR(n)` stores up to n characters, not bytes, plus one or two bytes for the length. Use it for nearly all text.
- `CHAR(n)` has a fixed length and is filled with spaces, which are removed when you read. It fits codes of equal length, such as `CHAR(2)` for a country.
- `TEXT` holds up to 65,535 bytes, `MEDIUMTEXT` 16 MB, `LONGTEXT` 4 GB. The `BLOB` types are the same for bytes without a character set.

There are limits to know. All columns of a row together may have at most 65,535 bytes, not counting `TEXT` and `BLOB`. An index entry may have at most 3,072 bytes, which is 768 characters in `utf8mb4`, because MySQL counts four bytes for each. And a `TEXT` column can be indexed only with a prefix, such as `INDEX (body(50))`.

Do not write `VARCHAR(5000)` everywhere to be safe. The storage is the same as for a shorter limit, but a sensible limit catches errors, and temporary tables in memory may reserve more space for wide columns.

### Long values live outside the page

InnoDB keeps rows in pages of 16 KB. A row should fit into about half a page. If a `TEXT` value makes the row too long, InnoDB stores it in separate **overflow pages** and leaves only a pointer in the row. So `SELECT *` on a table with long texts reads many more pages than `SELECT id, title`. For a list view, name only the columns you need, or put the long text into a table of its own.

### Searching with LIKE

`LIKE 'par%'` can use a normal index, because the start is known. `LIKE '%par%'` cannot and reads every row. For words inside longer text, use a full text index, which comes in the chapter about indexes. `%` stands for any number of characters and `_` for exactly one, so escape them when a user types them.

### Exercise

A table `sessions` has `token VARCHAR(64)` with the default collation and a unique index. The tokens consist of random upper and lower case letters and digits. Name two problems and give a better definition.

### Solution

With a collation that ignores case, two different tokens can count as equal, so an insert may fail as a duplicate, and an attacker needs fewer guesses. Also, each comparison uses complex Unicode rules for plain letters.

```sql
ALTER TABLE sessions
  MODIFY token VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL;
```

`ascii_bin` compares each byte exactly. It is also better to store only a hash of the token, so that a stolen backup does not contain usable sessions.

### Key points

- Use `utf8mb4` everywhere, in the tables and in the connection.
- The default collation ignores case and accents, also in unique indexes.
- Two different collations in a join can prevent the use of an index.
- `VARCHAR(n)` counts characters, while limits for rows and indexes count bytes.

### Questions

Question: What is the difference between utf8 and utf8mb4 in MySQL?
Answer: utf8 is an old name for utf8mb3, which stores at most three bytes per character and so cannot hold emoji and some rarer characters. utf8mb4 is complete UTF-8 with up to four bytes. It is the default since 8.0 and the right choice.

Question: Why does a unique index on a user name reject 'ana' when 'Ana' exists?
Answer: The index compares with the collation of the column, and the default collation ignores case and accents. Both names are equal for it. If they should be different, give the column a collation that ends in _as_cs or a binary one.

Question: A join on two VARCHAR columns is slow although both are indexed. What could be special about text columns?
Answer: They may have different character sets or collations. MySQL then converts one side before it compares, and the index on the converted column cannot be used for lookups. Check information_schema.columns and convert both to the same collation.

Question: When would you choose CHAR over VARCHAR?
Answer: Only for short values that always have the same length, such as country codes or fixed hashes. For anything else VARCHAR is better, since CHAR pads with spaces and removes trailing spaces when you read.

## Keys, constraints and generated columns
An application checks that each order has a customer. Then someone writes a second application, or runs a script at night, and forgets the check. Rules that must always hold belong in the table, because there nobody can go around them.

### The primary key

Every InnoDB table should have a primary key. It is the unique name of a row, and in InnoDB it also decides where the row is stored, as you will see in the next chapter. The usual choice is a number that the server counts up.

```sql
INSERT INTO customers (name, country) VALUES ('Mina', 'IN');
SELECT LAST_INSERT_ID();
```

`LAST_INSERT_ID()` returns the number that your own connection got last. Other connections do not change it, so it is safe under load. Never use `SELECT MAX(id)` for this, since another user may have inserted a row in the meantime. After an insert with several rows, it returns the number of the **first** row.

`AUTO_INCREMENT` numbers have gaps. A number that was taken is not given back when the insert fails or is rolled back. So do not use it as an invoice number that must have no gaps.

### UNIQUE, NOT NULL, CHECK and DEFAULT

```sql
CREATE TABLE products (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(20) NOT NULL,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  stock INT UNSIGNED NOT NULL DEFAULT 0,
  public_id BINARY(16) NOT NULL DEFAULT (UUID_TO_BIN(UUID())),
  UNIQUE KEY uq_products_sku (sku),
  CONSTRAINT ck_products_price CHECK (price > 0)
);
```

- A `UNIQUE` index allows many rows with `NULL`, because `NULL` is not equal to `NULL`.
- `CHECK` is enforced since version 8.0.16. Before that, MySQL read it and ignored it, so in an old database do not trust it.
- A default can be an expression in brackets, as for `public_id`.

Give your constraints names. An error with `ck_products_price` says more than one with `products_chk_1`.

### Foreign keys

A **foreign key** makes sure that a value exists in the parent table.

```sql
ALTER TABLE orders
  ADD CONSTRAINT fk_orders_customer
  FOREIGN KEY (customer_id) REFERENCES customers (id)
  ON DELETE RESTRICT;
```

| Action | When the parent row is deleted |
|---|---|
| RESTRICT, NO ACTION | the delete fails, which is the default |
| CASCADE | the child rows are deleted too |
| SET NULL | the column in the child becomes NULL |

Four details are special in MySQL.

1. Both columns need the same type, including `UNSIGNED` for whole numbers. `INT` and `INT UNSIGNED` do not match, and the error text is not very clear.
2. The child column needs an index. If there is none, MySQL creates it.
3. `NO ACTION` is the same as `RESTRICT`. The check cannot wait until the end of the transaction.
4. Rows changed by `CASCADE` do not fire triggers on the child table.

The older short form, `customer_id INT REFERENCES customers (id)` behind the column, was accepted and **silently ignored** for many years. Always write the full `FOREIGN KEY` clause and check it with `SHOW CREATE TABLE`.

A foreign key costs something. Each insert of a child looks up the parent and puts a shared lock on it. Most systems can afford that. Very large systems with sharding often leave foreign keys out and clean up with jobs. That is a decision to make with numbers, not by habit.

> `SET foreign_key_checks = 0` turns the check off for a session, for example during a load. When you turn it on again, MySQL does not look at the rows that came in between. Broken references stay.

### Generated columns

A **generated column** is computed from other columns of the row.

```sql
CREATE TABLE order_items (
  order_id BIGINT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  line_total DECIMAL(12, 2)
    GENERATED ALWAYS AS (quantity * unit_price) STORED,
  PRIMARY KEY (order_id, product_id)
);
```

A `STORED` column is computed on write and takes space. A `VIRTUAL` column, the default kind, is computed on read and takes none, but you can still put an index on it. This is the classic way to index an expression.

A related trick solves "at most one open cart per customer". A unique index over a generated column that is `NULL` for all other rows does it:

```sql
ALTER TABLE carts
  ADD open_customer INT UNSIGNED
    GENERATED ALWAYS AS (IF(status = 'open', customer_id, NULL)) VIRTUAL,
  ADD UNIQUE KEY uq_open_cart (open_customer);
```

Finished carts have `NULL` there, and many `NULL` values are allowed.

### Exercise

Create a table `bookings` for hotel rooms with a room, a guest, a first day and a last day. The last day must be after the first. The guest must exist in `customers`. Deleting a guest with bookings must fail.

### Solution

```sql
CREATE TABLE bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  room_id INT UNSIGNED NOT NULL,
  guest_id INT UNSIGNED NOT NULL,
  first_day DATE NOT NULL,
  last_day DATE NOT NULL,
  CONSTRAINT ck_bookings_days CHECK (last_day > first_day),
  CONSTRAINT fk_bookings_guest FOREIGN KEY (guest_id)
    REFERENCES customers (id) ON DELETE RESTRICT,
  KEY ix_bookings_room (room_id, first_day)
);
```

`guest_id` is `INT UNSIGNED`, just like `customers.id`. This table does not stop two bookings of a room for the same days. MySQL has no constraint for overlapping ranges, so that needs a lock, which a later chapter shows.

### Key points

- `LAST_INSERT_ID()` belongs to your connection, so it is safe with many users.
- `AUTO_INCREMENT` leaves gaps, and that is normal.
- Foreign key columns must have the same type, and MySQL indexes the child column.
- A unique index allows many `NULL` values, which helps to build rules for a part of the rows.

### Questions

Question: How do you get the id of the row you just inserted, and why not with MAX(id)?
Answer: Use LAST_INSERT_ID() or the value that the driver returns. It is kept per connection. MAX(id) can return a row that another connection inserted a moment later.

Question: Why are there gaps in an AUTO_INCREMENT column?
Answer: The counter moves forward when a number is handed out, and it does not go back if the insert fails or the transaction rolls back. Otherwise all inserts would have to wait for each other. If numbers without gaps are required by law, keep a separate counter row that you lock and update in the same transaction.

Question: You define a foreign key and get an error about an incompatible column. What do you check?
Answer: The types of both columns, including the size of the integer and UNSIGNED, and for text the character set and collation. The referenced column must also have an index, normally the primary key or a unique key.

Question: What is the difference between a stored and a virtual generated column?
Answer: A stored column is computed when the row is written and takes space on disk. A virtual one is computed when it is read. Both can have a secondary index, and the index keeps the computed values.

## Upserts, joined changes and other MySQL habits
Every database speaks its own form of SQL. This lesson collects the parts that you meet daily in MySQL and that would not work, or work differently, elsewhere.

### Insert or update

A page counter should add a row on the first visit and count up later. Checking first with `SELECT` is wrong, because two visitors can both see "no row". Let the unique key decide.

```sql
CREATE TABLE page_views (
  page VARCHAR(100) NOT NULL,
  day DATE NOT NULL,
  views INT UNSIGNED NOT NULL,
  PRIMARY KEY (page, day)
);
INSERT INTO page_views (page, day, views)
VALUES ('/home', '2026-03-01', 1) AS new
ON DUPLICATE KEY UPDATE views = page_views.views + new.views;
```

`AS new` gives the row that you wanted to insert a name. In older code you see `VALUES(views)` for the same thing, which is deprecated. The count of affected rows is 1 for an insert, 2 for an update, and 0 when nothing changed. If a table has several unique keys, any of them can trigger the update, so use this only when you know which one will collide.

Two relatives need care.

- `INSERT IGNORE` skips rows with duplicate keys. But it also turns many other errors into warnings, such as values that are too long. Do not use it to be "safe".
- `REPLACE` **deletes** the old row and inserts a new one. Columns that you did not name go back to their defaults, the row may get a new id, and delete cascades run. It is almost never what you want.

### Changes with a join

```sql
UPDATE orders AS o
JOIN customers AS c ON c.id = o.customer_id
SET o.status = 'review'
WHERE c.country = 'IN' AND o.status = 'open';

DELETE o
FROM orders AS o
LEFT JOIN customers AS c ON c.id = o.customer_id
WHERE c.id IS NULL;
```

The second statement deletes orders without a customer. After `DELETE` you name the table whose rows go away. For one table, `UPDATE` and `DELETE` also accept `ORDER BY` and `LIMIT`. That is useful to delete in small steps: `DELETE FROM logs WHERE day < '2026-01-01' ORDER BY id LIMIT 5000`, repeated until no row is left.

MySQL has no `RETURNING`. After a change you read the row again, inside the same transaction if it matters. Also, a statement cannot change a table and read the same table in a plain subquery: `DELETE FROM t WHERE id IN (SELECT id FROM t ...)` fails with "You can't specify target table". Use a join as above, or wrap the subquery in another derived table.

### Things that look the same and are not

| You write | In MySQL |
|---|---|
| `"text"` | a string, like `'text'`, unless the mode ANSI_QUOTES is on |
| `` `order` `` | backticks quote names, needed for reserved words |
| `a \|\| b` | logical OR, not joining text; use `CONCAT(a, b)` |
| `CONCAT('a', NULL)` | NULL; `CONCAT_WS(' ', a, b)` skips NULL values |
| `5 / 2` | 2.5000; whole division is `5 DIV 2` |
| `a <=> b` | equality that treats two NULL values as equal |
| `LIMIT 10 OFFSET 20` | also written `LIMIT 20, 10`, offset first |
| `IF(x, a, b)`, `IFNULL(a, b)` | short forms of CASE and COALESCE |

There is no `FULL OUTER JOIN`. Combine a `LEFT JOIN` with the unmatched rows from the other side using `UNION ALL`. Window functions, common table expressions, `INTERSECT` and `EXCEPT` do exist in version 8.

### Collecting a group into one text

```sql
SELECT o.customer_id,
       COUNT(*) AS n,
       GROUP_CONCAT(o.id ORDER BY o.id SEPARATOR ', ') AS ids
FROM orders AS o
WHERE o.customer_id IN (7, 8) AND o.created_at < '2026-02-01'
GROUP BY o.customer_id;
```

`GROUP_CONCAT` cuts its result after 1,024 bytes, with only a warning. Raise `group_concat_max_len` for longer lists.

### The grouping rule

```sql
SELECT customer_id, status, SUM(total)
FROM orders
GROUP BY customer_id;
```

This fails with an error about `ONLY_FULL_GROUP_BY`. A customer has several orders with different statuses, so which one should MySQL show? In old versions it picked any. Now it refuses, and that is right. Your choices are to group by `status` too, to use an aggregate such as `MAX(status)`, or to write `ANY_VALUE(status)` when you are sure that all values are equal. MySQL does accept columns that depend on the group key: with `GROUP BY c.id`, you may select `c.name`, because `id` is the primary key.

### Names and upper case

On Linux, names of databases and tables are case sensitive, because they are files. On Windows and macOS they are not. So `Orders` works on your laptop and fails on the server. Use lower case for all names. Column names are never case sensitive.

### Exercise

A table `stock (product_id PRIMARY KEY, amount)` gets a delivery with many rows: some products exist, some are new. Write one statement that adds the amounts for products 1 (+10), 2 (+5) and 3 (+7). Say what `REPLACE` would do instead.

### Solution

```sql
INSERT INTO stock (product_id, amount)
VALUES (1, 10), (2, 5), (3, 7) AS new
ON DUPLICATE KEY UPDATE amount = stock.amount + new.amount;
```

Existing products get the sum, and new ones get a row. `REPLACE` would set the amount to the delivered number and lose the old stock.

### Key points

- Use `INSERT ... ON DUPLICATE KEY UPDATE` for upserts, never a check followed by an insert.
- `REPLACE` is a delete plus an insert.
- `||` means OR, double quotes make strings, and backticks quote names.
- `GROUP_CONCAT` is cut at 1,024 bytes by default.

### Questions

Question: What is the difference between REPLACE and INSERT ... ON DUPLICATE KEY UPDATE?
Answer: REPLACE deletes the old row and inserts a new one, so other columns are lost, an auto increment id can change and foreign key actions run. ON DUPLICATE KEY UPDATE changes the existing row in place, and only the columns that you name.

Question: Why is INSERT IGNORE dangerous?
Answer: It does not only skip duplicates. It also downgrades other errors to warnings, for example values that are cut or wrong types that become zero. So bad data comes in without anyone noticing. To skip duplicates only, use ON DUPLICATE KEY UPDATE with a column set to itself.

Question: Why does MySQL reject a query that selects a column that is not in GROUP BY?
Answer: The mode ONLY_FULL_GROUP_BY is on by default. If the column is not determined by the group, each group has several values and there is no right one to show. Group by it too, aggregate it, or use ANY_VALUE when all values are the same.

Question: How do you write a full outer join in MySQL?
Answer: Take a LEFT JOIN from A to B, and add with UNION ALL the rows of B that have no partner in A. The second part is a LEFT JOIN from B to A with a filter that the key of A is NULL. Plain UNION of both joins also works but removes real duplicates.
