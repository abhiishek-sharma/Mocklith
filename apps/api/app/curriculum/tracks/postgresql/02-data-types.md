---
title: Data types
level: basic
---

## Numbers, text and booleans
PostgreSQL has more data types than most databases. A few of them cover most columns. Choosing well saves space and stops wrong values before they are stored.

### Whole numbers and identity columns

| Type | Bytes | Range |
|---|---|---|
| `smallint` | 2 | about 32 thousand |
| `integer` | 4 | about 2.1 billion |
| `bigint` | 8 | about 9 quintillion |

Use `bigint` for ids. An `integer` id runs out after 2.1 billion inserts. This has stopped real systems, and changing the type of a huge table is slow work. The four extra bytes cost little.

For automatic numbers, use an **identity column**:

```sql
CREATE TABLE products (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL,
  price numeric(10, 2) NOT NULL
);
INSERT INTO products (name, price) VALUES ('Pen', 1.505), ('Lamp', 45);
SELECT * FROM products;
```

The result is:

```text
 id | name | price
----+------+-------
  1 | Pen  |  1.51
  2 | Lamp | 45.00
```

`ALWAYS` means that an insert may not give its own id unless it says `OVERRIDING SYSTEM VALUE`. `BY DEFAULT` allows it. In older code you will see `serial`. It does nearly the same with a **sequence** and a default, but the ownership and rights of the sequence are easier to get wrong.

A sequence is the object that hands out the numbers. It never gives a number back, not even after a rollback, so gaps are normal.

### Decimals

`numeric(10, 2)` is exact, with 10 digits in total and 2 after the point. It rounds what you insert, as you see with 1.505. `numeric` without limits keeps every digit. Use it for money. It is slower than the float types, but you will rarely notice.

`double precision` and `real` are floats. They are fast and not exact. Use them for measurements. The type `money` exists, but it depends on a server setting for the currency format and has no advantages. Avoid it.

Dividing two integers gives an integer: `7 / 2` is 3. Write `7 / 2.0` or `7::numeric / 2`. Casting to an integer rounds: `7.9::int` is 8.

### Text

`text` holds any length up to 1 GB. `varchar(100)` is the same thing with a limit, and there is no difference in speed. `char(10)` pads with spaces and has only drawbacks. So use `text`, and add a check when the business has a real limit: `CHECK (length(code) <= 10)`. A check can be changed more easily and can say more than a length.

Useful functions beyond standard SQL:

```sql
SELECT split_part('IN-560001', '-', 2) AS postal,
       left('PostgreSQL', 4) AS start,
       format('%s owes %s', 'Asha', 40) AS line,
       concat_ws(', ', 'Pune', NULL, 'India') AS place,
       regexp_replace('a  b   c', '\s+', ' ', 'g') AS clean;
```

The result is:

```text
 postal | start |     line     |    place    | clean
--------+-------+--------------+-------------+-------
 560001 | Post  | Asha owes 40 | Pune, India | a b c
```

`concat_ws` joins with a separator and skips NULL, while `||` gives NULL when any part is NULL. `~` tests a regular expression, and `~*` ignores case: `code ~ '^[A-Z]{2}-\d+$'`. `ILIKE` is `LIKE` without regard to case.

For emails, a unique index on `lower(email)` prevents duplicates that differ in capitals. The extension `citext` offers a text type that ignores case in every comparison.

### Booleans

`boolean` has `true`, `false` and NULL. psql shows `t` and `f`. You can use the column directly: `WHERE is_active AND NOT is_deleted`. The aggregates `bool_and(x)` and `bool_or(x)` tell you whether all or any values in a group are true.

Before you add a boolean, think about the date. `cancelled_at timestamptz` tells you whether the order was cancelled, and also when. It often replaces a flag.

### NULL and quoting

Text goes in single quotes, and double quotes are for names. For text with many quotes, PostgreSQL has **dollar quoting**: `$$It's "fine"$$`. You will see it around function bodies.

