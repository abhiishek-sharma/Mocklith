---
title: Types, missing values, text and dates
level: basic
---

## Data types and conversions
Somebody stores prices as text. Then `'9' > '10'` is true, because text is compared letter by letter, and the report of expensive products is wrong. A **data type** tells the database what a column may hold, how to compare it and what you can do with it. A good choice prevents whole groups of bugs.

### The types you will use

| Need | Usual type | Notes |
|---|---|---|
| Whole numbers | `INTEGER`, `BIGINT` | INTEGER goes to about 2.1 billion in most products, BIGINT far beyond |
| Exact decimals, money | `DECIMAL(12,2)` or `NUMERIC(12,2)` | 12 digits in total, 2 after the point |
| Measurements | `REAL`, `DOUBLE PRECISION` | fast, but not exact |
| Text | `VARCHAR(100)`, `TEXT` | VARCHAR has a largest length |
| Yes or no | `BOOLEAN` | some products use 0 and 1, as SQLite does |
| Day | `DATE` | no time |
| Moment | `TIMESTAMP` | with or without a time zone |
| Files, hashes | `BLOB`, `BYTEA` | raw bytes |

`CHAR(5)` always holds five characters and fills short values with spaces. This leads to odd comparisons, so prefer `VARCHAR` or `TEXT`.

### Money and floating point

A **floating point** number is stored in binary and cannot hold most decimal fractions exactly. Small errors appear, and with money they are real money.

```sql
SELECT 0.1 + 0.2 = 0.3 AS equal_as_float,
       10 + 20 = 30    AS equal_as_cents;

SELECT CASE WHEN 0.1 + 0.2 > 0.3 THEN 'larger' ELSE 'not larger' END AS surprise;
```

Output:
```text
equal_as_float | equal_as_cents
0 | 1
surprise
larger
```

SQLite shows 0 for false and 1 for true. For money, use `DECIMAL`, or store the smallest unit, such as cents, in a whole number column. This course often stores whole numbers for that reason. PostgreSQL would say that the first comparison is true, because it reads `0.1` as an exact NUMERIC. The trap returns there as soon as a column has the type `REAL` or `DOUBLE PRECISION`.

### Converting with CAST

`CAST(value AS type)` turns a value into another type. PostgreSQL also has the short form `value::type`.

```sql
CREATE TABLE raw_prices (label TEXT);
INSERT INTO raw_prices VALUES ('9'), ('10'), ('250');

SELECT label FROM raw_prices ORDER BY label;
SELECT label FROM raw_prices ORDER BY CAST(label AS INTEGER);
SELECT CAST(7 AS REAL) / 2 AS half, CAST(7.9 AS INTEGER) AS cut;
```

Output:
```text
label
10
250
9
label
9
10
250
half | cut
3.5 | 7
```

The first sort is by letters, so 10 comes before 9. The cast makes it a sort by number. Turning 7.9 into a whole number cuts the fraction off in SQLite and SQL Server. PostgreSQL, MySQL and Oracle round to 8. If you care, say what you want with `ROUND`, `FLOOR` or `CEIL`.

What happens with a value that cannot be converted, such as `'12 kg'`? PostgreSQL, Oracle and SQL Server stop with an error. SQL Server has `TRY_CAST`, which gives NULL instead. In a SELECT, SQLite and MySQL take the 12, and they turn `'kg'` into 0. Clean the data before you trust it.

### Implicit conversion

Databases sometimes convert without asking, as in `WHERE phone = 98100` when `phone` is text. In some products this fails. In others every phone value is converted to a number for the test, which is slow, ignores the index and makes `'098100'` equal to 98100. Compare a column with a value of its own type.

### SQLite is loose about types

In SQLite the type of a column is a wish, not a rule. A column declared INTEGER accepts the text `'abc'` unless the table is created with `STRICT` at the end. The server products reject such a value. Keep this in mind when you practice.

### Choosing a type

- If you never calculate with it, it is not a number. Phone numbers, postal codes and account numbers are text. As numbers they lose their leading zeros.
- Choose BIGINT for ids of tables that may grow very large. Changing the type later on a huge table is slow work.
- Keep dates in date types, not in text. Then the database can check them, sort them and calculate with them.
- Do not put a list like `'red,blue'` into one column. A later chapter shows how to use a separate table.

