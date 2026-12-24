---
title: Apache Spark
group: data
summary: Process large data on a cluster and find what makes a job slow.
aliases: PySpark, Spark SQL, Spark Streaming
---

# Basic

## Driver, executors and partitions
Spark spreads one job over many machines. Your program runs in the driver, which plans the work. Executors are processes on the cluster that do it. A DataFrame is split into partitions, and one task handles one partition on one processor core, so the number of partitions limits how much runs at the same time. The rows stay on the executors. This explains a classic failure: `collect()` or `toPandas()` brings every row to the driver, which runs out of memory. Write large results to storage, and use `show()` or `limit()` to look at a few rows.

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("orders").getOrCreate()
orders = spark.read.parquet("orders/")

orders.show(5)  # a few rows on the driver
orders.write.mode("overwrite").parquet("clean/")  # written by the executors
# rows = orders.collect()                            # every row on the driver
```

Question: A job works on a sample but crashes on the full data at a collect() call. Why?
Answer: collect copies every row from the executors to the driver, which is one process with limited memory. Write the result to storage, or reduce it by filtering or grouping before you collect.

## Lazy transformations and actions
Transformations such as `select`, `filter` and `join` do not run at once. Spark only adds them to a plan. An action such as `count`, `show` or a write starts the work. Waiting lets Spark improve the whole plan: it can read only the columns you use and push a filter down to the files. There are two surprises. An error in your logic can show up far from the line that caused it, at the action. And each action runs the plan again from the start, so two actions on the same DataFrame read the source twice unless you `cache()` it. Cache only what you use again, because it takes memory.

```python
from pyspark.sql import functions as F

paid = orders.filter(F.col("status") == "paid").select("customer_id", "total")
paid.cache()

paid.count()  # reads the files, fills the cache
paid.agg(F.sum("total")).show()  # reuses the cache
paid.unpersist()
```

Question: Why can Spark skip most columns of a file even if your first line reads the whole table?
Answer: Reading is lazy, so Spark first sees the full plan. It finds that only a few columns are used later and, with a columnar format such as Parquet, reads only those.

# Intermediate

## Narrow steps, wide steps and shuffles
A narrow step, such as a filter or a new column, works on each partition alone. A wide step, such as `groupBy`, `join`, `distinct` or a sort, needs rows with the same key in the same place. Spark must then shuffle: write data to disk, send it over the network and read it on other machines. This is often the slowest part of a job. A shuffle also ends a stage, so counting stages in the web UI shows you where it happens. Filter early, drop unused columns and avoid grouping twice by different keys without need. For fewer output files, `coalesce` joins partitions without a full shuffle, while `repartition` always does one.

```python
from pyspark.sql import functions as F

recent = orders.filter(F.col("order_date") >= "2026-01-01")  # narrow
with_tax = recent.withColumn("gross", F.col("total") * 1.18)  # narrow
by_city = with_tax.groupBy("city").agg(F.sum("gross"))  # wide: a shuffle
by_city.explain()  # look for Exchange
```

Question: Why is groupBy much more expensive than filter on the same data?
Answer: A filter looks at each row where it already is. groupBy must bring the data for each key together, so it is written to disk and sent between machines in a shuffle.

## Choosing a join
To join two large tables, Spark normally shuffles both by the key, sorts them and merges, which is called a sort merge join. If one side is small, a broadcast join is much faster: Spark sends a full copy of the small table to every executor, and the large one does not move at all. Spark does this on its own below a size limit, but its size estimate can be wrong, so you can ask with the `broadcast` hint. Do not broadcast something large, since it must fit in the memory of the driver and each executor. Also check that keys are unique on one side, because repeated keys on both sides multiply the rows.

```python
from pyspark.sql.functions import broadcast

joined = orders.join(broadcast(countries), on="country_code", how="left")
joined.explain()  # BroadcastHashJoin when the hint is used
```

Question: Why does a broadcast join avoid moving the large table?
Answer: Every executor gets its own copy of the small table, so each partition of the large table can be joined where it already is. No shuffle of the large side is needed.

# Advanced

## Data skew and adaptive execution
Skew means that a few keys hold most of the rows. After a shuffle, all rows of one key are in one partition, so one task runs for an hour while the others finish in seconds. Adding machines does not help. Look at the task times and shuffle sizes in the stage page: a maximum far above the median is the sign. Adaptive query execution, on by default in current versions, uses real sizes while the job runs. It joins small partitions, can switch to a broadcast join and can split skewed partitions in joins. It does not fix every case. You can treat the heavy key alone, remove null keys, or add a random salt to the key of the large table and copy the other table once for each salt value. Sums and counts suffer less, because Spark combines rows inside each partition before the shuffle.

```python
from pyspark.sql import functions as F

SALTS = 16
salted = events.withColumn("salt", (F.rand(seed=7) * SALTS).cast("int"))
salts = spark.range(SALTS).select(F.col("id").cast("int").alias("salt"))
shop_copies = shops.crossJoin(salts)
joined = salted.join(shop_copies, on=["shop_id", "salt"])
```

Question: One task out of 200 runs for an hour. Why will more executors not make the job faster?
Answer: One task runs on one core, and that task holds the heavy key, so new machines have nothing to take over. You must split the key, for example with a salt, or handle it separately.

## Memory, spill and lost executors
Each executor shares its memory between running tasks and cached data. When a sort or a join needs more than its share, Spark spills to disk: the job goes on, but slower. If a task still cannot fit, or Python workers use too much memory outside the Java heap, the executor is killed. Its tasks run again elsewhere, and lost shuffle files may have to be computed again. Before you add memory, make each task smaller with more shuffle partitions and look for skew. Ordinary Python UDFs also hurt, because every row travels to a Python process and back, and Spark cannot optimize inside them. Prefer built-in functions, or pandas UDFs that work on batches.

```python
from pyspark.sql import functions as F
from pyspark.sql.types import StringType

spark.conf.set("spark.sql.shuffle.partitions", 800)

clean_udf = F.udf(lambda s: s.strip().lower() if s else None, StringType())
slow = users.withColumn("email", clean_udf("email"))
fast = users.withColumn("email", F.lower(F.trim("email")))
```

Question: A stage shows a lot of spill to disk. Why can raising the number of shuffle partitions help?
Answer: The same data is divided into more and smaller pieces, so each task has less to sort or join and can fit in memory. If one key is skewed, this does not help, because that key still goes to one task.
