---
title: Code you can trust
level: intermediate
---

## Structure and test a Spark job
A job has 600 lines in one notebook. It reads, joins, filters and writes. To check one rule, you must run everything on real data. Nobody dares to change it. The cure is simple: put each step into a function that takes DataFrames and returns a DataFrame, and test these functions with a few rows.

### Separate reading, logic and writing

```python
import sys
from pyspark.sql import DataFrame, SparkSession, functions as F


def paid_orders(orders: DataFrame) -> DataFrame:
    return orders.where(F.col("status") == "paid").dropDuplicates(["order_id"])


def daily_revenue(orders: DataFrame, shops: DataFrame) -> DataFrame:
    return (
        orders.join(F.broadcast(shops), "shop_id", "left")
        .withColumn("city", F.coalesce("city", F.lit("unknown")))
        .groupBy("day", "city")
        .agg(F.sum("total").alias("revenue"))
    )


def main(spark: SparkSession, day: str) -> None:
    orders = spark.read.parquet("clean/orders/").where(F.col("day") == day)
    shops = spark.read.parquet("clean/shops/")
    result = orders.transform(paid_orders).transform(daily_revenue, shops)
    result.write.mode("overwrite").parquet(f"reports/revenue/day={day}/")


if __name__ == "__main__":
    main(SparkSession.builder.getOrCreate(), sys.argv[1])
```

Only `main` knows paths. The two functions in the middle know only columns. `df.transform(f, x)` calls `f(df, x)`, so the steps read from top to bottom. The day comes from outside, so the same job can compute any day again.

### A test

Tests use a local session that is created once, because starting it takes some seconds:

```python
import pytest
from pyspark.sql import SparkSession
from pyspark.testing import assertDataFrameEqual

from revenue import daily_revenue, paid_orders


@pytest.fixture(scope="session")
def spark():
    session = (
        SparkSession.builder.master("local[2]")
        .config("spark.sql.shuffle.partitions", 2)
        .config("spark.ui.enabled", False)
        .getOrCreate()
    )
    yield session
    session.stop()


def test_unknown_shop_is_kept(spark):
    orders = spark.createDataFrame(
        [("d1", 1, 50), ("d1", 9, 20)], "day STRING, shop_id INT, total INT")
    shops = spark.createDataFrame([(1, "Oslo")], "shop_id INT, city STRING")

    result = daily_revenue(orders, shops)

    expected = spark.createDataFrame(
        [("d1", "Oslo", 50), ("d1", "unknown", 20)],
        "day STRING, city STRING, revenue BIGINT")
    assertDataFrameEqual(result, expected)
```

`assertDataFrameEqual` exists since version 3.5. It compares schema and rows, ignores the row order unless you ask for it, and shows a readable difference. Two shuffle partitions instead of 200 make small tests much faster.

Notice the type `BIGINT` in the expected result. The sum of integers is a `BIGINT` in Spark. Tests with an exact schema find such details before the next system does.

### What to test

You do not need to test that Spark can filter. Test your decisions:

- null keys and null values
- a key without a partner in a join
- the same row twice
- values on the border, such as the last second of a day
- an empty input, because some days have no data

A handful of rows, written so that a reader sees the case, is better than a copied file with 10,000 rows.

### Check the data as well as the code

The code can be right and the data wrong. Add checks between the steps of the real job, and stop before bad data reaches the target:

```python
def check(df, name):
    row = df.agg(
        F.count("*").alias("rows"),
        F.count_if(F.col("order_id").isNull()).alias("no_id"),
        F.count_if(F.col("total") < 0).alias("negative"),
    ).first()
    if row.rows == 0 or row.no_id > 0 or row.negative > row.rows * 0.01:
        raise ValueError(f"{name}: {row.asDict()}")
```

All numbers come from one pass over the data. A limit such as one percent keeps the job from stopping for a single strange row. Write to a temporary place, check, and then publish. The next system then never sees a half finished or empty table.

### Test a stream

A streaming query uses the same functions, so most of its logic is tested with normal DataFrames. For the rest, write small files into a temporary folder, start the query with `trigger(availableNow=True)`, call `awaitTermination()`, and read the output. Then add a second file and start it again with the same checkpoint. This shows that nothing is read twice and that a restart works.

