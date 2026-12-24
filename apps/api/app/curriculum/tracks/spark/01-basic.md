---
title: The basics
level: basic
---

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

### Key points

- collect copies every row from the executors to the driver, which is one process with limited memory.

### Questions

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

### Key points

- Reading is lazy, so Spark first sees the full plan.

### Questions

Question: Why can Spark skip most columns of a file even if your first line reads the whole table?
Answer: Reading is lazy, so Spark first sees the full plan. It finds that only a few columns are used later and, with a columnar format such as Parquet, reads only those.
