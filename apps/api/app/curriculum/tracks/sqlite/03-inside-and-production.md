---
title: Inside SQLite and in production
level: advanced
---

## Pages, trees and the query engine
You can use SQLite for years without knowing how it works inside. But some questions have their answer only there: why are random text keys slow, why does a large blob slow down other columns, and what is `SELECT` really doing?

### The file is a list of pages

The database file is cut into **pages** of equal size, 4,096 bytes by default. Page 1 starts with a header of 100 bytes. Its first 16 bytes are the text `SQLite format 3` and a zero byte, so tools can recognize the file. The rest of page 1 is the root of the table `sqlite_schema`, which lists all tables, indexes, views and triggers with the SQL that created them.

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.executescript("""
    CREATE TABLE city (id INTEGER PRIMARY KEY, name TEXT);
    CREATE INDEX city_name ON city (name);
""")
for row in con.execute("SELECT type, name, rootpage FROM sqlite_schema"):
    print(row)
for name in ("page_size", "page_count", "freelist_count"):
    print(name, con.execute(f"PRAGMA {name}").fetchone()[0])
```

Output:
```text
('table', 'city', 2)
('index', 'city_name', 3)
page_size 4096
page_count 3
freelist_count 0
```

Each table and each index is a tree of its own, and `rootpage` says where it starts. So this small database has three pages: the schema, one table, one index.

### B-trees

A tree page holds many entries in sorted order. When a page is full, it is split into two, and the page above gets a new pointer. With some hundred pointers in each page, a tree of three or four levels holds many millions of rows. To find a row, SQLite reads one page on each level.

There are two kinds:

- A **table** tree is sorted by rowid. The rows lie only in the lowest pages, the leaves.
- An **index** tree is sorted by the indexed values. Each entry ends with the rowid.

A lookup through an index therefore walks two trees. A covering index or a `WITHOUT ROWID` table needs one.

### What follows from this

**Growing keys are good.** New rows with the next rowid always go to the last page, which fills up and is done. Random keys, such as random UUIDs in an index, land on any page. Pages are split everywhere, stay half empty, and the memory cache no longer fits the hot part. If you need unique ids that can be made on many devices, use a kind that starts with the time, or keep `INTEGER PRIMARY KEY` for the table and store the UUID in a unique column.

**Big values cost all queries.** A row that does not fit on its page continues on a chain of **overflow pages**. If a table has a large blob or JSON column, fewer rows fit on each page, so a scan of the other columns reads more pages. Put large values into a table of their own, or at the end of the column list, because SQLite stops reading a row when it has the columns that it needs.

**Small numbers are small.** An integer takes 0 to 8 bytes, depending on its value, and column names are not stored in the rows. Adding many nearly empty columns is cheap.

### From SQL to a program

SQLite does not interpret your SQL text directly. It has three steps:

1. The parser checks the text.
2. The **planner** chooses the indexes and the order of the joins, with the lowest estimated cost.
3. The code generator writes a small program in **bytecode**, which a virtual machine runs.

`EXPLAIN` without `QUERY PLAN` shows this program. Its instructions have names such as `OpenRead`, `SeekRowid`, `Column` and `ResultRow`. You rarely need it, but it explains two things. A **prepared statement** is this finished program, so running it again with new parameters saves the work of steps 1 to 3. And the machine gives you one row at a time. The query is not finished when it returns the first row, so stopping early is cheap, unless a sort or a group had to read everything first.

Joins are always done as nested loops: for each row of the outer table, SQLite searches in the inner one. There is no hash join. That is why an index on the inner column matters so much.

### The page cache

Each connection keeps pages in memory, about 2 MB by default. `PRAGMA cache_size = -65536` sets it to 64 MB. A negative number means KiB, and a positive one means pages. The operating system caches the file as well, so a bigger cache helps mainly for large sorts and for writes that touch many pages.

### Exercise

Two designs store 10 million sensor values: `(sensor INTEGER, time INTEGER, value REAL)` as a normal table with an index on `(sensor, time)`, or with `PRIMARY KEY (sensor, time)` and `WITHOUT ROWID`. All queries ask for one sensor and a range of time. Compare them.

### Solution

The normal table needs two trees. Each index entry repeats sensor and time, and each query finds entries in the index and then looks up every row in the table. The second design has one tree that is already sorted by sensor and time. A range is read from neighboring pages, and the file is about half as large. New values for many sensors go to many places in both designs, because the normal table's index has the same order. So the second one is better here.

### Key points

- The file is made of pages, and each table and index is a tree of pages.
- A search through an index walks two trees, unless the index is covering.
- Keys that grow keep pages full, and random keys spread the writes.
- A prepared statement is compiled bytecode that can be run many times.

### Questions

Question: What happens inside SQLite when a query uses a normal index?
Answer: It walks down the index tree to the first matching entry and reads the rowid from it. Then it walks down the table tree to that rowid to get the other columns. This repeats for each match, so an index that finds a large part of the table can be slower than a scan.

Question: Why can random UUIDs as keys slow down inserts?
Answer: Each new key belongs at a random place of the tree. Many different pages must be read, changed and split, and they stay partly empty. Growing keys always go to the last page, which is already in memory.

Question: Why do you put a large document column into a separate table?
Answer: Rows are stored together on pages. With large values, only a few rows fit on a page or they spill to overflow pages, so queries on the small columns read much more. A second table with the same id keeps the main table compact.

Question: What is the difference between EXPLAIN and EXPLAIN QUERY PLAN?
Answer: EXPLAIN QUERY PLAN gives a short summary: which tables are scanned or searched and with which index. EXPLAIN lists the bytecode that the virtual machine runs. For tuning, you want the first.

## SQLite in an application: connections and migrations
A script opens a file, does something and ends. An application runs for weeks, has threads, and gets new versions while the customers' data must survive. This lesson collects the habits that make SQLite reliable there.

### One place that opens the database

Most settings belong to the connection and are lost when it closes. So write one function, and allow no other way:

```python
import sqlite3


