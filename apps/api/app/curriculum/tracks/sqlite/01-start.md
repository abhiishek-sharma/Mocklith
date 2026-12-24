---
title: SQLite from the start
level: basic
---

## A database inside your program
Most databases are servers. A separate program runs all the time, and your application talks to it over a network. SQLite is different. It is a **library** that your program loads, and the whole database is **one file**. When your code runs a query, the library reads that file directly. There is no server, no port, no user account and nothing to configure.

This makes SQLite the most widespread database in the world. Phones, browsers, desktop programs, cars and command line tools keep their data in it. It is also a good choice for tests, for data analysis and for many small and medium websites on one machine.

It is a real SQL database with transactions, indexes, foreign keys, views, triggers, full text search and JSON functions. This course assumes that you know basic SQL such as `SELECT`, `JOIN` and `GROUP BY`, and it teaches what is special about SQLite.

### The command line shell

The program `sqlite3` opens a file and takes SQL. If the file does not exist, it is created with the first table.

```bash
sqlite3 shop.db
```

```text
sqlite> CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT, price INTEGER);
sqlite> INSERT INTO items (name, price) VALUES ('tea', 250), ('milk', 90);
sqlite> .mode box
sqlite> SELECT * FROM items;
```

Lines that start with a dot are commands of the shell, not SQL. They need no semicolon.

| Command | Does |
|---|---|
| `.tables` | lists the tables |
| `.schema items` | shows how a table was created |
| `.mode box`, `.mode csv`, `.mode json` | sets the output form |
| `.headers on` | shows the column names |
| `.import data.csv items --csv` | loads a CSV file into a table |
| `.read setup.sql` | runs a file with SQL |
| `.dump` | writes the whole database as SQL text |
| `.quit` | leaves the shell |

You can also run one statement and leave: `sqlite3 -json shop.db "SELECT * FROM items"`. In scripts, this turns a CSV file into something that you can query in two lines.

### Using it from a program

Nearly every language has a driver. Python has one in its standard library:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL)")
con.execute("INSERT INTO notes (body) VALUES (?)", ("Buy milk",))
con.execute("INSERT INTO notes (body) VALUES (?)", ("It's done",))
con.commit()
for row in con.execute("SELECT id, body FROM notes ORDER BY id"):
    print(row)
con.close()
```

Output:
```text
(1, 'Buy milk')
(2, "It's done")
```

`:memory:` makes a database that lives only in memory and only for this connection. It is ideal for tests. With a file name, the data stays.

The `?` is a **parameter**. The value travels apart from the SQL text. Never build SQL by joining text with user input. The second note contains a quote, which would break such a statement, and a harmful input could change its meaning. That attack is called **SQL injection**, and it works against SQLite as against any other database.

Without `commit`, the new rows would be lost when the connection closes. A later lesson explains transactions.

### The file

The database file is the same on every system, and it does not matter which processor wrote it. You can copy it to another computer and open it there. The makers have promised to keep the format readable for decades, so it is also used as a file format for documents, in place of a self-made one.

While a program writes, a second file with the ending `-journal` or `-wal` can appear next to the database. It belongs to it. Never delete it, and never copy only the main file while a program is running. The lesson on backups shows the right way.

### When is it the right choice?

Good reasons: the data belongs to one device or one server, there is no administrator, and reading is more frequent than writing. Bad reasons: many machines must write to the same data, or thousands of writes come in each second from many processes. The last chapters come back to this.

### Exercise

Create a table `visits` with a page and a count in memory, add three rows with parameters in one call, and print the sum of the counts.

### Solution

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE visits (page TEXT, count INTEGER)")
rows = [("home", 5), ("about", 2), ("home", 4)]
con.executemany("INSERT INTO visits VALUES (?, ?)", rows)
print(con.execute("SELECT sum(count) FROM visits").fetchone()[0])
```

Output:
```text
11
```

`executemany` runs one prepared statement for each tuple. That is safer and faster than building three statements.