### Exercise

A table must store a discount in percent with one decimal, from 0 to 100, a coupon code of 6 capital letters or digits, and whether it can be used once only. Write it, and show that the code `'ab12'` is refused.

### Solution

```sql
CREATE TABLE coupons (
  code     text PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{6}$'),
  percent  numeric(4, 1) NOT NULL CHECK (percent BETWEEN 0 AND 100),
  one_time boolean NOT NULL DEFAULT false
);
INSERT INTO coupons VALUES ('SAVE10', 12.5, true);
INSERT INTO coupons (code, percent) VALUES ('ab12', 5);
```

```text
ERROR:  new row for relation "coupons" violates check constraint "coupons_code_check"
DETAIL:  Failing row contains (ab12, 5.0, f).
```

`numeric(4, 1)` allows up to 999.9, so the check for 100 is still needed. PostgreSQL named the constraint `coupons_code_check` by itself.

### Key points

- Use bigint identity columns for ids, and expect gaps in the numbers.
- Use numeric for money, and avoid the money type and floats for it.
- text and varchar perform the same, so use text with a CHECK when there is a real limit.
- A timestamp such as cancelled_at often says more than a boolean.

### Questions

Question: Is varchar(255) faster than text in PostgreSQL?
Answer: No. They are stored in the same way, and varchar(n) only adds a length check. Use text, and add a limit when the business requires one, not out of habit from other databases.

Question: What is the difference between serial and an identity column?
Answer: Both take numbers from a sequence. An identity column is the SQL standard form, belongs clearly to the table, and with GENERATED ALWAYS refuses ids that are set by hand. serial is an older shortcut that creates an integer column with a default. New tables should use identity.

Question: Why are there gaps in your ids although no row was deleted?
Answer: Sequences hand out numbers outside of transactions, so that inserts do not wait for each other. A rolled back insert, a conflict in an upsert or a crash loses numbers. If a law requires numbers without gaps, assign them in a separate step that is locked.

Question: What happens if an integer primary key reaches 2.1 billion?
Answer: Every insert fails with an error that the value is out of range, so the application stops writing. You must change the column, and the columns that refer to it, to bigint, which rewrites large tables. Monitoring the highest id, or starting with bigint, avoids the problem.

## Dates, times and time zones
An order comes in at 23:30 in Mumbai. In UTC the time is 18:00 of the same day, and in Tokyo it is already tomorrow. If you choose the wrong type, your data does not say which moment was meant, and nobody can repair it later.

### The types

| Type | Holds | Use for |
|---|---|---|
| `date` | a day | birthdays, holidays |
| `timestamptz` | a moment | almost everything that happened |
| `timestamp` | a date and time without a zone | local times of future events, with the zone in another column |
| `interval` | a length of time | durations |
| `time` | a time of day | opening hours |

The name `timestamptz` is misleading. It does **not** store a zone. It converts the input to UTC and stores that moment. When you read it, it is converted to the time zone of your session.

```sql
CREATE TABLE logins (at timestamptz);
INSERT INTO logins VALUES ('2026-05-01 23:30+05:30');

SET timezone = 'Asia/Kolkata';
SELECT at FROM logins;
SET timezone = 'UTC';
SELECT at FROM logins;
```

The result is:

```text
            at
---------------------------
 2026-05-01 23:30:00+05:30

           at
------------------------
 2026-05-01 18:00:00+00
```

One moment, shown in two ways. A plain `timestamp` would ignore the `+05:30` without an error and store 23:30, and from then on nobody knows where that was. The default choice is `timestamptz`.

### AT TIME ZONE

This operator has two directions, and people mix them up.

- On a `timestamptz`, it gives the local time in that zone, as a plain `timestamp`.
- On a `timestamp`, it says "this local time was in that zone" and gives a `timestamptz`.

To count per local day, convert first and then cut:

```sql
CREATE TABLE sales (at timestamptz, amount int);
INSERT INTO sales VALUES
  ('2026-05-01 17:00+00', 10), ('2026-05-01 19:00+00', 20),
  ('2026-05-02 03:00+00', 5);

SELECT (at AT TIME ZONE 'Asia/Kolkata')::date AS local_day, sum(amount)
FROM sales
GROUP BY 1
ORDER BY 1;
```

The result is:

```text
 local_day  | sum
------------+-----
 2026-05-01 |  10
 2026-05-02 |  25
```

The sale at 19:00 UTC happened at 00:30 on May 2 in India. Use names of zones, not short forms such as IST, which can mean India, Ireland or Israel. Names also know the rules for daylight saving time.

### Calculating

```sql
SELECT date '2026-03-01' - date '2026-02-01' AS days,
       date '2026-01-31' + interval '1 month' AS plus_month,
       date_trunc('month', timestamp '2026-02-17 10:45') AS month_start,
       extract(isodow FROM date '2026-05-01') AS weekday,
       to_char(date '2026-05-01', 'DD Mon YYYY') AS shown;
```

The result is:

```text
 days |     plus_month      |     month_start     | weekday |    shown
------+---------------------+---------------------+---------+-------------
   28 | 2026-02-28 00:00:00 | 2026-02-01 00:00:00 |       5 | 01 May 2026
```

- `date - date` gives a whole number of days. `timestamptz - timestamptz` gives an interval.
- Adding a month to January 31 gives the last day of February.
- `date_trunc` cuts to the start of an hour, day, week, month and so on. Weeks start on Monday.
- `isodow` counts from 1 for Monday to 7 for Sunday. `dow` counts from 0 for Sunday.
- `to_char` formats for people. Do not compare its results, since they are text.

`now()` returns the time at the **start of the transaction**, so all rows of one transaction get the same value. That is usually what you want. `clock_timestamp()` returns the real current time, also inside a long transaction.

### Intervals

An interval has three parts: months, days and seconds. They are kept apart, because a month has no fixed number of days, and a day with a clock change has 23 or 25 hours. So `interval '1 month'` and `interval '30 days'` differ when you add them. To get a duration in seconds, use `extract(epoch FROM ended_at - started_at)`.

### Good filters

Write `created_at >= '2026-05-01' AND created_at < '2026-06-01'`. This half open range keeps the column bare, so an index works. The text values are read in the time zone of the session. In reports, write the zone, as in `'2026-05-01 00:00 Asia/Kolkata'`.

`created_at::date = '2026-05-01'` looks shorter, but it cannot use an ordinary index on `created_at`. You also cannot index `created_at::date` for a `timestamptz`, because the result depends on the session.

### Exercise

`shifts(started_at, ended_at)` has one row: from 2026-05-01 22:00 to 2026-05-02 06:30, both in UTC. Show the length in hours as a number, and the local start in New York.

### Solution

```sql
CREATE TABLE shifts (started_at timestamptz, ended_at timestamptz);
INSERT INTO shifts VALUES ('2026-05-01 22:00+00', '2026-05-02 06:30+00');

SELECT round(extract(epoch FROM ended_at - started_at) / 3600, 2) AS hours,
       started_at AT TIME ZONE 'America/New_York' AS local_start
FROM shifts;
```

```text
 hours |     local_start
-------+---------------------
  8.50 | 2026-05-01 18:00:00
```

In May, New York is four hours behind UTC. In January it would be five. The zone name takes care of that.

### Key points

- timestamptz stores a moment in UTC and shows it in the time zone of the session.
- A plain timestamp ignores an offset in the input and loses the zone.
- Convert with AT TIME ZONE before you cut a moment into days.
- now() is the start of the transaction.

### Questions

Question: Does timestamptz store the time zone?
Answer: No. It converts the input to UTC and stores only that moment. For display it converts to the session's time zone. If you need to know the user's zone, store its name in a separate column.

Question: When is a plain timestamp the right choice?
Answer: For a local time that is not tied to a moment yet, such as a meeting at 9 o'clock in Berlin next year. Store the timestamp together with the zone name, because the rules of the zone may change before that day. For things that happened, use timestamptz.

