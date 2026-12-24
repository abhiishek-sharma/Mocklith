---
title: Combine and reshape data
level: intermediate
---

## Join tables without surprises
Orders are in one table and customers in another. A **join** puts rows together that share a key. The syntax takes one line. The errors that follow from it, lost rows and rows that multiply, are among the most common in data work.

### The kinds of join

The data for this lesson:

```text
+---+-----------+-----+
| id|customer_id|total|
+---+-----------+-----+
|  1|         10|   50|
|  2|         11|   80|
|  3|         99|   20|
+---+-----------+-----+
```

```text
+-----------+----+
|customer_id|name|
+-----------+----+
|         10| Amy|
|         11| Ben|
|         12|  Cy|
+-----------+----+
```

```python
orders.join(customers, on="customer_id", how="left").orderBy("id").show()
```

```text
+-----------+---+-----+----+
|customer_id| id|total|name|
+-----------+---+-----+----+
|         10|  1|   50| Amy|
|         11|  2|   80| Ben|
|         99|  3|   20|NULL|
+-----------+---+-----+----+
```

| `how` | Keeps |
|---|---|
| `inner` (default) | only rows with a partner: orders 1 and 2 |
| `left` | all rows of the left side; missing values are null |
| `right` | all rows of the right side |
| `full` | all rows of both sides |
| `left_semi` | left rows **with** a partner, only the left columns |
| `left_anti` | left rows **without** a partner: order 3 |
| `cross` | each row with each row |

The last three deserve a place in your toolbox. `left_anti` answers "which orders have no customer?" and is the best check for broken data. `left_semi` filters by another table and can never multiply rows.

### Rows that multiply

A join gives one result row for each **pair** that matches. If the key is not unique on the right side, orders appear several times, and sums are too high. No error appears.

```sql
CREATE TABLE orders (id INTEGER, customer_id INTEGER, total INTEGER);
CREATE TABLE addresses (customer_id INTEGER, city TEXT);
INSERT INTO orders VALUES (1, 10, 50), (2, 11, 80);
INSERT INTO addresses VALUES (10, 'Oslo'), (10, 'Bergen'), (11, 'Lima');
SELECT sum(total) AS before_join FROM orders;
SELECT sum(o.total) AS after_join
FROM orders o JOIN addresses a ON a.customer_id = o.customer_id;
```

Output:
```text
before_join
130
after_join
180
```

Customer 10 has two addresses, so order 1 is counted twice. Check the key before you join:

```python
duplicates = addresses.groupBy("customer_id").count().where("count > 1")
if duplicates.limit(1).count() > 0:
    raise ValueError("addresses has more than one row for a customer")
```

If both sides have a repeated key, it is much worse. A key with 1,000 rows on the left and 1,000 on the right gives a million rows.

### Same names on both sides

If you join with `on="customer_id"`, the key appears once in the result. If you join with a condition, both columns stay, and a later `select("customer_id")` fails because the name is ambiguous.

```python
o, c = orders.alias("o"), customers.alias("c")
joined = (
    o.join(c, F.col("o.customer_id") == F.col("c.customer_id"), "left")
     .select("o.*", F.col("c.name").alias("customer_name"))
)
```

With aliases and a clear `select` at the end, nobody has to guess where a column came from. Do this whenever both tables have columns such as `name`, `status` or `updated_at`.

### Null keys

A null key never matches anything, not even another null. In a left join, the row stays with empty partner columns. In an inner join, it disappears. If null should match null, use `eqNullSafe` in the condition.

### A filter in the wrong place

This left join secretly becomes an inner join:

```python
orders.join(customers, "customer_id", "left").where(F.col("country") == "NO")
```

Orders without a customer have a null country, and the filter removes them. If you want all orders, but only customers from Norway attached, filter the customers **before** the join.

### Several joins in a row

With five tables, begin with the one that defines what a row means, usually the largest, and join the lookup tables to it with `left`. After each join, the number of rows should be the same as before. If it changes, the last join has a problem with its key. An `inner` join in the middle of such a chain quietly removes rows, so use it only when you want to filter.

### Joins by a range

A condition does not have to be an equality. "Find the price that was valid on the day of the order" is a range:

```python
priced = orders.join(
    prices,
    (orders.item == prices.item)
    & (orders.day >= prices.valid_from)
    & (orders.day < prices.valid_to),
    "left",
).drop(prices.item)
```

Always include at least one equality. With only a range, Spark must compare each row with each row, which is hopeless for large tables. Use `<` for the end of a period, so that a day on the border has exactly one price.

### Exercise

Return all customers who have never ordered, and then the total for each customer, with 0 for those who have never ordered.

### Solution

```python
never = customers.join(orders, "customer_id", "left_anti")

totals = (
    customers.join(orders, "customer_id", "left")
    .groupBy("customer_id", "name")
    .agg(F.coalesce(F.sum("total"), F.lit(0)).alias("total"))
    .orderBy("customer_id")
)
totals.show()
```

```text
+-----------+----+-----+
|customer_id|name|total|
+-----------+----+-----+
|         10| Amy|   50|
|         11| Ben|   80|
|         12|  Cy|    0|
+-----------+----+-----+
```

`never` holds only Cy. In the second query, the sum for Cy is null, because there is no order, and `coalesce` makes it 0. Order 3 does not appear, because its customer does not exist.

### Key points

- A join returns one row for each matching pair, so a repeated key multiplies rows.
- Use `left_anti` to find rows without a partner and `left_semi` to filter by another table.
- Null keys never match.
- A filter on the right table after a left join turns it into an inner join.

### Questions

Question: After a join, the total revenue is too high. What do you check?
Answer: Whether the key is unique on the side that should have one row for each key. Group by the key and look for counts above one. Remove the duplicates on purpose, or aggregate that side first, before you join.

Question: What is the difference between a left semi join and an inner join?
Answer: A left semi join returns each left row at most once, and only with left columns, if at least one partner exists. An inner join returns a row for each partner and the columns of both sides, so it can multiply rows.

Question: Why did a left join lose rows after you added a where on a column of the right table?
Answer: Rows without a partner have null in the right columns. The condition is not true for null, so they are removed. Filter the right table before the join, or allow null in the condition.

Question: How do you find rows of A that are missing in B?
Answer: With a left anti join from A to B on the key. It returns only the rows of A without a match, does not multiply rows, and is clearer than a left join followed by a null check.

## Window functions
"Show each order with the running total of its customer." A `groupBy` cannot do this, because it returns one row for each group and loses the single orders. A **window function** computes a value over a group of rows and keeps every row.

The data:

```text
+--------+---+-----+
|customer|day|total|
+--------+---+-----+
|     amy|  1|   50|
|     amy|  3|   20|
|     amy|  7|   30|
|     ben|  2|   80|
|     ben|  5|   80|
+--------+---+-----+
```

### Define the window

A window has three parts: which rows belong together, in which order, and how far to look.

```python
from pyspark.sql import Window

per_customer = Window.partitionBy("customer").orderBy("day")

result = orders.select(
    "*",
    F.row_number().over(per_customer).alias("nr"),
    F.sum("total").over(per_customer).alias("running"),
    F.lag("day").over(per_customer).alias("previous"),
).orderBy("customer", "day")
result.show()
```

```text
+--------+---+-----+---+-------+--------+
|customer|day|total| nr|running|previous|
+--------+---+-----+---+-------+--------+
|     amy|  1|   50|  1|     50|    NULL|
|     amy|  3|   20|  2|     70|       1|
|     amy|  7|   30|  3|    100|       3|
|     ben|  2|   80|  1|     80|    NULL|
|     ben|  5|   80|  2|    160|       2|
+--------+---+-----+---+-------+--------+
```

`partitionBy` is not the same as the partitions of a DataFrame. Here it only means "start again for each customer". `lag` looks at the row before, and `lead` at the row after.

### Number, rank and dense rank

These three differ only when values are equal. SQLite has the same functions, so you can try them:

```sql
CREATE TABLE scores (name TEXT, points INTEGER);
INSERT INTO scores VALUES ('amy', 90), ('ben', 80), ('cy', 80), ('dee', 70);
SELECT name, points,
       row_number() OVER (ORDER BY points DESC, name) AS nr,
       rank()       OVER (ORDER BY points DESC) AS rank,
       dense_rank() OVER (ORDER BY points DESC) AS dense
FROM scores ORDER BY nr;
```

