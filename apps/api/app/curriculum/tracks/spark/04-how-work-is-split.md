---
title: How the work is split and stored
level: intermediate
---

## Partitions and shuffles
Two jobs read the same 200 GB. One needs four minutes, the other fifty. The difference is usually not the calculation. It is how often the data moves between machines, and into how many pieces it is cut.

### Where partitions come from

**When reading**, Spark cuts files into pieces of at most 128 MB (`spark.sql.files.maxPartitionBytes`). A Parquet file of 1 GB gives about 8 partitions. Many small files are packed together. A file that cannot be cut, such as a CSV compressed with gzip, always gives one partition, even if it has 50 GB.

**After a shuffle**, the number comes from `spark.sql.shuffle.partitions`, 200 by default. With adaptive execution, which is on by default, Spark then joins small partitions together, so 200 is only a starting value.

### What happens in a shuffle

Take `groupBy("city").count()`. The rows of Oslo are in all partitions. They must come to one place.

1. **Map side**: each task counts its own rows for each city. It computes a hash of the city to choose the target partition, and writes the partial counts to files on the local disk, sorted by target.
2. **Reduce side**: each task of the next stage fetches its part from all machines over the network and adds the partial counts.

This program does both steps, with a simple hash:

```python
import zlib
from collections import Counter


def target(key, count):
    return zlib.crc32(key.encode()) % count


inputs = [["oslo", "rome", "oslo"], ["lima", "oslo", "rome"]]
shuffled = [[] for _ in range(2)]
for rows in inputs:
    for city, amount in Counter(rows).items():
        shuffled[target(city, 2)].append((city, amount))

for number, parts in enumerate(shuffled):
    total = Counter()
    for city, amount in parts:
        total[city] += amount
    print("partition", number, "received", parts)
    print("  result", dict(total))
```

Output:
```text
partition 0 received [('oslo', 2), ('lima', 1), ('oslo', 1)]
  result {'oslo': 3, 'lima': 1}
partition 1 received [('rome', 1), ('rome', 1)]
  result {'rome': 2}
```

Six rows went in, and only five small pairs traveled. With a million rows of Oslo in each partition, still only one pair for each partition travels. This **partial aggregation** makes sums and counts cheap. `collect_list` and exact distinct counts cannot shrink the data this way.

A shuffle costs disk writes, network and memory for sorting. That is why the number of shuffles is the first thing to look at in a slow job.

### Which steps shuffle

`groupBy`, `distinct`, `dropDuplicates`, `orderBy`, window functions, `repartition` and most joins. In the plan, the word is `Exchange`:

```python
orders.groupBy("city").count().explain()
```

```text
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- HashAggregate(keys=[city], functions=[count(1)])
   +- Exchange hashpartitioning(city, 200), ENSURE_REQUIREMENTS
      +- HashAggregate(keys=[city], functions=[partial_count(1)])
         +- FileScan parquet [city] ...
```

Read it from the bottom: scan, partial count, exchange, final count. (The text is shortened here.) If two steps need the same key, Spark can use one shuffle for both. A join on `customer_id` followed by a group on `customer_id` often needs no second exchange.

### Change the number of partitions

| Call | Shuffle | Use |
|---|---|---|
| `repartition(200)` | yes, full | even pieces, more or fewer |
| `repartition("customer_id")` | yes | rows with the same key together |
| `coalesce(10)` | no | fewer pieces, by joining neighbors |

`coalesce` is cheap, but it has a trap. It does not add a stage border, so the steps **before** it also run with only that many tasks. `df.where(...).coalesce(1).write` means that one single task reads and filters everything. If the work before is heavy, use `repartition(1)`. Then the filter runs in parallel, and only the writing is done by one task.

After a strong filter, 1,000 partitions may hold only a few rows each. Then a `coalesce` before the next write is useful.

### A good size

Aim for partitions of about 100 to 200 MB in memory. Too small means thousands of tasks, each with a start cost, and thousands of small files. Too large means that tasks run out of memory, and that few run in parallel.