Question: Why do all rows inserted in a long transaction have the same created_at?
Answer: now() returns the time when the transaction started, so that one transaction has one consistent time. If you need the real time of each statement or row, use clock_timestamp().

Question: Daily totals for shops in India are wrong by a few hours. What is the fix?
Answer: The query cuts days in UTC or in the zone of the session. Convert first, with (created_at AT TIME ZONE 'Asia/Kolkata')::date, and group by that. For large tables, also filter with a range on the bare column so that an index can be used.

## Arrays, enums, UUIDs, ranges and domains
These types set PostgreSQL apart. Each solves a problem that other databases solve with extra tables or with text and hope. Each can also be used in the wrong place, so learn both sides.

### Arrays

A column can hold a list of values of one type: `tags text[]`.

```sql
CREATE TABLE posts (
  id int PRIMARY KEY, title text, tags text[] NOT NULL DEFAULT '{}'
);
INSERT INTO posts VALUES
  (1, 'Indexes', '{sql,speed}'), (2, 'Joins', ARRAY['sql']), (3, 'Tea', '{}');

SELECT id, tags[1] AS first_tag, cardinality(tags) AS n
FROM posts WHERE tags @> ARRAY['sql'];

SELECT id, tag FROM posts CROSS JOIN LATERAL unnest(tags) AS tag ORDER BY id, tag;
SELECT array_agg(title ORDER BY id) AS titles FROM posts;
```

The result is:

```text
 id | first_tag | n
----+-----------+---
  1 | sql       | 2
  2 | sql       | 1

 id |  tag
----+-------
  1 | speed
  1 | sql
  2 | sql

       titles
---------------------
 {Indexes,Joins,Tea}
```

- Positions start at 1. A position that does not exist gives NULL, not an error.
- `@>` means "contains", and `&&` means "have a value in common".
- `'sql' = ANY (tags)` tests for one value.
- `unnest` turns an array into rows, and `array_agg` turns rows into an array.

An array is good for a small list that belongs to the row and has no life of its own, such as tags or the days of a schedule. It is wrong when the items are things in your system. An array of product ids cannot have foreign keys, and counting orders per product becomes clumsy. Use a junction table there.

`= ANY` is also the best way to pass a list from a program: `WHERE id = ANY ($1)` with one array parameter works for any number of values.

### Enums

```sql
CREATE TYPE order_state AS ENUM ('new', 'paid', 'shipped');
CREATE TABLE orders (id int, state order_state NOT NULL DEFAULT 'new');
INSERT INTO orders VALUES (1, 'shipped'), (2, 'new'), (3, 'paid');

SELECT id, state FROM orders ORDER BY state;
ALTER TYPE order_state ADD VALUE 'refunded' AFTER 'shipped';
```

The result is:

```text
 id |  state
----+---------
  2 | new
  3 | paid
  1 | shipped
```

An **enum** is a type with a fixed list. It takes 4 bytes and sorts in the order of the list. You can add and rename values, but removing one is hard. Compare the choices:

| Way | Good | Bad |
|---|---|---|
| enum | small, checked, ordered | removing a value is hard |
| `text` with `CHECK` | simple, easy to change | text is stored in each row |
| table with foreign key | can hold more facts, users can change it | one more join |

### UUIDs

A `uuid` is a 16 byte value that any machine can create without asking the database. `gen_random_uuid()` makes a random one (version 4). Random values land all over the index, which hurts the speed of inserts into very large tables. Version 7 begins with the time, so new values land at the end. PostgreSQL 18 has `uuidv7()`, and for older versions the application can create them. Store them as `uuid` and not as text, which would take more than twice the space.

### Ranges

A **range** holds a start and an end in one value: `int4range`, `numrange`, `daterange`, `tstzrange`. A square bracket includes the end, and a round one excludes it.