### Errors you will meet

| Message contains | Usual meaning |
|---|---|
| `UNRESOLVED_COLUMN` | wrong column name; the message suggests similar ones |
| `AMBIGUOUS_REFERENCE` | both sides of a join have this name |
| `CAST_INVALID_INPUT` | a text is not a valid number or date |
| `Task not serializable`, or a pickling error | a function uses an object that cannot be sent, such as the session or a connection |
| `Py4JJavaError` | a wrapper; read the line after `Caused by` near the end |

Python prints a very long trace for a failed task. Scroll to the last `Caused by`. The real reason is there.

### Exercise

The function `paid_orders` must keep the newest version of each order, not any of them, by the column `updated_at`. Write the test first: which rows do you use, and what do you expect?

### Solution

```python
def test_newest_version_wins(spark):
    orders = spark.createDataFrame(
        [(1, "open", 1), (1, "paid", 2), (2, "paid", 1), (2, "cancelled", 5)],
        "order_id INT, status STRING, updated_at INT")
    result = paid_orders(orders)
    assert [r.order_id for r in result.collect()] == [1]
```

Order 1 was open and is now paid, so it stays. Order 2 was paid and later cancelled, so it must go. The test shows a mistake in the design: the function filters first and would still find the old paid version of order 2. It must pick the newest row first and filter after that.

### Key points

- Write each step as a function from DataFrame to DataFrame. Keep paths and dates in `main`.
- Test with a local session, few shuffle partitions and small data made for one case.
- Test nulls, missing partners, duplicates, borders and empty input.
- Check the real data before you publish the result.

### Questions

Question: How do you make a Spark job testable?
Answer: Keep reading and writing at the edges and put the logic into functions that take and return DataFrames. In a test, create small DataFrames, call the function and compare the result, with a local session that all tests share.

Question: Your tests with Spark take ten minutes. What do you change?
Answer: Use one session for all tests, set the shuffle partitions to a very small number, turn off the UI, and use a few rows. Put logic that needs no Spark into plain functions and test those directly.

Question: What is the difference between a unit test and a data quality check?
Answer: A unit test runs before the deployment and checks the code with made up rows. A quality check runs with each job and checks the real data, such as null keys, row counts and ranges, and stops the job before it publishes bad results.

## RDDs, broadcast variables and accumulators
You will find `rdd.map(...)` in old code, and interviewers like to ask about it. The **RDD** is the layer below DataFrames. Knowing it helps you to understand what a task really does.

### What an RDD is

RDD means resilient distributed dataset. It is a collection of objects, split into partitions. "Resilient" means that lost partitions can be built again from the lineage.

```python
sc = spark.sparkContext
lines = sc.textFile("logs/")
counts = (
    lines.filter(lambda line: "ERROR" in line)
         .map(lambda line: (line.split(" ")[1], 1))
         .reduceByKey(lambda a, b: a + b)
)
print(counts.takeOrdered(3, key=lambda pair: -pair[1]))
```

An RDD has no columns and no schema. For Spark, the elements and the lambdas are closed boxes. So there is no optimizer, no column pruning and no pushdown. In Python, each element goes to a Python process and back.

| Point | RDD | DataFrame |
|---|---|---|
| Content | any objects | rows with typed columns |
| Optimizer | none | yes |
| Speed in Python | slow | nearly as fast as in Scala |
| Use today | special cases | almost everything |

Reasons to use an RDD today: input that has no table form at all, or exact control over partitions. In a DataFrame, `df.rdd.getNumPartitions()` is still handy to see the number of partitions. With Spark Connect, where your program talks to a remote server, RDDs are not available at all.

### reduceByKey and groupByKey

This is a classic question. Both can add numbers for each key. `groupByKey` sends **every** value over the network and builds a list for each key. `reduceByKey` first combines the values inside each partition.

```python
from collections import defaultdict

partitions = [
    [("a", 1), ("a", 1), ("b", 1), ("a", 1)],
    [("a", 1), ("b", 1), ("b", 1), ("a", 1)],
]


def combine(rows):
    sums = defaultdict(int)
    for key, value in rows:
        sums[key] += value
    return list(sums.items())


print("groupByKey sends", sum(len(rows) for rows in partitions), "pairs")
print("reduceByKey sends", sum(len(combine(rows)) for rows in partitions), "pairs")
print(dict(combine(pair for rows in partitions for pair in combine(rows))))
```