Output:
```text
name | points | nr | rank | dense
amy | 90 | 1 | 1 | 1
ben | 80 | 2 | 2 | 2
cy | 80 | 3 | 2 | 2
dee | 70 | 4 | 4 | 3
```

`row_number` always gives different numbers. `rank` gives equal numbers for equal values and then leaves a gap. `dense_rank` leaves no gap.

### Keep the newest row for each key

This is the most used pattern of all. A table has several versions of each customer, and you want the latest:

```python
newest_first = Window.partitionBy("customer_id").orderBy(
    F.col("updated_at").desc(), F.col("version").desc())

latest = (
    versions
    .withColumn("nr", F.row_number().over(newest_first))
    .where("nr = 1")
    .drop("nr")
)
```

The second column in the order is important. If two rows have the same time and nothing else decides, Spark may pick a different one in each run. Always add something that makes the order unique.

### How far the window looks

The set of rows that is used for one value is the **frame**.

- With `orderBy` and no frame, the default goes from the start of the group to the current row, **including all rows with an equal order value**. So two orders on the same day get the same running total.
- Without `orderBy`, the frame is the whole group.

To be exact, write the frame:

```python
running = (Window.partitionBy("customer").orderBy("day")
           .rowsBetween(Window.unboundedPreceding, Window.currentRow))
last_three = Window.partitionBy("customer").orderBy("day").rowsBetween(-2, 0)
seven_days = Window.partitionBy("customer").orderBy("day").rangeBetween(-6, 0)
everything = Window.partitionBy("customer")
```

`rowsBetween` counts rows. `rangeBetween` uses the value of the order column, so `(-6, 0)` means "the value of today minus 6 up to today". If days are missing in the data, only the second one gives a true seven day sum.

A typical trap is `F.last("total").over(per_customer)`. With the default frame, it gives the current value and not the last of the group. Use `rowsBetween(Window.unboundedPreceding, Window.unboundedFollowing)`.

### Share of a group

```python
orders.withColumn("share", F.col("total") / F.sum("total").over(everything))
```

For Amy's first order, this is 50 / 100, which is 0.5.

### Filter on a window

You cannot use a window function in `where`, because the filter runs before the window is computed. Add the value as a column first and filter in the next step, as with `nr = 1` above. In SQL, this means a subquery, or `QUALIFY` where the engine knows it.

`F.ntile(4)` splits each group into four parts of nearly equal size, for example to find the best quarter of all customers. `F.percent_rank()` gives the position as a number from 0 to 1.

### What it costs

A window needs all rows of one group in one place, sorted. That is a shuffle and a sort. Two windows with the same `partitionBy` and order are computed in one pass, so use the same definition where you can.

> A window without `partitionBy` moves **all** rows into one single partition. Spark prints a warning. With large data, this never finishes. Find another way, such as numbering within groups.

### Exercise

For each customer, find the largest number of days between two orders that follow each other. Customers with one order should show null.

### Solution

```python
gaps = orders.withColumn(
    "gap", F.col("day") - F.lag("day").over(per_customer))
longest = gaps.groupBy("customer").agg(F.max("gap").alias("longest"))
longest.orderBy("customer").show()
```

```text
+--------+-------+
|customer|longest|
+--------+-------+
|     amy|      4|
|     ben|      3|
+--------+-------+
```

A window function cannot stand inside an aggregate, so the gap is computed first, in its own step. For a single order, `lag` gives null and the maximum of nulls is null.

### Key points

- A window function keeps every row and adds a value from related rows.
- `row_number` with an order that is unique picks the newest row for each key.
- With an order and no frame, rows with equal order values share the result. Write `rowsBetween` to be exact.
- A window without `partitionBy` puts all data into one partition.

### Questions

Question: What is the difference between a window function and groupBy?
Answer: groupBy returns one row for each group. A window function computes a value over the group but keeps each original row, so you can show the row together with a total, a rank or the previous value.

