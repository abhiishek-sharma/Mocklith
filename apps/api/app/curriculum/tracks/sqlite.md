---
title: SQLite
group: data
summary: Use a full SQL database in one file, and know where its limits are.
aliases: SQLite3, libSQL
---

# Basic

## A database inside your program
SQLite is a library, not a server. Your program opens a file and reads or writes it directly, so there is nothing to install, start or connect to over a network. It supports SQL, indexes and real transactions. This makes it a good fit for phone and desktop apps, command line tools, tests and many small websites. Use parameters such as `?` for values, never string building, so that user input cannot change your SQL. One trap: do not copy the file while a program is writing to it. Use the backup command or `VACUUM INTO`, or the copy may be damaged.

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL)")
con.execute("INSERT INTO notes (body) VALUES (?)", ("Buy milk",))
con.execute("INSERT INTO notes (body) VALUES (?)", ("It's done",))
con.commit()
for row in con.execute("SELECT id, body FROM notes ORDER BY id"):
    print(row)
```

Output:
```text
(1, 'Buy milk')
(2, "It's done")
```

Question: What does it mean that SQLite has no server, and why is that useful for a phone app?
Answer: The database engine is a library inside the app, and the data is one local file. The app needs no separate program or network connection, and it works offline.

## Flexible types and strict tables
In most databases, a number column refuses text. In a normal SQLite table, the declared type is only a preference. SQLite converts a value when it can, and otherwise stores it as it came, so a word can end up in an integer column. That hides bugs until some later sum goes wrong. Add `STRICT` at the end of `CREATE TABLE`, available since version 3.37, and SQLite rejects values of the wrong type. A second old default to know: foreign keys are declared but not enforced until each connection runs `PRAGMA foreign_keys = ON`.

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE loose (qty INTEGER)")
con.execute("INSERT INTO loose VALUES ('12'), ('many')")
print(con.execute("SELECT qty, typeof(qty) FROM loose").fetchall())

con.execute("CREATE TABLE tight (qty INTEGER) STRICT")
try:
    con.execute("INSERT INTO tight VALUES ('many')")
except sqlite3.IntegrityError:
    print("rejected")
```

Output:
```text
[(12, 'integer'), ('many', 'text')]
rejected
```

Question: How can the word "many" end up in an INTEGER column in SQLite, and how do you stop it?
Answer: In a normal table the declared type is only a preference, so SQLite keeps a value it cannot convert. Create the table as STRICT, and it rejects the wrong type.

# Intermediate

## Many readers, one writer
SQLite allows only one writer at a time for the whole database file. In the old rollback journal mode, a writer must also wait for readers to finish, and readers wait while it commits. Write-ahead logging, turned on with `PRAGMA journal_mode = WAL`, changes this: new data goes to a separate log file, so readers keep working while one writer writes. The setting stays with the file. A second writer still has to wait, and by default it gets the error "database is locked" at once in many drivers, so set a busy timeout. Do not use WAL on a network drive, because it needs shared memory on one machine.

```python
import sqlite3

con = sqlite3.connect("app.db", timeout=5)
print(con.execute("PRAGMA journal_mode = WAL").fetchone()[0])
con.execute("PRAGMA busy_timeout = 5000")
print(con.execute("PRAGMA busy_timeout").fetchone()[0])
con.close()
```

Output:
```text
wal
5000
```

Question: What problem does WAL mode solve, and what does it not solve?
Answer: It lets readers continue while one connection writes. It does not allow two writers at once, so writers still take turns and need a busy timeout.

## Transactions make bulk writes fast
Each statement outside a transaction is its own transaction, and each commit must make sure the data is safely on disk. That wait, not the insert itself, takes most of the time. So inserting ten thousand rows one by one can take minutes on a slow disk, while the same rows inside a single transaction take a fraction of a second. A transaction also protects you: if row 500 fails, none of the rows are kept. In Python, `with con:` commits at the end and rolls back on an error, but it does not close the connection.

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE readings (id INTEGER PRIMARY KEY, value REAL NOT NULL)")
try:
    with con:
        con.executemany("INSERT INTO readings (value) VALUES (?)", [(1.5,), (2.5,), (None,)])
except sqlite3.IntegrityError as error:
    print(error)
print(con.execute("SELECT COUNT(*) FROM readings").fetchone()[0])
```

Output:
```text
NOT NULL constraint failed: readings.value
0
```

Question: Why is inserting thousands of rows in one transaction so much faster than inserting them one by one?
Answer: Every commit waits for the disk to confirm the data. One transaction pays that cost once, while separate inserts pay it for every row.

# Advanced

## Rowids and covering indexes
A normal SQLite table is a B-tree ordered by a hidden integer called the rowid. A column declared exactly `INTEGER PRIMARY KEY` is another name for it, so lookups by that column go straight to the row. Any other index stores its columns plus the rowid, and SQLite then searches the table for the rest. If the index holds every column the query needs, that second search disappears. `EXPLAIN QUERY PLAN` shows which happens: `SCAN` reads everything, `SEARCH` jumps to a range, and `COVERING INDEX` means the table was not touched. Run `PRAGMA optimize` from time to time so the planner has useful statistics.

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer INT, total INT, note TEXT)")
con.execute("CREATE INDEX by_customer ON orders (customer, total)")
for sql in (
    "SELECT total FROM orders WHERE customer = 7",
    "SELECT note FROM orders WHERE customer = 7",
    "SELECT note FROM orders WHERE total = 7",
):
    print(con.execute("EXPLAIN QUERY PLAN " + sql).fetchone()[3])
```

Output:
```text
SEARCH orders USING COVERING INDEX by_customer (customer=?)
SEARCH orders USING INDEX by_customer (customer=?)
SCAN orders
```

Question: Why does the first query avoid the table completely while the second one does not?
Answer: The index holds customer and total, which is all the first query needs. The second also needs note, so after finding the index entry SQLite must look up the row by its rowid.

## Locked database errors and when to move on
A transaction started with plain `BEGIN` takes no lock until its first statement. If it reads first and writes later, it must upgrade from reader to writer. In WAL mode, if another connection wrote in between, the upgrade fails at once with a busy error, and the busy timeout does not help. Start with `BEGIN IMMEDIATE` when you know you will write, and keep the transaction short. Choose a server database when several machines must write to the same data, when many writes arrive at the same moment, or when you need user accounts and permissions inside the database. High read traffic on one machine is not by itself a reason to leave.

```sql
BEGIN IMMEDIATE;
SELECT stock FROM products WHERE id = 7;
UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0;
COMMIT;
```

Question: You set a busy timeout but still get "database is locked" at once in transactions that read and then write. Why, and what is the fix?
Answer: The transaction began as a reader, and another connection wrote before it tried to write. Its snapshot is old, so waiting cannot help and SQLite fails at once. Use BEGIN IMMEDIATE to take the write lock at the start.