For a shuffle with 400 GB: 400,000 MB divided by 150 MB is about 2,700 partitions. Set it for this job:

```python
spark.conf.set("spark.sql.shuffle.partitions", 2700)
```

### Ways to shuffle less

- Filter rows and drop columns **before** the shuffle.
- Do not sort in the middle.
- Do not call `distinct` "to be safe". Find out why there are duplicates.
- Aggregate a big table before you join it, when the question allows it.
- Let a small table travel, not the large one. This is the next lesson.

### Exercise

A job reads 100 GB of Parquet with 40 columns, calls `repartition(500)`, keeps two columns, filters the last month, and groups by country. Reorder it and say what you save.

### Solution

Remove the `repartition`, because it moves all 100 GB for nothing. Then select the two needed columns plus the date and filter first. The reader then loads only a small part of the files. The only shuffle left is the one of the group. It moves one small partial result for each country and partition.

### Key points

- Files are cut into pieces of up to 128 MB, but a gzip CSV cannot be cut.
- A shuffle writes to disk, sends over the network and starts a new stage. In a plan it is called `Exchange`.
- Sums and counts are partly computed before the shuffle, so little data moves.
- `coalesce` avoids a shuffle, but it also reduces the tasks of the steps before it.

### Questions

Question: Why is groupBy much more expensive than filter on the same data?
Answer: A filter looks at each row where it already is. groupBy must bring the data for each key together, so partial results are written to disk and sent between machines in a shuffle, and then combined.

Question: What is the difference between repartition and coalesce?
Answer: repartition does a full shuffle and can raise or lower the number, with even pieces. coalesce only joins existing partitions and avoids the shuffle, so it can only lower the number and pieces may be uneven. It also reduces the parallel work of the steps before it.

Question: A 60 GB gzip CSV is read by one task for two hours. Why, and what do you do?
Answer: A gzip file cannot be split, so one task reads all of it. Ask for many smaller files or a format that can be split. Otherwise convert it to Parquet once, and use repartition after reading, so that later steps run in parallel.

Question: How do you choose the number of shuffle partitions?
Answer: Divide the size of the shuffled data by a target of about 100 to 200 MB for each partition. Use at least as many as there are cores. Adaptive execution can join small ones, so it is safer to start a bit too high than too low.

## How Spark runs a join
The same join of a large and a small table can take 30 seconds or 30 minutes. The code is equal. The difference is the **strategy** that Spark picks. You can see it in the plan and influence it.

### Broadcast hash join

One side is small, for example a table with 200 countries. The driver collects it and sends a full copy to every executor. Each task builds a lookup table and streams the large side past it. The large table does not move at all.

```python
def broadcast_join(large_partitions, small):
    lookup = dict(small)
    for number, rows in enumerate(large_partitions):
        joined = [(key, value, lookup[key]) for key, value in rows if key in lookup]
        print("task", number, joined)


orders = [[("no", 50), ("pe", 80)], [("no", 20), ("xx", 5)]]
countries = [("no", "Norway"), ("pe", "Peru")]
broadcast_join(orders, countries)
```

Output:
```text
task 0 [('no', 50, 'Norway'), ('pe', 80, 'Peru')]
task 1 [('no', 20, 'Norway')]
```

Spark does this by itself when it believes that a side is smaller than `spark.sql.autoBroadcastJoinThreshold`, 10 MB by default. The estimate can be wrong, for example after a filter or a UDF. You know your data, so say it:

```python
joined = orders.join(F.broadcast(countries), "country_code", "left")
```

The limits: the table must fit into the memory of the driver and of each executor. Up to a few hundred megabytes in memory is normally fine. Beyond that, the driver may fail or the broadcast may time out. A file of 100 MB in Parquet can become 1 GB in memory.

### Sort merge join

Both sides are large. Spark shuffles both by the join key, so that equal keys meet in the same partition. It sorts both sides and walks through them together, like closing a zipper. Little memory is needed, because Spark can write sorted pieces to disk. This is the safe standard for two large tables. Its price is two shuffles and two sorts.