### Exercise

A table holds `item` and `weight` as text: 'box' has '120', 'pin' has '8', 'bag' has '35'. List the items that weigh more than 30, from heavy to light.

### Solution

```sql
CREATE TABLE goods (item TEXT, weight TEXT);
INSERT INTO goods VALUES ('box', '120'), ('pin', '8'), ('bag', '35');

SELECT item, weight
FROM goods
WHERE CAST(weight AS INTEGER) > 30
ORDER BY CAST(weight AS INTEGER) DESC;
```

Output:
```text
item | weight
box | 120
bag | 35
```

Without the casts, `'120' > '30'` would be false, because the letter 1 comes before 3. The real fix is to store the weight as a number.

### Key points

- The type decides how values are compared: as text, '9' is larger than '10'.
- Use DECIMAL or whole cents for money, never floating point.
- Phone numbers and postal codes are text, because you do not calculate with them.
- CAST converts a value, and products differ in rounding and in what they do with bad input.

### Questions

Question: Why should you not store money in a FLOAT or DOUBLE column?
Answer: These types store binary fractions, and values such as 0.10 have no exact binary form. Sums collect small errors and comparisons fail in surprising ways. Use DECIMAL with a fixed number of digits, or whole cents in an integer column.

Question: Is a phone number a number? Which type would you choose?
Answer: Text, for example VARCHAR(20). You never add phone numbers, and a numeric type would drop leading zeros and could not hold a plus sign or an extension. The same is true for postal codes and account numbers.

Question: What is the difference between CHAR(10), VARCHAR(10) and TEXT?
Answer: CHAR(10) always stores ten characters and pads short values with spaces. VARCHAR(10) stores up to ten characters and rejects longer ones in most products. TEXT has no small limit. VARCHAR or TEXT is the usual choice, with a length only when the business has a real limit.

Question: A query with `WHERE phone = 98100` on a text column is slow. What could be the reason?
Answer: The column and the value have different types, so some databases convert the phone in every row to a number before comparing. Then the index on phone cannot be used. Writing the value as text, '98100', compares like with like and allows the index.

## NULL and three-valued logic
A customer has not told you their birthday. What do you store? Zero is wrong, and an empty text is wrong. SQL has a special marker, **NULL**, which means that the value is missing or unknown. It is behind more wrong results than any other feature, because it does not act like a value.

### Comparing with NULL gives unknown

Is an unknown age larger than 18? You cannot say yes or no. So SQL has three truth values: true, false and **unknown**. Any comparison with NULL is unknown, even `NULL = NULL`. `WHERE` keeps only the rows whose condition is true, so unknown rows are dropped, just like false ones.

```sql
CREATE TABLE people (name TEXT, phone TEXT);
INSERT INTO people VALUES ('Asha', '111'), ('Ben', '222'), ('Chitra', NULL);

SELECT name FROM people WHERE phone = NULL;
SELECT name FROM people WHERE phone IS NULL;
SELECT name FROM people WHERE phone <> '111';
SELECT name FROM people WHERE phone <> '111' OR phone IS NULL;
```

Output:
```text
name
name
Chitra
name
Ben
name
Ben
Chitra
```

The first query returns nothing, not even an error. Use `IS NULL` and `IS NOT NULL`. The third query is the quiet trap: you ask for everybody whose phone is not 111, and Chitra is missing from the answer. For her the test is unknown.

### Truth tables

| a | b | a AND b | a OR b |
|---|---|---|---|
| true | unknown | unknown | true |
| false | unknown | false | unknown |
| unknown | unknown | unknown | unknown |

`NOT unknown` is still unknown. You can work these out with common sense. `false AND something` is false whatever the something is. `true OR something` is always true. In all other cases with an unknown, the answer depends on the missing value, so it is unknown.

### Filling gaps with COALESCE

`COALESCE(a, b, c)` returns the first of its values that is not NULL. Use it to show a default, or to calculate with values that may be missing. An expression with a NULL in it is normally NULL: `100 + NULL` is NULL, and in most products text joined with NULL is NULL too.

