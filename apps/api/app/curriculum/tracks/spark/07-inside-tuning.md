---
title: Inside Spark and tuning
level: advanced
---

## The optimizer and how to read a plan
You write a filter after a join, and Spark runs it before the join. You select three columns at the end, and the reader loads only these three. The part that rewrites your query is called **Catalyst**. If you can read its result, you can answer "why is this slow?" without guessing.

### From code to machine code

1. **Logical plan**: your query as a tree of steps, with names and types checked against the tables.
2. **Optimized logical plan**: rules rewrite the tree. Filters move down to the source, unused columns are removed, constant expressions such as `1 + 2` are computed once.
3. **Physical plan**: Spark chooses how to do each step, for example which kind of join. Here it uses size estimates.
4. **Code generation**: Spark writes Java code for a whole chain of steps and compiles it. One loop then does the filter, the calculation and the partial sum for each row, in place of many function calls.

The part that manages memory in a compact binary form and generates the code is known as **Tungsten**. It is the reason why built-in functions are so much faster than your own.

A tiny optimizer shows what a rule does. The plan is a chain, and the rule moves each filter toward the scan when the columns allow it:

```python
def push_filters(plan):
    changed = True
    while changed:
        changed = False
        for i in range(len(plan) - 1):
            first, second = plan[i], plan[i + 1]
            if first[0] == "add column" and second[0] == "filter":
                if first[1] not in second[1]:
                    plan[i], plan[i + 1] = second, first
                    changed = True
    return plan


plan = [
    ("scan", "orders"),
    ("add column", "tax"),
    ("filter", "total > 100"),
    ("filter", "tax > 20"),
]
for step in push_filters(plan):
    print(*step)
```

Output:
```text
scan orders
filter total > 100
add column tax
filter tax > 20
```

The first filter does not need `tax`, so it moves. The second one needs it and must stay.

### Read a physical plan

```python
(
    spark.read.parquet("orders/")
    .join(spark.read.parquet("customers/"), "customer_id")
    .where("country = 'NO' AND total > 100")
    .groupBy("city").agg(F.sum("total"))
    .explain(mode="formatted")
)
```

The shortened tree looks like this:

```text
HashAggregate (final sum)
+- Exchange hashpartitioning(city, 200)
   +- HashAggregate (partial sum)
      +- Project [total, city]
         +- BroadcastHashJoin [customer_id], [customer_id], Inner, BuildRight
            :- FileScan parquet orders [customer_id, total]
            :     PushedFilters: [GreaterThan(total,100), IsNotNull(customer_id)]
            +- BroadcastExchange
               +- FileScan parquet customers [customer_id, country, city]
                     PushedFilters: [EqualTo(country,NO)]
```

Read it from the bottom to the top and ask five questions.

1. **What is read?** Only the needed columns should be listed. `PartitionFilters` shows which folders are skipped, and `PushedFilters` which conditions reach the reader.
2. **How many `Exchange` steps?** Each one is a shuffle.
3. **Which join?** `BroadcastHashJoin` or `SortMergeJoin`, and is the right side broadcast?
4. **Are there steps called `BatchEvalPython` or `ArrowEvalPython`?** Those are your Python functions.
5. **Does something appear twice?** The same scan in two places may be a reason to cache.

Spark added `IsNotNull(customer_id)` by itself. An inner join can never match a null key, so it filters them early.

### What the optimizer cannot do

- It cannot look into Python functions.
- It does not know your data. With no statistics, it guesses sizes from the size of the files. For tables in the catalog, `ANALYZE TABLE orders COMPUTE STATISTICS FOR COLUMNS customer_id` helps with the order of several joins.
- It normally keeps shuffles that you ask for with `repartition`.
- It cannot remove work that you force with an extra `count()` or `show()`.

### Correct the plan while it runs

A plan made before the start is based on guesses. **Adaptive query execution** (AQE), on by default since version 3.2, looks at the real sizes after each shuffle and changes the rest. It joins small partitions, changes a sort merge join into a broadcast join when a side is small, and splits very large partitions in joins. In `explain()`, you see `AdaptiveSparkPlan isFinalPlan=false`, because the final plan is known only after the run. Look at the SQL tab of the UI for the real one, with row counts on each step.

