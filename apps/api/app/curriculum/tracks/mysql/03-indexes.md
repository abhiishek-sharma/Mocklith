---
title: Indexes in InnoDB
level: intermediate
---

## The clustered index and secondary indexes
Without an index, finding one order among 200,000 means reading all of them. An index is a sorted structure that leads to the right place in a few steps. InnoDB goes further than many databases: the table itself is an index. Once you understand this one idea, most advice about MySQL performance explains itself.

### A B-tree of pages

InnoDB reads and writes **pages** of 16 KB. An index is a tree of such pages, a **B+ tree**. The top page, the root, holds key ranges and pointers to pages one level lower. The lowest level, the **leaf pages**, holds the entries in sorted order, and each leaf knows its neighbors.

A page in the middle holds many hundreds of keys, so the tree is very flat. This small program estimates the height for a table with a `BIGINT` key.

```python
PAGE = 16 * 1024 * 0.9
keys_per_node = PAGE / (8 + 6 + 8)
rows_per_leaf = PAGE / 200


def height(rows):
    levels = 1
    capacity = rows_per_leaf
    while capacity < rows:
        capacity *= keys_per_node
        levels += 1
    return levels


for rows in (50, 40_000, 25_000_000, 5_000_000_000):
    print(rows, height(rows))
```

Output:
```text
50 1
40000 2
25000000 3
5000000000 4
```

The assumptions are rows of 200 bytes and pages that are 90 percent full, with 8 bytes for the key, 6 for the pointer and 8 for overhead. The message is this: even with billions of rows, a lookup reads about four pages, and the upper ones are nearly always in memory.

### The table is the primary key index

InnoDB stores the full rows in the leaves of the primary key's tree. This is the **clustered index**. There is no other place where the table lives. A lookup by primary key ends directly at the row, and a range of primary keys lies side by side in the same pages.

If you do not define a primary key, InnoDB takes the first unique index whose columns are all `NOT NULL`. If there is none, it adds a hidden six-byte number. You cannot use that hidden key, and it can hurt replication, so always define your own.

### Secondary indexes point to the primary key

Every other index is a **secondary index**. Its leaves hold the indexed columns and the primary key of the row, not the address of the row.

```text
index on customer_id            clustered index (the table)
...                             ...
(42, id 17)     ------------>   id 17: 42, paid, 12.50, 2026-01-03
(42, id 5017)   ------------>   id 5017: 42, paid, 80.10, 2026-02-14
(43, id 90)                     ...
```

So `SELECT * FROM orders WHERE customer_id = 42` works in two steps. First it finds the entries for 42 in the secondary index. Then, for each entry, it goes down the clustered index to get the full row. These extra lookups are cheap for 40 rows and expensive for 40,000. That is why MySQL sometimes ignores an index: when a large part of the table matches, reading the whole table in order is faster than many jumps.

### What this means for the primary key

**Keep it short.** Each secondary index contains it. With a text UUID of 36 characters and five secondary indexes, each row carries that text six times.

**Let it grow.** With `AUTO_INCREMENT`, new rows go to the last page, which fills up and is followed by a new one. With random keys, a new row belongs somewhere in the middle. The page must be in memory, and if it is full, InnoDB splits it into two half full pages. The table gets bigger, and the cache holds less useful data.

If you need ids that can be made outside the database, use a UUID that begins with the time, such as version 7, stored as `BINARY(16)`. For the older version 1, which `UUID()` creates, `UUID_TO_BIN(UUID(), 1)` moves the time part to the front.

**Use it for locality.** If you nearly always read the lines of one order, a primary key `(order_id, line_no)` puts these lines next to each other on disk. A separate `id` with an index on `order_id` would spread them.

### Size and rebuild

```sql
SELECT table_name,
       ROUND(data_length / 1024 / 1024) AS data_mb,
       ROUND(index_length / 1024 / 1024) AS index_mb
FROM information_schema.tables
WHERE table_schema = 'shop';
```

`data_length` is the clustered index, so the rows themselves. `index_length` is all secondary indexes together. When you delete many rows, the pages stay in the file and are used again for new rows. `OPTIMIZE TABLE` rebuilds the table and gives the space back, but for most tables you never need it.

### Exercise

A table `events` has 100 million rows with a primary key of type `CHAR(36)` and four secondary indexes. Estimate how many bytes the key alone takes in all indexes, and compare it with `BIGINT`. Assume one byte per character.

### Solution

The key is stored in the clustered index and in the four secondary ones, so five times per row. That is 36 * 5 = 180 bytes per row, or about 18 GB. With `BIGINT` it is 8 * 5 = 40 bytes, or 4 GB. The difference of 14 GB would otherwise be memory for useful pages. `BINARY(16)` lies between them with 8 GB.

### Key points

