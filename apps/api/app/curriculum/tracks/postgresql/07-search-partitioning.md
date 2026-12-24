---
title: Text search and partitioned tables
level: intermediate
---

## Full text search
Users type "running shoes" and expect to find "A light shoe for your first run". `LIKE '%running shoes%'` finds nothing, and it reads every row to do so. **Full text search** compares words by the rules of a language: it ignores common words, reduces words to a stem, and can rank the results. PostgreSQL has it built in, and for many applications it replaces a separate search engine.

### Two types

A `tsvector` is a document that was prepared for search: a sorted list of stems with their positions. A `tsquery` is a search condition. The operator `@@` asks whether they match.

```sql
SELECT to_tsvector('english', 'The runners are running in new shoes') AS doc;
SELECT to_tsquery('english', 'shoe & run') AS query,
       to_tsvector('english', 'Running shoes')
         @@ to_tsquery('english', 'shoe & run') AS found;
```

The result is:

```text
                 doc
-------------------------------------
 'new':6 'run':4 'runner':2 'shoe':7

     query      | found
----------------+-------
 'shoe' & 'run' | t
```

"The", "are" and "in" are **stop words** and are dropped. "running" became `run`, and "shoes" became `shoe`. The noun "runners" became `runner`, so a search for `run` does not find it. The stemmer follows rules for word endings. It does not understand meaning.

The first argument is the **configuration**, usually a language. `simple` changes only to lower case, and fits names and codes. Always write it. Without it, a server setting decides, and an index will not be usable.

### From user input to a query

| Function | Input | Use |
|---|---|---|
| `to_tsquery` | operators `&`, `\|`, `!`, `<->` | your own code; wrong syntax is an error |
| `plainto_tsquery` | plain words | all words must occur |
| `phraseto_tsquery` | plain words | words next to each other, in this order |
| `websearch_to_tsquery` | like in a web search: quotes, `or`, `-word` | user input; it never gives a syntax error |

### A searchable table

Preparing the text in each query would be slow. Store the vector in a generated column, and index it with GIN.

```sql
CREATE TABLE articles (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title  text NOT NULL,
  body   text NOT NULL,
  search tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', body), 'B')
  ) STORED
);
CREATE INDEX articles_search_idx ON articles USING gin (search);

INSERT INTO articles (title, body) VALUES
  ('Indexes explained', 'How a database finds rows without reading the table.'),
  ('Cooking rice', 'Rinse the rice, then index your recipes.'),
  ('Tables and rows', 'Why we store data in tables.');

SELECT id, title, round(ts_rank(search, q)::numeric, 3) AS rank
FROM articles, websearch_to_tsquery('english', 'index') AS q
WHERE search @@ q
ORDER BY rank DESC, id;
```

The result is:

```text
 id |       title       | rank
----+-------------------+-------
  1 | Indexes explained | 0.608
  2 | Cooking rice      | 0.243
```

`setweight` marks where a word came from, with the letters A to D. `ts_rank` gives A more weight than B, so an article with the word in the title comes first. The generated column stays right by itself when the text changes. The form `to_tsvector('english', ...)` with the configuration is allowed there because it is immutable. The form without it is not.

`ts_rank_cd` also considers how close the words are to each other. The rank does not know how rare a word is in the whole collection, which dedicated search engines do.

### Showing the place of the match

```sql
SELECT ts_headline(
         'english', body, websearch_to_tsquery('english', 'reading tables'),
         'StartSel=[, StopSel=], MaxWords=8, MinWords=4') AS snippet
FROM articles WHERE id = 1;
```

The result is:

```text
            snippet
--------------------------------
 without [reading] the [table].
```

`ts_headline` works on the original text, which is slow. Use it only for the rows of the current page, not for all matches. If the text comes from users and the result goes into a web page, escape it, since it can contain HTML.

### More than one language

Store the language of each row in a column of the type `regconfig`, and use it: `to_tsvector(lang, body)`. The extension `unaccent` removes accents, so that "cafe" finds "café". You can build it into a configuration of your own.

### Limits