### Key points

- SQLite is a library in your program, and a database is one file.
- `:memory:` gives a fresh database that disappears with the connection.
- Pass values as parameters, never by joining text.
- Files with the ending `-journal` or `-wal` belong to the database.

### Questions

Question: What does it mean that SQLite has no server?
Answer: The database engine is a library that runs inside the application and reads and writes a local file. There is no separate process, no network and no login. So a phone app needs nothing else and works offline.

Question: What does connecting to :memory: do, and where is it useful?
Answer: It creates an empty database in memory that belongs to this connection and is gone when it closes. Tests use it to get a clean and fast database for each case. A second connection to :memory: gets its own empty one.

Question: Is SQL injection possible in SQLite?
Answer: Yes. The engine runs whatever SQL text it gets, so joining user input into the text is dangerous here too. Parameters keep the value apart from the statement.

Question: Why do some programs use an SQLite file as their document format?
Answer: The format is stable and the same on all systems, and changes are safe against a crash. The program can read or change a small part without loading everything, and it can search with SQL. A self-made format would need code for all of this.

## Flexible types and strict tables
In most databases, a column of type integer refuses the word "many". In a normal SQLite table, it is stored without complaint. This surprises everybody once. You should know the rule behind it, because old databases are full of its results.

### The value has the type, not the column

SQLite stores each value with its own type. There are five **storage classes**:

| Storage class | Holds |
|---|---|
| `NULL` | nothing |
| `INTEGER` | whole numbers up to 64 bits, stored in 0 to 8 bytes |
| `REAL` | floating point, 8 bytes |
| `TEXT` | text, usually UTF-8 |
| `BLOB` | bytes, exactly as given |

There is no Boolean type. `TRUE` and `FALSE` are just 1 and 0. There is no date type, which the lesson on dates explains. The number in `VARCHAR(50)` is ignored, so longer text is kept.

### Affinity

The declared type of a column gives it an **affinity**, a preference. When you store a value, SQLite tries to convert it to the preferred type, and if this is not possible without loss, it keeps the value as it is.

```sql
CREATE TABLE loose (qty INTEGER, note TEXT);
INSERT INTO loose VALUES ('12', 7), ('many', 'x'), (3.0, NULL), (2.5, 'y');
SELECT qty, typeof(qty) AS qty_type, typeof(note) AS note_type FROM loose;
```

Output:
```text
qty | qty_type | note_type
12 | integer | text
many | text | text
3 | integer | null
2.5 | real | text
```

The text `'12'` became a number, and the number 7 became the text `'7'`. `'many'` stayed a text in an integer column. `typeof` shows the storage class of a value, and it is the first tool when something looks odd.

The affinity comes from the words in the declaration. `INT` anywhere in it gives integer affinity, `CHAR`, `CLOB` or `TEXT` gives text, `REAL`, `FLOA` or `DOUB` gives real, and most other names, such as `DECIMAL(10,2)`, give numeric. Even invented names are accepted: `price BANANA` is a valid column.

### Why this hurts

Values of different types are ordered by class: first NULL, then numbers, then text, then blobs. So a text in a number column is greater than every number, and `WHERE qty > 100` also returns `'many'`. `sum` treats such a text as 0. The errors appear in a report months later.

### STRICT tables

Since version 3.37 you can write `STRICT` after the closing bracket. Then only the types `INT`, `INTEGER`, `REAL`, `TEXT`, `BLOB` and `ANY` are allowed, and each value must fit:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE tight (qty INTEGER, name TEXT) STRICT")
con.execute("INSERT INTO tight VALUES ('12', 'tea')")
print(con.execute("SELECT qty, typeof(qty) FROM tight").fetchone())
try:
    con.execute("INSERT INTO tight VALUES ('many', 'milk')")
except sqlite3.IntegrityError as error:
    print(error)