### The others

| Strategy | When | Remark |
|---|---|---|
| broadcast hash | one small side, equality | the fastest, no shuffle of the large side |
| shuffle hash | one side much smaller, still too large to broadcast | no sort, but each partition's lookup must fit in memory |
| sort merge | two large sides, equality | works at any size |
| broadcast nested loop | no equality in the condition | compares each pair, a warning sign |
| cartesian product | cross join | rows multiply |

A **bucketed** table is shuffled once, when it is written: `df.write.bucketBy(64, "customer_id").sortBy("customer_id").saveAsTable("orders_b")`. Two tables with the same buckets can be joined without a shuffle. It helps when the same large join runs many times.

### Which side can be broadcast

In a left join, only the **right** side can be broadcast. Each left row must appear, even without a partner. If the small side were the left one and every task had a copy, no single task could know that a row has no partner anywhere. So the join "small LEFT JOIN large" needs a shuffle, whatever broadcast hint you give. In a full join, neither side can be broadcast with a hash join.

### Read the strategy

```python
joined.explain()
```

```text
+- BroadcastHashJoin [country_code], [country_code], LeftOuter, BuildRight, false
   :- FileScan parquet [id, country_code, total]
   +- BroadcastExchange HashedRelationBroadcastMode(...)
      +- FileScan parquet [country_code, name]
```

Look for `BroadcastHashJoin` or `SortMergeJoin`. (The text is shortened.) `BuildRight` says which side became the lookup table. If you see `BroadcastNestedLoopJoin`, check whether you forgot the equality.

With adaptive execution, Spark can change its mind while running. After the first shuffle, it knows the real size. If a side is small after all, it switches to a broadcast join. The final plan is in the SQL tab of the UI.

### Before you join

- Select only the needed columns on both sides.
- Filter both sides first.
- Make sure that the key has the same type on both sides. Joining a text with a number forces a cast on each row, and `007` and `7` may then match.
- Remove null keys if you do not need them. They never match, but they travel. In a left join, they all go to one partition.

### Exercise

You join `clicks` (2 TB) with `users` (30 GB) and `campaigns` (2 MB). Only users from one country matter, about 100 MB of the users table. Describe the order and the strategies.

### Solution

Filter `users` by country and select the needed columns. Then broadcast both small sides: `clicks.join(F.broadcast(campaigns), "campaign_id").join(F.broadcast(users_no), "user_id")`. The 2 TB are never shuffled. Without the hint, Spark may estimate the filtered users from the 30 GB and choose a sort merge join, which would move all the clicks.

### Key points

- A broadcast join copies the small side to every executor, so the large side does not move.
- A sort merge join shuffles and sorts both sides, and works at any size.
- Use the `broadcast` hint when the estimate is wrong, but only for tables that fit in memory.
- For a left join, only the right side can be broadcast.

### Questions

Question: Why does a broadcast join avoid moving the large table?
Answer: Every executor gets its own copy of the small table, so each partition of the large table can be joined where it already is. No shuffle of the large side is needed.

Question: What can go wrong when you force a broadcast?
Answer: The table is collected on the driver and copied to each executor. If it is too large, the driver or the executors run out of memory, or the broadcast hits its time limit. Compressed files are also much larger in memory than on disk.

Question: Which join does Spark use for two tables of 500 GB, and what does it cost?
Answer: Normally a sort merge join. Both sides are shuffled by the key and sorted, and then merged. The cost is two large shuffles and the risk of skew. If the join repeats often, bucketing both tables by the key can remove the shuffles.

Question: A plan shows BroadcastNestedLoopJoin. What does it tell you?
Answer: There is no equality in the join condition that Spark can use for a hash or a sort, for example only a range or an OR. Each row is compared with each row of the broadcast side. Add an equality or rewrite the condition.

## Cache, persist and checkpoint
A job cleans a table in a costly way and uses the result for six reports. Because each action starts from the source, the cleaning runs six times. Keeping the result once can cut the time by a large part. But keeping the wrong things makes a job slower.

