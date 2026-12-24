---
title: Everyday work with DataFrames
level: basic
---

## Read and write files with a schema
Most Spark jobs start with files and end with files. The start is also where most quiet errors enter: a price that was read as text, a date that became null, a column that moved. The best protection is to say what you expect.

### Reading

```python
orders = (
    spark.read
    .schema("id BIGINT, city STRING, total DECIMAL(10,2), day DATE")
    .option("header", True)
    .csv("landing/orders/*.csv")
)
```

The pattern is always the same: `spark.read`, then options, then the format with a path. A path can be a file, a folder or a pattern with `*`. All files that match become one DataFrame.

### Do not let Spark guess

With `inferSchema=True`, Spark reads the data an extra time and chooses types. This has two problems. It costs time on large files. And the result depends on the data. A postcode column with `0150` becomes the number 150. A file in which one row has a wrong value turns the whole column into text, and your sums fail next Tuesday.

For CSV and JSON, always give a schema in jobs that run regularly. Parquet and ORC files store the schema inside, so there you do not need one.

| Type in the text schema | Use |
|---|---|
| `INT`, `BIGINT` | whole numbers; ids should be `BIGINT` |
| `DOUBLE` | measurements |
| `DECIMAL(10,2)` | money, because it is exact |
| `STRING`, `BOOLEAN` | text, true and false |
| `DATE`, `TIMESTAMP` | a day, a moment |
| `ARRAY<STRING>`, `STRUCT<a: INT>` | nested data, a later lesson |

### Broken rows

What happens to the row `7,Oslo,abc,2026-05-01` when the total should be a number? This depends on the option `mode`:

| Mode | Behavior |
|---|---|
| `PERMISSIVE` (default) | the bad field becomes null, and the job goes on |
| `DROPMALFORMED` | the row is removed without a message |
| `FAILFAST` | the job stops |

The default hides problems. A safe pattern keeps the original line, so that you can count and store bad rows:

```python
schema = "id BIGINT, city STRING, total DECIMAL(10,2), day DATE, _bad STRING"
raw = (
    spark.read.schema(schema).option("header", True)
    .option("columnNameOfCorruptRecord", "_bad")
    .csv("landing/orders/")
    .cache()
)
good = raw.where("_bad IS NULL").drop("_bad")
bad = raw.where("_bad IS NOT NULL")
```

The column named in `columnNameOfCorruptRecord` gets the full text of each broken line. The `cache()` is needed here, because Spark does not allow a query that asks a raw file only for this column.

### Writing

```python
(
    good.write
    .mode("overwrite")
    .partitionBy("day")
    .parquet("clean/orders/")
)
```

Modes for a target that already exists:

- `error` (the default): stop.
- `append`: add new files. Running the job twice adds the rows twice.
- `overwrite`: replace **everything** at the path.
- `ignore`: do nothing.

`overwrite` with `partitionBy` has a famous trap. You process one day and write it to a table with 300 days. By default, all 300 are deleted first. Set this to replace only the days that are in your data:

```python
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")
```

### What a written folder looks like

```text
clean/orders/
  day=2026-05-01/
    part-00000-....snappy.parquet
    part-00001-....snappy.parquet
  day=2026-05-02/
    part-00000-....snappy.parquet
  _SUCCESS
```

You always get a **folder**, not a file, because each task writes its own part. The empty file `_SUCCESS` says that the job finished. For one small file, use `df.coalesce(1).write`, but then one task does all the writing.

> Never read from and write to the same path in one job with overwrite. The target is cleaned before the lazy read has finished. Write to a new path and switch after that.

### Reading from a database

```python
customers = (
    spark.read.format("jdbc")
    .option("url", "jdbc:postgresql://db.example.com/shop")
    .option("dbtable", "customers")
    .option("user", user).option("password", password)
    .option("partitionColumn", "id").option("numPartitions", 8)
    .option("lowerBound", 1).option("upperBound", 8_000_000)
    .load()
)
```

Without the last four options, Spark uses one connection and one partition, so one task loads the whole table. With them, it runs eight queries for ranges of the id. The bounds do not filter anything. They only decide where to cut. Do not take 200 partitions, or 200 connections hit the database at once.

