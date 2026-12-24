---
title: Going further
level: intermediate
---

## The primary key holds the row
InnoDB stores each table as a B-tree ordered by the primary key, with the full row in the leaf pages. This is called a clustered index. Every other index is a secondary index: its leaves hold the indexed columns plus the primary key. So a lookup by a secondary index often needs two steps, first the index and then the row. If the index already holds every column the query needs, the second step is skipped, and we call it a covering index. A long or random primary key costs twice, since it is copied into every secondary index and random inserts split pages all over the tree.

```sql
CREATE TABLE orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  total DECIMAL(10, 2) NOT NULL,
  KEY by_customer (customer_id, total)
);

SELECT SUM(total) FROM orders WHERE customer_id = 42;
```

### Key points

- Rows are stored in primary key order, so random values insert all over the tree and split pages.

### Questions

Question: Why can a random UUID string be a costly primary key in InnoDB?
Answer: Rows are stored in primary key order, so random values insert all over the tree and split pages. The key is also copied into every secondary index, so a long key makes all of them larger.

## The leftmost prefix rule
An index on `(country, city, age)` is sorted by country, then city, then age. MySQL can use it to jump to the right place for a filter on `country`, on `country` and `city`, or on all three. A filter on `city` alone normally cannot use it that way. Columns after the first range condition help less, because the rows are no longer in a single sorted run. So put columns tested with equality first and the range or sort column last. One good index on two columns usually beats two separate indexes for the same query.

```sql
CREATE INDEX by_place ON users (country, city, age);

SELECT id FROM users WHERE country = 'IN' AND city = 'Pune';
SELECT id FROM users WHERE city = 'Pune';
```

### Key points

- The first one, because it fixes the leading columns, country and city.

### Questions

Question: You have an index on country, city and age. Which of the two queries above can seek with it, and why?
Answer: The first one, because it fixes the leading columns, country and city. The second skips country, and matching cities are spread through the index under every country.

## Finding slow queries with explain
Turn on the slow query log to find which statements deserve work, then put `EXPLAIN` in front of one. The `type` column shows how rows are found: `const`, `ref` and `range` use an index to narrow the search, `index` reads a whole index, and `ALL` reads the whole table. `key` names the index used and `rows` is an estimate of rows examined. `EXPLAIN ANALYZE` runs the query and shows real times. A common trap is wrapping the column in a function, because a normal index is sorted by the column's value and not by the function's result.

```sql
EXPLAIN SELECT id FROM orders WHERE YEAR(created_at) = 2026;

EXPLAIN SELECT id FROM orders
WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01';
```

### Key points

- The second compares the column itself with a range, which matches the sorted order of the index.

### Questions

Question: Why can the second query use an index on created_at to narrow the search when the first cannot?
Answer: The second compares the column itself with a range, which matches the sorted order of the index. The first compares the result of YEAR for each row, and that result is not what the index is sorted by.