### Exercise

A plan shows `FileScan parquet events [all 60 columns]`, `PushedFilters: []`, followed by `BatchEvalPython [is_valid(country)]` and a `Filter`. The query only counts valid events for each day. What is the reason, and what do you change?

### Solution

The UDF `is_valid` hides the condition from the optimizer, so nothing is pushed to the reader. All 60 columns are read, probably because of a `cache()` or an RDD step on the full table. Write the condition with built-in functions, for example `F.col("country").isin(valid)`, and select only `day` and `country`. Then the filter shows up under `PushedFilters`, and the scan reads two columns.

### Key points

- Catalyst rewrites your query: filters move down, unused columns go away, and joins get a strategy.
- Read a plan from the bottom. Check the columns, the pushed filters, the exchanges and the join type.
- Python functions are closed boxes for the optimizer.
- AQE changes the plan with real sizes, so the final plan is in the UI.

### Questions

Question: What does Catalyst do with a filter that you write after a join?
Answer: If the filter uses only columns of one side, it moves it below the join, and if possible into the file reader. Fewer rows are then read, shuffled and joined. For outer joins, it does so only where the result stays the same.

Question: How do you see whether a filter reaches the Parquet reader?
Answer: Look at the FileScan in the output of explain. Conditions under PushedFilters are given to the reader, and those under PartitionFilters skip whole folders. If both are empty, a function or a cast on the column often prevents it.

Question: What is the difference between the plan before and after adaptive execution?
Answer: The first plan is based on estimates. During the run, Spark knows the real size of each shuffle and may join small partitions, switch the join strategy or split skewed partitions. The final plan with these changes is shown in the SQL tab of the UI.

Question: What is whole stage code generation?
Answer: Spark generates Java code that runs a chain of steps, such as filter, projection and partial aggregation, in a single loop. This avoids many function calls for each row and keeps values in processor registers, so it is much faster.

## Skewed data and adaptive execution
A stage has 200 tasks. After one minute, 199 are finished. The last one runs for an hour. You add ten machines, and it still runs for an hour. This is **skew**: a few keys have most of the rows.

### Why it happens

A shuffle sends all rows of one key to one partition. One task handles one partition on one core. If the key `shop-1` has 60 percent of all rows, one task has 60 percent of the work.

Common reasons: one very large customer, a default value such as `0` or `unknown`, null keys in an outer join, or a date on which something special happened.

### Find it

In the UI, open the slow stage and look at the summary of its tasks. Compare the median with the maximum for time and shuffle read size. A maximum of 20 GB next to a median of 100 MB is clear. Then find the key:

```python
events.groupBy("shop_id").count().orderBy(F.desc("count")).show(5)
```

### What AQE does for you

For sort merge and shuffled hash joins, adaptive execution finds a partition that is more than five times larger than the median **and** larger than 256 MB. It cuts the partition into pieces and joins each piece with a copy of the matching partition of the other side.

It does not help in every case. A `groupBy` or a window over one huge key stays in one task, because the result for a key must be computed in one place. And it does not see skew below its limits. You can lower `spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes`.

### Fix it by hand

Work through this list from the top. The first ones are the cheapest.

1. **Remove useless keys.** If null or `unknown` has no partner anyway, filter it out before the join, and add these rows later with a `union` if you need them.
2. **Broadcast the other side.** Without a shuffle, there is no skew.
3. **Aggregate first.** If you need sums, compute them for each key before the join.
4. **Treat the heavy keys alone.** Join the ten largest keys with a broadcast of just those rows, join the rest normally, and unite both results.
5. **Salt the key.**

### Salting

You add a random number to the key of the large side, so one key becomes many. The other side must then have a copy of each row for each number, or rows would lose their partner.

```python
SALTS = 16
salted = events.withColumn("salt", (F.rand(seed=7) * SALTS).cast("int"))
salts = spark.range(SALTS).select(F.col("id").cast("int").alias("salt"))
shop_copies = shops.crossJoin(salts)
joined = salted.join(shop_copies, on=["shop_id", "salt"]).drop("salt")
```