### Exercise

You get JSON files with one object on each line, with `sensor` (text), `value` (number) and `at` (a time). Read them with a schema so that the job stops at the first broken line, and write them as Parquet, replacing old output.

### Solution

```python
readings = (
    spark.read
    .schema("sensor STRING, value DOUBLE, at TIMESTAMP")
    .option("mode", "FAILFAST")
    .json("landing/sensors/")
)
readings.write.mode("overwrite").parquet("clean/sensors/")
```

The error appears at the write, because the read is lazy. If a file is one large JSON list with line breaks, add `.option("multiLine", True)`. Such a file cannot be split, so one task must read all of it.

### Key points

- Give a schema for CSV and JSON. Guessing costs a pass over the data and can change from day to day.
- The default mode turns broken fields into null. Keep and count bad rows, or use `FAILFAST`.
- `overwrite` replaces the whole path, unless you turn on the dynamic mode for partitions.
- Spark writes a folder with one file for each task.

### Questions

Question: Why is inferSchema a bad idea in a daily job?
Answer: It reads the data an extra time, and the types depend on the content of that day. One strange value can change a column to text, and codes such as 0150 lose their zero. A fixed schema makes the result stable and shows problems early.

Question: You overwrite one day of a partitioned table, and all other days are gone. What happened?
Answer: By default, overwrite removes everything at the path before it writes. Set spark.sql.sources.partitionOverwriteMode to dynamic, so that only partitions in the new data are replaced, or use a table format that can replace a condition.

Question: A JDBC read of a large table runs with one task and takes hours. How do you make it parallel?
Answer: Set partitionColumn, lowerBound, upperBound and numPartitions. Spark then reads ranges of a numeric or date column in several tasks. Keep the number small enough for the database, and choose a column with evenly spread values.

## Select, filter and change columns
Almost every job selects columns, filters rows and adds new columns. In Spark you do this with **column expressions**. They describe a calculation. They do not hold values.

This lesson uses this DataFrame:

```text
+---+----+-----+------+
| id|city|total|status|
+---+----+-----+------+
|  1|Oslo|120.0|  paid|
|  2|Lima| 80.0|  open|
|  3|Oslo| 45.5|  paid|
|  4|Rome|300.0|  paid|
+---+----+-----+------+
```

### Ways to name a column

```python
from pyspark.sql import functions as F

orders.select("id", "city")
orders.select(F.col("id"), orders.city, orders["total"])
```

`F.col("total")` is the most flexible form. It is not tied to one DataFrame, so you can build an expression first and use it later. Import the functions as `F`. If you write `from pyspark.sql.functions import *`, the names `sum`, `max` and `round` of Python are replaced, with confusing errors.

### New columns

```python
result = (
    orders
    .where((F.col("status") == "paid") & (F.col("total") > 100))
    .withColumn("tax", F.round(F.col("total") * 0.25, 2))
    .withColumn("source", F.lit("web"))
    .select("id", "city", "tax", "source")
)
result.show()
```

```text
+---+----+----+------+
| id|city| tax|source|
+---+----+----+------+
|  1|Oslo|30.0|   web|
|  4|Rome|75.0|   web|
+---+----+----+------+
```

`withColumn` adds a column, or replaces one with the same name. `F.lit` makes a column from a fixed value. `where` and `filter` are the same thing.

> Conditions use `&`, `|` and `~`, not `and`, `or` and `not`. Put each comparison in brackets, because `&` binds more tightly than `==`. Without brackets you get an error about converting a column to a bool.

### Choose by condition

```python
sized = orders.withColumn(
    "size",
    F.when(F.col("total") >= 200, "large")
     .when(F.col("total") >= 100, "medium")
     .otherwise("small"),
).select("id", "total", "size")
```

```text
+---+-----+------+
| id|total|  size|
+---+-----+------+
|  1|120.0|medium|
|  2| 80.0| small|
|  3| 45.5| small|
|  4|300.0| large|
+---+-----+------+
```

The first true condition wins. Without `otherwise`, rows that match nothing get null.

### Many columns at once

Each `withColumn` call adds a step to the plan. A loop with 300 of them makes the plan huge, and the driver needs minutes only to plan. Use one `select` or `withColumns`:

```python
prices = ["price_a", "price_b", "price_c"]
clean = df.withColumns({name: F.round(name, 2) for name in prices})

renamed = df.withColumnsRenamed({"price_a": "price", "qty": "quantity"})
short = df.drop("price_c", "comment")
```

### Sort, limit and distinct

```python
orders.orderBy(F.col("total").desc(), "id").limit(2).show()
orders.select("city").distinct().show()
orders.dropDuplicates(["city"]).show()
```

`orderBy` sorts the whole DataFrame, so it needs a shuffle. `distinct` compares full rows. `dropDuplicates` with a list keeps one row for each value of these columns, but **which** row is not defined. If you need the newest one, use a window function, which comes later.

Sorting in the middle of a job is usually wasted, because the next shuffle destroys the order. Sort at the end, and only if the reader needs it.

### Text instead of Python

Many methods also accept SQL text, which is often shorter:

```python
orders.where("status = 'paid' AND total > 100")
orders.selectExpr("id", "upper(city) AS city", "total * 1.25 AS gross")
orders.withColumn("gross", F.expr("total * 1.25"))
```

Both forms produce the same plan and have the same speed. Choose the one that your team reads more easily.

### Put rows of two DataFrames together

`df1.union(df2)` adds the rows of the second DataFrame below the first. It works by **position**, not by name. If the columns are `id, city` in one and `city, id` in the other, Spark puts cities into the id column, or fails with a type error. Use `unionByName`, which matches the names:

```python
all_orders = web.unionByName(shop, allowMissingColumns=True)
only_web = web.select("id").exceptAll(shop.select("id"))
```

`union` keeps duplicates, unlike `UNION` in SQL. `exceptAll` returns the rows of the first that are not in the second, and `intersect` returns the rows that are in both. They compare full rows, so select the columns that you want to compare.

### A column is not a value

```python
if F.col("total") > 100:
    ...
```

This fails with "Cannot convert column into bool". The expression is a description for all rows, and there is no single answer. Use `F.when`, or `where`. For the same reason, `max(orders.total)` with Python's `max` makes no sense. You want `orders.agg(F.max("total"))`.

### Exercise

From `orders`, return `id` and a column `label` for all orders that are not open. The label joins the city in capital letters, a dash, and the total rounded to a whole number, such as `OSLO-120`. Sort by the total, largest first.

### Solution

```python
labels = (
    orders
    .where(F.col("status") != "open")
    .orderBy(F.col("total").desc())
    .select("id", F.concat_ws(
        "-", F.upper("city"), F.round("total").cast("int")).alias("label"))
)
labels.show()
```

```text
+---+--------+
| id|   label|
+---+--------+
|  4|ROME-300|
|  1|OSLO-120|
|  3| OSLO-46|
+---+--------+
```

`concat_ws` joins values with a separator and turns numbers into text. The sort comes before the `select` here, because `total` is not in the final columns. The value 45.5 is rounded up to 46.

### Key points

- Column expressions describe a calculation for all rows. They are not values.
- Combine conditions with `&`, `|` and `~`, with brackets around each comparison.
- `F.when(...).otherwise(...)` is the if of a column. Without `otherwise`, the rest is null.
- Avoid long loops of `withColumn`. Use one `select` or `withColumns`.

### Questions

Question: Why does `df.where(df.a == 1 and df.b == 2)` fail?
Answer: Python's `and` asks the first column whether it is true, but a column is an expression for many rows and has no single truth value. Use `&` and put each comparison in brackets.

Question: What is wrong with adding 300 columns in a loop with withColumn?
Answer: Each call creates a new DataFrame with one more projection in the plan. The driver must analyze a growing plan each time, which can take minutes or use a lot of memory. One select or withColumns with all expressions gives one step.

Question: Is the DataFrame API slower than Spark SQL?
Answer: No. Both are turned into the same kind of plan and go through the same optimizer, so equal queries run at the same speed. The choice is about style and reuse.

Question: What does dropDuplicates(["customer_id"]) keep?
Answer: One row for each customer, but not a defined one. It can differ between runs. To keep the newest row, number the rows of each customer by date with a window function and keep number one.

