---
title: Transactions, indexes, search and backup
level: intermediate
---

## Transactions and the rollback journal
A money transfer changes two rows. If the power fails between them, neither half may remain alone. A **transaction** groups statements so that either all of them are kept or none. SQLite keeps this promise even when the program or the whole computer crashes.

### Starting and ending

`BEGIN` starts a transaction, `COMMIT` keeps it, and `ROLLBACK` undoes it. A statement outside of a transaction is a small transaction of its own.

```sql
CREATE TABLE account (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
INSERT INTO account VALUES (1, 100), (2, 50);
BEGIN;
UPDATE account SET balance = balance - 30 WHERE id = 1;
UPDATE account SET balance = balance + 30 WHERE id = 2;
ROLLBACK;
SELECT id, balance FROM account;
```

Output:
```text
id | balance
1 | 100
2 | 50
```

`SAVEPOINT name` marks a point inside a transaction. `ROLLBACK TO name` goes back to it without losing the rest, and `RELEASE name` forgets the mark. Libraries use this for nested blocks. SQLite does not allow `BEGIN` inside a transaction.

> A failed statement does not always end the transaction. When an `INSERT` breaks a constraint, only this statement is undone, and the transaction stays open. Your program must decide on `ROLLBACK`.

### How Python handles it

By default, Python's `sqlite3` module opens a transaction before the first `INSERT`, `UPDATE`, `DELETE` or `REPLACE`, and waits for your `commit()`. The connection used as a context manager commits at the end and rolls back after an exception:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE reading (id INTEGER PRIMARY KEY, value REAL NOT NULL)")
rows = [(1.5,), (2.5,), (None,)]
try:
    with con:
        con.executemany("INSERT INTO reading (value) VALUES (?)", rows)
except sqlite3.IntegrityError as error:
    print(error)
print(con.execute("SELECT count(*) FROM reading").fetchone()[0])
```

Output:
```text
NOT NULL constraint failed: reading.value
0
```

`with con:` does not close the connection. Other drivers behave differently, so read how yours starts a transaction.

### Why one big transaction is faster

A commit must make sure that the data is really on the disk. SQLite asks the operating system to write it out and waits. This takes much longer than the insert itself. With 10,000 separate inserts, you wait 10,000 times. In one transaction, you wait once. On a normal disk, this is often the difference between a minute and a fraction of a second.

So group writes that belong together. Do not make a transaction that lasts for minutes, because nobody else can write during it.

### What happens on the disk

In the default mode, SQLite uses a **rollback journal**:

1. The old content of the pages that will change is copied to a file `shop.db-journal`, and this file is written to the disk.
2. The new content is written into the database file.
3. The journal is deleted. **This moment is the commit.**

If the computer crashes in step 2, the journal is still there. The next program that opens the database sees it, copies the old pages back, and the transaction never happened. This is called a **hot journal**. Now you see why you must never delete a `-journal` file: without it, a half-written database stays as it is, damaged.

### How much safety

`PRAGMA synchronous` says how carefully SQLite waits for the disk.

| Value | Meaning |
|---|---|
| `FULL` | waits at every important step, the usual default |
| `NORMAL` | waits less often, a good match for WAL mode |
| `OFF` | does not wait, a crash of the computer can damage the file |

A crash of only your program cannot damage the database, even with `OFF`, because the operating system still has the data. Use `OFF` only for files that you can build again.

### Locks in this mode

Many connections can read at the same time. To write, a connection first takes the right to be the only writer. When it wants to change the file, all readers must finish, and new ones must wait. So a long read delays a commit, and a commit delays reads. The next lesson shows a mode that removes most of this waiting.

### Exercise

Write a function `transfer(con, source, target, amount)` that moves an amount between two accounts. It must raise `ValueError` and change nothing when the source has too little.

### Solution

```python
import sqlite3


def transfer(con, source, target, amount):
    with con:
        changed = con.execute(
            "UPDATE account SET balance = balance - ?"
            " WHERE id = ? AND balance >= ?",
            (amount, source, amount),
        ).rowcount
        if changed != 1:
            raise ValueError("not enough money")
        con.execute(
            "UPDATE account SET balance = balance + ? WHERE id = ?",
            (amount, target),
        )


con = sqlite3.connect(":memory:")
con.execute("CREATE TABLE account (id INTEGER PRIMARY KEY, balance INTEGER)")
con.execute("INSERT INTO account VALUES (1, 100), (2, 50)")
con.commit()
transfer(con, 1, 2, 30)
try:
    transfer(con, 1, 2, 500)
except ValueError as error:
    print(error)