Output:
```text
groupByKey sends 8 pairs
reduceByKey sends 4 pairs
{'a': 5, 'b': 3}
```

With a million equal keys in each partition, the difference is a million to one. A DataFrame `groupBy().sum()` does the better thing by itself. So `groupBy` on a DataFrame is **not** the slow `groupByKey`. Many people mix these up.

### Broadcast variables

A function that runs on executors may need a lookup, for example a dictionary with 50 MB. If you simply use it in the function, it is sent along with **each task**. A **broadcast variable** is sent once to each executor and shared by its tasks:

```python
rates = sc.broadcast(load_rates())


@F.udf("double")
def to_euro(amount, currency):
    return amount * rates.value.get(currency, 0.0)
```

Read it with `.value`, and do not change it. With DataFrames, a broadcast join does the same job better, so this is only for data that a Python function needs.

### Accumulators

An **accumulator** is a counter. Tasks add to it, and only the driver reads it.

```python
skipped = sc.accumulator(0)


def parse(line):
    try:
        return [int(line)]
    except ValueError:
        skipped.add(1)
        return []


numbers = lines.flatMap(parse)
numbers.count()
print("skipped:", skipped.value)
```

Two traps. Before the action, the value is 0, because nothing has run. And if a task runs again, or the RDD is computed for a second action, the lines are counted again. So an accumulator is good for a hint in the log, not for an exact number in a report. For exact counts, compute them as a column in the data.

### Closures: why your variable does not change

```python
total = 0


def add(row):
    global total
    total += row.amount


orders.foreach(add)
print(total)        # prints 0 on a cluster
```

Spark copies the function with its variables to the executors. Each one changes its own copy. The `total` on the driver stays 0. Use an aggregation in place of this. For the same reason, you cannot open a database connection on the driver and use it in a task. Open it inside the task, once for each partition:

```python
def save(rows):
    with connect() as db:
        db.insert_many(row.asDict() for row in rows)


orders.foreachPartition(save)
```

`foreachPartition` runs the function once for each partition. One connection then serves thousands of rows. Remember that a task may be repeated, so the insert should be an upsert.

### Exercise

This old code computes the average for each key. Explain why it fails with a key that has 100 million rows, and write the DataFrame version.

```python
pairs.groupByKey().mapValues(lambda v: sum(v) / len(v))
```

### Solution

`groupByKey` moves all 100 million values of this key to one task and builds the list in its memory. The worker runs out of memory.

```python
df = pairs.toDF(["key", "value"])
averages = df.groupBy("key").agg(F.avg("value").alias("average"))
```

`avg` is split into a sum and a count for each partition, so only one small pair for each key and partition travels. In the RDD world, you would do the same by hand with pairs of sum and count in `reduceByKey`.

### Key points

- RDDs hold objects that Spark cannot look into, so there is no optimizer. Use DataFrames unless you have a special reason.
- `reduceByKey` combines before the shuffle, and `groupByKey` sends everything.
- A broadcast variable is sent once to each executor. An accumulator collects counts, but repeats can count twice.
- Functions run on executors with copies of your variables. Changes do not come back to the driver.

### Questions

Question: Why is reduceByKey better than groupByKey for a sum?
Answer: reduceByKey combines the values of each key inside every partition before the shuffle, so little data moves. groupByKey sends every single value and collects all values of a key in memory, which can break a task for a large key.

Question: When would you still use an RDD?
Answer: For data without a table form, for old libraries that need it, or for exact control over how objects are placed. For everything else, DataFrames are faster, because the optimizer understands them.

Question: Why is an accumulator not safe for exact counts?
Answer: Its updates happen when tasks run. A task that is repeated after a failure, or a second action on the same data, adds again. Spark protects only updates inside actions from repeated successful tasks. Use an aggregation for numbers that must be right.

Question: A foreach that adds to a global variable gives 0. Why?
Answer: The function and its variables are copied to the executors, so each task changes its own copy. The variable on the driver is never touched. Use an aggregation such as sum.