This program shows the effect on the largest partition:

```python
import zlib


def largest(keys, partitions=8):
    sizes = [0] * partitions
    for key in keys:
        sizes[zlib.crc32(key.encode()) % partitions] += 1
    return max(sizes)


rows = ["shop-1"] * 8000 + [f"shop-{n}" for n in range(2, 2002)]
salted = [f"{key}#{number % 16}" for number, key in enumerate(rows)]
print("rows:", len(rows), "ideal for each of 8 partitions:", len(rows) // 8)
print("largest without salt is over 8000:", largest(rows) > 8000)
print("largest with 16 salts is under 3000:", largest(salted) < 3000)
```

Output:
```text
rows: 10000 ideal for each of 8 partitions: 1250
largest without salt is over 8000: True
largest with 16 salts is under 3000: True
```

The price: the small side is 16 times as large. Salt only the heavy keys if you can. For a skewed aggregation, group first by key and salt, and then group the partial results by the key alone. For sums and counts, Spark already combines inside each partition, so this is rarely needed. It helps for things like exact distinct counts.

### Not every slow task is skew

If one task is slow but reads no more data than the others, the machine may be the problem, such as a failing disk. **Speculation** (`spark.speculation=true`) starts a second copy of slow tasks elsewhere and takes the first result. It does not help with skew, because the copy has the same amount of work. And it is dangerous for tasks with effects outside.

### Exercise

You join `clicks` (1 TB) to `users` (200 GB) with a left join on `user_id`. 30 percent of the clicks have no user id. The last task never ends. AQE is on. What do you do first, and why?

### Solution

The null keys all go to the same partition, and none of them can match. Split them off:

```python
known = clicks.where("user_id IS NOT NULL").join(users, "user_id", "left")
unknown = clicks.where("user_id IS NULL")
result = known.unionByName(unknown, allowMissingColumns=True)
```

The rows without an id never take part in the shuffle. `allowMissingColumns` fills the user columns with null. This gives the same result as before, and a third of the data does not move at all.

### Key points

- Skew means that a few keys hold most rows, so one task has most of the work. More machines do not help.
- Compare the median and the maximum of task time and size in the stage page.
- AQE splits large partitions in joins, but not in a group or a window.
- First remove useless keys, then broadcast, then treat heavy keys alone, and salt last.

### Questions

Question: One task out of 200 runs for an hour. Why will more executors not make the job faster?
Answer: One task runs on one core, and that task holds the heavy key, so new machines have nothing to take over. You must split the key, for example with a salt, broadcast the other side, or handle the key separately.

Question: How does salting work, and what does it cost?
Answer: A random number is added to the key of the large side, so its rows are spread over several partitions. Each row of the other side is copied once for each number, so that every pair still meets. The cost is this copied data and more complex code.

Question: Does adaptive execution solve skew completely?
Answer: No. It splits skewed partitions for joins, when they are above its limits. It cannot split one key in an aggregation or a window function, and it cannot help when the work for one key is not divisible.

Question: How do you tell skew from a slow machine?
Answer: Look at the amount of data for each task. With skew, the slow task reads far more than the median. With a slow machine, the amounts are similar and slow tasks are on the same executor. Speculation helps only in the second case.

## Memory, spill and lost executors
"Container killed for exceeding memory limits" is probably the most common failure in Spark. The first reaction is to double the memory. Sometimes that helps. Often a better cut of the data costs nothing.

### Where the memory goes

An executor with `spark.executor.memory=8g` uses its Java heap like this:

```python
heap = 8 * 1024
reserved = 300
unified = (heap - reserved) * 0.6
storage_safe = unified * 0.5
overhead = max(384, heap * 0.10)
cores = 4

print("shared by tasks and cache:", round(unified), "MB")
print("cache part that tasks cannot take:", round(storage_safe), "MB")
print("your objects and the rest:", round(heap - reserved - unified), "MB")
print("outside the heap:", round(overhead), "MB")
print("for each of", cores, "tasks, with no cache:", round(unified / cores), "MB")
```