print(con.execute("SELECT balance FROM account").fetchall())
```

Output:
```text
not enough money
[(70,), (80,)]
```

The check and the change happen in one statement, so nothing can come between them. The exception leaves the `with` block, which rolls back.

### Key points

- A transaction is kept as a whole or not at all, even after a crash.
- Each commit waits for the disk, so put many writes into one transaction.
- The rollback journal holds the old pages, and deleting it is the commit.
- Never remove a `-journal` file by hand.

### Questions

Question: Why is inserting 10,000 rows in one transaction so much faster than one by one?
Answer: Without a transaction around them, each insert is its own transaction, and each commit waits until the disk confirms the data. One transaction pays for this wait only once. The inserts themselves are cheap.

Question: What happens when the computer loses power in the middle of a commit?
Answer: The journal with the old pages is still on the disk. The next connection finds it and restores the old state before anyone reads. So the transaction is undone as a whole.

Question: A colleague deletes a -journal file because it looks like garbage. What can happen?
Answer: If it was left by a crash, it holds the only copy of the old pages. Without it, SQLite cannot undo the half-written changes, and the database may be damaged. The file must stay with the database.

Question: An insert inside a transaction fails with a constraint error. Is the transaction over?
Answer: Usually not. Only the failed statement is undone, and the earlier ones are still waiting. The program has to roll back or continue and commit on purpose.

## WAL mode, locks and busy errors
"Database is locked" is the most searched error message of SQLite. It is not a bug. It says that somebody else is writing. To handle it well, you need the locking rules and one better mode.

### One writer at a time

SQLite allows exactly **one writer** for the whole database file. Not one for each table or row: one. Two programs that change different tables still take turns. Each turn is short, often less than a millisecond, so this is enough for a lot of work.

In the rollback journal mode, readers and the writer also block each other during a commit. **WAL**, write-ahead logging, removes that.

### How WAL works

In WAL mode, a commit does not touch the main file. New versions of pages are added to the end of a second file, `shop.db-wal`. A reader remembers where the end of this file was when its transaction began, and it ignores everything after that point. So:

- readers do not block the writer,
- the writer does not block readers,
- each reader sees one fixed state, a **snapshot**, during its whole transaction.

There is still only one writer.

```python
import os
import sqlite3
import tempfile

path = os.path.join(tempfile.mkdtemp(), "app.db")
writer = sqlite3.connect(path, isolation_level=None)
print(writer.execute("PRAGMA journal_mode = WAL").fetchone()[0])
writer.execute("CREATE TABLE t (x INTEGER)")
writer.execute("INSERT INTO t VALUES (1)")

reader = sqlite3.connect(path, isolation_level=None)
reader.execute("BEGIN")
print("before", reader.execute("SELECT count(*) FROM t").fetchone()[0])
writer.execute("INSERT INTO t VALUES (2)")
print("during", reader.execute("SELECT count(*) FROM t").fetchone()[0])
reader.execute("COMMIT")
print("after", reader.execute("SELECT count(*) FROM t").fetchone()[0])
```

Output:
```text
wal
before 1
during 1
after 2
```

`isolation_level=None` tells Python not to open transactions by itself. The mode is stored in the file, so you set it once. A third file, `-shm`, helps the connections to find pages in the log. It uses shared memory, so all programs must run on **one machine**. WAL does not work on a network drive.

### Checkpoints

The log cannot grow forever. A **checkpoint** copies the pages back into the main file. It happens automatically when the log has about 1,000 pages. A reader with an old snapshot stops this, because it still needs the old pages. If some program keeps a transaction open for hours, the `-wal` file grows and reading gets slower. So end read transactions quickly. `PRAGMA wal_checkpoint(TRUNCATE)` runs a checkpoint and empties the log.

### Waiting in place of failing

When a connection wants to write and another is writing, SQLite returns the error `SQLITE_BUSY`, "database is locked". With a **busy timeout**, it tries again for some time first:

```sql
PRAGMA busy_timeout = 5000;
```

The number is in milliseconds and belongs to the connection. Many drivers start with 0. Python uses 5 seconds, from the argument `timeout`. Always set it on purpose.

### The error that a timeout does not cure

This case confuses even experienced people. A transaction begins with a read and later writes. Between the two, another connection commits a change:

```python
import os
import sqlite3
import tempfile

path = os.path.join(tempfile.mkdtemp(), "app.db")
a = sqlite3.connect(path, isolation_level=None, timeout=5)
b = sqlite3.connect(path, isolation_level=None, timeout=5)
a.execute("PRAGMA journal_mode = WAL")
a.execute("CREATE TABLE t (x INTEGER)")