def open_db(path):
    con = sqlite3.connect(path, timeout=5, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode = WAL")
    con.execute("PRAGMA synchronous = NORMAL")
    con.execute("PRAGMA foreign_keys = ON")
    return con


con = open_db(":memory:")
row = con.execute("SELECT 7 AS qty, 'tea' AS name").fetchone()
print(row["name"], row["qty"])
print(con.execute("PRAGMA foreign_keys").fetchone()[0])
```

Output:
```text
tea 7
1
```

`sqlite3.Row` lets you use column names. `isolation_level=None` means that your code writes `BEGIN IMMEDIATE` and `COMMIT` itself, so nothing is hidden. `synchronous = NORMAL` together with WAL is safe against damage. After a power failure, the last few transactions may be missing, but the file is intact. If each confirmed order must survive a power failure, keep `FULL`.

### Threads, processes and pools

- Use **one connection per thread**. Two threads that share one also share its transaction, so one could commit the half-finished work of the other.
- Processes must not share a connection. After `fork`, open a new one in the child.
- Opening a connection is cheap, but each new one must read the schema and fill its cache. For a web application, keep a small pool for readers and **one** connection for writing with a queue or lock in front of it. The queue is fair and avoids busy errors.
- In an asynchronous server, a query blocks the thread that runs it. Run it in a worker thread, or accept it if all queries are very short.

Because there is no network, a query often takes some microseconds. So the pattern "one query for the list and one more for each row", which is bad with a server database, is less of a problem here.

### Versions of the schema

The app on the customer's phone may be three versions old. The file itself remembers its version in `PRAGMA user_version`, a number that SQLite stores but never uses.

```python
import sqlite3

MIGRATIONS = [
    "CREATE TABLE note (id INTEGER PRIMARY KEY, body TEXT NOT NULL) STRICT",
    "ALTER TABLE note ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0",
    "CREATE INDEX note_pinned ON note (id) WHERE pinned = 1",
]


def migrate(con):
    version = con.execute("PRAGMA user_version").fetchone()[0]
    for number in range(version, len(MIGRATIONS)):
        con.execute("BEGIN IMMEDIATE")
        try:
            con.execute(MIGRATIONS[number])
            con.execute(f"PRAGMA user_version = {number + 1}")
            con.execute("COMMIT")
        except Exception:
            con.execute("ROLLBACK")
            raise
        print("migrated to", number + 1)


con = sqlite3.connect(":memory:", isolation_level=None)
migrate(con)
migrate(con)
print(con.execute("PRAGMA user_version").fetchone()[0])
```

Output:
```text
migrated to 1
migrated to 2
migrated to 3
3
```

`CREATE TABLE` and `ALTER TABLE` are part of the transaction in SQLite, and so is `user_version`. A crash in the middle leaves the old version, complete. The rules: never change an old entry of the list, only add new ones. Make a copy with `VACUUM INTO` before a risky step. If two processes can start at the same time, read the version again after `BEGIN IMMEDIATE`.

### What ALTER TABLE can do

SQLite can rename a table or column, add a column, and drop a column that nothing else uses. An added column that is `NOT NULL` needs a default. Everything else, such as a new constraint or another type, needs a rebuild:

1. `PRAGMA foreign_keys = OFF`, before the transaction, because it has no effect inside.
2. `BEGIN IMMEDIATE`.
3. Create the new table under another name, with the right definition.
4. `INSERT INTO new_note (...) SELECT ... FROM note`.
5. `DROP TABLE note`, then `ALTER TABLE new_note RENAME TO note`.
6. Create indexes, triggers and views again.
7. `PRAGMA foreign_key_check`, and `COMMIT` if it is empty.
8. `PRAGMA foreign_keys = ON`.

Do not rename the old table first, because references in other tables would follow the new name.

### Tests

Use a fresh `:memory:` database for each test and run the real migrations on it, so they are tested as well. Tests of locks and WAL need a file. And test a migration with a copy of real, old data, not only with an empty database. If production uses another database, do not test with SQLite only, since types, locks and functions differ.

### Exercise

`price INTEGER` in a table `item` must become `NOT NULL` with 0 for missing values. Write the migration without the foreign key steps, and show the result.

### Solution

```sql
CREATE TABLE item (id INTEGER PRIMARY KEY, price INTEGER);
INSERT INTO item (price) VALUES (250), (NULL);
BEGIN IMMEDIATE;
CREATE TABLE new_item (
  id INTEGER PRIMARY KEY, price INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO new_item (id, price) SELECT id, coalesce(price, 0) FROM item;
DROP TABLE item;
ALTER TABLE new_item RENAME TO item;
COMMIT;
SELECT id, price FROM item;
```

Output:
```text
id | price
1 | 250
2 | 0
```

The ids are copied on purpose, so that references from other tables stay valid. The rebuild is also the moment to make the table strict.

### Key points

- Open the database in one function that sets all pragmas.
- Use one connection per thread, and let one place do the writing.
- Keep the schema version in `user_version`, and run missing migrations at the start.
- Changes that `ALTER TABLE` cannot do need a new table, a copy and a rename.

### Questions

Question: Which settings would you apply to every SQLite connection of a web application?
Answer: Foreign keys on, a busy timeout of some seconds, and WAL as the journal mode, which is stored in the file. With WAL, synchronous NORMAL is a good balance. They go into one function, because most of them are valid only for the connection that sets them.

Question: How do you update the database of an app that is installed on thousands of phones?
Answer: The app has a list of numbered migrations and reads user_version when it starts. It runs each missing step in a transaction together with the new number. So a phone can jump over several versions, and a crash leaves the last complete version.

Question: How do you add a NOT NULL constraint to an existing column?
Answer: ALTER TABLE cannot do it. I create a new table with the constraint, copy the rows with a value for the missing ones, drop the old table and rename the new one, all in one transaction. Indexes and triggers must be created again.

Question: Why should two threads not share one connection?
Answer: A transaction belongs to the connection. If one thread commits or rolls back, it also ends the work that the other thread has just begun. Each thread needs its own connection, or a single writer takes the work from a queue.

## Making SQLite fast
Before you turn any knob, find out what is slow. In nearly all cases, it is one of three things: a missing index, too many small transactions, or too much data that is read and not needed.

### Measure

- `EXPLAIN QUERY PLAN` for each slow query, as in the lesson on indexes.
- `.timer on` in the shell shows the time of each statement.
- A trace in the program: Python's `con.set_trace_callback(print)` prints each statement that runs. You will often see a query that runs a thousand times.

Test with a file of realistic size, and run the query twice. The second run has the pages in memory.

### Loading many rows

Four steps bring most of the speed:

1. One transaction for thousands of rows.
2. One prepared statement, used again with new values.
3. Create indexes **after** the load. Sorting everything once is faster than putting each row into its place.
4. Sort the input by the primary key if it is not a growing number.

```python
import sqlite3


def readings(count):
    for n in range(count):
        yield (n % 50, n, n * 0.5)


con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE reading (sensor INT, time INT, value REAL) STRICT")
with con:
    con.executemany("INSERT INTO reading VALUES (?, ?, ?)", readings(100_000))
    con.execute("CREATE INDEX reading_sensor ON reading (sensor, time)")
print(con.execute("SELECT count(*), max(value) FROM reading").fetchone())
```

Output:
```text
(100000, 49999.5)
```

The function gives one row at a time, so the program never holds all rows in memory. On a usual computer, this takes well under a second.

For a file that can be made again, `PRAGMA synchronous = OFF` and `journal_mode = OFF` or `MEMORY` during the first load save more time. After a crash you must start again with a new file. Never do this with data that you cannot replace.

### Useful settings

| Pragma | Effect | Hint |
|---|---|---|
| `journal_mode = WAL` | readers and the writer work together, fewer waits | nearly always |
| `synchronous = NORMAL` | fewer waits for the disk | with WAL |
| `cache_size = -65536` | 64 MB of pages for each connection | for big sorts, count your connections |
| `mmap_size = 268435456` | reads through memory mapping | measure, helps for reading |
| `temp_store = MEMORY` | temporary trees in memory | when sorts write to a slow disk |
| `optimize` | refreshes statistics where needed | before closing, or once a day |

Settings bring some percent. An index brings a factor of a thousand.

### Better queries

**Ask for less.** `SELECT *` prevents covering indexes and reads overflow pages.

**Page with a key.** `LIMIT 20 OFFSET 100000` reads 100,020 rows. Remember the last row of the page and go on behind it:

```sql
CREATE TABLE post (id INTEGER PRIMARY KEY, day TEXT, title TEXT);
CREATE INDEX post_day ON post (day, id);
INSERT INTO post (day, title) VALUES
  ('2031-04-01', 'A'), ('2031-04-02', 'B'), ('2031-04-02', 'C'),
  ('2031-04-03', 'D');
SELECT id, title FROM post
WHERE (day, id) > ('2031-04-02', 2) ORDER BY day, id LIMIT 2;
```

Output:
```text
id | title
3 | C
4 | D
```

The comparison of two values at once is called a **row value**. The id makes the order unique, so no row is lost when days are equal.

**Count wisely.** `SELECT count(*)` reads a whole tree, usually the smallest index. For a number that is shown on each page, keep a counter that a trigger updates.

**Help the planner.** If it takes a wrong index, run `ANALYZE` first. If that does not help, a plus sign takes a column out of the choice: `WHERE +status = 'open' AND customer = 7`. The value stays the same, but no index on `status` is used. Note the reason in a comment.

**Move work into SQL.** One statement with a join is faster than a loop in the program that reads and writes. A window function replaces many queries.

### Writes

Write speed is limited by commits, not by rows. Collect small writes, for example log lines, in memory and write them each second in one transaction. Be clear about what a crash can lose. Drop indexes that no query uses. Updating a row with the same values still writes, so add a condition such as `AND qty <> 5`.

### Exercise

A report takes 40 seconds. The trace shows 20,001 statements: one `SELECT id FROM customer` and then for each customer `SELECT sum(total) FROM orders WHERE customer = ?`. There is no index on `orders.customer`. Give the two best changes.

### Solution

The index on `orders (customer, total)` changes each inner query from a scan of all orders to a short search, and it is covering. This alone solves most of the problem. Then replace the loop by one statement: `SELECT c.id, coalesce(sum(o.total), 0) FROM customer c LEFT JOIN orders o ON o.customer = c.id GROUP BY c.id`. The `LEFT JOIN` keeps customers without orders. If all customers are needed, the one statement is fast even without the index, because SQLite can build an automatic one.

### Key points

- Look at the plan and count the statements before you change settings.
- Load in one transaction with one prepared statement, and create indexes at the end.
- Page with the last key and not with `OFFSET`.
- WAL with `synchronous = NORMAL` is the usual setting, and settings do not replace an index.

### Questions

Question: How do you import a million rows quickly?
Answer: In one transaction, or in groups of some ten thousand, with one prepared statement and values passed as parameters. Indexes are created after the import. For a file that can be made again, I also turn off the waiting for the disk during the load.

Question: Why is LIMIT 20 OFFSET 100000 slow, and what is better?
Answer: SQLite must read and throw away the first 100,000 rows. It is better to remember the sort values of the last row and ask for rows after it, with an index on these columns. This also avoids missing or double rows when data changes between two pages.

Question: What does a plus sign before a column in WHERE do?
Answer: It does not change the value, but the expression is no longer a plain column, so the planner cannot use an index for it. This is a way to stop a bad choice. First I would refresh the statistics with ANALYZE.

Question: Would you set cache_size to 1 GB for a web application with 50 connections?
Answer: No. The cache belongs to each connection, so in the worst case that is 50 GB. The operating system already caches the file for all of them. I would measure first and give more cache only to a connection that does large sorts or loads.

## Security, extensions and the limits of SQLite
SQLite has no users and no passwords. Whoever can read the file can read everything. So its security is the security of the file and of the SQL that you let in.

### Protecting the file

- Give the file and its **folder** only to the user of the application. SQLite needs write access to the folder too, for the journal.
- Never put the database into the public folder of a web server. Many leaks were just a download of `app.db`.
- The normal library does not encrypt. Use the encryption of the disk or the phone, or a build with encryption. Keep the key in the key store of the system, not next to the file.
- Backups need the same protection as the original.
- Store passwords only as slow, salted hashes, as in any database.

### Files and SQL from others

SQL text from users is dangerous even without a write. `ATTACH 'path' AS x` opens or creates other files, a recursive query can run forever, and `load_extension` can run foreign code. If you offer a field for free SQL, open the file read-only and add an **authorizer**, a function that allows or denies each action:

```python
import sqlite3

ALLOWED = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION}


def only_reading(action, arg1, arg2, database, source):
    return sqlite3.SQLITE_OK if action in ALLOWED else sqlite3.SQLITE_DENY


con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE t (x INTEGER)")
con.set_authorizer(only_reading)
print(con.execute("SELECT count(*) FROM t").fetchone())
for sql in ("DELETE FROM t", "ATTACH 'x.db' AS x"):
    try:
        con.execute(sql)
    except sqlite3.DatabaseError as error:
        print(error)
```

Output:
```text
(0,)
not authorized
not authorized
```

A real read-only connection is `sqlite3.connect("file:app.db?mode=ro", uri=True)`. Also limit the time, for example with a progress handler that stops the query. A database file from an unknown person is input too. Its schema can contain triggers and views that call functions. Run `PRAGMA trusted_schema = OFF` and `quick_check` before you use it.

### Extensions and own functions

SQLite is small, and you can add to it. FTS5, JSON and the R-Tree index for map data come with it. Others are loaded as files, such as those for vectors or geography. Loading is off by default, for good reasons. Turn it on only for the moment of loading a file that you ship.

You can also register a function of your own language:

```python
import sqlite3


def initials(name):
    return "".join(word[0] for word in name.split())


con = sqlite3.connect(":memory:")
con.create_function("initials", 1, initials, deterministic=True)
print(con.execute("SELECT initials('Asha Devi Rao')").fetchone()[0])
```

Output:
```text
ADR
```

`deterministic` promises that the same input gives the same result, and only such functions may be used in an index. Other programs that open the file do not have your function, so an index or trigger that uses it fails there.

### Hard limits

| Limit | Default |
|---|---|
| size of the database | about 281 TB |
| size of one text, blob or row | 1 billion bytes |
| columns in a table | 2,000 |
| parameters in a statement | 32,766 in newer versions |
| attached databases | 10 |
| writers at one time | 1 |

You will nearly never reach the first ones. The last one is the one that matters.

### When to move to a server database

Stay with SQLite when all programs run on one machine, writes are short, and one writer is enough. A web application with some hundred writes in a second and very many reads can be fine.

Move when one of these is true:

- Several machines must write to the same data.
- Long or many parallel writes are normal, and the queue grows.
- You need roles and permissions inside the database, or many people work directly in it.
- The service must go on without a break when its machine fails. Tools can copy an SQLite file to a second place, but switching over is your own work.

There are also products that add replication or a network service to SQLite. They change the trade: you get copies on more machines, and you run a server again. Check how they handle writes from several places.

Prepare for a later move from the beginning: strict tables, real foreign keys, ISO dates in UTC, standard SQL where possible, and all SQL in one layer of the code. Typical surprises are wrong types in old columns, `GROUP BY` with free columns, and text comparison.

### SQLite next to other tools

For large analysis over hundreds of millions of rows, a **column store** is faster, because it reads only the needed columns and compresses them. For a cache shared by many servers, use a memory store. For one value with a name on one machine, SQLite is often simpler than both.

### Exercise

A shop system runs on one server with SQLite. The company opens a second location and wants both to sell from the same stock, even when the connection is down for an hour. What do you suggest?

### Solution

A shared file over the network is no solution, because locks and WAL do not work there. If the connection were always up, one server database for both would be the simplest. Because sales must go on without it, each location needs local data. Give each one its own SQLite file with a table of sales, and send the sales to a central database when the connection is up, with ids that are unique across both. The stock at the center is the sum of all bookings. Both may sell the last piece in the same hour, so the business must decide how to handle that. No database can remove this case.

### Key points

- Access to the file is access to all data, so protect the file, its folder and its backups.
- Never run foreign SQL without a read-only connection, an authorizer and a time limit.
- The limit that matters is one writer on one machine.
- Move to a server for several writing machines, permissions or automatic failover, not for size alone.

### Questions

Question: How do you protect an SQLite database that has no user accounts?
Answer: With the rights of the file system: only the application's user can read the file and its folder. It lies outside of any public web folder. If the device can be stolen, I use disk encryption or an encrypting build, with the key in the system's key store. Backups get the same care.

Question: When do you replace SQLite with a server database?
Answer: When more than one machine must write, when parallel writes wait too long for each other, when roles inside the database are needed, or when the service must switch to another machine without a break. Much reading or a file of many gigabytes is not a reason by itself.

Question: Users may enter their own SELECT statements in your tool. What do you do?
Answer: I open the database read-only, set an authorizer that allows only reading, and stop queries that run too long. I also limit the number of rows and give access only to a copy or to views without private data. Checking the text for the word SELECT is not enough.

Question: Is SQLite a toy database that is only good for tests?
Answer: No. It has full transactions, is tested very thoroughly and runs in most phones and browsers. Its limits come from its design: one file, one machine, one writer. Inside these limits, it is often faster than a server, because no network is involved.