`NULLIF(a, b)` does the opposite: it returns NULL when both are equal, and otherwise `a`. Its best use is to avoid a division by zero.

```sql
CREATE TABLE ads (name TEXT, clicks INTEGER, views INTEGER, note TEXT);
INSERT INTO ads VALUES
  ('banner', 5, 100, NULL), ('popup', 0, 0, 'paused'), ('mail', NULL, 40, '');

SELECT name,
       COALESCE(clicks, 0) AS clicks,
       COALESCE(clicks, 0) * 100 / NULLIF(views, 0) AS rate,
       COALESCE(NULLIF(note, ''), 'no note') AS note
FROM ads;
```

Output:
```text
name | clicks | rate | note
banner | 5 | 5 | no note
popup | 0 | NULL | paused
mail | 0 | 0 | no note
```

The popup has no views. A division by zero would stop the query with an error in PostgreSQL and SQL Server. With `NULLIF` the divisor becomes NULL and the rate is NULL, which says honestly that there is no rate. The last line treats an empty note like a missing one.

### Where NULL matters elsewhere

- **Counting.** `COUNT(*)` counts rows, and `COUNT(phone)` counts rows where the phone is not NULL. `SUM` and `AVG` skip NULL values.
- **NOT IN.** `x NOT IN (1, NULL)` is never true, because the database cannot know whether the missing value equals x. A later lesson shows how this empties a result and what to use instead.
- **Grouping and DISTINCT.** Here, NULL values count as the same, so they form one group.
- **UNIQUE columns.** Most products allow many NULL values in a UNIQUE column, since unknown values are not equal. SQL Server allows one.
- **Oracle** treats an empty text as NULL. Others keep them apart.

### A comparison that treats NULL as a value

Sometimes you want to know whether a value changed, and NULL to 5 is a change. The standard form is `old IS DISTINCT FROM new`. It is true when the two differ, treats two NULL values as equal, and never returns unknown. PostgreSQL, SQL Server 2022 and SQLite have it. MySQL writes the equal form as `<=>`.

```sql
CREATE TABLE prices (item TEXT, old_price INTEGER, new_price INTEGER);
INSERT INTO prices VALUES ('pen', 10, 12), ('cup', NULL, 5), ('mat', NULL, NULL);

SELECT item FROM prices WHERE old_price <> new_price;
SELECT item FROM prices WHERE old_price IS DISTINCT FROM new_price;
```

Output:
```text
item
pen
item
pen
cup
```

### Exercise

A table `staff` has `name` and `bonus`: Asha 100, Ben NULL, Chitra 0. List the people who got no bonus, meaning zero or unknown, and show the bonus as a number.

### Solution

```sql
CREATE TABLE staff (name TEXT, bonus INTEGER);
INSERT INTO staff VALUES ('Asha', 100), ('Ben', NULL), ('Chitra', 0);

SELECT name, COALESCE(bonus, 0) AS bonus
FROM staff
WHERE COALESCE(bonus, 0) = 0;
```

Output:
```text
name | bonus
Ben | 0
Chitra | 0
```

`WHERE bonus = 0 OR bonus IS NULL` is just as correct, and an index on `bonus` can help it more easily.

### Key points

- NULL means unknown, so every comparison with it is unknown, and WHERE drops unknown rows.
- Test with IS NULL and IS NOT NULL.
- `<>` silently leaves out rows with NULL. Add `OR col IS NULL` when you want them.
- COALESCE gives a default, and NULLIF protects a division from zero.

### Questions

Question: Why does `WHERE manager_id <> 7` not return employees who have no manager?
Answer: For them manager_id is NULL, and comparing NULL with 7 gives unknown rather than true. WHERE keeps only rows where the condition is true. Add OR manager_id IS NULL, or use IS DISTINCT FROM where it is available.

Question: What is the difference between COUNT(*) and COUNT(column)?
Answer: COUNT(*) counts all rows of the group. COUNT(column) counts only the rows where that column is not NULL. So COUNT(*) minus COUNT(phone) tells you how many phone numbers are missing.

Question: How do you avoid a division by zero error in a report?
Answer: Write the divisor as NULLIF(views, 0). When views is zero it becomes NULL, and the whole division gives NULL instead of an error. If the report needs a number, wrap the result in COALESCE.