Full text search finds whole words. It does not find parts of words, except for beginnings, with `to_tsquery('english', 'data:*')`. It does not correct spelling mistakes. The next lesson solves both. For very large collections, for search in many languages with synonyms, or for counts by category next to the results, a dedicated search engine may be a better fit.

### Exercise

`docs(id, body)` contains 'Backups must be tested', 'Test the backup every month' and 'A test is not a backup plan'. Find the documents that contain "backup" and "test" but not "plan", with one search text as a user would type it.

### Solution

```sql
CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL);
INSERT INTO docs VALUES
  (1, 'Backups must be tested'), (2, 'Test the backup every month'),
  (3, 'A test is not a backup plan');

SELECT id, body FROM docs
WHERE to_tsvector('english', body)
      @@ websearch_to_tsquery('english', 'backup test -plan')
ORDER BY id;
```

```text
 id |            body
----+-----------------------------
  1 | Backups must be tested
  2 | Test the backup every month
```

"Backups" and "tested" match because of their stems. For a large table, create an index on the same expression: `USING gin (to_tsvector('english', body))`.

### Key points

- A tsvector holds stems and positions, a tsquery is the condition, and `@@` matches them.
- Store the vector in a generated column with a GIN index, and name the configuration.
- Use websearch_to_tsquery for text that users type.
- Weights and ts_rank put matches in the title first.

### Questions

Question: Why not use LIKE for a search box over product descriptions?
Answer: LIKE with a wildcard in front cannot use a normal index, so it reads every row. It also compares letters, not words, so it does not find other forms of a word and cannot rank results. Full text search uses stems and a GIN index.

Question: What does to_tsvector do?
Answer: It splits the text into words, turns them into lower case, removes stop words, reduces the rest to stems for the given language, and stores them sorted with their positions. The result can be matched quickly with a tsquery and indexed with GIN.

Question: Why should the tsvector be stored and not computed in each query?
Answer: Parsing the text is expensive, and ranking needs the vector for every match. A stored generated column does this work once per change, stays in step by itself, and can hold weights for several columns. An expression index avoids the column but computes the vector again for ranking.

## Fuzzy search and trigrams
A customer searches for "Chitra Desai" and types "Chitra Dessai". Another one searches for a part of an order number. Full text search finds neither. **Trigrams** do.

### What a trigram is

The extension `pg_trgm` cuts a word into pieces of three letters. Two texts are similar if they share many pieces. A spelling mistake changes only a few of them.

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
SELECT show_trgm('desai') AS pieces;
SELECT round(similarity('desai', 'dessai')::numeric, 2) AS one_letter,
       round(similarity('desai', 'sharma')::numeric, 2) AS other_name;
```

The result is:

```text
             pieces
---------------------------------
 {"  d"," de","ai ",des,esa,sai}

 one_letter | other_name
------------+------------
       0.63 |       0.00
```

Spaces are added at the start and the end, so the beginning of a word counts more. `similarity` is the share of common pieces, from 0 to 1.

### Finding similar names

```sql
CREATE TABLE people (id int PRIMARY KEY, name text NOT NULL);
INSERT INTO people VALUES
  (1, 'Chitra Desai'), (2, 'Chetan Desai'), (3, 'Citra Dessai'), (4, 'Ben Okafor');
CREATE INDEX people_name_trgm_idx ON people USING gin (name gin_trgm_ops);

SELECT name, round(similarity(name, 'Chitra Dessai')::numeric, 2) AS score
FROM people
WHERE name % 'Chitra Dessai'
ORDER BY score DESC, id;
```

The result is:

```text
     name     | score
--------------+-------
 Chitra Desai |  0.80
 Citra Dessai |  0.69
 Chetan Desai |  0.35