### Cache a DataFrame

```python
clean = clean_orders(raw).cache()
clean.count()                       # runs the plan and fills the cache

by_city(clean).write.parquet("reports/city/")
by_month(clean).write.parquet("reports/month/")
clean.unpersist()
```

`cache()` is lazy. It only puts a mark on the plan. The first action that needs the data stores the partitions as it computes them. If this action reads only a part, as `show()` does, only a part is stored. That is why people call `count()` right after `cache()`.

This model in plain Python counts how often the work is done:

```python
class Table:
    def __init__(self, compute):
        self.compute, self.keep, self.stored = compute, False, None

    def cache(self):
        self.keep = True
        return self

    def action(self):
        if self.stored is not None:
            return self.stored
        result = self.compute()
        if self.keep:
            self.stored = result
        return result


runs = []
plain = Table(lambda: runs.append("clean") or [1, 2, 3])
for _ in range(3):
    plain.action()
print("without cache:", len(runs), "runs")

runs.clear()
cached = Table(lambda: runs.append("clean") or [1, 2, 3]).cache()
print("after cache():", len(runs), "runs")
for _ in range(3):
    cached.action()
print("after three actions:", len(runs), "runs")
```

Output:
```text
without cache: 3 runs
after cache(): 0 runs
after three actions: 1 runs
```

### Where it is stored

`cache()` on a DataFrame keeps partitions in memory and moves those that do not fit to the local disk. With `persist(level)`, you choose:

| Level | Meaning |
|---|---|
| `MEMORY_AND_DISK` | memory first, the rest on disk |
| `MEMORY_ONLY` | partitions that do not fit are computed again |
| `DISK_ONLY` | all on local disk |
| names with `_2` | two copies on two machines |

The data is stored in columns and compressed. The Storage tab in the UI shows how many partitions are cached and how large they are. Check there whether it is really 100 percent.

### When it pays

Cache when all three are true: you use the result **more than once**, computing it is **expensive**, and it **fits**. Typical cases are a cleaned table for several outputs, and loops in machine learning.

Do not cache when:

- you use the data once, because storing costs time and brings nothing
- the source is already fast, such as a few columns of a Parquet file
- the data is much larger than the memory of the cluster, because it pushes out other things and fills disks

Cached data takes memory away from joins and sorts. Call `unpersist()` when you are finished.

> A cache is tied to the plan, not to the name of the variable. `df.cache()` followed by `df = df.withColumn(...)` gives a new plan. Spark still uses the cached part of it, but the new column is computed each time.

### Old data in a cache

If the files behind a cached table change, the cache may still show the old content. For tables in the catalog, `spark.catalog.refreshTable("shop.sales")` drops what Spark remembers. Changes that this session makes to a table are noticed. Changes from other programs may not be.

### If a machine dies

Cached partitions on a lost executor are gone. Spark computes them again from the lineage. So a cache is a help for speed, not a safe place for data. If you need to keep a result, write it to storage.

### Checkpoint

In a loop that builds on its own result 100 times, the plan and the lineage grow with each round. In the end, planning alone takes minutes, or the driver fails.

A **checkpoint** writes the data to reliable storage and cuts the history:

```python
spark.sparkContext.setCheckpointDir("s3a://data.example.com/checkpoints/")
for step in range(100):
    ranks = improve(ranks)
    if step % 10 == 9:
        ranks = ranks.checkpoint()
```

`localCheckpoint()` is faster, because it uses the disks of the executors, but it is lost if an executor dies. Often the simplest way is to write a Parquet file and read it again. This does the same, and you can look at the result.

These checkpoints have nothing to do with the checkpoint folder of a streaming query. That one stores progress.

### Exercise

A job reads Parquet, joins two large tables, and then (a) counts all rows for a log line, (b) writes the result. The developer cached the raw Parquet table. What do you change?

### Solution

The cache is in the wrong place. Reading Parquet again is cheap, but the join runs twice, once for the count and once for the write. Cache the joined result, if it fits. Better: remove the count, write the result, and count the written files, which Parquet can answer from its metadata almost for free. Then no cache is needed.