Question: How do you get the latest record for each customer?
Answer: Number the rows of each customer with row_number over a window that is ordered by the update time, newest first, with a second column to decide ties, and keep number one. dropDuplicates does not work here, because it keeps any row.

Question: Your running total shows the same value for two orders on the same day. Why?
Answer: The default frame is a range that includes all rows with the same order value. Use rowsBetween from unbounded preceding to the current row, and add a column to the order that makes it unique.

Question: What is the difference between rank and dense_rank?
Answer: Both give equal values the same number. After a tie, rank leaves a gap, as in 1, 2, 2, 4, and dense_rank does not, as in 1, 2, 2, 3.

## Nested data, arrays and JSON
An event from a web shop is not a flat row. An order has a customer with an address, and a list of items. Files in JSON, Avro and Parquet can hold this form directly. Spark has types for it, and functions to open them.

### The three nested types

| Type | Meaning | Access |
|---|---|---|
| `STRUCT<city: STRING, zip: STRING>` | a group of named fields | `address.city` |
| `ARRAY<STRING>` | a list of values of one type | `items[0]`, `F.size` |
| `MAP<STRING, STRING>` | pairs of key and value | `tags['color']` |

```python
schema = """
    id INT,
    customer STRUCT<name: STRING, city: STRING>,
    items ARRAY<STRUCT<sku: STRING, qty: INT>>
"""
orders = spark.createDataFrame(
    [
        (1, ("Amy", "Oslo"), [("lamp", 2), ("desk", 1)]),
        (2, ("Ben", "Lima"), []),
    ],
    schema,
)
orders.select("id", "customer.city", F.size("items").alias("lines")).show()
```

```text
+---+----+-----+
| id|city|lines|
+---+----+-----+
|  1|Oslo|    2|
|  2|Lima|    0|
+---+----+-----+
```

A field of a struct behaves like a column. `select("customer.*")` turns all fields into columns.

### One row for each item

`explode` makes one row for each element of an array:

```python
lines = orders.select("id", F.explode("items").alias("item"))
lines.select("id", "item.sku", "item.qty").show()
```

```text
+---+----+---+
| id| sku|qty|
+---+----+---+
|  1|lamp|  2|
|  1|desk|  1|
+---+----+---+
```

Order 2 is gone, because its list is empty. `explode_outer` keeps it with nulls. This difference silently removes customers, orders and users from many reports. Choose on purpose. `posexplode` also gives the position in the list.

The way back is a group with `collect_list`:

```python
lines.groupBy("id").agg(F.collect_list("item").alias("items"))
```

The order of the elements after a shuffle is not defined. If it matters, put the position into the struct and call `F.sort_array` on the result.

### Work inside the array

Often you do not need to explode at all. If you explode, change values and collect again, you pay for a shuffle. **Higher order functions** work on the list in place:

```python
orders.select(
    "id",
    F.transform("items", lambda i: F.upper(i.sku)).alias("names"),
    F.filter("items", lambda i: i.qty > 1).alias("many"),
    F.aggregate("items", F.lit(0), lambda total, i: total + i.qty).alias("pieces"),
).show(truncate=False)
```

```text
+---+------------+-----------+------+
|id |names       |many       |pieces|
+---+------------+-----------+------+
|1  |[LAMP, DESK]|[{lamp, 2}]|3     |
|2  |[]          |[]         |0     |
+---+------------+-----------+------+
```

The lambda is not run in Python. Spark calls it once with column objects and builds an expression from it. So only Spark functions work inside, and `print` or `if` do not do what you expect.

`F.array_contains`, `F.array_distinct`, `F.exists` and `F.arrays_zip` cover most other needs.

### JSON inside a text column

Events from Kafka or a log often arrive as one text column with JSON in it. Turn it into a struct with a schema:

```python
payload = "event STRING, user STRUCT<id: BIGINT>, tags MAP<STRING, STRING>"
parsed = (
    raw.withColumn("data", F.from_json("value", payload))
       .select("received_at", "data.event", "data.user.id", "data.tags")
)
```

If the text is not valid JSON, the fields are null and no error appears. So count them, as with broken CSV rows:

```python
broken = raw.where(
    F.col("value").isNotNull()
    & F.from_json("value", payload)["event"].isNull())
```

For one single field, `F.get_json_object("value", "$.user.id")` is enough. But each call parses the full text again. For three or more fields, `from_json` is faster and clearer. The other direction is `F.to_json(F.struct("id", "city"))`.

Version 4 also has the type `VARIANT` for data whose fields change all the time. `parse_json` stores the document in a fast binary form, and you read fields later without a fixed schema.

### Fields that come and go

Nested data changes often. If the files of May have a field that April does not have, Parquet reads only the schema of some files by default, and the field may be missing. Give a full schema when you read, or use `.option("mergeSchema", True)`, which looks at all files and is slower.

A field that is missing in the data is null. A field that is missing in the **schema** is an error in `select`. Therefore keep the schema in one place in your code, and test it.

### When to flatten

Keep raw data in its nested form, as it came. For tables that people query with SQL, flatten it: one table for orders and one for the lines. Joins and filters are easier, and tools for reports often cannot read arrays.

### Exercise

From `orders`, produce a table with one row for each order: `id`, the customer's name, and the number of pieces in total. Orders without items must appear with 0. Do it with `explode_outer` and a group.

### Solution

```python
(
    orders
    .select("id", "customer.name", F.explode_outer("items").alias("item"))
    .groupBy("id", "name")
    .agg(F.coalesce(F.sum("item.qty"), F.lit(0)).alias("pieces"))
    .orderBy("id")
    .show()
)
```

```text
+---+----+------+
| id|name|pieces|
+---+----+------+
|  1| Amy|     3|
|  2| Ben|     0|
+---+----+------+
```

It works, but it needs a shuffle. `F.aggregate` from this lesson gives the same number without one, because all the data for an order is already in its row.

### Key points

- Structs are read with a dot, arrays and maps with brackets.
- `explode` drops rows with an empty or null list. `explode_outer` keeps them.
- `transform`, `filter` and `aggregate` change lists in place and avoid a shuffle.
- `from_json` gives nulls for broken text, so count them.

### Questions

Question: After an explode, some customers are missing from the report. Why?
Answer: explode gives no row for an empty or null array. Use explode_outer, which returns one row with a null element for them.

Question: Why is explode followed by collect_list often a bad idea?
Answer: It creates many rows and then needs a shuffle to bring them back together, and the order of elements can change. Higher order functions such as transform and filter work inside the row, with no shuffle.

Question: How do you parse a column that contains JSON text?
Answer: With from_json and an explicit schema, which gives a struct. Broken text gives null fields, so compare the number of rows with text to the number with parsed data. For a single field, get_json_object is enough.

## Python functions and what they cost
Sometimes no built-in function does what you need, for example a check digit or a rule that exists as a Python library. You can run your own Python code on each row. It is easy to write, and it can make a job ten times slower. This lesson shows why, and what to do about it.

### A simple UDF

A **UDF** is a user defined function:

```python
from pyspark.sql.types import StringType


@F.udf(returnType=StringType())
def mask_card(number):
    if number is None:
        return None
    return "*" * (len(number) - 4) + number[-4:]


payments.withColumn("masked", mask_card("card")).show()
```

Two rules. Handle `None`, because Spark passes nulls to you. And the return type must be right. If you promise an integer and return a text, you get null and no error.

### Why it is slow

Spark works inside Java processes. Your function is Python. So for each executor, Spark starts Python worker processes, sends the values over, waits, and reads the results back. A normal UDF is called once for each row.

There is a second cost that people forget. Spark cannot look inside your function. A filter with a UDF cannot be passed to the Parquet reader, so all rows must be read.

```text
built-in function:  data --> compiled code in the executor --> result
python UDF:         data --> convert --> python process --> convert --> result
```

So the first question is always: is there a built-in function? The card example needs none:

```python
F.concat(F.repeat(F.lit("*"), F.length("card") - 4), F.substring("card", -4, 4))
```

Look through the list of functions before you write your own. There are several hundred.

### Work on batches with pandas

A **pandas UDF** gets a whole batch of values as a pandas Series. The data travels in the **Arrow** format, which both sides can read without converting each value.