- In InnoDB, the table is stored in the leaves of the primary key index.
- A secondary index holds the primary key, so finding a full row takes a second lookup.
- Short primary keys that grow over time keep all indexes small and inserts cheap.
- A B+ tree with billions of rows is only about four levels high.

### Questions

Question: What is a clustered index?
Answer: It is the index whose leaves contain the full rows, so the table is stored in the order of its key. In InnoDB that is always the primary key. A table can have only one, because the rows can be stored in only one order.

Question: What happens when you search by a secondary index and select all columns?
Answer: InnoDB finds the matching entries in the secondary index and reads the primary key from each. Then it looks up each row in the clustered index. If the query needs only columns that the secondary index holds, the second step is not necessary.

Question: Why can random UUIDs be a bad primary key?
Answer: New rows land at random places, so pages split, are only partly full, and must often be read from disk. The key is also long and is copied into every secondary index. A key ordered by time, stored as BINARY(16), avoids most of this.

Question: What does InnoDB do when a table has no primary key?
Answer: It uses the first unique index with only NOT NULL columns as the clustered index. If there is none, it creates a hidden row id. You cannot query by that id, and row based replication may have to scan the table to find rows, so define a key yourself.

## Composite and covering indexes
Most real queries filter by two or three columns and sort by another. One index over several columns, in the right order, can do all of this work. In the wrong order, it can do nothing. This is the most valuable skill in tuning MySQL.

### Sorted by the first column, then the second

An index on `(customer_id, status, created_at)` is sorted like a telephone list: first by customer, among equal customers by status, and among equal statuses by date. You can show with a plain sorted list what that allows.

```python
from bisect import bisect_left, bisect_right

entries = sorted([
    (7, "open", "2026-03-02"), (7, "paid", "2026-01-15"),
    (7, "paid", "2026-02-20"), (8, "open", "2026-01-09"),
    (8, "paid", "2026-02-11"), (9, "open", "2026-03-30"),
])
start = bisect_left(entries, (7, "paid"))
end = bisect_right(entries, (7, "paid", "9999"))
print("read", start, "to", end - 1, [e[2] for e in entries[start:end]])

hits = [i for i, e in enumerate(entries) if e[1] == "open"]
print("open is at", hits)
```

Output:
```text
read 1 to 2 ['2026-01-15', '2026-02-20']
open is at [0, 3, 5]
```

For customer 7 and status paid, the matches are neighbors, and they are already sorted by date. For status open alone, the matches are spread over the whole list, so the order does not help.

### The leftmost prefix rule

MySQL can jump into an index only with a **leftmost prefix** of its columns, without a hole.

| Filter | Uses which part of (customer_id, status, created_at) |
|---|---|
| `customer_id = 7` | the first column |
| `customer_id = 7 AND status = 'paid'` | the first two |
| `customer_id = 7 AND status = 'paid' AND created_at >= '2026-02-01'` | all three |
| `customer_id = 7 AND created_at >= '2026-02-01'` | only the first, then checks dates in the index |
| `status = 'paid'` | none for a jump |

The order in which you write the conditions in `WHERE` does not matter. Only the order in the index does.

In the last case, MySQL sometimes uses a **skip scan**: if the first column has very few different values, it jumps to each of them in turn. Do not plan for it.

### A range ends the prefix

After a range condition on one column, the next columns can no longer narrow the search. With an index `(created_at, status)` and the filter `created_at >= '2026-02-01' AND status = 'open'`, MySQL reads all entries since February. So put columns with `=` first, then the one with a range. `IN (...)` with a few values counts like several equalities.

MySQL can still test the later columns inside the index before it reads the row. This is called **index condition pushdown** and shows as `Using index condition` in the plan. It saves lookups, but not the reading of the entries.

### Sorting without a sort

If the index delivers rows in the wanted order, MySQL needs no sort, and `LIMIT` can stop early.

```sql
CREATE INDEX ix_orders_cust_status_date
  ON orders (customer_id, status, created_at);

SELECT id, total FROM orders
WHERE customer_id = 7 AND status = 'paid'
ORDER BY created_at DESC
LIMIT 10;
```

MySQL goes to the end of the range and reads ten entries backwards. For mixed directions, as in `ORDER BY status ASC, created_at DESC`, create the index with the same directions: `(customer_id, status ASC, created_at DESC)`.

A sort after a range on another column cannot use the index order. For `WHERE total > 100 ORDER BY created_at`, you must choose: an index on `total` to filter, or one on `created_at` to avoid the sort. With a small `LIMIT`, the second is often better.

### Covering indexes

If an index contains every column that a query needs, InnoDB never goes to the table. We say that the index **covers** the query, and `EXPLAIN` shows `Using index`.

```sql
CREATE INDEX ix_orders_cust_total ON orders (customer_id, total);

SELECT customer_id, SUM(total) FROM orders
WHERE customer_id BETWEEN 100 AND 400
GROUP BY customer_id;
```