```

The operator `%` is true when the similarity is above a limit, 0.3 by default (`pg_trgm.similarity_threshold`). It can use the index, while `similarity(...) > 0.3` in `WHERE` cannot.

For the nearest matches, a GiST index with `gist_trgm_ops` supports `ORDER BY name <-> 'Chitra Dessai' LIMIT 5`, where `<->` is the distance.

If the user types one word and the column holds a long text, `similarity` is low, because most pieces of the text are missing in the search. Use `word_similarity('dessai', name)` or the operator `<%`, which look for the best matching part.

### LIKE with a wildcard in front

The same index makes this fast:

```sql
CREATE TABLE parts (id int PRIMARY KEY, code text NOT NULL);
INSERT INTO parts
SELECT n, 'PX-' || md5(n::text) FROM generate_series(1, 50000) n;
CREATE INDEX parts_code_trgm_idx ON parts USING gin (code gin_trgm_ops);
ANALYZE parts;
EXPLAIN SELECT * FROM parts WHERE code ILIKE '%a87ff%';
```

The result is:

```text
Bitmap Heap Scan on parts  (cost=42.98..61.40 rows=5 width=40)
  Recheck Cond: (code ~~* '%a87ff%')
  ->  Bitmap Index Scan on parts_code_trgm_idx  (cost=0.00..42.98 rows=5 width=0)
        Index Cond: (code ~~* '%a87ff%')
```

It takes the pieces `a87`, `87f` and `7ff`, finds the rows that contain all of them, and then checks the exact text, which is the `Recheck Cond`. The search text needs at least three letters. With one or two, there is no whole piece, and the whole index or table is read. It works for `LIKE`, `ILIKE` and many regular expressions.

The index is large, often larger than the text itself, and it slows down writes. Create it only for the columns that people search.

### Sound and distance

The extension `fuzzystrmatch` has `levenshtein(a, b)`, the number of letters to change to get from one text to the other. It cannot use an index, so apply it only to a short list that trigrams have found. It also has functions such as `dmetaphone`, which compare how English words sound.

### A search box in practice

A good search field combines the tools in steps.

1. Exact match on a code or email, with a normal index.
2. Full text search on words, with rank.
3. If both give nothing, trigram similarity as "Did you mean ...?".

Set a limit for the length of the input, wait a moment while the user types before you send a query, and always use `LIMIT`.

### Exercise

`cities(name)` has Bengaluru, Mangaluru, Mumbai and Chennai. A user types 'bangaluru'. Return the best two suggestions with their score.

### Solution

```sql
CREATE TABLE cities (name text PRIMARY KEY);
INSERT INTO cities VALUES ('Bengaluru'), ('Mangaluru'), ('Mumbai'), ('Chennai');

SELECT name, round(similarity(name, 'bangaluru')::numeric, 2) AS score
FROM cities
ORDER BY name <-> 'bangaluru', name
LIMIT 2;
```

```text
   name    | score
-----------+-------
 Bengaluru |  0.54
 Mangaluru |  0.54