a.execute("BEGIN")
a.execute("SELECT count(*) FROM t").fetchone()
b.execute("INSERT INTO t VALUES (1)")
try:
    a.execute("INSERT INTO t VALUES (2)")
except sqlite3.OperationalError as error:
    print(error)
a.execute("ROLLBACK")

a.execute("BEGIN IMMEDIATE")
a.execute("INSERT INTO t VALUES (2)")
a.execute("COMMIT")
print(a.execute("SELECT count(*) FROM t").fetchone()[0])
```

Output:
```text
database is locked
2
```

The error comes **at once**, although the timeout is 5 seconds. Connection `a` decided something on the basis of an old snapshot. Waiting cannot make it new again, so SQLite refuses. The cure is `BEGIN IMMEDIATE`. It takes the right to write at the start, before the first read. If somebody else is writing, it waits there, where waiting helps.

The rule: a transaction that will write starts with `BEGIN IMMEDIATE`. A plain `BEGIN` takes no lock until the first statement.

### Keep transactions short

Do not call a web service, wait for a user or do long calculations between `BEGIN IMMEDIATE` and `COMMIT`. Prepare the data first, then write, then commit. Also finish each query. A cursor that was read only halfway can hold a read transaction open.

### Exercise

A small web application on one server gets "database is locked" several times a day. It uses the default journal mode, opens a connection for each request, and calls a payment service inside a transaction. Write your plan.

### Solution

First, move the call to the payment service out of the transaction: store the order, commit, call the service, then store the result. Second, switch to WAL once, so readers and the writer do not disturb each other. Third, set a busy timeout of some seconds in the function that opens the connection. Fourth, use `BEGIN IMMEDIATE` for each transaction that writes. If errors remain, log how long each write transaction takes and shorten the longest one.

### Key points

- One writer at a time for the whole file, in every mode.
- WAL lets readers and the writer work side by side, on one machine only.
- Set a busy timeout for each connection.
- Start writing transactions with `BEGIN IMMEDIATE`.

### Questions

Question: What does WAL mode solve, and what does it not solve?
Answer: Readers no longer block the writer, and the writer no longer blocks readers, because new pages go to a separate log. It does not allow two writers at the same time. They still take turns and need a busy timeout.

Question: You set a busy timeout of 5 seconds, but the error database is locked comes at once. Why?
Answer: The transaction started as a reader, and another connection committed before it tried to write. Its snapshot is old, so waiting would not help. Start with BEGIN IMMEDIATE to get the write lock before the first read.

Question: The -wal file has grown to several gigabytes. What is the likely cause?
Answer: A checkpoint cannot finish because a connection keeps an old read transaction open, for example an unfinished query. Find and end it, then run a checkpoint with TRUNCATE. Very large write transactions also make the log grow.

Question: Can you put an SQLite database in WAL mode on a network drive for two servers?
Answer: No. WAL needs memory that is shared between the processes, so they must run on one machine. File locks on network drives are also often unreliable, in any mode. Use a server database, or let one service own the file.

## Indexes and EXPLAIN QUERY PLAN
A table of 500 rows is fast without any care. With 5 million rows, the same query takes seconds. The cause is nearly always that SQLite reads the whole table. An index lets it jump to the right place.

### What an index is

A table is a tree sorted by rowid. An **index** is a second tree, sorted by the columns that you choose, and each entry holds these values and the rowid. SQLite finds the entry in the index, takes the rowid and fetches the row from the table.

`EXPLAIN QUERY PLAN` in front of a query shows how SQLite will run it:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.executescript("""
    CREATE TABLE orders (
        id INTEGER PRIMARY KEY, customer INT, day TEXT, total INT, note TEXT);
    CREATE INDEX by_customer ON orders (customer, day);
""")


def plan(sql):
    for row in con.execute("EXPLAIN QUERY PLAN " + sql):
        print(row[3])


plan("SELECT * FROM orders WHERE id = 7")
plan("SELECT * FROM orders WHERE customer = 7")
plan("SELECT day FROM orders WHERE customer = 7 AND day > '2031'")
plan("SELECT * FROM orders WHERE day = '2031-04-09'")
plan("SELECT * FROM orders WHERE customer = 7 ORDER BY total")
```

Output:
```text
SEARCH orders USING INTEGER PRIMARY KEY (rowid=?)
SEARCH orders USING INDEX by_customer (customer=?)
SEARCH orders USING COVERING INDEX by_customer (customer=? AND day>?)
SCAN orders
SEARCH orders USING INDEX by_customer (customer=?)
USE TEMP B-TREE FOR ORDER BY
```