For 12,000 matching rows this saves 12,000 lookups in the clustered index. Remember that the primary key is in every secondary index for free. So an index on `(customer_id)` already covers `SELECT id FROM orders WHERE customer_id = 7`. `SELECT *` can almost never be covered, which is one more reason to name your columns.

### One wide index or many small ones

With separate indexes on `customer_id` and `status`, MySQL normally uses one and filters the rest. It can combine two (an **index merge**), but one composite index is usually much better. If you see `Using intersect(...)` in a plan, it is a hint that a composite index is missing.

An index on `(a, b)` also serves queries on `a` alone. So a second index on `(a)` is redundant in most cases. Every index must be updated on each insert and takes memory, so find the useless ones:

```sql
SELECT * FROM sys.schema_redundant_indexes WHERE table_schema = 'shop'\G
SELECT * FROM sys.schema_unused_indexes WHERE object_schema = 'shop';
```

The second view knows only what happened since the server started. An index for the yearly report may look unused.

### Exercise

These three queries run all day on a table `tasks`:

1. `WHERE team_id = ? AND state = 'todo' ORDER BY priority DESC, id LIMIT 20`
2. `WHERE team_id = ? AND due_on < ?`
3. `SELECT COUNT(*) ... WHERE team_id = ?`

Propose as few indexes as possible.

### Solution

`(team_id, state, priority DESC, id)` for the first: two equalities, then the sort in the same directions. `(team_id, due_on)` for the second: one equality, then the range. The third can use either one, because both begin with `team_id` and cover the count. So two indexes are enough, and an index on `team_id` alone would be redundant.

### Key points

- An index is useful from its first column on, without a hole.
- Columns with equality come first, then the range or the sort.
- An index in the order of `ORDER BY` avoids the sort and lets `LIMIT` stop early.
- A covering index answers the query without touching the table.

### Questions

Question: You have an index on (a, b, c). Which of these can use it well: a = 1 AND c = 3, b = 2, a = 1 AND b > 5 AND c = 3?
Answer: The first uses only a to jump and then checks c inside the index. The second cannot jump at all. The third uses a and the range on b, and c is only checked for each entry, because a range ends the usable prefix.

Question: What is a covering index?
Answer: An index that contains all columns that a query reads, in the filter, the output and the sort. InnoDB then answers from the index alone and saves the lookup in the clustered index for each row. EXPLAIN shows Using index in the Extra column.

Question: How do you choose the order of columns in a composite index?
Answer: Begin with the columns that are compared with equality, then add the column for the range or the columns of the ORDER BY. Among the equality columns, prefer an order that also serves other queries. Finally consider adding a column so that the index covers an important query.

Question: Is it good to have an index on every column?
Answer: No. Each index must be changed on writes, takes disk space and competes for memory. MySQL usually uses only one index per table in a query, so many single indexes help little. Build a few composite indexes for the real queries.

## Functional, prefix, full text and JSON indexes
A plain index is sorted by the value of a column. Some searches need something else: the lower case form, the first letters, single words, or a value deep in a JSON document. MySQL has a tool for each.

### An expression in the filter needs its own index

An index on `created_at` cannot help `WHERE YEAR(created_at) = 2026`. The index is sorted by the date, and MySQL does not know that the result of `YEAR` follows the same order. The best fix is to leave the column alone on its side:

```sql
SELECT COUNT(*) FROM orders
WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01';
```

When you cannot rewrite the condition, index the expression. Note the double brackets.

```sql
CREATE INDEX ix_orders_month ON orders ((MONTH(created_at)));
SELECT COUNT(*) FROM orders WHERE MONTH(created_at) = 3;
```

Such a **functional index** is a hidden virtual column with an index on it. The query must use the same expression, and the types must fit. This is why expressions that return text often need a `CAST`.

A silent form of the same problem is a conversion. If `phone` is a `VARCHAR` and you write `WHERE phone = 491234`, MySQL turns every phone number into a number before it compares, and the index is useless. Pass a string to a string column. The other way round, a number column compared with `'42'`, is harmless, since only the constant is converted.

### Prefix indexes

For long text, you can index only the first characters.

```sql
CREATE INDEX ix_pages_url ON pages (url(40));

SELECT COUNT(DISTINCT url) AS all_values,
       COUNT(DISTINCT LEFT(url, 40)) AS prefixes
FROM pages;
```

If both numbers are close, the prefix separates the values well enough. The price: a prefix index cannot cover a query and cannot replace a sort, because it does not know the full value.

### Invisible indexes

You believe that an index is useless, but you are not sure. Make it invisible first.

```sql
ALTER TABLE orders ALTER INDEX ix_orders_month INVISIBLE;
ALTER TABLE orders ALTER INDEX ix_orders_month VISIBLE;
```