Question: Is NULL the same as an empty string?
Answer: No. An empty string is a known value of length zero, and NULL means that no value is known. They compare differently and count differently. Oracle is the exception, because it stores an empty string as NULL.

## Working with text
Names come with extra spaces, emails with capitals, and product codes hide two facts in one text. Before you can group or join on such data you must clean it, and SQL has functions for that.

### The common functions

| Function | Result | Notes |
|---|---|---|
| `length(s)` | number of characters | `LEN` in SQL Server; MySQL needs `CHAR_LENGTH` |
| `upper(s)`, `lower(s)` | change the case | the original stays as it is |
| `trim(s)`, `ltrim(s)`, `rtrim(s)` | remove spaces at the ends | the middle is not touched |
| `substr(s, start, count)` | a part of the text | the first character is 1; also called `SUBSTRING` |
| `replace(s, old, new)` | replaces every `old` | case matters |
| `instr(s, part)` | position of a part, 0 if absent | `position(part in s)` in PostgreSQL, `CHARINDEX` in SQL Server |
| `s1 \|\| s2`, `concat(...)` | joins text | with a NULL inside, `\|\|` gives NULL |

Positions start at 1, not at 0 as in most programming languages.

```sql
CREATE TABLE contacts (raw_name TEXT, email TEXT);
INSERT INTO contacts VALUES
  ('  Asha Rao ', 'Asha@Example.com'), ('ben li', 'ben@example.org');

SELECT trim(raw_name) AS name,
       length(raw_name) AS raw_length,
       lower(email) AS email,
       substr(email, instr(email, '@') + 1) AS domain,
       replace(trim(raw_name), ' ', '-') AS handle
FROM contacts;
```

Output:
```text
name | raw_length | email | domain | handle
Asha Rao | 11 | asha@example.com | Example.com | Asha-Rao
ben li | 6 | ben@example.org | example.org | ben-li
```

Read the `domain` column from the inside out. `instr` finds the position of `@`. Adding 1 moves to the character after it. `substr` with only a start returns everything from there to the end.

### Comparing text safely

If users type their email with random capitals, `WHERE email = 'asha@example.com'` misses `Asha@Example.com`. You can compare `lower(email)` with a lower case value. The better way is to clean the value once, when it is written, and to store it in lower case. Then every query is simple and an index works.

How text is sorted and compared is called the **collation**. It decides whether `a` equals `A`, and where a letter such as `é` or `ß` is placed. MySQL and SQL Server usually ignore case by default. PostgreSQL and Oracle do not. If a query finds rows in one environment and not in another, the collation is a good suspect.

### Joining the texts of many rows

An **aggregate** function takes many rows and gives one value. For text, this is a list with a separator. The name depends on the product: `string_agg(name, ', ')` in PostgreSQL and SQL Server, `GROUP_CONCAT` in MySQL and SQLite, and `LISTAGG` in Oracle.

```sql
CREATE TABLE tags (post_id INTEGER, tag TEXT);
INSERT INTO tags VALUES (1, 'sql'), (1, 'beginner'), (2, 'python'), (1, 'data');

SELECT post_id, group_concat(tag, ', ' ORDER BY tag) AS tags
FROM tags
GROUP BY post_id;
```

Output:
```text
post_id | tags
1 | beginner, data, sql
2 | python
```

The `ORDER BY` inside the function fixes the order of the list. `GROUP BY` makes one row for each post, and the next chapters explain it fully.

### Building sortable and fixed width text

Codes such as `INV-0042` need zeros in front. PostgreSQL, MySQL and Oracle have `LPAD('42', 4, '0')`. SQLite has `printf('%04d', 42)`. SQL Server has `FORMAT(42, '0000')`. Do this for display only, and keep the number itself in a number column.

### Searching inside text

`LIKE '%lamp%'` finds the word anywhere, but it must read every row, because an ordinary index is sorted from the first letter. For real search, use the full text search of the database or a search engine. Many products also support **regular expressions**, a richer pattern language: `~` in PostgreSQL and `REGEXP` in MySQL. They are powerful for checks such as "six digits", and also slow on large tables.