```sql
SELECT daterange('2026-05-01', '2026-05-05') @> date '2026-05-05' AS contains_end,
       daterange('2026-05-01', '2026-05-05')
         && daterange('2026-05-04', '2026-05-09') AS overlaps,
       upper(daterange('2026-05-01', '2026-05-05')) AS ends;
```

The result is:

```text
 contains_end | overlaps |    ends
--------------+----------+------------
 f            | t        | 2026-05-05
```

The default form is `[start, end)`: the start is included and the end is not. The operators replace conditions that people often write wrong. In the next chapter, a range and one constraint make double bookings impossible. An open end is NULL: `daterange('2026-05-01', NULL)`.

### Domains and composite types

A **domain** is a type with a rule and a name: `CREATE DOMAIN email AS text CHECK (VALUE ~ '^[^@\s]+@[^@\s]+$')`. Each column of type `email` then has the same check. Changing the rule changes it everywhere.

A **composite type** is a row as a value, for example an address with several fields. It is mostly useful for the parameters and results of functions. As a column type, it makes queries harder than separate columns.

### Exercise

`rooms(id, features)` has 1 with wifi and screen, 2 with wifi, and 3 with screen and phone. Find the rooms that have both wifi and screen, and then list each feature with the number of rooms.

### Solution

```sql
CREATE TABLE rooms (id int PRIMARY KEY, features text[] NOT NULL);
INSERT INTO rooms VALUES
  (1, '{wifi,screen}'), (2, '{wifi}'), (3, '{screen,phone}');

SELECT id FROM rooms WHERE features @> '{wifi,screen}';

SELECT feature, count(*) AS rooms
FROM rooms CROSS JOIN LATERAL unnest(features) AS feature
GROUP BY feature
ORDER BY rooms DESC, feature;
```

```text
 id
----
  1

 feature | rooms
---------+-------
 screen  |     2
 wifi    |     2
 phone   |     1
```

A GIN index on `features` makes the first query fast on a large table. The chapter on indexes explains it.

### Key points

- Arrays suit small lists that belong to the row, not references to other tables.
- `= ANY ($1)` passes a list as one parameter.
- Enums are compact and ordered, but values are hard to remove.
- Ranges with `&&` and `@>` express overlap and containment, and the end is excluded by default.

### Questions

Question: When would you use an array column, and when a separate table?
Answer: An array fits a short list of simple values that is read and written with its row, such as tags. A separate table fits items that are entities, need foreign keys or their own columns, or are queried from the other side, such as all orders with a certain product.

Question: What are the advantages and drawbacks of enum types?
Answer: They take four bytes, reject wrong values and sort in the declared order. But a value cannot simply be removed, and the list lives in the schema, so a change needs a migration. If the values change often or need extra data, use a lookup table.

Question: Why can random UUID primary keys slow down inserts in a large table?
Answer: Each new value belongs at a random place in the B-tree, so inserts touch pages all over the index. When the index no longer fits in memory, that means many disk reads, and more WAL is written. Time-ordered UUIDs or bigint identities add new entries at the end.

Question: How do you test whether two bookings overlap in PostgreSQL?
Answer: Store or build a range such as tstzrange(start_at, end_at) and use the && operator. The default range excludes its end, so a booking that starts exactly when another ends does not overlap.

## JSONB: storing and reading documents
A payment provider sends you an event with forty fields. Next month it has forty-three. You do not want a migration each time. PostgreSQL can store the whole document in a column, and you can still query inside it.

### json and jsonb

There are two types. `json` keeps the text exactly as it came, with spaces, the order of the keys and repeated keys. `jsonb` stores a parsed binary form. It drops extra spaces, keeps only the last of repeated keys, and may change the order of keys. It is faster to query and can be indexed. Use `jsonb`, unless you must return the original text byte for byte, for example to check a signature.

### Reading values