## Types, nulls, text and dates
A report shows 940 customers from Norway and 60 from other countries. The table has 1,100 customers. Where are the missing 100? They have no country, and a condition on a missing value is never true. Real data is full of such cases.

### How null behaves

**Null** means "unknown". A comparison with null gives null, not true or false, and `where` keeps only rows that are true.

```sql
CREATE TABLE customers (id INTEGER, country TEXT);
INSERT INTO customers VALUES (1, 'NO'), (2, NULL), (3, 'SE');
SELECT count(*) AS norway FROM customers WHERE country = 'NO';
SELECT count(*) AS others FROM customers WHERE country <> 'NO';
SELECT count(*) AS all_rows, count(country) AS known FROM customers;
```

Output:
```text
norway
1
others
1
all_rows | known
3 | 2
```

Spark follows the same rules as SQL. In a DataFrame, you write:

```python
customers.where(F.col("country") != "NO")                   # loses the nulls
customers.where(~F.col("country").eqNullSafe("NO"))         # keeps them
customers.where(F.col("country").isNull())
customers.fillna({"country": "unknown", "age": 0})
customers.dropna(subset=["id"])
customers.withColumn("name", F.coalesce("nickname", "full_name"))
```

`eqNullSafe` treats null as a normal value. `F.coalesce` returns the first value that is not null. It has nothing to do with the method `df.coalesce(n)`, which joins partitions. Aggregates such as `sum` and `avg` skip nulls, and `count("country")` counts only known values, while `count("*")` counts rows.

Numbers of the type `DOUBLE` have a second strange value, **NaN**, which means "not a number". It is not null: `isNull` does not find it, `F.isnan` does, and a single NaN turns a whole sum into NaN. It often arrives with data from pandas, where NaN stands for a missing value. Replace it early with `F.nanvl("value", F.lit(None))`.

### Changing the type

```python
df.withColumn("total", F.col("total").cast("decimal(10,2)"))
```

What if the text is `abc`? This changed. In version 4, Spark follows the SQL standard by default (**ANSI mode**), and the job stops with an error. In version 3, the result was null without any message. If you expect bad values, say so with `try_cast`, which gives null in every mode:

```python
checked = df.withColumn("total_number", F.expr("try_cast(total AS decimal(10,2))"))
bad = checked.where("total IS NOT NULL AND total_number IS NULL")
```

The second line finds the rows where a text existed but was not a number. Count them, and stop the job if there are too many.

The same rule holds for other operations. In ANSI mode, a division by zero and a number that is too large stop the job. `try_divide` and `try_add` return null.

### Text

| Function | Example | Result |
|---|---|---|
| `F.trim`, `F.lower`, `F.upper` | `trim("  Oslo ")` | `Oslo` |
| `F.split` | `split("a,b", ",")` | the list `[a, b]` |
| `F.regexp_replace` | digits only: `regexp_replace(x, "[^0-9]", "")` | `4712345` |
| `F.regexp_extract` | `regexp_extract(x, "(\\d+)", 1)` | first group of digits |
| `F.substring` | `substring("2026-05", 1, 4)` | `2026`; counting starts at 1 |
| `F.concat_ws` | `concat_ws(" ", a, b)` | joins and skips nulls |

`F.concat` returns null as soon as one part is null. `concat_ws` skips the null. This difference has emptied many address fields.

### Dates and times

```python
events = events.withColumns({
    "day": F.to_date("created", "dd.MM.yyyy"),
    "month": F.date_trunc("month", "created_at"),
    "age_days": F.date_diff(F.current_date(), "born"),
    "due": F.date_add("day", 14),
})
```

In a pattern, `MM` is the month and `mm` is the minute. A `TIMESTAMP` is a moment on the world's clock. Spark shows it in the time zone of the session. So the same data gives other days on a laptop in one country and on a server in another. Fix the zone at the start of each job:

```python
spark.conf.set("spark.sql.session.timeZone", "UTC")
```

If a report needs local days, convert on purpose with `F.from_utc_timestamp`, and then take the date.

### A cleaning step you can use

```python
def clean_customers(raw):
    return (
        raw
        .withColumn("email", F.lower(F.trim("email")))
        .withColumn("email", F.when(F.col("email") != "", F.col("email")))
        .withColumn("country", F.coalesce(F.upper("country"), F.lit("UNKNOWN")))
        .dropDuplicates(["email"])
    )
```