Output:
```text
shared by tasks and cache: 4735 MB
cache part that tasks cannot take: 2368 MB
your objects and the rest: 3157 MB
outside the heap: 819 MB
for each of 4 tasks, with no cache: 1184 MB
```

The **unified** region is shared. Joins, sorts and aggregations use it, and so does the cache. If tasks need more, they push cached partitions out, but only down to the protected part.

The **overhead** is outside the heap. It holds network buffers, and also the **Python workers**. The cluster manager watches heap plus overhead. If the sum is too large, it kills the container.

The last line is the one to remember. More cores for each executor means less memory for each task.

### Spill

When a sort or a join does not fit into its share, Spark writes sorted parts to disk and merges them later. This is **spill**. The job goes on, only slower. The stage page shows "Spill (Memory)", the size of the data in memory, and "Spill (Disk)", the smaller size on disk. A little spill is harmless. Spill many times larger than the memory tells you that partitions are too big.

### Two different kinds of failure

| Message | Where | Typical reason |
|---|---|---|
| `java.lang.OutOfMemoryError: Java heap space` on an executor | in the heap | one huge row or group, a large `collect_list`, too much in one task |
| container killed, exit code 137 | outside the heap | Python functions, native libraries, too little overhead |
| the same error on the driver | driver | `collect`, `toPandas`, a too large broadcast, a plan with thousands of steps |

Each needs another fix. For the second kind, raising `spark.executor.memory` does not help. Raise `spark.executor.memoryOverhead` or set `spark.executor.pyspark.memory`.

### What to do, in order

1. Look for skew. If one task needs 30 GB and the others 1 GB, fix the skew.
2. Make each task smaller: more shuffle partitions, or a smaller `spark.sql.files.maxPartitionBytes` for reading.
3. Drop columns early, above all long texts and arrays.
4. Remove caches that are not needed.
5. Use fewer cores for each executor, so that each task gets more.
6. Then add memory.

### What happens when an executor is lost

Its tasks run again on other executors. But its **shuffle files** are gone too. The next stage tries to fetch them and gets a `FetchFailedException`. Spark then repeats the tasks of the earlier stage that made them. In the UI, you see a stage with a second attempt. If executors die again and again, the job seems to run in circles.

So a `FetchFailedException` is rarely a network problem. Look for the reason why the executor died, usually memory, in its log or in the events of the cluster. On machines that can be taken away at any time, let Spark move the files first, with `spark.decommission.enabled=true` and `spark.storage.decommission.enabled=true`.

### Garbage collection

The task table has a column "GC Time". If it is above ten percent of the task time, the Java process is busy cleaning memory. Many small objects are the usual reason, from RDDs or from UDFs. Built-in functions work on compact binary data and create few objects.

### Exercise

A stage does a sort merge join with a shuffle of 1.2 TB and 400 partitions. Executors have 16 GB and 8 cores. The stage page shows a median of 3 GB for each task and a lot of spill. No skew is visible. What do you change?

### Solution

Each task has 1.2 TB / 400 = 3 GB to sort. Its share of memory is about (16384 - 300) x 0.6 / 8, which is 1.2 GB. So every task spills. With `spark.sql.shuffle.partitions=8000`, each task gets about 150 MB and fits easily. The number of cores that work at the same time stays equal, and no memory has to be added. Also check whether all columns are needed in the join.

### Key points

- Tasks and cache share about 60 percent of the heap, and the tasks of an executor divide it.
- Spill is slow but safe. Much spill means that partitions are too large.
- Python workers use memory outside the heap, which is the overhead setting.
- Before adding memory, look for skew and raise the number of partitions.

### Questions

Question: A stage shows a lot of spill to disk. Why can raising the number of shuffle partitions help?
Answer: The same data is divided into more and smaller pieces, so each task has less to sort or join and can fit in memory. If one key is skewed, this does not help, because that key still goes to one task.

Question: An executor is killed with exit code 137, but the heap is half empty. What is the reason?
Answer: The container used more memory than allowed in total. The use outside the heap was too high, often by Python workers for UDFs or by native buffers. Raise the memory overhead or make the Python batches smaller, not the heap.

