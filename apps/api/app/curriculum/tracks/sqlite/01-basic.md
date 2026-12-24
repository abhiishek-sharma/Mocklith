---
title: The basics
level: basic
---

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

### Key points

- The database engine is a library inside the app, and the data is one local file.

### Questions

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

### Key points

- In a normal table the declared type is only a preference, so SQLite keeps a value it cannot convert.

### Questions

Question: How can the word "many" end up in an INTEGER column in SQLite, and how do you stop it?
Answer: In a normal table the declared type is only a preference, so SQLite keeps a value it cannot convert. Create the table as STRICT, and it rejects the wrong type.