| Words | Meaning |
|---|---|
| `SCAN` | reads everything, one after the other |
| `SEARCH` | jumps to the matching part |
| `USING INDEX` | uses the index and then the table |
| `USING COVERING INDEX` | the index has all needed columns, the table is not touched |
| `USE TEMP B-TREE` | sorts or groups in an extra step |

The fourth query is a `SCAN`, although `day` is in the index. The next part explains why.

### The order of columns

An index on `(customer, day)` is like a phone book sorted by last name and then first name. You find all entries of one last name quickly, but not all people with one first name. So an index helps when the query uses its columns **from the left**: `customer` alone, or `customer` and `day`.

Put columns with `=` first, then **one** column with a range such as `>` or `BETWEEN`. After a range, later columns cannot narrow the search. If the index order fits `ORDER BY`, the extra sort disappears.

### When an index is not used

- The column is inside a function or a calculation: `WHERE lower(name) = 'asha'` or `WHERE total * 2 > 100`.
- The comparison uses another rule than the index, such as `COLLATE NOCASE` with a normal index. `LIKE 'ab%'` can use an index only when the index was made with `NOCASE`, because `LIKE` ignores case.
- `LIKE '%ab'` starts with a wildcard. There is no beginning to jump to.
- Different columns are joined by `OR` and one of them has no index.

### Special indexes

```sql
CREATE TABLE person (id INTEGER PRIMARY KEY, name TEXT, email TEXT, left_at TEXT);

-- on an expression
CREATE INDEX person_lower ON person (lower(name));

-- only some rows
CREATE INDEX person_active ON person (name) WHERE left_at IS NULL;

-- a rule for some rows
CREATE UNIQUE INDEX one_active_email ON person (email) WHERE left_at IS NULL;

INSERT INTO person (name, email, left_at) VALUES
  ('Asha', 'a@example.com', '2030-01-01'), ('Asha', 'a@example.com', NULL);
SELECT count(*) AS rows_stored FROM person;
```

Output:
```text
rows_stored
2
```

An **expression index** stores the result of a function, and a query must use exactly the same expression. A **partial index** holds only the rows that match its `WHERE`. It is small, and it is used only when the query contains that condition. The last one allows an email to appear again after a person has left.

### Statistics

SQLite chooses between indexes with rough assumptions. `ANALYZE` counts real values and stores the result in the table `sqlite_stat1`. A simple habit is `PRAGMA optimize` before you close a long-lived connection. It runs an analysis only where it seems useful.

### The price

Each index must be changed with each insert, delete and update of its columns, and it takes space. A table with ten indexes writes about ten times as many trees. Remove indexes that repeat the start of another one: `(customer)` is not needed when `(customer, day)` exists.

For a join, the column on the inner side needs an index. If it is missing, SQLite may build one for a single query. The plan then shows `AUTOMATIC COVERING INDEX`, a clear hint that you should create it.

### Exercise

This query is slow: `SELECT id, total FROM orders WHERE day >= '2031-04-01' AND customer = 7 ORDER BY day`. Which index makes it covering and removes the sort?

### Solution

```sql
CREATE INDEX orders_customer_day_total ON orders (customer, day, total);
```

`customer` has `=`, so it comes first. `day` has the range and also gives the order. `total` is added so that the table is not needed. The `id` is the rowid, which each index entry holds anyway, so it need not be listed.

### Key points

- `SCAN` reads all rows, and `SEARCH` jumps to the right ones.
- An index works from its left column: equality first, then one range.
- A covering index holds all columns that the query needs.
- Partial and expression indexes solve special cases with little space.

### Questions

Question: What is the difference between SCAN and SEARCH in a query plan?
Answer: SCAN goes through the whole table or index. SEARCH uses the order of a tree to go directly to the matching entries. A SCAN of a small table is fine, but on a big one it is the first thing to fix.

Question: An index on (customer, day) exists. Why does WHERE day = ? not use it well?
Answer: The index is sorted by customer first, so entries with the same day are spread over the whole tree. The query needs an index that starts with day. The existing one helps when customer is also given.

Question: What is a covering index, and why is it faster?
Answer: It contains all columns that a query needs. SQLite then reads only the index and skips the second search in the table for each row. The price is a bigger index and slower writes.

Question: How do you make sure that an email is unique, but only among active users?
Answer: With a partial unique index: CREATE UNIQUE INDEX ... ON users (email) WHERE deleted_at IS NULL. Rows that do not match the condition are not in the index, so they are not checked.

## Full text search with FTS5
A user types "garden tool" and expects notes with these words. `LIKE '%garden%'` reads every row, finds "kindergarten" too, and cannot rank the results. SQLite has a real search engine built in, the extension **FTS5**.

### A search table

