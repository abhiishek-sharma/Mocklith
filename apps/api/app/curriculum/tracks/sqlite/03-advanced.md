---
title: In depth
level: advanced
---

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

### Key points

- The index holds customer and total, which is all the first query needs.

### Questions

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

### Key points

- The transaction began as a reader, and another connection wrote before it tried to write.

### Questions

Question: You set a busy timeout but still get "database is locked" at once in transactions that read and then write. Why, and what is the fix?
Answer: The transaction began as a reader, and another connection wrote before it tried to write. Its snapshot is old, so waiting cannot help and SQLite fails at once. Use BEGIN IMMEDIATE to take the write lock at the start.