Question: What does a FetchFailedException usually mean?
Answer: A task could not read shuffle files from another executor, most often because that executor died. Spark repeats the stage that produced them. Find out why the executor was lost, which is usually a memory problem.

Question: How does the number of cores for each executor influence memory?
Answer: All tasks that run at the same time in an executor share its memory. With more cores, each task gets a smaller share and spills or fails sooner. With fewer cores, tasks have more room, but the fixed costs of an executor are spread over fewer tasks.

## Find the slow step in the Spark UI
"The job is slow" is not a diagnosis. Guessing leads to random settings. The Spark UI has the answer nearly always, if you go through it in a fixed order.

### Where to find it

While an application runs, the UI is on port 4040 of the driver, or behind a link of your platform. After the end, it is gone, unless the application wrote an event log. Turn it on and run the **history server**:

```properties
spark.eventLog.enabled=true
spark.eventLog.dir=s3a://logs.example.com/spark-events/
```

### The tabs

| Tab | Answers |
|---|---|
| Jobs | which action took the time, and were there gaps |
| Stages | which stage, and how its tasks differ |
| SQL / DataFrame | the final plan with row counts and sizes for each step |
| Storage | what is cached, and is it complete |
| Executors | dead executors, garbage collection, use of memory |
| Environment | the settings that are really active |

### A fixed order

1. **Jobs tab**: sort by duration. Is one job slow, or are there 300 small ones? Many small jobs often come from a loop with an action inside.
2. **Look for gaps** in the timeline. If no job runs for five minutes, the driver is busy: listing many files, planning a huge query, or running plain Python after a `toPandas()`. More executors do nothing here.
3. **Open the slowest stage.** Look at the summary table with the minimum, median and maximum.
4. **Open the SQL tab** for the same query, and find the step where the number of rows grows or the size is large.

### Read the task summary

This function applies the rules that you use with your eyes:

```python
def diagnose(stage):
    notes = []
    if stage["max_s"] > 5 * stage["median_s"]:
        if stage["max_mb"] > 5 * stage["median_mb"]:
            notes.append("skew: one task has far more data")
        else:
            notes.append("a slow machine or a retry, data is even")
    if stage["spill_mb"] > stage["median_mb"]:
        notes.append("spill: more partitions")
    if stage["median_s"] < 0.2 and stage["tasks"] > 2000:
        notes.append("too many tiny tasks")
    if stage["gc_s"] > 0.1 * stage["median_s"]:
        notes.append("garbage collection is high")
    return notes or ["tasks look healthy"]


base = {"tasks": 400, "median_s": 20, "max_s": 25, "median_mb": 128,
        "max_mb": 150, "spill_mb": 0, "gc_s": 1}
cases = {
    "A": {},
    "B": {"max_s": 1900, "max_mb": 9000},
    "C": {"median_mb": 2500, "max_mb": 2700, "spill_mb": 6000},
    "D": {"tasks": 90_000, "median_s": 0.1, "max_s": 0.4, "gc_s": 0},
}
for name, change in cases.items():
    print(name, diagnose(base | change))
```

Output:
```text
A ['tasks look healthy']
B ['skew: one task has far more data']
C ['spill: more partitions']
D ['too many tiny tasks']
```

If the tasks look healthy and the stage is still slow, there is simply too much work or there are too few cores. Then read less data, or use more machines.

### Symptoms and first steps

| What you see | Likely reason | First step |
|---|---|---|
| input of the scan is as large as the table | no pruning, `select *` | filter by the partition column, select columns |
| 90,000 tasks for 20 GB | small files | compact the source |
| two large `Exchange` steps around a join | sort merge join | broadcast, if one side is small |
| output rows of a join far above both inputs | keys repeat on both sides | check that keys are unique |
| the same scan three times | several actions without a cache | cache once, or write in between |
| tasks wait, "Scheduler Delay" is high | busy driver or cluster | fewer and larger tasks |
| `BatchEvalPython` takes most of the time | Python UDF | built-in function |

### Label your work