The second line turns an empty text into null, because `when` without `otherwise` gives null. An empty text and null look the same in many tools, but `count` and joins treat them differently. Choose one form early.

### Exercise

A column `phone` has values such as `+47 912 34 567`, an empty text and null. Create `phone_clean` with digits only, and null when no digit is left.

### Solution

```python
digits = F.regexp_replace("phone", "[^0-9]", "")
df = df.withColumn("phone_clean", F.when(digits != "", digits))
```

For the first value, the result is `4791234567`. The empty text gives an empty text, the condition is false, and the result is null. For null, `digits` is null, the condition is null, and the result is null too.

### Key points

- A comparison with null is never true, so both `=` and `<>` lose these rows.
- In version 4, a bad cast stops the job. Use `try_cast` when bad values are expected, and count them.
- `concat` returns null if any part is null. `concat_ws` skips nulls.
- Set the session time zone, or the day of an event depends on the machine.

### Questions

Question: A filter `country != "NO"` returns fewer rows than expected. What is missing?
Answer: The rows where country is null. The comparison gives null, and where keeps only true. Add a condition with isNull, or use eqNullSafe and negate it.

Question: What is ANSI mode, and why did a job that ran on Spark 3 fail on Spark 4?
Answer: In ANSI mode, invalid casts, overflows and divisions by zero raise an error. It is the default since version 4. Before that, they silently gave null or a wrong number. The job had bad data all the time. Handle it with try_cast or fix the source.

Question: What is the difference between F.coalesce and DataFrame.coalesce?
Answer: F.coalesce is a function on columns and returns the first value that is not null. DataFrame.coalesce reduces the number of partitions without a full shuffle. They only share a name.

Question: The same job gives different daily totals on two machines. What do you check first?
Answer: The session time zone. Timestamps are turned into dates in that zone, so events near midnight fall on different days. Set spark.sql.session.timeZone explicitly.

## Group rows and query with SQL
Raw rows rarely answer a question. "Which city sells most?" needs rows brought together. This lesson groups rows with the DataFrame functions, and then does the same with SQL.

The data:

```text
+----+----+-----+
|city|kind|total|
+----+----+-----+
|Oslo| web|  100|
|Oslo|shop|   50|
|Lima| web|   70|
|Oslo| web|   30|
|Lima|shop| null|
+----+----+-----+
```

### Group and aggregate

```python
by_city = (
    sales.groupBy("city")
    .agg(
        F.count("*").alias("orders"),
        F.sum("total").alias("revenue"),
        F.avg("total").alias("average"),
        F.max("total").alias("largest"),
    )
    .orderBy("city")
)
by_city.show()
```

```text
+----+------+-------+-------+-------+
|city|orders|revenue|average|largest|
+----+------+-------+-------+-------+
|Lima|     2|     70|   70.0|     70|
|Oslo|     3|    180|   60.0|    100|
+----+------+-------+-------+-------+
```

Look at Lima. There are two orders, but the average is 70.0, because the null is skipped. If the missing value means zero, use `fillna` first. Give each result a name with `alias`. Without it, the column is called `sum(total)`.

A filter on a result comes after the grouping:

```python
by_city.where(F.col("revenue") > 100)
```

In SQL this is `HAVING`. A filter on raw rows belongs before the grouping, because then fewer rows travel.

### Useful aggregates

| Function | Result |
|---|---|
| `F.countDistinct("user")` | exact number of different users, expensive |
| `F.approx_count_distinct("user")` | estimate with a small error, much cheaper |
| `F.collect_list`, `F.collect_set` | all values, or the different ones, as a list |
| `F.sum(F.when(cond, 1).otherwise(0))` | count of rows that match |
| `F.percentile_approx("ms", 0.95)` | the value below which 95 percent lie |
| `F.max_by("status", "at")` | the status of the row with the latest time |

`collect_list` can be dangerous. For a key with ten million rows, it builds a list with ten million items in one task.

### From rows to columns

A **pivot** turns the values of a column into new columns:

```python
by_kind = sales.groupBy("city").pivot("kind", ["shop", "web"]).sum("total")
by_kind.orderBy("city").show()
```

```text
+----+----+---+
|city|shop|web|
+----+----+---+
|Lima|NULL| 70|
|Oslo|  50|130|
+----+----+---+
```

Give the list of values. Without it, Spark first runs a query to find them, and a new value one day adds a column that the next system does not know.

### Totals and subtotals

A report often needs the sum for each city and kind, the sum for each city, and the total of everything. Three queries would read the data three times. `rollup` does it in one:

```python
sales.rollup("city", "kind").agg(
    F.sum("total").alias("revenue"), F.grouping_id().alias("level"))
```

It adds rows in which `kind` is null (the sum of a city) and one row in which both are null (the total). `level` is 0, 1 or 3 for these cases, so you can tell a subtotal from a real missing value. `cube` gives all combinations, here also the sum for each kind over all cities.

### The same in SQL

Register a DataFrame under a name, and query it:

```python
sales.createOrReplaceTempView("sales")
result = spark.sql("""
    SELECT city, count(*) AS orders, sum(total) AS revenue
    FROM sales
    WHERE total IS NOT NULL
    GROUP BY city
    HAVING sum(total) > 100
    ORDER BY revenue DESC
""")
result.show()
```

```text
+----+------+-------+
|city|orders|revenue|
+----+------+-------+
|Oslo|     3|    180|
+----+------+-------+
```

The result is a normal DataFrame, so you can go on with functions. A **temporary view** is only a name for a plan. It copies no data and disappears with the session.

To pass a value into SQL, do not build the text yourself. Use parameters, which avoid errors with quotes and SQL injection:

```python
spark.sql("SELECT * FROM sales WHERE city = :city", args={"city": "Oslo"})
```

### Tables that stay

`df.write.saveAsTable("shop.sales")` stores data **and** an entry in the **catalog**. The catalog, often a Hive metastore or a service of your platform, remembers names, schemas and places. Then others can write `spark.table("shop.sales")` without knowing the path.

For a **managed** table, Spark also controls the files, so `DROP TABLE` deletes the data. For an **external** table, created with a path, a drop removes only the entry. Know which kind you have before you drop it.

### When to use which

SQL is short for long queries with joins and groups, and analysts can read it. Functions in Python are easier to test, to reuse and to build in steps. Many teams mix both. The speed is equal, because the plan is equal.

### Exercise

With the data above, compute for each `kind` the number of orders with a known total and the share of orders whose total is at least 70. Use functions.

### Solution

```python
(
    sales.groupBy("kind")
    .agg(
        F.count("total").alias("known"),
        F.avg(F.when(F.col("total") >= 70, 1.0).otherwise(0.0)).alias("share"),
    )
    .orderBy("kind")
    .show()
)
```

```text
+----+-----+------------------+
|kind|known|             share|
+----+-----+------------------+
|shop|    1|               0.0|
| web|    3|0.6666666666666666|
+----+-----+------------------+
```

The average of ones and zeros is a share. The order with the null total counts as 0 here, because a comparison with null is not true and `otherwise` takes it. If it should not count, filter it out first.

### Key points

- `groupBy(...).agg(...)` gives one row for each group. Name the results with `alias`.
- Aggregates skip nulls, and `count("*")` counts all rows.
- Filter raw rows before the grouping and results after it.
- A temporary view is only a name for a plan. SQL and functions have the same speed.

### Questions

Question: What is the difference between count("*") and count("total")?
Answer: count("*") counts all rows of the group. count("total") counts only rows where total is not null. The difference between both is the number of missing values.

Question: When would you use approx_count_distinct?
Answer: When a small error is fine and the data is large, for example for daily users on a dashboard. The exact count must bring all different values together, which needs a large shuffle. The estimate keeps only a small summary for each group.

Question: What happens to the data when you drop a managed table, and when you drop an external one?
Answer: For a managed table, the data files are deleted as well. For an external table, only the entry in the catalog goes away, and the files stay at their path.

Question: Does createOrReplaceTempView store the data in memory?
Answer: No. It only gives the plan a name for this session. Each query on it runs the plan again, unless you cache the DataFrame or the table.