### Key points

- `cache()` is lazy, and the first full action fills it.
- Cache only what is used several times, is expensive to compute, and fits.
- Release it with `unpersist()`, because it competes with joins and sorts for memory.
- A checkpoint saves the data and cuts the lineage. It is useful in long loops.

### Questions

Question: What is the difference between cache and persist?
Answer: cache uses the default storage level, which for DataFrames is memory with the rest on disk. persist lets you choose the level, such as disk only or two copies. Both are lazy and are released with unpersist.

Question: You call df.cache() and the job is not faster. Give two reasons.
Answer: The DataFrame may be used only once, so storing it is extra work. Or it does not fit, so partitions are written to disk or dropped. It may also never have been filled completely, because only show was called. The Storage tab tells you.

Question: What is the difference between cache and checkpoint?
Answer: A cache keeps the lineage, so lost partitions can be computed again, and it ends with the application. A checkpoint writes the data to reliable storage and removes the lineage, so the plan becomes short.

## File formats and table layout
The same query on the same data can read 800 GB or 2 GB. This depends on how the files were written. A good layout is often worth more than any setting of the cluster.

### Rows or columns

CSV, JSON and Avro store one row after the other. To add up one column, you must read all of them. **Parquet** and **ORC** store the values of one column together. A query that needs 3 of 80 columns reads only those three. Equal values lie next to each other, so they also compress much better.

| Format | Layout | Schema inside | Use |
|---|---|---|---|
| CSV | rows | no | exchange with other tools |
| JSON lines | rows | names only | logs, raw events |
| Avro | rows | yes | messages, writing single records |
| Parquet, ORC | columns | yes | analysis; the default choice |

### Inside a Parquet file

A Parquet file is cut into **row groups**, often of about 128 MB. In each row group, every column is stored as one block. The end of the file, the **footer**, holds the schema and statistics: the smallest and largest value of each column in each row group.

This allows **predicate pushdown**. For `WHERE total > 1000`, Spark reads the footer first and skips all row groups whose largest total is 1000 or less.

```python
row_groups = [
    {"rows": 4, "min": 5, "max": 90},
    {"rows": 4, "min": 60, "max": 1500},
    {"rows": 4, "min": 10, "max": 700},
]
wanted = 1000
for number, group in enumerate(row_groups):
    action = "read" if group["max"] > wanted else "skip"
    print("row group", number, action)
```

Output:
```text
row group 0 skip
row group 1 read
row group 2 skip
```

This works well only if similar values are close together. If the ids are mixed over all files, every row group has nearly the full range and nothing can be skipped. Sorting before writing, `df.sortWithinPartitions("customer_id")`, makes the ranges small.

A filter on a calculation, such as `WHERE upper(city) = 'OSLO'` or a UDF, cannot be pushed down, because the statistics are about the raw values.

### Folders as partitions

`partitionBy("day")` writes a folder for each day. A query with `WHERE day = '2026-05-01'` opens only that folder. This is **partition pruning**. The word partition has a second meaning here: a folder on storage, not a piece of a DataFrame in memory.

Choose the column by two rules. Most queries filter by it. And each folder holds a good amount of data, at least a few hundred megabytes. A date is typical. `customer_id` with a million values is wrong: it creates a million folders with tiny files.

### Small files

A table with a million files of 100 KB is slow even if the data is small. Each file must be listed, opened and planned. Where do they come from? If a job has 200 tasks and writes 30 days, each task can write a file for each day, up to 6,000 files. Bring the rows of a day together before writing:

```python
(
    df.repartition("day")
    .write.mode("overwrite")
    .partitionBy("day")
    .option("maxRecordsPerFile", 5_000_000)
    .parquet("clean/events/")
)
```

Now each day is written by one task, and `maxRecordsPerFile` cuts very large days into several files. If one day is much larger than the others, one task has all its work. Then use `repartition(200, "day", F.floor(F.rand() * 8))` to give each day several tasks.

