---
title: Going further
level: intermediate
---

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

### Key points

- It lets readers continue while one connection writes.

### Questions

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

### Key points

- Every commit waits for the disk to confirm the data.

### Questions

Question: Why is inserting thousands of rows in one transaction so much faster than inserting them one by one?
Answer: Every commit waits for the disk to confirm the data. One transaction pays that cost once, while separate inserts pay it for every row.