```

Output:
```text
(12, 'integer')
cannot store TEXT value in INTEGER column tight.qty
```

A value that can be converted without loss is still accepted. Use `STRICT` for new tables. Old programs that open the file with a library older than 3.37 cannot read it, which matters mainly for old phones.

For existing tables, a `CHECK` constraint does the same job: `qty INTEGER CHECK (typeof(qty) = 'integer')`.

### Money, Booleans and text comparison

Store money as whole numbers of the smallest unit, such as cents. `REAL` cannot hold 0.10 exactly, and there is no true decimal type.

Text is compared byte by byte, so `'Tea'` and `'tea'` differ, and all capital letters come before small ones. Declare `name TEXT COLLATE NOCASE` when upper and lower case should not matter. This works only for the letters A to Z. For other alphabets, sort in the application or register your own rule.

> Text goes into **single** quotes. Double quotes are for names of columns and tables. For historical reasons, SQLite may accept `"abc"` as a text when no such column exists, so a typing error in a column name can turn into a text without a message.

### Exercise

A table from an old program has the column `amount INTEGER`. Write a query that shows how many values of each type are stored in it. Test it with the values 5, '7', 'n/a' and 2.5.

### Solution

```sql
CREATE TABLE old (amount INTEGER);
INSERT INTO old VALUES (5), ('7'), ('n/a'), (2.5);
SELECT typeof(amount) AS type, count(*) AS n
FROM old GROUP BY type ORDER BY type;
```

Output:
```text
type | n
integer | 2
real | 1
text | 1
```

`'7'` was converted when it was stored, so it counts as an integer. The other two rows must be cleaned before the data moves to a strict table.

### Key points

- Each value carries its own type, and the declared type of a normal column is only a preference.
- `typeof(x)` shows what is really stored.
- Add `STRICT` to new tables, and SQLite rejects values that do not fit.
- Store money as whole cents, and write text in single quotes.

### Questions

Question: How can the word many end up in an INTEGER column, and how do you prevent it?
Answer: In a normal table, the type is only an affinity. SQLite converts a value when it can and otherwise stores it unchanged. A STRICT table or a CHECK on typeof rejects it.

Question: What is the difference between storage class and affinity?
Answer: The storage class is the real type of a stored value: NULL, INTEGER, REAL, TEXT or BLOB. Affinity belongs to a column and is the type that SQLite tries to convert values to when they are stored.

Question: What does VARCHAR(10) do in SQLite?
Answer: It gives the column text affinity, and the length is ignored. A text with 500 characters is stored completely. If a limit matters, add CHECK (length(name) <= 10).

Question: How do you store a Boolean and an amount of money in SQLite?
Answer: A Boolean is an integer 0 or 1, best with a CHECK that allows only these. Money is stored as an integer in the smallest unit, because REAL is binary floating point and not exact for decimal amounts.

## Keys, rowids and constraints
Constraints protect data from bugs in the program. SQLite has the usual ones, and three of them behave in a way that you would not expect if you know another database.

### The rowid

Every normal table has a hidden 64-bit integer key, the **rowid**. The table itself is stored in the order of this number, so finding a row by it is the fastest access there is.

A column declared exactly as `INTEGER PRIMARY KEY` becomes another name for the rowid. It takes no extra space and needs no extra index. If you leave it out when you insert, SQLite fills in the largest rowid plus one.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT NOT NULL);
INSERT INTO orders (item) VALUES ('tea'), ('milk');
DELETE FROM orders WHERE id = 2;
INSERT INTO orders (item) VALUES ('rice');
SELECT id, item, rowid FROM orders;
```

Output:
```text
id | item | id
1 | tea | 1
2 | rice | 2
```

Look at the last column. You asked for `rowid`, and even its name shows as `id`, because they are the same thing. Look also at the number 2: it was **used again** after the delete. If old numbers may still be stored somewhere, such as in a printed invoice, add `AUTOINCREMENT`. Then a number is never used twice in this table. It costs a little time for each insert, so use it only when you need this promise.