```

Both cities get the same score, because the input shares seven pieces with each of them. Only the second sort column decides here. Trigrams compare letters and know nothing about which city is searched more often. In a real product, combine the score with popularity.

### Key points

- Trigrams split text into pieces of three letters, so small spelling mistakes still match.
- The operator `%` uses the index, and a plain comparison of similarity() does not.
- A trigram GIN index also makes `LIKE '%text%'` and ILIKE fast.
- Combine exact search, full text and trigrams in steps.

### Questions

Question: How can PostgreSQL support a search for a part of a word, such as `ILIKE '%text%'`?
Answer: With the pg_trgm extension and a GIN index that uses gin_trgm_ops. The index finds rows that contain all three-letter pieces of the pattern, and PostgreSQL then checks the exact text. The pattern needs at least three characters to profit from it.

Question: When do you use trigrams and when full text search?
Answer: Full text search compares words with stems and suits documents and descriptions. Trigrams compare letters and suit names, codes, parts of words and spelling mistakes. Many applications use both, with trigrams as the second attempt.

Question: Your query `WHERE similarity(name, $1) > 0.4` does not use the trigram index. What do you change?
Answer: Use the operator, as in name % $1, and set pg_trgm.similarity_threshold to 0.4 for the session or transaction. The index supports operators, not the result of a function call. The score can still be used for sorting.

## Partitioning large tables
A table of events grows by ten million rows each day. Old data must be deleted after 90 days. A `DELETE` of ten million rows takes long, leaves dead rows, and vacuum runs all night. **Partitioning** splits one logical table into several physical ones. Then "delete the oldest day" means dropping one small table, which takes a moment.

### Creating a partitioned table

```sql
CREATE TABLE events (
  id         bigint GENERATED ALWAYS AS IDENTITY,
  created_at timestamptz NOT NULL,
  kind       text NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE events_2026_04 PARTITION OF events
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE events_2026_05 PARTITION OF events
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE INDEX ON events (kind, created_at);

INSERT INTO events (created_at, kind) VALUES
  ('2026-04-30 23:59+00', 'login'), ('2026-05-01 00:00+00', 'login'),
  ('2026-05-09 10:00+00', 'order');

SELECT tableoid::regclass AS partition, count(*)
FROM events GROUP BY 1 ORDER BY 1;
```

The result is:

```text
   partition    | count
----------------+-------
 events_2026_04 |     1
 events_2026_05 |     2
```

The table `events` itself holds no rows. Each row goes to the partition that fits its key. The end of a range is not included, so the months meet without a gap and without an overlap. An index on the parent is created on each partition, also on those that you add later. The limits are read in the time zone of the session, so use one zone in all your scripts, best UTC.

A row that fits no partition gives an error. You can add a `DEFAULT` partition that takes everything else. But when it contains rows, adding a new partition must scan it for rows that belong there. Many teams prefer the error and an alert.

### Three ways to split

| Method | Splits by | Example |
|---|---|---|
| `RANGE` | from and to | months, ids |
| `LIST` | certain values | country, tenant group |
| `HASH` | the rest of a hash | spreading rows evenly over 8 tables |

### Partition pruning

The planner reads only the partitions that can match. This is called **pruning**, and it needs the partition key in the query.

```sql
EXPLAIN (COSTS OFF)
SELECT count(*) FROM events
WHERE created_at >= '2026-05-05' AND created_at < '2026-05-10';

EXPLAIN (COSTS OFF)
SELECT count(*) FROM events WHERE id = 3;
```

The result is:

```text
Aggregate
  ->  Seq Scan on events_2026_05 events
        Filter: ((created_at >= '2026-05-05') AND (created_at < '2026-05-10'))

Aggregate
  ->  Append
        ->  Bitmap Heap Scan on events_2026_04 events_1
              Recheck Cond: (id = 3)
              ->  Bitmap Index Scan on events_2026_04_pkey
                    Index Cond: (id = 3)
        ->  Bitmap Heap Scan on events_2026_05 events_2
              Recheck Cond: (id = 3)
              ->  Bitmap Index Scan on events_2026_05_pkey
                    Index Cond: (id = 3)
```

The first query touches one partition. The second has no condition on `created_at`, so it must look into all of them. With 90 partitions, that means 90 index lookups in place of one. Partitioning makes queries with the key faster, or equal, and queries without it slower.

### Rules that surprise people

- A primary key or unique constraint must contain the partition key. PostgreSQL cannot check uniqueness over all partitions without it. Here the key is `(id, created_at)`, so in theory the same `id` could exist twice.
- An update that changes the key moves the row to another partition.
- `CREATE INDEX CONCURRENTLY` does not work on the parent. Create the index on each partition first.
- Each partition is a table with its own statistics, vacuum and files. Thousands of partitions slow down planning.

### When does it pay off?

- You remove old data by time. This is the strongest reason.
- The table has hundreds of millions of rows, and most queries ask for a recent range. The hot partition and its indexes fit in memory.
- Vacuum and index builds of one giant table take too long.

It is not a general cure for slow queries. A good index on a table of 50 million rows is often enough, and simpler. Partitioning later is possible but takes work, so think about it early for tables that record events.

### Exercise

Create a table `readings(sensor_id, at, value)` with hash partitions, so that the rows are spread over 3 tables by sensor. Insert 3000 rows for 100 sensors and show how many rows each partition has. Which query is pruned?

### Solution

```sql
CREATE TABLE readings (sensor_id int NOT NULL, at timestamptz, value int)
PARTITION BY HASH (sensor_id);
CREATE TABLE readings_0 PARTITION OF readings
  FOR VALUES WITH (MODULUS 3, REMAINDER 0);
CREATE TABLE readings_1 PARTITION OF readings
  FOR VALUES WITH (MODULUS 3, REMAINDER 1);
CREATE TABLE readings_2 PARTITION OF readings
  FOR VALUES WITH (MODULUS 3, REMAINDER 2);

INSERT INTO readings
SELECT n % 100, '2026-05-01 00:00+00', n FROM generate_series(1, 3000) n;

SELECT tableoid::regclass AS partition, count(*)
FROM readings GROUP BY 1 ORDER BY 1;
```

```text
 partition  | count
------------+-------
 readings_0 |   900
 readings_1 |   960
 readings_2 |  1140
```

Only an equality is pruned, such as `WHERE sensor_id = 7`. A range over sensors must read all three, since the hash scatters neighbors. Hash partitions also do not help to delete old data.

### Key points

- Partitioning splits one logical table into physical ones by range, list or hash.
- Dropping a partition replaces a slow mass delete.
- Pruning needs the partition key in the WHERE clause.
- Unique constraints must include the partition key.

### Questions

Question: What are the benefits of partitioning a large event table by month?
Answer: Old data can be removed at once by dropping or detaching a partition, without dead rows. Queries for a recent period read only few partitions, whose indexes fit in memory. Maintenance such as vacuum and index builds works on smaller pieces.

Question: Why did a query get slower after the table was partitioned?
Answer: It probably does not filter by the partition key, so PostgreSQL must search every partition, with one index lookup for each. Add a condition on the key where possible, choose a key that fits the main queries, or reduce the number of partitions.

Question: Why must the primary key of a partitioned table include the partition key?
Answer: Each partition has its own index, and there is no index over all of them. PostgreSQL can guarantee uniqueness only within a partition. If the key contains the partition column, equal keys always land in the same partition, so the check is complete.

Question: When would you not partition?
Answer: When the table is of moderate size and good indexes give fast plans, when the queries have no common filter that could be the key, or when old data is never removed. Partitioning adds work for migrations, unique rules and creating new partitions.

## Running partitions day by day
Partitions do not appear by themselves. If nobody creates the partition for June, the first insert on June 1 at midnight fails, and the application stops. This lesson covers the routine work and the way to convert a table that already exists.

### Adding the next partition

The simple form, `CREATE TABLE ... PARTITION OF`, takes a strong lock on the parent for a moment. On a busy system there is a gentler way: create a normal table, prepare it, and attach it.

```sql
CREATE TABLE events (created_at timestamptz NOT NULL, kind text NOT NULL)
PARTITION BY RANGE (created_at);
CREATE TABLE events_2026_05 PARTITION OF events
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE TABLE events_2026_06 (LIKE events INCLUDING ALL);
ALTER TABLE events_2026_06 ADD CONSTRAINT in_june CHECK (
  created_at >= '2026-06-01' AND created_at < '2026-07-01');
ALTER TABLE events ATTACH PARTITION events_2026_06
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
ALTER TABLE events_2026_06 DROP CONSTRAINT in_june;
```

When you attach a table, PostgreSQL must be sure that all its rows fit. The `CHECK` constraint proves it, so the table is not scanned. This matters when you attach a table that is already full.

Create partitions well ahead, for example three months, with a job that runs every day and does nothing when they exist. The extension `pg_partman` does this for you, also for removing old ones. Add an alert that fires when no partition exists for next week.

### Removing old data

```sql
ALTER TABLE events DETACH PARTITION events_2026_05;
DROP TABLE events_2026_05;
```

`DETACH` turns the partition into a normal table. You can export it, move it to slower storage, or drop it. With `DETACH ... CONCURRENTLY`, since version 14, other queries are not blocked, but it cannot run inside a transaction.

### Loading a period again

If an import for May was wrong, you do not need to delete rows. Load the right data into a new table, detach the old partition and attach the new one in a single transaction. Readers see either the old or the new month, never a half.

### Converting an existing table

You have `events_old` with 800 million rows and no partitions. Copying everything in one step would stop the application for hours. A practical plan:

1. Create the partitioned table `events_new` with partitions for the future.
2. Add a `CHECK` to the old table as `NOT VALID`, which says that all its rows are before a certain date, for example the first of next month. Then validate it, which does not block writes.
3. On a quiet moment, in one transaction: rename the old table, rename the new one to `events`, and attach the old table as **one big partition** for everything before that date.
4. From then on, new rows go to new partitions. The old big one is dropped when it is old enough, or split in the background.

The primary key must contain the partition column in both tables, so create the matching unique index on the old table before, with `CONCURRENTLY`.

### Checking the state

```sql
CREATE TABLE logs (at date NOT NULL, note text) PARTITION BY RANGE (at);
CREATE TABLE logs_q1 PARTITION OF logs
  FOR VALUES FROM ('2026-01-01') TO ('2026-04-01');
CREATE TABLE logs_q2 PARTITION OF logs
  FOR VALUES FROM ('2026-04-01') TO ('2026-07-01');

SELECT relid::regclass AS partition,
       pg_get_expr(c.relpartbound, c.oid) AS bounds
FROM pg_partition_tree('logs') t
JOIN pg_class c ON c.oid = t.relid
WHERE isleaf
ORDER BY 1;
```

The result is:

```text
 partition |                      bounds
-----------+--------------------------------------------------
 logs_q1   | FOR VALUES FROM ('2026-01-01') TO ('2026-04-01')
 logs_q2   | FOR VALUES FROM ('2026-04-01') TO ('2026-07-01')
```

In psql, `\d+ logs` shows the same list.

### Statistics

Autovacuum analyzes each partition but not the parent. For queries over many partitions, the planner uses statistics of the parent, for example to estimate the number of different values. Run `ANALYZE events` from time to time in a job, such as once a day or after big loads.

### Exercise

Write a block that creates monthly partitions for the next three months after 2026-06-01 for the table `visits`, and skips those that already exist. Show the names.

### Solution

```sql
CREATE TABLE visits (at date NOT NULL) PARTITION BY RANGE (at);

DO $$
DECLARE
  m date;
BEGIN
  FOR m IN SELECT generate_series(date '2026-06-01', '2026-08-01', '1 month')::date
  LOOP
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS %I PARTITION OF visits '
      'FOR VALUES FROM (%L) TO (%L)',
      'visits_' || to_char(m, 'YYYY_MM'), m, (m + interval '1 month')::date
    );
  END LOOP;