Streaming jobs create small files all the time. Run a **compaction** job that reads the small files of a finished day and writes a few large ones.

Aim for files between 128 MB and 1 GB.

### Compression

Parquet uses `snappy` by default, which is fast. `zstd` makes smaller files for a bit more work and is a good choice for data that you keep. Both can be split, because Parquet compresses each block alone. The problem with gzip concerns whole text files, not Parquet.

### Exercise

A table of sensor data has 5 years, 2 GB for each day, and 50,000 sensors. Queries ask for one sensor and a range of days. Suggest the partition column and the order inside the files.

### Solution

Partition by day, so that a range of days opens only these folders. Inside a day, sort by the sensor: `repartitionByRange` or `sortWithinPartitions("sensor_id")` before writing. Then the statistics of each row group cover few sensors, and the reader skips most of the 2 GB. Partitioning by sensor would create 50,000 folders with tiny files.

### Key points

- Parquet stores columns together, so a query reads only the columns it needs.
- Statistics in the footer let Spark skip row groups. Sorted data makes this effective.
- Partition folders by a column that is filtered often and has few values, such as the date.
- Avoid small files. Repartition by the folder column before writing, and compact regularly.

### Questions

Question: Why is Parquet faster than CSV for analysis?
Answer: Only the needed columns are read, equal values compress well, types are stored, and statistics allow Spark to skip row groups. CSV must be read and parsed completely for each query.

Question: What is the difference between partition pruning and predicate pushdown?
Answer: Partition pruning skips whole folders by the value in the folder name. Predicate pushdown gives a condition to the reader, which skips row groups inside files by their minimum and maximum. Pruning is stronger, but it works only for the partition columns.

Question: What is the small files problem, and how do you fix it?
Answer: Many tiny files cost more time for listing, opening and planning than for reading. They come from too many tasks or partition values, or from streaming. Repartition by the folder column before writing, limit the number of values, and run a compaction job.

Question: Why is user_id a bad partition column for a table with millions of users?
Answer: It creates a folder for each user with a tiny file, so listing and planning become very slow. Use a date for the folders, and sort or cluster by user_id inside the files.

## Table formats: Delta, Iceberg and Hudi
A folder with Parquet files is not a table that you can trust. A reader that comes in the middle of a write sees half of the data. A failed job leaves files behind. Changing one row means that you rewrite a folder by hand. **Table formats** solve this with a layer of metadata on top of the files.

### The idea: a log of files

The data stays in Parquet. In addition, the table keeps a list of which files belong to it at each moment. A write creates new files and then adds one new entry to this list, in a single step. Readers use only files that are on the list.

```python
import json

log = [
    {"add": ["a.parquet", "b.parquet"]},
    {"add": ["c.parquet"]},
    {"add": ["b2.parquet"], "remove": ["b.parquet"]},
]


def files_at(version):
    files = set()
    for entry in log[:version + 1]:
        files |= set(entry.get("add", []))
        files -= set(entry.get("remove", []))
    return sorted(files)


for version in range(len(log)):
    print("version", version, json.dumps(files_at(version)))
```

Output:
```text
version 0 ["a.parquet", "b.parquet"]
version 1 ["a.parquet", "b.parquet", "c.parquet"]
version 2 ["a.parquet", "b2.parquet", "c.parquet"]
```

Version 2 changed a row in `b.parquet`. The old file is not edited. A new file `b2.parquet` takes its place. From this simple idea follow all the features:

- **Atomic writes**: a write is visible completely or not at all. A job that died left files that nobody lists.
- **Consistent reads**: a reader stays with one version, even while others write.
- **Time travel**: old versions can be read as long as their files exist.
- **Updates and deletes** of single rows.

### Use it from Spark

These formats are extra libraries, which many platforms already include. The examples use Delta Lake. The SQL for Iceberg looks almost the same.