`INT PRIMARY KEY` is **not** the same. It must be the word `INTEGER`. Otherwise you get a normal column with an extra unique index.

### Other primary keys

With a text key such as `code TEXT PRIMARY KEY`, SQLite keeps the rowid table and adds an index. For a table that is always read by that key, you can remove the double work:

```sql
CREATE TABLE country (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL
) STRICT, WITHOUT ROWID;
```

`WITHOUT ROWID` stores the rows directly in the order of the primary key. It is good for small rows with a text key or a key of several columns, and bad for tables with large rows.

> Because of an old bug that is kept for compatibility, a primary key that is not `INTEGER PRIMARY KEY` accepts `NULL` in a normal table. Write `NOT NULL` with it. In `STRICT` and `WITHOUT ROWID` tables, NULL is refused.

### The usual constraints

- `NOT NULL`: a value must be there.
- `UNIQUE`: no two rows have the same value. Several `NULL` values are allowed, because NULL is not equal to NULL.
- `CHECK (price >= 0)`: a condition for each row. If it gives NULL, the row is accepted, so combine it with `NOT NULL`.
- `DEFAULT 0`: the value when none is given.

SQLite cannot add or remove these on an existing table with a simple command. You must rebuild the table, as the lesson on applications shows. So think about them when you create it.

### Foreign keys are off by default

A **foreign key** says that a value must exist in another table. SQLite reads the declaration, but it checks it only when the connection has asked for it:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.executescript("""
    CREATE TABLE customer (id INTEGER PRIMARY KEY);
    CREATE TABLE invoice (
        id INTEGER PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customer (id) ON DELETE CASCADE
    );
""")
con.execute("INSERT INTO invoice (customer_id) VALUES (99)")
con.commit()
print(con.execute("PRAGMA foreign_key_check").fetchall())
con.execute("DELETE FROM invoice")
con.commit()
con.execute("PRAGMA foreign_keys = ON")
try:
    con.execute("INSERT INTO invoice (customer_id) VALUES (99)")
except sqlite3.IntegrityError as error:
    print(error)
```

Output:
```text
[('invoice', 1, 'customer', 0)]
FOREIGN KEY constraint failed
```

`PRAGMA` is SQLite's own command for settings and information. `foreign_keys` is a setting of the **connection**, not of the file. Each program must turn it on each time it connects, and it has no effect inside an open transaction. Put it into the one function that opens the database. `foreign_key_check` lists rows that break the rule.

`ON DELETE CASCADE` deletes the invoices together with the customer, `SET NULL` empties the column, and the default refuses the delete. SQLite makes no index on the referencing column. Without one on `invoice.customer_id`, each delete of a customer reads all invoices.

### Conflict handling

A statement can say what happens when a constraint fails. `INSERT OR IGNORE` skips the row. `INSERT OR REPLACE` **deletes** the old row and inserts the new one, so columns that you did not name lose their values, and a cascade may delete child rows. The next lesson shows `ON CONFLICT`, which is nearly always the better way.

### Exercise

Create a strict table `booking` for seats: every booking has an id, a seat number from 1 to 50, and a day as text. The same seat cannot be booked twice for one day. Show the error for a double booking.

### Solution

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("""
    CREATE TABLE booking (
        id INTEGER PRIMARY KEY,
        seat INTEGER NOT NULL CHECK (seat BETWEEN 1 AND 50),
        day TEXT NOT NULL,
        UNIQUE (day, seat)
    ) STRICT
""")
con.execute("INSERT INTO booking (seat, day) VALUES (7, '2031-04-09')")
try:
    con.execute("INSERT INTO booking (seat, day) VALUES (7, '2031-04-09')")
except sqlite3.IntegrityError as error:
    print(error)
```

Output:
```text
UNIQUE constraint failed: booking.day, booking.seat
```

The unique rule over two columns also creates an index, which answers "all seats of a day", because `day` comes first.

### Key points