A UI with 40 jobs called "parquet at NativeMethodAccessorImpl" is hard to read. Give names in the code:

```python
spark.sparkContext.setJobDescription("load orders for 2026-05-01")
orders.write.mode("overwrite").parquet("stage/orders/")
```

### Change one thing at a time

Write down the duration and the size of the shuffle before the change. Then change one thing, run it with the same data, and compare. A setting that is copied from another job without a measurement stays in the config for years, and nobody dares to remove it.

A good order for improvements is: read less, shuffle less, cut evenly, then tune memory, and buy machines last.

### Exercise

A job takes 50 minutes. The Jobs tab shows three jobs of 4 minutes each. Between the second and the third job, there is a gap of 38 minutes. The executors are idle in this time. Name two possible reasons and how you check them.

### Solution

The work happens on the driver. First, the code may use plain Python or pandas there, for example `toPandas()` followed by a loop. Search the code between the two actions. Second, the driver may be listing hundreds of thousands of files or committing many output files. A thread dump of the driver in the Executors tab, taken two or three times, shows in which function it is. In both cases, more executors would only cost more.

### Key points

- Go from jobs to stages to tasks, and use the SQL tab for the rows of each step.
- Compare the median and the maximum of the tasks before you change any setting.
- Gaps between jobs mean that the driver is working and the cluster is waiting.
- Read less, shuffle less, cut evenly. Change one thing and measure.

### Questions

Question: A Spark job became slow over the last month. How do you investigate?
Answer: Compare an old and a new run in the history server: the input size, the slowest stage and its shuffle size. Then look at the task summary for skew or spill, and at the plan for a join that changed from broadcast to sort merge because a table grew. Fix that cause and measure again.

Question: What do you conclude if a stage has 100,000 tasks of 50 milliseconds each?
Answer: The data is cut into far too many pieces, often because the source has many small files or the number of shuffle partitions is too high. Starting and planning tasks costs more than the work. Compact the files or lower the number.

Question: The executors are idle, but the application still runs. Where is the time spent?
Answer: On the driver. It may list files, plan a very large query, collect data, or run normal Python code. Look at the gaps in the timeline and take a thread dump of the driver.

Question: Where do you see whether a filter really reduced the data that was read?
Answer: In the SQL tab, the scan step shows the size of files read, the number of files and the output rows. In the stage page, the input size shows the same. Compare it with the size of the table.

## Run Spark on a cluster
The job works on your laptop. Now it must run each night on 40 machines, with the right libraries, the right amount of memory, and no password in the code.

### Submit a job

```bash
spark-submit \
  --master k8s://https://cluster.example.com:6443 \
  --deploy-mode cluster \
  --name daily-revenue \
  --conf spark.kubernetes.container.image=registry.example.com/spark-jobs:1.8.2 \
  --conf spark.executor.instances=10 \
  --conf spark.executor.cores=4 \
  --conf spark.executor.memory=14g \
  --conf spark.executor.memoryOverhead=2g \
  --conf spark.driver.memory=4g \
  local:///app/revenue.py 2026-05-01
```

`local://` means that the file is already inside the image.

### Client or cluster mode

- **Client mode**: the driver runs where you typed the command. Good for a shell or a notebook. If that machine is closed, the job dies.
- **Cluster mode**: the driver runs inside the cluster. Use this for jobs in production.

### Where a setting comes from

The same setting can be given in three places. The strongest wins:

1. set in the code with `.config(...)` on the builder
2. given to `spark-submit` with `--conf`
3. in the file `spark-defaults.conf`

So values in the code cannot be changed from outside. Keep only what belongs to the logic there, such as the time zone or the overwrite mode. Sizes belong into the submit command. Settings such as the memory of an executor must be known before the start. Changing them later with `spark.conf.set` does nothing or gives an error.

### How large should executors be

Take machines with 16 cores and 64 GB. Leave one core and some memory for the system.