```sql
CREATE TABLE shop.customers (id BIGINT, email STRING, updated_at TIMESTAMP)
USING delta;

MERGE INTO shop.customers AS t
USING changes AS s
ON t.id = s.id
WHEN MATCHED AND s.deleted THEN DELETE
WHEN MATCHED THEN UPDATE SET email = s.email, updated_at = s.updated_at
WHEN NOT MATCHED AND NOT s.deleted THEN
  INSERT (id, email, updated_at) VALUES (s.id, s.email, s.updated_at);

SELECT * FROM shop.customers VERSION AS OF 12;
```

**MERGE** is the most important command. It brings a set of changes into a table: update what exists, insert what is new, delete what is gone. If the job runs twice with the same changes, the result is the same, so your pipeline can be repeated safely.

One rule: each target row may match only **one** source row. If `changes` has two rows for one customer, the merge fails. Keep only the newest change first, with the window pattern from an earlier lesson.

### How a row changes

| Way | Write | Read |
|---|---|---|
| copy on write | rewrites each file that contains a changed row | fast |
| merge on read | writes small files with the changes or deleted positions | must combine, slower |

Copy on write fits tables that are read often and changed in batches. Merge on read fits many small changes, and it needs regular compaction.

### Two writers at once

Both read version 7 and prepare new files. The first writes version 8. The second sees that somebody was faster. It checks whether the changes touch the same data. If not, it writes version 9. If yes, it fails with a conflict and must start again. This is **optimistic** control: no locks, and a check at the end. Let two jobs write to different partitions, and conflicts become rare.

### Care for the table

Old files stay until you remove them:

```sql
OPTIMIZE shop.customers;
VACUUM shop.customers RETAIN 168 HOURS;
```

`OPTIMIZE` joins small files. `VACUUM` deletes files that no version of the last 168 hours needs. After that, time travel to older versions no longer works. In Iceberg, the same jobs are procedures such as `rewrite_data_files` and `expire_snapshots`. If nobody runs them, storage grows without end.

### Changes of the schema

A write with an unknown column fails, which protects the table. If you want to add it, allow it: `.option("mergeSchema", "true")` in Delta, or `ALTER TABLE ... ADD COLUMN`. Iceberg tracks columns by an id, so a rename is safe there.

### Which one

All three offer transactions, updates and time travel. **Delta** came from the Spark world and is simple to use there. **Iceberg** is supported by many different engines and has **hidden partitioning**: the table knows that a day is computed from a time, so queries filter by the time and still skip files. **Hudi** focuses on frequent changes and incremental reads. In practice, your platform and your other tools decide. For a new job, choose any of them over plain Parquet folders if the table is changed or is read while it is written.

### Exercise

A job runs each hour and appends new orders to a plain Parquet folder. Sometimes it fails in the middle and is started again, and then orders appear twice. How does a table format fix this?

### Solution

Use a table format and replace the append with a `MERGE` on the order id: update if it exists, insert if not. A failed run leaves nothing visible, because the version is written only at the end. If a run was complete but is started again, the merge finds the orders and creates no duplicates.

### Key points

- A table format keeps a log that says which files belong to each version of the table.
- This gives atomic writes, consistent reads, time travel and row changes.
- `MERGE` makes a load that can be repeated. The source must have one row for each key.
- Compact small files and remove old versions regularly.

### Questions

Question: What does a table format such as Delta or Iceberg add to Parquet files?
Answer: A layer of metadata that lists the valid files for each version. This gives atomic commits, isolation between readers and writers, updates, deletes and merges, time travel, and safe schema changes. The data itself is still Parquet.

Question: How can you change a row if Parquet files are never edited?
Answer: The engine writes a new file with the changed row and puts it in the log in place of the old one, or it writes a small file that marks the old row as deleted. Readers use the newest version of the list.

Question: MERGE fails with an error about multiple source rows. What does it mean?
Answer: Two or more rows in the source match the same target row, so it is not clear which one wins. Reduce the source to one row for each key, for example the newest by time with row_number, and run it again.

Question: What does VACUUM do, and what do you lose?
Answer: It deletes files that are no longer part of the table and are older than the retention time. You lose time travel to versions that needed them. Too short a time can also break long queries that still read old files.