END;
$$;

SELECT relid::regclass AS partition FROM pg_partition_tree('visits')
WHERE isleaf ORDER BY 1;
```

```text
   partition
----------------
 visits_2026_06
 visits_2026_07
 visits_2026_08
```

`IF NOT EXISTS` makes the block safe to run every day. `format` with `%I` and `%L` builds the statement safely.

### Key points

- Create future partitions with a job, well ahead, and alert when they are missing.
- Attach a prepared table with a matching CHECK, and detach old ones without blocking.
- An existing table can become the first big partition of a new partitioned table.
- Run ANALYZE on the parent, because autovacuum does not.

### Questions

Question: How do you remove a month of data from a partitioned table without blocking users?
Answer: Detach the partition with ALTER TABLE ... DETACH PARTITION ... CONCURRENTLY and then drop the table. The detach waits for old queries without blocking new ones. No rows are deleted one by one, so there are no dead rows for vacuum.

Question: Why add a CHECK constraint before you attach a table as a partition?
Answer: PostgreSQL must verify that all rows fit the bounds. If a valid CHECK already proves it, the scan is skipped and the attach takes only a moment. Without it, a large table is scanned while a lock is held.

Question: At midnight on the first of the month all inserts begin to fail. What happened, and how do you prevent it?
Answer: No partition exists for the new month, and there is no default partition. Create it at once. For the future, a scheduled job or pg_partman should create partitions months ahead, and monitoring should alert when the partition for the next weeks is missing.