```sql
CREATE TABLE events (id int PRIMARY KEY, body jsonb NOT NULL);
INSERT INTO events VALUES
  (1, '{"type": "signup", "user": {"name": "Asha", "age": 31},
        "tags": ["web", "ad"]}'),
  (2, '{"type": "order", "user": {"name": "Ben"}, "total": 99.5}');

SELECT id,
       body -> 'user' AS user_json,
       body -> 'user' ->> 'name' AS name,
       body #>> '{tags,0}' AS first_tag,
       (body ->> 'total')::numeric AS total
FROM events
ORDER BY id;
```

The result is:

```text
 id |          user_json          | name | first_tag | total
----+-----------------------------+------+-----------+-------
  1 | {"age": 31, "name": "Asha"} | Asha | web       |  NULL
  2 | {"name": "Ben"}             | Ben  | NULL      |  99.5
```

| Operator | Gives | Example |
|---|---|---|
| `->` | jsonb, by key or position | `body -> 'tags' -> 0` |
| `->>` | text | `body ->> 'type'` |
| `#>` and `#>>` | the same with a path | `body #>> '{user,name}'` |
| `['key']` | jsonb, since version 14 | `body['user']['name']` |

Positions in a JSON array start at 0, while PostgreSQL arrays start at 1. A key that does not exist gives NULL, not an error. So a spelling mistake in a key looks like missing data.

The difference between `->` and `->>` causes many errors. `body -> 'type' = 'signup'` fails, because it compares jsonb with a text that is not valid JSON. Write `body ->> 'type' = 'signup'`. To compare or calculate with numbers, cast the text: `(body ->> 'total')::numeric > 50`. Without the cast, you compare text.

### The two kinds of null

JSON has its own `null`. `body -> 'x'` gives SQL NULL if the key is missing, and the JSON value `null` if the key is there with null. With `->>`, both become SQL NULL. To test whether a key exists, use `body ? 'x'`.

### Building JSON

```sql
CREATE TABLE customers (id int PRIMARY KEY, name text);
CREATE TABLE orders (id int PRIMARY KEY, customer_id int, total int);
INSERT INTO customers VALUES (1, 'Asha'), (2, 'Ben');
INSERT INTO orders VALUES (10, 1, 40), (11, 1, 15);

SELECT jsonb_build_object(
         'name', c.name,
         'orders', coalesce(
           jsonb_agg(jsonb_build_object('id', o.id, 'total', o.total) ORDER BY o.id)
             FILTER (WHERE o.id IS NOT NULL),
           '[]')
       ) AS doc
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id
ORDER BY c.id;
```

The result is:

```text
                                      doc
--------------------------------------------------------------------------------
 {"name": "Asha", "orders": [{"id": 10, "total": 40}, {"id": 11, "total": 15}]}
 {"name": "Ben", "orders": []}
```

One query returns a customer with all orders as one document, ready for an API. This avoids one query per customer. Two details matter. `FILTER` removes the empty row that the left join makes for Ben, and `coalesce` turns the NULL into an empty list. `to_jsonb(c)` converts a whole row.

### From JSON to rows

`jsonb_array_elements(body -> 'items')` returns one row per element, and `jsonb_each` one row per key. If you know the fields, `jsonb_to_recordset` gives typed columns:

```sql
SELECT x.sku, x.qty * 2 AS doubled
FROM jsonb_to_recordset('[{"sku": "A1", "qty": 2}, {"sku": "B2", "qty": 5}]')
  AS x(sku text, qty int);
```

The result is:

```text
 sku | doubled
-----+---------
 A1  |       4
 B2  |      10
```

This is also a practical way to send many rows from a program in one parameter: pass one JSON text and insert from this query. PostgreSQL 17 added the standard function `JSON_TABLE` for the same purpose.

### Exercise

`forms(id, answers)` has 1 with `{"color": "red", "size": 4}` and 2 with `{"color": "blue"}`. Show the id, the color, and the size as a number, with 0 if it is missing.

### Solution