### Exercise

A column `code` holds texts such as `'IN-560001'` and `'US-94105'`. Return the country part and the postal part in two columns.

### Solution

```sql
CREATE TABLE places (code TEXT);
INSERT INTO places VALUES ('IN-560001'), ('US-94105');

SELECT substr(code, 1, instr(code, '-') - 1) AS country,
       substr(code, instr(code, '-') + 1) AS postal
FROM places;
```

Output:
```text
country | postal
IN | 560001
US | 94105
```

Using the position of the hyphen is safer than counting two characters, because the query still works if a longer country code appears. If you split a column in many queries, store two columns instead.

### Key points

- Positions in SQL text start at 1.
- Clean values such as emails when you write them, not in each query.
- The collation decides whether capitals matter and how text sorts.
- string_agg, GROUP_CONCAT and LISTAGG join the texts of a group into one value.
- LIKE with `%` at the start cannot use an ordinary index.

### Questions

Question: Users cannot log in because they typed their email with a capital letter. How would you fix this in the database?
Answer: Store the email in one form, for example in lower case, and convert the input the same way before you compare. Clean the existing rows, checking for duplicates that differ only by case. A unique index on lower(email) also prevents two accounts that differ only in capitals.

Question: Why is `LIKE '%phone%'` slow on a large table while `LIKE 'phone%'` can be fast?
Answer: An ordinary index is sorted by the text from its first character. With a known beginning, the database can jump to that part of the index. With a wildcard in front, matching values can be anywhere, so it must check every row. Full text or trigram indexes solve that case.

Question: What is a collation?
Answer: It is the set of rules for comparing and sorting text: whether capitals matter, whether accents matter and which letter comes first. Two databases with different collations can give different results for the same query, both in the order and in which values count as equal.

## Dates and times
"How many orders did we get last month?" sounds easy. Then you meet months of different lengths, orders with a time in them, and users in several time zones. Dates have their own types and functions, and almost every report uses them.

### The types

A **date** is a day, such as 2026-03-15. A **timestamp** is a day with a time. An **interval** is a length of time, such as 30 days. Write dates as `YYYY-MM-DD`. This is the ISO form. Every reader understands it the same way, and it sorts correctly even as text. A form like `03/04/2026` means March in one country and April in another.

SQLite has no date type. It stores ISO text and offers functions that understand it. The other products have real types that reject a date like February 30.

### Taking a date apart

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, created_at TEXT);
INSERT INTO orders VALUES
  (1, '2026-01-31 23:50:00'), (2, '2026-02-01 00:10:00'),
  (3, '2026-02-28 12:00:00');

SELECT id,
       date(created_at) AS day,
       strftime('%Y-%m', created_at) AS month,
       CAST(strftime('%H', created_at) AS INTEGER) AS hour
FROM orders;
```

Output:
```text
id | day | month | hour
1 | 2026-01-31 | 2026-01 | 23
2 | 2026-02-01 | 2026-02 | 0
3 | 2026-02-28 | 2026-02 | 12
```

`strftime` formats a date by a pattern: `%Y` is the year, `%m` the month, `%d` the day and `%H` the hour. The same tasks elsewhere:

| Task | PostgreSQL | MySQL | SQL Server | SQLite |
|---|---|---|---|---|
| Year as a number | `EXTRACT(YEAR FROM d)` | `YEAR(d)` | `YEAR(d)` | `strftime('%Y', d)` |
| First day of the month | `date_trunc('month', d)` | `DATE_FORMAT(d, '%Y-%m-01')` | `DATETRUNC(month, d)` | `date(d, 'start of month')` |
| Add 7 days | `d + INTERVAL '7 days'` | `d + INTERVAL 7 DAY` | `DATEADD(day, 7, d)` | `date(d, '+7 days')` |
| Days between | `d2 - d1` for dates | `DATEDIFF(d2, d1)` | `DATEDIFF(day, d1, d2)` | `julianday(d2) - julianday(d1)` |
| Today | `current_date` | `CURDATE()` | `CAST(GETDATE() AS date)` | `date('now')` |

`DATETRUNC` needs SQL Server 2022 or later. Note the different order of the arguments of `DATEDIFF`.

### Calculating with dates

```sql
SELECT date('2026-01-31', '+30 days') AS thirty_days,
       date('2026-02-10', 'start of month', '+1 month', '-1 day') AS month_end,
       julianday('2026-03-01') - julianday('2026-02-01') AS days_in_february;