```sql
CREATE VIRTUAL TABLE note_search USING fts5(title, body);
INSERT INTO note_search (title, body) VALUES
  ('Garden plan', 'Buy tools and seeds for the garden'),
  ('Shopping', 'Milk, rice and a garden hose'),
  ('Work', 'The kindergarten opens at eight');

SELECT rowid, title FROM note_search
WHERE note_search MATCH 'garden' ORDER BY rank;
```

Output:
```text
rowid | title
1 | Garden plan
2 | Shopping
```

A **virtual table** looks like a table, but an extension manages its data. FTS5 splits each text into words, called **tokens**, and keeps an **inverted index**: for each word, the list of rows and positions where it appears. `MATCH` looks up the words there. The third note does not match, because `kindergarten` is another word.

`rank` is a number from the formula **bm25**. A row is better when the word is frequent in it, rare in all others, and when the text is short. Smaller numbers are better, so sort in the normal order.

### The query language

| Query | Finds rows with |
|---|---|
| `garden hose` | both words, anywhere |
| `garden OR lawn` | at least one of them |
| `garden NOT hose` | the first and not the second |
| `"garden hose"` | the words next to each other in this order |
| `gard*` | words that start with `gard` |
| `title : garden` | the word in one column |
| `NEAR(milk hose, 5)` | both words close together |

User input can contain characters that have a meaning here, such as `"` or `-`, and the query then ends with a syntax error. So do not pass raw input. Put each word into double quotes, and double the quotes inside:

```python
import sqlite3


def to_query(text):
    words = text.replace('"', ' ').split()
    return " ".join(f'"{word}"*' for word in words)


con = sqlite3.connect(":memory:")
con.execute("CREATE VIRTUAL TABLE docs USING fts5(body)")
con.executemany(
    "INSERT INTO docs VALUES (?)", [("e-mail settings",), ("printer settings",)]
)
query = to_query('e-mail sett')
print(query)
sql = "SELECT highlight(docs, 0, '[', ']') FROM docs WHERE docs MATCH ?"
print(con.execute(sql, (query,)).fetchall())
```

Output:
```text
"e-mail"* "sett"*
[('[e-mail] [settings]',)]
```

The star after the quotes makes each word a prefix, which fits a search field that reacts while the user types. `highlight` marks the matches, and `snippet` cuts out a short piece around them. Escape the text for HTML before you add such marks to a page.

### Tokenizers

The **tokenizer** decides what a word is. The default, `unicode61`, splits at everything that is not a letter or a digit, ignores upper and lower case, and removes accents from Latin letters. `porter` also cuts English endings, so `running` finds `run`:

```sql
CREATE VIRTUAL TABLE en USING fts5(body, tokenize = 'porter unicode61');
INSERT INTO en VALUES ('She was running late');
SELECT count(*) AS found FROM en WHERE en MATCH 'run';
```

Output:
```text
found
1
```

`trigram` indexes every group of three characters. It finds parts inside words and speeds up `LIKE '%...%'`, but the index is much bigger. Languages without spaces between words need `trigram` or a special tokenizer.

### Keeping your normal table

Usually the notes live in a normal table with keys and constraints, and the search table is only an index over it. With an **external content** table, the text is not stored twice, and triggers keep both in step:

```sql
CREATE TABLE note (id INTEGER PRIMARY KEY, title TEXT, body TEXT);
CREATE VIRTUAL TABLE note_fts USING fts5(
  title, body, content = 'note', content_rowid = 'id'
);

CREATE TRIGGER note_ai AFTER INSERT ON note BEGIN
  INSERT INTO note_fts (rowid, title, body)
  VALUES (new.id, new.title, new.body);
END;
CREATE TRIGGER note_ad AFTER DELETE ON note BEGIN
  INSERT INTO note_fts (note_fts, rowid, title, body)
  VALUES ('delete', old.id, old.title, old.body);
END;
CREATE TRIGGER note_au AFTER UPDATE ON note BEGIN
  INSERT INTO note_fts (note_fts, rowid, title, body)
  VALUES ('delete', old.id, old.title, old.body);
  INSERT INTO note_fts (rowid, title, body)
  VALUES (new.id, new.title, new.body);
END;

INSERT INTO note (title, body) VALUES ('Trip', 'Pack the red tent');
UPDATE note SET body = 'Pack the blue tent' WHERE id = 1;
SELECT count(*) AS red FROM note_fts WHERE note_fts MATCH 'red';
SELECT count(*) AS blue FROM note_fts WHERE note_fts MATCH 'blue';
```

Output:
```text
red
0
blue
1
```