```sql
CREATE TABLE forms (id int, answers jsonb);
INSERT INTO forms VALUES
  (1, '{"color": "red", "size": 4}'), (2, '{"color": "blue"}');

SELECT id,
       answers ->> 'color' AS color,
       coalesce((answers ->> 'size')::int, 0) AS size
FROM forms;
```

```text
 id | color | size
----+-------+------
  1 | red   |    4
  2 | blue  |    0
```

A missing key gives NULL, the cast keeps it NULL, and `coalesce` replaces it.

### Key points

- Use jsonb, which is parsed and can be indexed. json keeps the exact text.
- `->` gives jsonb and `->>` gives text. Cast the text before you compare numbers.
- A wrong or missing key gives NULL without an error.
- `jsonb_agg` and `jsonb_build_object` build documents in one query.

### Questions

Question: What is the difference between json and jsonb?
Answer: json stores the original text and parses it again on each access. jsonb stores a binary form, without the original spaces, key order and repeated keys. It is faster to read inside, supports operators such as containment, and can have a GIN index. So jsonb is the normal choice.

Question: Why does `WHERE body -> 'status' = 'paid'` fail, and what is right?
Answer: The operator -> returns jsonb, and the text paid without JSON quotes is not valid JSON, so the comparison gives an error. Use ->>, which returns text, as in body ->> 'status' = 'paid', or compare by containment with body @> '{"status": "paid"}'.

Question: How do you return each customer with a nested list of orders in one query?
Answer: Left join the orders, group by the customer and use jsonb_agg over a jsonb_build_object for each order. Add FILTER so that customers without orders do not get a list with an empty object, and coalesce the result to an empty array.

## Searching, changing and designing with JSONB
You have stored a million documents. Now you must find those with a certain value, change one field, and decide whether JSON was the right idea at all. This lesson covers all three.

### Containment and existence

`@>` asks whether the left document contains the right one. Order does not matter, and extra keys are allowed.

```sql
CREATE TABLE items (id int PRIMARY KEY, attrs jsonb NOT NULL);
INSERT INTO items VALUES
  (1, '{"color": "red", "sizes": [1, 2], "dim": {"w": 5}}'),
  (2, '{"color": "red", "sizes": [3]}'),
  (3, '{"color": "blue", "sale": true}');

SELECT id FROM items WHERE attrs @> '{"color": "red", "sizes": [2]}';
SELECT id FROM items WHERE attrs ? 'sale';
SELECT id FROM items WHERE attrs @? '$.dim.w ? (@ > 3)';
```

The result is:

```text
 id
----
  1

 id
----
  3

 id
----
  1
```

`?` tests for a key at the top level. `@?` takes a **JSON path**, a small language for conditions inside a document. `$` is the document and `@` is the current value.

Some drivers use `?` as their placeholder and get confused by this operator. The function `jsonb_exists(attrs, 'sale')` does the same without the sign.

### Indexing

There are two ways.

```sql
CREATE INDEX items_attrs_idx ON items USING gin (attrs jsonb_path_ops);
CREATE INDEX items_color_idx ON items ((attrs ->> 'color'));
```

The first is a **GIN** index over the whole document. It serves `@>` on any key, which is right when you do not know what will be asked. `jsonb_path_ops` makes it smaller and faster, but then `?` is not supported. Without that option, the index supports both.

The second is a normal B-tree on one expression. It is small, supports `=`, ranges and sorting, and works only for exactly this expression. If you always filter by one field, this is better.

A frequent mistake is a GIN index together with `attrs ->> 'color' = 'red'`. The GIN index does not support that operator, so the query scans the whole table. Write it as `attrs @> '{"color": "red"}'`.

### Changing documents

```sql
UPDATE items SET attrs = attrs || '{"color": "green", "new": true}' WHERE id = 2;
UPDATE items SET attrs = jsonb_set(attrs, '{dim,w}', '7') WHERE id = 1;
UPDATE items SET attrs = attrs - 'sale' WHERE id = 3;
SELECT id, attrs FROM items ORDER BY id;
```

The result is:

```text
 id |                       attrs
----+----------------------------------------------------
  1 | {"dim": {"w": 7}, "color": "red", "sizes": [1, 2]}
  2 | {"new": true, "color": "green", "sizes": [3]}
  3 | {"color": "blue"}
```

`||` merges two documents at the top level, and the right side wins. It does not merge nested objects: `attrs || '{"dim": {"h": 2}}'` would replace the whole `dim`. `jsonb_set` changes one path, and `-` removes a key.

If the first argument of `jsonb_set` or its new value is NULL, the result is NULL, and your document is gone. Wrap values that may be missing in `coalesce`.

Each update writes a complete new version of the row, however small the change is. A counter inside a document of 50 KB writes 50 KB for each step. Keep values that change often in their own column.

### Column or JSON?

| Question | Column | JSONB |
|---|---|---|
| Do you filter, join or sort by it often? | yes | possible, slower |
| Must it follow rules? | types, NOT NULL, foreign keys | only by CHECK |
| Is it the same for all rows? | yes | no, shape varies |
| Does it come from outside, and is it rarely read? | | yes |
| Do planner estimates matter? | good statistics | weak guesses |

A good design mixes both: columns for what every row has and what you query, and one `jsonb` column for the rest, such as the attributes of products of different kinds or the raw event of a partner. The opposite, a table with `id` and `data` only, gives up types, constraints and good plans. It usually ends in a slow migration to columns.

When a field inside becomes important, a generated column can pull it out: `color text GENERATED ALWAYS AS (attrs ->> 'color') STORED`. The application does not change, and you get a normal column to index.

You can protect a document with checks: `CHECK (jsonb_typeof(attrs) = 'object')` and `CHECK (attrs ? 'color')`.

### Exercise

In `profiles(id, settings)`, the row 1 has `{"theme": "dark", "mail": {"news": true}}`. Set the news flag inside `mail` to false and add the key `lang` with "en", in one update. The key `theme` must stay.

### Solution

```sql
CREATE TABLE profiles (id int PRIMARY KEY, settings jsonb NOT NULL);
INSERT INTO profiles VALUES (1, '{"theme": "dark", "mail": {"news": true}}');

UPDATE profiles
SET settings = jsonb_set(settings, '{mail,news}', 'false') || '{"lang": "en"}'
WHERE id = 1
RETURNING settings;
```

```text
                         settings
----------------------------------------------------------
 {"lang": "en", "mail": {"news": false}, "theme": "dark"}
```

The nested value needs `jsonb_set`. With `|| '{"mail": {"news": false}}'`, other keys inside `mail` would be lost.

### Key points

- `@>` finds documents that contain a given part, and a GIN index serves it.
- A B-tree on `(attrs ->> 'key')` is better when you always ask for one key.
- `||` merges only the top level, `jsonb_set` changes a path, and `-` removes a key.
- Put fields that you query and validate in columns, and the varying rest in jsonb.

### Questions

Question: You created a GIN index on a jsonb column, but the query `WHERE data ->> 'status' = 'open'` still scans the table. Why?
Answer: The GIN index supports containment and existence operators, not ->> with equality. Rewrite the condition as data @> '{"status": "open"}', or create a B-tree index on the expression (data ->> 'status').

Question: When is jsonb the wrong choice?
Answer: When the fields are known, the same in all rows, and used in filters, joins or rules. Columns then give types, constraints, foreign keys and good statistics. It is also a poor place for values that change often, because every change rewrites the whole document.

Question: What does `'{"a": {"x": 1}}' || '{"a": {"y": 2}}'` return?
Answer: {"a": {"y": 2}}. The operator merges only top level keys, and the right side replaces the whole value of a. To change something inside a, use jsonb_set.

Question: How can you enforce rules on a jsonb column?
Answer: With CHECK constraints, for example that it is an object, that a key exists, or that a value has a certain type or range. For more, extract the field into a generated column with its own constraints, or validate the document in the application before it is stored.