- `INTEGER PRIMARY KEY` is the rowid itself, and access by it is the fastest.
- Ids of deleted rows can be used again unless you write `AUTOINCREMENT`.
- Foreign keys are checked only after `PRAGMA foreign_keys = ON` in each connection.
- `INSERT OR REPLACE` deletes the old row first.

### Questions

Question: What is the rowid, and how does INTEGER PRIMARY KEY relate to it?
Answer: The rowid is a 64-bit integer that identifies each row, and the table is stored in its order. A column declared exactly INTEGER PRIMARY KEY is just another name for it. So it needs no extra index and is the fastest way to find a row.

Question: Do you need AUTOINCREMENT to get ids automatically?
Answer: No. INTEGER PRIMARY KEY already fills in the next number. AUTOINCREMENT adds the promise that a number is never used again after a delete, and it costs some extra work. Use it only when old ids may live on outside the table.

Question: A database contains invoices for customers that do not exist, although a foreign key is declared. Why?
Answer: SQLite checks foreign keys only when the connection has run PRAGMA foreign_keys = ON. Some program wrote without it. Find the bad rows with PRAGMA foreign_key_check, repair them, and turn the setting on in every connection.

Question: What is dangerous about INSERT OR REPLACE?
Answer: On a conflict it removes the old row and inserts a new one. Columns that are not named get their defaults, delete actions of foreign keys can remove child rows, and a table without its own id column gets a new rowid. INSERT ... ON CONFLICT DO UPDATE changes the existing row.

## Upserts, dates and other everyday SQL
SQLite follows standard SQL closely, and it knows the modern parts: common table expressions, window functions, `RETURNING`, generated columns, and all join types in recent versions. This lesson shows the pieces that you will use every day and that differ from other databases.

### Insert or update in one step

An **upsert** inserts a row, or changes the existing one if the key is taken:

```sql
CREATE TABLE stock (code TEXT PRIMARY KEY, qty INTEGER NOT NULL) STRICT;
INSERT INTO stock VALUES ('tea', 5), ('milk', 2);

INSERT INTO stock (code, qty) VALUES ('tea', 3), ('rice', 9)
ON CONFLICT (code) DO UPDATE SET qty = qty + excluded.qty
RETURNING code, qty;
```

Output:
```text
code | qty
tea | 8
rice | 9
```

`excluded` stands for the row that you tried to insert. A plain `qty` is the value in the table. `DO NOTHING` skips the new row. The column in brackets must have a unique index or be the primary key.

`RETURNING` gives back the rows that were changed, also with `UPDATE` and `DELETE`. It saves a second query, for example for a new id. In a program, read all returned rows before you commit.

If the upsert takes its rows from a `SELECT`, that query needs a `WHERE`, even `WHERE true`. Otherwise the parser reads `ON` as part of a join.

### Dates and times

There is no date type. You choose one of three forms and stay with it:

| Form | Example | Good for |
|---|---|---|
| text in ISO form | `2031-04-09 14:30:00` | readable, sorts correctly |
| seconds since 1970 | `1933511400` | small, quick to compare |
| Julian day number | `2462966.104` | rarely used |

ISO text sorts by time, because the biggest unit comes first. `09.04.2031` does not. Store UTC, and convert for display.

```sql
SELECT date('2031-01-31', '+1 month') AS next_month,
       date('2031-04-09', 'start of month', '+1 month', '-1 day') AS last_day,
       julianday('2031-04-09') - julianday('2031-04-01') AS days,
       strftime('%Y-%m', '2031-04-09 14:30:00') AS month,
       unixepoch('2031-04-09 14:30:00') AS seconds;
```

Output:
```text
next_month | last_day | days | month | seconds
2031-03-03 | 2031-04-30 | 8.0 | 2031-04 | 1933511400
```

**Modifiers** are applied from left to right. The first result shows a trap: January 31 plus one month is "February 31", which becomes March 3. `date('now')` is the current day in UTC. The modifier `'localtime'` converts to the time zone of the machine.