```

Output:
```text
thirty_days | month_end | days_in_february
2026-03-02 | 2026-02-28 | 28.0
```

The end of the month is "the first of this month, plus one month, minus one day". This works for every month and for leap years. What is January 31 plus one month? PostgreSQL and MySQL give February 28. SQLite gives March 3, because it counts on past the end of February. Such edges are why due dates and subscriptions need tests.

### Filtering a period

Use the half open range that you saw with `BETWEEN`: from the start, up to but not including the next start.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, created_at TEXT, total INTEGER);
INSERT INTO orders VALUES
  (1, '2026-01-31 23:50:00', 100), (2, '2026-02-01 00:10:00', 200),
  (3, '2026-02-28 18:00:00', 50), (4, '2026-03-01 00:00:00', 70);

SELECT id, total
FROM orders
WHERE created_at >= '2026-02-01' AND created_at < '2026-03-01';
```

Output:
```text
id | total
2 | 200
3 | 50
```

It is correct for any month length and any precision of the time, and it leaves the column bare, so an index on `created_at` can be used.

### Time zones

The same moment is Tuesday in one city and Wednesday in another. Follow three rules.

- Store moments in **UTC**, the common world time, or in a type that keeps the moment, such as `timestamptz` in PostgreSQL.
- Convert to a local zone only when you show the value or when you cut it into days. "Orders per day" needs a decision: whose day?
- Store the name of a zone, such as `Asia/Kolkata`, not a fixed offset like `+05:30`. Many zones change their offset with daylight saving time.

A birthday or a public holiday is not a moment. Store it as a plain date, without a zone.

For a future event with a local time, such as a meeting at 9 in Berlin next year, store the local time and the zone name. The rules of a zone may change before then, and the meeting should still be at 9.

### Exercise

Subscriptions have a `start_day` and last 30 days. For the starts 2026-02-10 and 2026-12-20, show the first day after the end, and the number of days from the start to 2026-12-31.

### Solution

```sql
CREATE TABLE subs (start_day TEXT);
INSERT INTO subs VALUES ('2026-02-10'), ('2026-12-20');

SELECT start_day,
       date(start_day, '+30 days') AS ends,
       CAST(julianday('2026-12-31') - julianday(start_day) AS INTEGER) AS days_left
FROM subs;
```

Output:
```text
start_day | ends | days_left
2026-02-10 | 2026-03-12 | 324
2026-12-20 | 2027-01-19 | 11
```

`julianday` returns a number of days that may have a fraction, so the difference is cast to a whole number.

### Key points

- Write dates as YYYY-MM-DD and keep them in date types.
- Filter a period with `>= start AND < next start`.
- Store moments in UTC and convert when you show them. Store plain days as dates.
- Date functions differ between products more than anything else in SQL.

### Questions

Question: Why is `WHERE YEAR(created_at) = 2026` often worse than a range?
Answer: The function hides the column, so an ordinary index on created_at cannot be used, and the database works out the year for every row. The range created_at >= '2026-01-01' AND created_at < '2027-01-01' gives the same rows and can use the index.

Question: How should an application store the time of an event for users in many countries?
Answer: Store past moments in UTC, or in a type such as timestamptz, and convert to the user's zone for display. Keep the user's zone name separately, not a fixed offset, since offsets change with daylight saving time. For future appointments, store the local time and the zone name.

Question: A daily sales report shows different totals than the shop manager counted. What date problem would you check first?
Answer: The time zone used to cut days. If times are stored in UTC and the report groups by the UTC day, sales in the evening or early morning land on another day than in the shop. Convert to the shop's zone before you take the date.

Question: What can go wrong when you add one month to January 31?
Answer: February has no day 31. PostgreSQL and MySQL return the last day of February, while other tools may move into March. If you keep adding a month to the last result, the day also stays at 28. Calculate each due date from the original start date and test month ends.