```python
machine_cores, machine_gb, machines = 16, 64, 10
cores_each = 5
per_machine = (machine_cores - 1) // cores_each
gb_each = (machine_gb - 4) / per_machine
heap = int(gb_each / 1.10)
total = per_machine * machines - 1

print("executors for each machine:", per_machine)
print("heap:", heap, "GB, overhead:", round(gb_each - heap, 1), "GB")
print("executors in total, one place kept for the driver:", total)
print("tasks at the same time:", total * cores_each)
```

Output:
```text
executors for each machine: 3
heap: 18 GB, overhead: 2.0 GB
executors in total, one place kept for the driver: 29
tasks at the same time: 145
```

Why about five cores? With one core each, you get many small processes, and each needs its own overhead and its own copy of every broadcast table. With 15 cores in one, tasks fight for memory, and garbage collection pauses hit all of them. Four or five is a good start. With heavy Python functions, take more overhead.

### Let the number grow and shrink

With **dynamic allocation**, Spark asks for more executors when tasks wait, and gives them back when they are idle:

```properties
spark.dynamicAllocation.enabled=true
spark.dynamicAllocation.minExecutors=2
spark.dynamicAllocation.maxExecutors=50
spark.dynamicAllocation.shuffleTracking.enabled=true
```

An executor with shuffle files that are still needed must not be removed. The last setting takes care of that where no external shuffle service exists, as on Kubernetes. Always set a maximum, or one bad query takes the whole cluster.

### Dependencies

Executors need the same Python packages as your code. The most reliable way is a container image that contains Spark, the packages and the job. Without containers, use `--py-files libs.zip` for your own modules and a packed virtual environment for packages. Java libraries, such as the Kafka source, come with `--packages`, and their version must fit your Spark and Scala version.

### Secrets and rights

Never put a password into the code or into `--conf`, because settings are shown in the UI. Let the cluster provide identities for storage (roles or service accounts), and read database passwords from a secret store or from environment variables that come from it. Limit who can open the UI, because plans can contain values from filters.

### Spark Connect

Normally, your program **is** the driver. With **Spark Connect**, a small client sends plans to a server, and the driver runs there:

```python
spark = SparkSession.builder.remote("sc://spark.example.com:15002").getOrCreate()
```

A crash of your notebook does not touch the server, and the client needs no Java. RDDs and `sparkContext` are not available on this path.

### Schedule it

Spark does not start itself at 2 a.m. An orchestrator such as Airflow does this. It passes the date, repeats the job after a failure and raises an alarm. Therefore the job must be safe to repeat: the same date in, the same partition replaced.

### Exercise

A teammate sets `.master("local[*]").config("spark.executor.memory", "32g")` in the code and starts it with `spark-submit --master yarn --deploy-mode cluster`. The cluster stays idle, and the job is slow. Explain.

### Solution

The code wins over the command line, so the master is `local[*]`. The whole job runs inside the driver process on one machine, and no executors are requested. The executor memory has no effect either. Remove both lines from the code, and pass them in the command.

### Key points

- Use cluster mode in production, so that the driver runs in the cluster.
- Settings in the code win over `--conf`, which wins over the defaults file. Keep sizes out of the code.
- Start with about four or five cores for each executor, and leave room for overhead.
- Put dependencies in an image and secrets in a secret store. The UI shows settings.

### Questions

Question: What is the difference between client mode and cluster mode?
Answer: It is the place of the driver. In client mode, it runs on the machine that submits the job, which suits interactive work. In cluster mode, it runs inside the cluster, so the job does not depend on that machine. Production jobs use cluster mode.

Question: Why not use one executor with all cores of the machine, or one executor for each core?
Answer: One huge executor suffers from long garbage collection and many tasks that compete for memory. Many tiny ones waste memory for overhead and hold many copies of broadcast tables. Four or five cores each is a common balance.

Question: What does dynamic allocation need to work safely?
Answer: It must not remove executors whose shuffle files are still needed. Either an external shuffle service keeps the files, or shuffle tracking keeps those executors alive. Set also a minimum and a maximum number of executors.

Question: How do you give a Spark job a database password?
Answer: Through the platform, for example a secret that is mounted or placed in an environment variable, or a call to a secret store. Not in the code, not in the arguments and not in the Spark settings, because those are visible in the UI and in logs.