### Queries step by step

A **common table expression** gives a name to a part of a query, and a **window function** calculates over neighboring rows without grouping them away:

```sql
CREATE TABLE sale (day TEXT, amount INTEGER) STRICT;
INSERT INTO sale VALUES
  ('2031-04-01', 100), ('2031-04-01', 50),
  ('2031-04-02', 70), ('2031-04-03', 30);

WITH daily AS (
  SELECT day, sum(amount) AS total FROM sale GROUP BY day
)
SELECT day, total,
       sum(total) OVER (ORDER BY day) AS running
FROM daily ORDER BY day;
```

Output:
```text
day | total | running
2031-04-01 | 150 | 150
2031-04-02 | 70 | 220
2031-04-03 | 30 | 250
```

SQLite has no table of dates and no `generate_series` in every build. A recursive query makes one:

```sql
WITH RECURSIVE day(d) AS (
  SELECT '2031-02-27'
  UNION ALL
  SELECT date(d, '+1 day') FROM day WHERE d < '2031-03-01'
)
SELECT d FROM day;
```

Output:
```text
d
2031-02-27
2031-02-28
2031-03-01
```

Join this with your data by `LEFT JOIN`, and days without sales show up too.

### Small differences to know

- `||` joins text, and `+` always calculates. `'5' + '6'` is 11.
- `/` on two whole numbers drops the rest: `7 / 2` is 3, and `7 / 2.0` is 3.5.
- `LIKE` ignores upper and lower case for A to Z. `GLOB` uses `*` and `?` and does not.
- `IS` compares and treats NULL as a normal value, so `a IS b` is true when both are NULL.
- In a query with `GROUP BY`, SQLite allows a column that is neither grouped nor inside a function, and takes its value from some row of the group. With exactly one `max()` or `min()`, it is taken from the row with that value. Other databases report an error.
- `LIMIT 10 OFFSET 1000` reads and throws away 1,000 rows. For paging, remember the last id and ask for `WHERE id > ?`.

### Exercise

A table `counter(page TEXT PRIMARY KEY, hits INTEGER)` counts page views. Write one statement that adds a view for a page, whether the page is known or not, and returns the new number. Run it twice for `home`.

### Solution

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE counter (page TEXT PRIMARY KEY, hits INTEGER) STRICT")
sql = """
    INSERT INTO counter VALUES (?, 1)
    ON CONFLICT (page) DO UPDATE SET hits = hits + 1
    RETURNING hits
"""
for _ in range(2):
    print(con.execute(sql, ("home",)).fetchall()[0][0])
```

Output:
```text
1
2
```

A `SELECT` followed by an `INSERT` or `UPDATE` would need more code and leave a gap for a second program.

### Key points

- `ON CONFLICT DO UPDATE` changes the existing row, and `excluded` holds the new values.
- Store dates as ISO text in UTC or as seconds, always in one form.
- Modifiers such as `'start of month'` work from left to right.
- Whole numbers divided by whole numbers give whole numbers.

### Questions

Question: What does excluded mean in an upsert?
Answer: It is the row that could not be inserted because of the conflict. SET qty = qty + excluded.qty adds the new amount to the stored one. Without excluded, a column name means the existing row.

Question: SQLite has no date type. How do you store a time so that sorting and comparing work?
Answer: As ISO text such as 2031-04-09 14:30:00 or as seconds since 1970, both in UTC. ISO text sorts by time because it goes from the year to the second. All rows must use the same form, otherwise comparisons are wrong.

Question: Why does date('2031-01-31', '+1 month') give March 3?
Answer: SQLite adds one to the month, gets February 31, and moves the extra three days into March. For the last day of a month, go to the start of the month, add a month and subtract a day.

Question: What does SELECT 7 / 2 return, and how do you get the exact result?
Answer: It returns 3, because both numbers are integers. Make one of them real, as in 7 / 2.0 or CAST(x AS REAL) / y, to get 3.5.