The insert with the word `'delete'` in the column named like the table is a command. It needs the **old** text, because FTS5 must know which words to remove. If the two get out of step, results are wrong. `INSERT INTO note_fts (note_fts) VALUES ('rebuild')` builds the index again.

### Where it ends

FTS5 has no tolerance for typing errors, no meaning of words, and no automatic synonyms. For a search over one application's notes, mails or products, it is excellent. For many servers or very rich ranking, use a search engine.

### Exercise

Notes with the word in the title should come before notes with it in the body. How do you do it?

### Solution

`bm25` takes a weight for each column: `ORDER BY bm25(note_fts, 10.0, 1.0)`. A match in the title now counts ten times as much as one in the body. The order is still ascending, because better rows have smaller numbers.

### Key points

- FTS5 keeps an index of words, so a search does not read every row.
- `MATCH` has its own query language, so quote the words of user input.
- `ORDER BY rank` gives the best rows first.
- An external content table needs three triggers, and `rebuild` repairs it.

### Questions

Question: Why use FTS5 and not LIKE with wildcards?
Answer: LIKE with a leading wildcard reads all rows and matches parts of words. FTS5 looks words up in an inverted index, ranks the results, and supports phrases, prefixes and word forms. For large texts, it is faster by orders of magnitude.

Question: A search field shows an error when a user types a quote. What is wrong?
Answer: The input goes to MATCH as it is, and characters such as quotes and minus signs belong to the query language. Split the input into words, put each into double quotes, and pass the result as a parameter.

Question: What is an external content table in FTS5?
Answer: A search index that does not store the text itself but refers to a normal table by rowid. It saves space. The application or triggers must keep the index in step, and a delete needs the old text.

Question: What does the porter tokenizer do, and when is it wrong?
Answer: It reduces English words to a stem, so running and runs find run. For texts in other languages or for product codes, it brings nothing or wrong matches. Then use unicode61, or trigram for parts of words.

## JSON in tables
A web service sends you settings, addresses and labels as JSON. You could make a column for each key, but the keys change often, and you search only two of them. SQLite can store the JSON as it is and work with its parts.

### Reading values

There is no JSON column type. The text is stored in a `TEXT` column, and functions read it:

```sql
CREATE TABLE event (
  id INTEGER PRIMARY KEY,
  data TEXT NOT NULL CHECK (json_valid(data))
) STRICT;
INSERT INTO event (data) VALUES
  ('{"type":"login","user":{"name":"Asha"},"tags":["web","new"]}'),
  ('{"type":"logout","user":{"name":"Ben"},"tags":[]}');

SELECT data ->> '$.type' AS type,
       data ->> '$.user.name' AS name,
       data -> '$.tags' AS tags,
       json_array_length(data, '$.tags') AS n
FROM event;
```

Output:
```text
type | name | tags | n
login | Asha | ["web","new"] | 2
logout | Ben | [] | 0
```

The path starts with `$`, the whole document. `.name` goes into an object, and `[0]` into an array. `[#-1]` is the last item.

| Form | Gives |
|---|---|
| `data -> '$.x'` | the part as JSON text, so a string keeps its quotes |
| `data ->> '$.x'` | the part as an SQL value: text, number or NULL |
| `json_extract(data, '$.x')` | like `->>`, and an object or array comes as JSON text |

Use `->>` in conditions. `data -> '$.type' = 'login'` is false, because the left side is `"login"` with quotes. The `CHECK` with `json_valid` keeps broken text out.

### Changing parts

```sql
SELECT json_set('{"a":1,"b":2}', '$.b', 5, '$.c', 9) AS s,
       json_insert('{"a":1}', '$.a', 7) AS i,
       json_replace('{"a":1}', '$.z', 7) AS r,
       json_remove('{"a":1,"b":2}', '$.a') AS d,
       json_patch('{"a":1,"b":2}', '{"b":null,"c":3}') AS p;
```

Output:
```text
s | i | r | d | p
{"a":1,"b":5,"c":9} | {"a":1} | {"a":1} | {"b":2} | {"a":1,"c":3}
```

`json_set` changes or adds, `json_insert` only adds, and `json_replace` only changes. These functions return a new text. To save it, write `UPDATE event SET data = json_set(data, ...)`. To put a list inside, wrap it: `json_set(data, '$.tags', json('["a"]'))`. Without `json(...)`, it would be stored as a string.

### From JSON to rows, and back

`json_each` is a function that acts as a table with one row for each item:

```sql
CREATE TABLE post (id INTEGER PRIMARY KEY, tags TEXT);
INSERT INTO post (tags) VALUES ('["sql","web"]'), ('["web"]');

SELECT tag.value AS tag, count(*) AS posts
FROM post, json_each(post.tags) AS tag
GROUP BY tag.value ORDER BY posts DESC;

SELECT json_group_array(json_object('id', id, 'n', json_array_length(tags)))
  AS list FROM post;
```

