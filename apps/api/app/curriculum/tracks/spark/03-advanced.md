---
title: In depth
level: advanced
---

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

### Key points

- One task runs on one core, and that task holds the heavy key, so new machines have nothing to take over.

### Questions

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

### Key points

- The same data is divided into more and smaller pieces, so each task has less to sort or join and can fit in memory.

### Questions

Question: A stage shows a lot of spill to disk. Why can raising the number of shuffle partitions help?
Answer: The same data is divided into more and smaller pieces, so each task has less to sort or join and can fit in memory. If one key is skewed, this does not help, because that key still goes to one task.