```python
import pandas as pd


@F.pandas_udf("double")
def zscore(values: pd.Series, mean: pd.Series, std: pd.Series) -> pd.Series:
    return (values - mean) / std
```

The inside of such a function is normal pandas code. You can test it without Spark:

```python
import pandas as pd


def zscore(values, mean, std):
    return (values - mean) / std


sample = pd.DataFrame({"v": [4.0, 6.0, 8.0], "m": [6.0] * 3, "s": [2.0] * 3})
print(zscore(sample.v, sample.m, sample.s).tolist())
```

Output:
```text
[-1.0, 0.0, 1.0]
```

It is usually several times faster than a plain UDF, if you use vector operations. A loop over the Series throws the advantage away.

### Load a model once

A model or a dictionary is expensive to load. If you load it inside the function, you load it for each batch. The form with an iterator runs the start once for each task:

```python
from typing import Iterator


@F.pandas_udf("double")
def predict(batches: Iterator[pd.Series]) -> Iterator[pd.Series]:
    model = load_model("/models/price-v3")
    for batch in batches:
        yield pd.Series(model.predict(batch.to_frame()))
```

### A whole group in pandas

`applyInPandas` gives you all rows of one group as a pandas DataFrame:

```python
def fill_gaps(group: pd.DataFrame) -> pd.DataFrame:
    group = group.sort_values("day")
    group["value"] = group["value"].interpolate()
    return group


sensors.groupBy("sensor").applyInPandas(fill_gaps, schema=sensors.schema)
```

This is powerful for time series or for training one small model for each shop. The danger: the whole group must fit into the memory of one Python worker. One sensor with 50 million rows breaks the job.

`mapInPandas` works on batches without a group and may return more or fewer rows than it received.

| Need | Tool | Speed |
|---|---|---|
| built-in function exists | that function | best |
| Python logic on columns | pandas UDF | medium |
| simple logic for few rows | plain UDF | slow |
| logic for a whole group | `applyInPandas` | medium, watch the memory |

### Side effects

A task can run twice, after a failure or when Spark starts a second copy of a slow one. So a UDF that calls a payment service or writes to a database can do it twice. Also, Spark may call a UDF more often than you think, for example in a filter and again in a select. Keep functions pure: same input, same output, no effect outside. If a function is random by nature, mark it with `.asNondeterministic()`.

Code that runs on executors needs its libraries there. A package on your laptop is not automatically on the cluster. Pass it with the job, or build it into the container image.

### Exercise

A colleague uses this function on 2 billion rows. Rewrite it without a UDF.

```python
@F.udf("string")
def band(age):
    return "unknown" if age is None else "young" if age < 30 else "senior"
```

### Solution

```python
band = (
    F.when(F.col("age").isNull(), "unknown")
     .when(F.col("age") < 30, "young")
     .otherwise("senior")
)
people = people.withColumn("band", band)
```

The null check comes first, because `null < 30` is not true and such rows would become "senior". Now nothing travels to Python, and Spark can use the expression in its plan.

### Key points

- Look for a built-in function first. It runs in the executor, and Spark can optimize around it.
- A plain UDF moves each row to Python and back. A pandas UDF moves batches.
- Load expensive objects once for each task, with the iterator form.
- Functions can run more than once, so they must have no side effects.

### Questions

Question: Why are Python UDFs slower than built-in functions?
Answer: The values must be converted and sent to a Python process and back, and the function is called for each row. In addition, the optimizer cannot see inside, so it cannot push filters down or skip data.

Question: When do you use a pandas UDF?
Answer: When the logic exists only in Python and can work on whole columns, for example with numpy or a model. Data is sent in batches in the Arrow format, so the cost for each row is much smaller than with a plain UDF.

Question: What is the risk of applyInPandas?
Answer: Each group is loaded completely into the memory of one Python worker. A very large group ends the worker for lack of memory, and one large group also means one slow task.

Question: Why should a UDF not write to a database?
Answer: Tasks can be repeated after failures or run twice with speculation, and the plan may evaluate the function more than once. The writes would be repeated without control. Return the data and write it with a proper writer.