The optimizer ignores an invisible index, but InnoDB keeps it up to date. If something gets slow, switch it back in a moment. A dropped index would take a long time to build again.

### Full text search

To find words inside text, create a `FULLTEXT` index. It stores for each word in which rows it occurs.

```sql
CREATE TABLE articles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  FULLTEXT KEY ft_articles (title, body)
);

SELECT id, title, MATCH (title, body) AGAINST ('garden water') AS score
FROM articles
WHERE MATCH (title, body) AGAINST ('garden water')
ORDER BY score DESC
LIMIT 10;
```

The columns in `MATCH` must be exactly those of the index. The default mode finds rows with any of the words and ranks them. Boolean mode gives more control:

```sql
SELECT id FROM articles
WHERE MATCH (title, body)
  AGAINST ('+garden -winter plant*' IN BOOLEAN MODE);
```

`+` means that the word must occur, `-` that it must not, and `*` matches word beginnings. Words shorter than three characters are not indexed by default (`innodb_ft_min_token_size`), and neither are very common words, the **stop words**. For Chinese, Japanese and Korean there is the `ngram` parser. MySQL has no stemming, so `garden` does not find `gardens`. If you need that, tolerance for typing errors, or good ranking, use a search engine.

### JSON columns

A `JSON` column stores a checked document in a binary form that allows quick access to single fields. It is good for data whose shape varies, such as product details.

```sql
CREATE TABLE items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  details JSON NOT NULL
);
INSERT INTO items (name, details) VALUES
  ('Lamp', '{"color": "red", "watts": 9, "tags": ["home", "led"]}'),
  ('Cable', '{"color": "black", "length": 2, "tags": ["office"]}');

SELECT name, details->>'$.color' AS color
FROM items
WHERE 'led' MEMBER OF (details->'$.tags');

UPDATE items SET details = JSON_SET(details, '$.watts', 7) WHERE id = 1;
```

`->` returns a JSON value, so a string keeps its quotes. `->>` returns plain text, which is what you want for comparing. `$.tags[0]` is the first element of the list. `JSON_SET` changes or adds a field, `JSON_REMOVE` removes one, and `JSON_TABLE` turns a list into rows that you can join.

You cannot index a JSON column directly. There are two ways.

```sql
ALTER TABLE items
  ADD color VARCHAR(20)
    GENERATED ALWAYS AS (details->>'$.color') VIRTUAL,
  ADD INDEX ix_items_color (color);

CREATE INDEX ix_items_tags
  ON items ((CAST(details->'$.tags' AS CHAR(30) ARRAY)));
```

The first indexes one field through a generated column. The second is a **multi-valued index**: it has one entry for each element of the list, and works with `MEMBER OF`, `JSON_CONTAINS` and `JSON_OVERLAPS`.

Do not put everything in JSON. A field that every row has, that you filter or join on, or that needs a foreign key, should be a real column. It is smaller, checked, and easier to query.

### Exercise

Users log in with their e-mail address. The column `email` has the collation `utf8mb4_0900_as_cs`, and a query uses `WHERE LOWER(email) = LOWER(?)`. It scans the whole table. Give two different fixes.

### Solution

Change the collation, so that plain equality ignores case and the normal index works:

```sql
ALTER TABLE users
  MODIFY email VARCHAR(190) COLLATE utf8mb4_0900_ai_ci NOT NULL;
```

Or keep the column and index the expression:

```sql
CREATE INDEX ix_users_email_lower ON users ((LOWER(email)));
```

The first is simpler, but it also ignores accents. The collation `utf8mb4_0900_as_ci` ignores only the case, and is the best choice here.

### Key points

- A function around a column stops a normal index. Rewrite the condition or index the expression.
- Comparing a text column with a number converts every row and loses the index.
- Test the removal of an index by making it invisible.
- Index JSON fields through generated columns, and JSON lists with a multi-valued index.

### Questions

Question: Why does WHERE phone = 12345 not use the index on phone, a VARCHAR column?
Answer: MySQL compares a string with a number by converting the string to a number. It must do that for every row, and different strings can give the same number, so the sorted text index does not help. Pass the value as a string.

Question: What is an invisible index good for?
Answer: You can test whether an index is still needed without dropping it. The optimizer ignores it, but it is kept up to date, so you can make it visible again at once if a query becomes slow.

Question: How would you index a field inside a JSON column?
Answer: Create a virtual generated column with the expression for the field and put an index on it, or create a functional index directly. For the elements of a JSON list, use a multi-valued index with CAST ... AS ... ARRAY and search with MEMBER OF.

Question: When is MySQL's full text search not enough?
Answer: When you need stemming, tolerance for typing errors, facets, fine control of ranking, or search over very many documents. Then a search engine beside MySQL is better, and MySQL remains the source of truth.
