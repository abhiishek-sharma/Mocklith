---
title: Going further
level: intermediate
---

## Narrow steps, wide steps and shuffles
A narrow step, such as a filter or a new column, works on each partition alone. A wide step, such as `groupBy`, `join`, `distinct` or a sort, needs rows with the same key in the same place. Spark must then shuffle: write data to disk, send it over the network and read it on other machines. This is often the slowest part of a job. A shuffle also ends a stage, so counting stages in the web UI shows you where it happens. Filter early, drop unused columns and avoid grouping twice by different keys without need. For fewer output files, `coalesce` joins partitions without a full shuffle, while `repartition` always does one.

```python
from pyspark.sql import functions as F

recent = orders.filter(F.col("order_date") >= "2026-01-01")  # narrow
with_tax = recent.withColumn("gross", F.col("total") * 1.18)  # narrow
by_city = with_tax.groupBy("city").agg(F.sum("gross"))  # wide: a shuffle
by_city.explain()  # look for Exchange
```

### Key points

- A filter looks at each row where it already is.

### Questions

Question: Why is groupBy much more expensive than filter on the same data?
Answer: A filter looks at each row where it already is. groupBy must bring the data for each key together, so it is written to disk and sent between machines in a shuffle.

## Choosing a join
To join two large tables, Spark normally shuffles both by the key, sorts them and merges, which is called a sort merge join. If one side is small, a broadcast join is much faster: Spark sends a full copy of the small table to every executor, and the large one does not move at all. Spark does this on its own below a size limit, but its size estimate can be wrong, so you can ask with the `broadcast` hint. Do not broadcast something large, since it must fit in the memory of the driver and each executor. Also check that keys are unique on one side, because repeated keys on both sides multiply the rows.

```python
from pyspark.sql.functions import broadcast

joined = orders.join(broadcast(countries), on="country_code", how="left")
joined.explain()  # BroadcastHashJoin when the hint is used
```

### Key points

- Every executor gets its own copy of the small table, so each partition of the large table can be joined where it already is.

### Questions

Question: Why does a broadcast join avoid moving the large table?
Answer: Every executor gets its own copy of the small table, so each partition of the large table can be joined where it already is. No shuffle of the large side is needed.
