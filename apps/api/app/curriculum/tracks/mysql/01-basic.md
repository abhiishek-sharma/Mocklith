---
title: The basics
level: basic
---

## InnoDB is the default storage engine
MySQL splits the work in two. The server part parses SQL and plans queries. A storage engine keeps the rows on disk. InnoDB is the default and the right choice for almost every table, because it supports transactions, row locks, foreign keys and recovery after a crash. Older engines such as MyISAM lack these. The trap is an old table that still uses another engine: `ROLLBACK` does not undo changes there. Also note that most schema statements, such as `ALTER TABLE`, commit the open transaction on their own.

```sql
CREATE TABLE accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner VARCHAR(100) NOT NULL,
  balance DECIMAL(12, 2) NOT NULL DEFAULT 0
) ENGINE = InnoDB;

SELECT table_name, engine
FROM information_schema.tables
WHERE table_schema = DATABASE();
```

### Key points

- Check the storage engine of that table.

### Questions

Question: You roll back a transaction, but the changes in one old table stay. What would you check?
Answer: Check the storage engine of that table. Engines such as MyISAM do not support transactions, so rollback has no effect on them. Converting the table to InnoDB fixes it.

## Text needs utf8mb4
A character set decides which characters a column can hold. In MySQL, use `utf8mb4`, which is full UTF-8 with up to four bytes per character. The older `utf8mb3`, long available under the short name `utf8`, holds at most three bytes, so it cannot store emoji and some rarer characters. A collation then decides how text is compared and sorted. Names ending in `_ci` ignore case, so `'Ana' = 'ana'` is true and a unique index treats the two as the same value. Joining columns with different collations can fail or stop an index from being used.

```sql
CREATE TABLE people (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL
) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

ALTER TABLE old_notes CONVERT TO CHARACTER SET utf8mb4;
```

### Key points

- The column probably uses the three-byte utf8mb3 character set, which cannot store four-byte characters.

### Questions

Question: Saving a comment with an emoji fails in an old MySQL table. What is the likely cause, and what is the fix?
Answer: The column probably uses the three-byte utf8mb3 character set, which cannot store four-byte characters. Convert the table to utf8mb4 and make sure the connection uses it too.

## Grouping rows and only_full_group_by
`GROUP BY` turns many rows into one row per group, and functions such as `COUNT` and `SUM` describe each group. Every other column you select must be part of the group, or be fixed by it. Otherwise MySQL would have to pick a value from some row in the group. The setting `ONLY_FULL_GROUP_BY`, on by default in current versions, rejects such queries. Do not switch it off to silence the error, because the values you get then are not predictable. Use `WHERE` to filter rows before grouping and `HAVING` to filter groups after.

```sql
SELECT customer_id, COUNT(*) AS orders, MAX(total) AS largest
FROM orders
WHERE status = 'paid'
GROUP BY customer_id
HAVING COUNT(*) >= 3;
```

### Key points

- A customer can have many orders with different statuses, so there is no single right value to show.

### Questions

Question: Why does MySQL reject a query that groups by customer_id but also selects the plain column status?
Answer: A customer can have many orders with different statuses, so there is no single right value to show. You must group by status too, or use an aggregate such as MAX.