Output:
```text
tag | posts
web | 2
sql | 1
list
[{"id":1,"n":2},{"id":2,"n":1}]
```

`json_each` also solves a common problem: passing a list as **one** parameter. `WHERE id IN (SELECT value FROM json_each(?))` works for any number of ids, with the parameter `'[3, 5, 9]'`.

### Making it fast

A condition on a JSON path reads and parses every row. For keys that you search often, make a **generated column** and an index:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.executescript("""
    CREATE TABLE event (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    ALTER TABLE event ADD COLUMN type TEXT
        GENERATED ALWAYS AS (data ->> '$.type') VIRTUAL;
    CREATE INDEX event_type ON event (type);
    INSERT INTO event (data) VALUES ('{"type":"login"}'), ('{"type":"logout"}');
""")
sql = "SELECT id, type FROM event WHERE type = 'login'"
print(con.execute(sql).fetchall())
print(con.execute("EXPLAIN QUERY PLAN " + sql).fetchone()[3])
```

Output:
```text
[(1, 'login')]
SEARCH event USING INDEX event_type (type=?)
```

A `VIRTUAL` column is calculated when it is read and takes no space in the table. The index stores the values. The new column also gives the key a proper name for all queries.

Since version 3.45, there is also a binary form, **JSONB**. `jsonb(text)` creates it, and you store it in a `BLOB` column. The functions read it without parsing the text each time. Send it out through `json(data)`, because the binary form is only for SQLite.

### Column or JSON?

Use normal columns for everything that you filter, join, sort or must check. They are smaller, they have constraints, and spelling errors are found. Use JSON for parts that are optional, differ for each row, or come from outside and are only passed on. A design with a single `data` column for everything has given up most of what a database does for you.

### Exercise

A table `product(id, name, specs)` holds JSON such as `{"color":"red","weight":3}`. Write a query for all red products heavier than 2, and tell how you speed it up.

### Solution

```sql
CREATE TABLE product (id INTEGER PRIMARY KEY, name TEXT, specs TEXT);
INSERT INTO product (name, specs) VALUES
  ('Ball', '{"color":"red","weight":3}'),
  ('Cup', '{"color":"red","weight":1}'),
  ('Lamp', '{"color":"blue","weight":4}');
SELECT name FROM product
WHERE specs ->> '$.color' = 'red' AND specs ->> '$.weight' > 2;
```

Output:
```text
name
Ball
```

`->>` returns the weight as a number, so the comparison is numeric. An index on the expression, `CREATE INDEX p ON product (specs ->> '$.color')`, helps if the query uses exactly the same expression. If color is used in many places, it deserves a column of its own.

### Key points

- JSON is stored as text, and `json_valid` in a `CHECK` protects it.
- `->` gives JSON, and `->>` gives an SQL value.
- `json_each` turns an array into rows, and it is a way to pass a list as one parameter.
- Index a path with a generated column or an expression index.

### Questions

Question: What is the difference between -> and ->> in SQLite?
Answer: The first returns the part as JSON text, so a string still has its quotes. The second returns a normal SQL value, such as a text without quotes or a number. For comparisons you want the second.

Question: How do you pass a list of ids of unknown length to a query?
Answer: As one JSON parameter: WHERE id IN (SELECT value FROM json_each(?)). The SQL text stays the same for each length, and nothing is joined into it.

Question: A filter on a JSON key gets slow with a million rows. What do you do?
Answer: I create a generated column for this key and an index on it, or an index on the expression. The query then searches the index and does not parse each document. If the key is important and always present, I move it to a normal column.

Question: When is JSON in a relational table a bad idea?
Answer: When the values are used for joins, filters, sums or rules. They then have no types, no constraints and no foreign keys, and each query must know the path. JSON fits optional data that is mostly stored and returned as a whole.

## Backup, checks and repair
A database in one file seems easy to back up: copy the file. It works on your desk and fails in production, where the program is writing while you copy.

### Why a plain copy is dangerous

A copy tool reads the file from start to end. If a transaction changes pages meanwhile, the copy contains some old and some new pages. In WAL mode, the newest data is not even in the main file, but in `-wal`. A copy without it lacks the last transactions, and a mix of files from different moments can be damaged. The copy opens without an error, and the problem shows up when you need it.

A plain copy is safe only when no program has the database open.

### Three safe ways

**The backup command** copies page by page and starts again if the source is changed by another connection:

```bash
sqlite3 shop.db ".backup backup.db"
```

**The backup API** does the same from a program:

```python
import sqlite3

source = sqlite3.connect(":memory:")
source.execute("CREATE TABLE t (x)")
source.execute("INSERT INTO t VALUES (42)")
source.commit()

target = sqlite3.connect(":memory:")
source.backup(target)
print(target.execute("SELECT x FROM t").fetchone())
```

Output:
```text
(42,)
```

This also loads a file into memory or saves a database from memory to a file.

**`VACUUM INTO`** writes a fresh and compact copy from one snapshot. It is plain SQL, so it works from every driver:

```sql
VACUUM INTO 'backup-2031-04-09.db';
```

The target must not exist. In WAL mode, writers can go on during it.

`.dump` writes SQL text. It is slow to load, but readable, and it is good for moving to another version or for keeping small databases in version control.

### A backup is not finished without a test

Run this on the copy, not only on the original:

```python
import sqlite3

con = sqlite3.connect(":memory:")
con.executescript("CREATE TABLE t (x INTEGER); INSERT INTO t VALUES (1), (2);")
print(con.execute("PRAGMA integrity_check").fetchone()[0])
print(con.execute("PRAGMA foreign_key_check").fetchall())
print(con.execute("SELECT count(*) FROM t").fetchone()[0])
```

Output:
```text
ok
[]
2
```

`integrity_check` reads the whole file and compares tables with their indexes. `quick_check` leaves out the comparison and is faster. Send the copy to another machine, keep several generations, and restore one from time to time.

For a server that must lose almost nothing, tools exist that watch the `-wal` file and send each part to a remote storage. With them you can restore to a moment a few seconds ago.

### What damages a database

SQLite files break rarely, and nearly always for a reason outside of SQLite:

- a copy or a restore while a program was writing,
- a deleted or missing `-journal` or `-wal` file,
- a network drive with broken locks,
- a disk that reports data as written when it is not,
- another program that writes into the file,
- a process that carries an open connection through `fork`.

The error is "database disk image is malformed". Then work in this order: stop all programs, copy all files that belong to the database, and try on the copy. If you have a good backup, use it. If not, `.recover` reads as many rows as possible:

```bash
sqlite3 damaged.db ".recover" | sqlite3 rescued.db
```

If only an index is damaged, `REINDEX` builds it again from the table.

### Space

When you delete rows, the file does not get smaller. Free pages stay in the file and are used again. `VACUUM` writes the whole database new, without gaps, and gives the space back. It needs up to twice the size of the file for a while, and it blocks other writers. Run it after a big deletion, not every night. Deleted content may also stay readable in free pages. `PRAGMA secure_delete = ON` overwrites it.

### Exercise

A cron job runs `cp /data/app.db /backup/app.db` each night, while the web application is running in WAL mode. Name two problems, and write a better command line with a check.

### Solution

The copy lacks everything that is only in `app.db-wal`, and it can mix pages from before and after a checkpoint. It also overwrites the only backup, even with a bad one.

```bash
set -e
target="/backup/app-$(date +%F).db"
sqlite3 /data/app.db "VACUUM INTO '$target'"
test "$(sqlite3 "$target" 'PRAGMA integrity_check')" = "ok"
```

`set -e` stops the script at the first error. The date in the name keeps older copies, and a second job can delete those that are too old.

### Key points

- Never copy the file while a program writes. Use `.backup`, the backup API or `VACUUM INTO`.
- Check the copy with `integrity_check`, and restore one regularly.
- Deleting rows leaves free pages, and only `VACUUM` makes the file smaller.
- Damage comes from outside: bad copies, lost journal files, network drives.

### Questions

Question: Why is cp not a safe backup for a running application?
Answer: The copy is not made at one moment, so it can contain pages from different transactions. In WAL mode, the newest data is in a second file. Use VACUUM INTO or the backup API, which read one consistent state.

Question: You deleted 80 percent of the rows, and the file has the same size. Why, and what do you do?
Answer: SQLite keeps the free pages in the file for later use. If the space is needed elsewhere, run VACUUM, which rewrites the file. It takes time and extra disk space and blocks writers, so do it in a quiet hour.

Question: What do you do when you see database disk image is malformed?
Answer: I stop all writers and copy the database with its journal or WAL file. I look for a good backup first. If there is none, I run .recover on the copy into a new file, check it, and compare counts. Then I look for the cause, such as an unsafe copy or a network drive.

Question: What does PRAGMA integrity_check do?
Answer: It reads the whole database and checks the structure of the pages and that indexes match their tables. It returns ok or a list of problems. It does not check foreign keys, for which foreign_key_check exists.
