---
title: First steps with Spark
level: basic
---

## What Spark does and when you need it
A Python script reads a file of sales with pandas and adds up the totals. The file grows from 1 GB to 500 GB. Now it no longer fits into memory, and one processor would need hours. You could split the file, start the script on twenty machines, and join the twenty results by hand. You would also have to handle a machine that dies in the middle. **Apache Spark** does all of this for you.

You write one program that describes what you want. Spark splits the data, sends work to many machines, moves data between them when needed, and repeats work that was lost.

### The parts of a running program

- The **driver** is the process that runs your program. It plans the work and collects results.
- The **executors** are processes on the machines of the cluster. They hold pieces of the data and do the work.
- The **cluster manager** gives machines to Spark. This can be Kubernetes, YARN or Spark's own simple manager, called standalone.

```text
your program = driver
    |  sends tasks, gets results
    +--> executor 1  (4 cores)   partitions 0 1 2 3
    +--> executor 2  (4 cores)   partitions 4 5 6 7
    +--> executor 3  (4 cores)   partitions 8 9 10 11
```

### Partitions and tasks

Spark cuts the data into **partitions**. A partition is a group of rows that is handled together on one machine. For each step of the work, Spark creates one **task** for each partition. One core runs one task at a time.

So the number of partitions limits how much can run at once. With 12 cores and 4 partitions, 8 cores have nothing to do. With 12 cores and 1200 partitions, each core handles 100 of them, one after the other.

This small program shows the idea without Spark. Each partition is counted alone, and then the parts are joined:

```python
from collections import Counter

rows = ["oslo", "rome", "oslo", "lima", "rome", "oslo", "lima", "oslo"]
partitions = [rows[0:3], rows[3:6], rows[6:8]]

partial = [Counter(part) for part in partitions]
for number, counts in enumerate(partial):
    print("task", number, dict(counts))

total = Counter()
for counts in partial:
    total.update(counts)
print("result", dict(sorted(total.items())))
```

Output:
```text
task 0 {'oslo': 2, 'rome': 1}
task 1 {'lima': 1, 'rome': 1, 'oslo': 1}
task 2 {'lima': 1, 'oslo': 1}
result {'lima': 2, 'oslo': 4, 'rome': 2}
```

The three tasks could run on three machines. Only the small partial results have to travel. Much of Spark's design is about keeping the second step small.

### What is in the box

Spark is written in Scala and runs on the Java virtual machine. You can use it from Python, Scala, Java, R and SQL. This course uses **PySpark**, the Python interface, because most data teams do. The main parts are:

| Part | Use |
|---|---|
| Spark SQL and DataFrames | tables with columns, the normal way to work |
| Structured Streaming | the same tables for data that never ends |
| MLlib | machine learning on large data |
| pandas API on Spark | code that looks like pandas and runs on Spark |
| RDD | the older, lower level below all of these |

Spark is not a database. It has no storage of its own. It reads from files, tables, databases or Kafka, computes, and writes the result somewhere else.

### When not to use it

A cluster has a price even when it works well. Starting takes time, tasks must be planned, and data moves over a network. For data that fits on one machine, a tool on one machine is usually faster and far simpler. With 5 GB of data, try a database, pandas or another library for a single machine first.

Spark is also wrong for looking up single rows, for answers within milliseconds, and for many small changes to single records. Use a database for those.

A good sign that you need Spark: the data is larger than the memory of a big machine, or the work takes hours on one machine and can be split.

### Exercise

A job has 3 executors with 4 cores each. A step has 30 partitions, and each task needs 10 seconds. How long does the step take at least? How long with 60 cores?

### Solution

There are 12 cores, so tasks run in groups of 12, 12 and 6. That is three rounds, about 30 seconds. With 60 cores, all 30 tasks run at the same time, so the step takes about 10 seconds, and 30 cores do nothing. More cores would not help. Only more and smaller partitions would.

### Key points

- The driver plans, the executors work, and the cluster manager provides machines.
- Data is split into partitions, and one task handles one partition on one core.
- Spark has no storage of its own. It reads, computes and writes.
- If the data fits on one machine, a simpler tool is often faster.

### Questions

Question: What are the roles of the driver and the executors?
Answer: The driver runs your program, builds the plan and sends tasks. The executors run the tasks and hold the data, including cached data. If an executor dies, its tasks run again elsewhere. If the driver dies, the application ends.

Question: You double the number of executors, and the job is not faster. Give a simple reason.
Answer: The number of tasks that can run at once is limited by the number of partitions. If the step has fewer partitions than cores, the new cores are idle. A single large partition or work on the driver also does not get faster with more machines.

Question: When would you not use Spark?
Answer: When the data fits on one machine, when you need single rows quickly, or when answers must come in milliseconds. The cost of starting, planning and moving data is then larger than the gain, and a database or a library for one machine is better.

## Install Spark and make a DataFrame
You do not need a cluster to learn Spark. The whole system runs on your laptop in one process, with the same code that later runs on a hundred machines.

### Install

Spark needs Java. Version 4 of Spark runs on Java 17 or newer. Then install the Python package in a virtual environment:

```bash
java -version
python -m venv .venv && source .venv/bin/activate
pip install pyspark
pyspark
```

The last command opens an interactive shell in which the variable `spark` already exists. For your own programs, you create it.

### The first program

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder
    .appName("first-steps")
    .master("local[4]")
    .getOrCreate()
)

orders = spark.createDataFrame(
    [(1, "Oslo", 120.0), (2, "Lima", 80.0), (3, "Oslo", 45.5)],
    schema="id INT, city STRING, total DOUBLE",
)
orders.show()
orders.printSchema()
spark.stop()
```

The **SparkSession** is the door to everything. `getOrCreate` returns the existing session if there is one. `master` says where to run: `local[4]` means on this machine with four threads, and `local[*]` takes all cores. On a real cluster, leave `master` out of the code and give it when you start the program. Then the same file runs in both places.

`show()` prints this:

```text
+---+----+-----+
| id|city|total|
+---+----+-----+
|  1|Oslo|120.0|
|  2|Lima| 80.0|
|  3|Oslo| 45.5|
+---+----+-----+
```

`printSchema()` prints the columns and types:

```text
root
 |-- id: integer (nullable = true)
 |-- city: string (nullable = true)
 |-- total: double (nullable = true)
```

### What a DataFrame is

A **DataFrame** is a table with named columns, and each column has a type. This description of names and types is the **schema**. It looks like a pandas DataFrame, but there are three big differences.

- The rows are spread over partitions on many machines. There is no row number and no fixed order, unless you sort.
- It cannot be changed. Each operation returns a **new** DataFrame.
- It is a plan and not data. The next lesson explains this.

```python
north = orders.where(orders.city == "Oslo")
print(orders.count(), north.count())
```

This prints `3 2`. The first DataFrame is still complete.

### Look at data without danger

| Call | What it does |
|---|---|
| `df.show(5, truncate=False)` | prints 5 rows with full text |
| `df.limit(100).toPandas()` | brings 100 rows as a pandas DataFrame |
| `df.count()` | counts all rows, reads all data |
| `df.columns`, `df.dtypes` | names and types, no work on the data |
| `df.describe().show()` | count, mean, smallest and largest value |
| `df.collect()` | brings **all** rows to the driver |

> `collect()` and `toPandas()` copy every row into the memory of the driver, which is one process. With large data, the driver runs out of memory and the whole application ends. Use `limit` first, or write the result to storage.

### Run it as a job

A shell is for trying. A job is a file that you hand to a cluster:

```bash
spark-submit --master "local[4]" --name daily-sales sales.py 2026-05-01
```

Everything after the file name goes to your program as arguments (`sys.argv`). A later lesson shows the settings for a real cluster.

While the program runs, open `http://localhost:4040` in a browser. This is the **Spark UI**. It shows each step, how long it took, and how much data moved. Get used to it early, because it is the main tool for finding problems.

### Two common problems at the start

- `JAVA_GATEWAY_EXITED`: Spark could not start Java. Check that `java -version` works and that the version is new enough.
- Hundreds of log lines hide your output. Call `spark.sparkContext.setLogLevel("WARN")` after creating the session.

### Exercise

Create a DataFrame `products` with the columns `name` (text), `price` (double) and `stock` (whole number) and three rows. Print the schema, and count the products with a stock of 0.

### Solution

```python
products = spark.createDataFrame(
    [("lamp", 25.0, 4), ("desk", 180.0, 0), ("chair", 60.0, 9)],
    schema="name STRING, price DOUBLE, stock INT",
)
products.printSchema()
print(products.where(products.stock == 0).count())
```

It prints the schema and then `1`. Giving the schema as text is short and exact. Without it, Spark would look at the values and choose `LONG` for the stock.

### Key points

- `SparkSession` is the start of each program. Do not fix the master in the code.
- A DataFrame has a schema, is spread over partitions, and never changes.
- `show` and `limit` are safe. `collect` and `toPandas` bring everything to the driver.
- The Spark UI on port 4040 shows what really happened.

### Questions

Question: A job works on a sample but crashes on the full data at a collect() call. Why?
Answer: collect copies every row from the executors to the driver, which is one process with limited memory. Write the result to storage, or reduce it by filtering or grouping before you collect.

Question: What is the difference between a pandas DataFrame and a Spark DataFrame?
Answer: A pandas DataFrame lives in the memory of one process, can be changed and has an ordered index. A Spark DataFrame is a plan over data that is split across machines. It is immutable, has no row order without a sort, and runs only when a result is needed.

Question: Why should you not write master("local[*]") into a job?
Answer: A master set in the code wins over the one given to spark-submit. The job would then run inside one process on the driver machine and ignore the cluster. Leave it out and pass it when you start the job.

## Lazy plans, jobs, stages and tasks
You write ten lines that read a huge file, filter it and add columns. All ten return at once. Then you write `count()`, and it takes five minutes. This is not a delay in one function. Spark waits on purpose.

### Transformations and actions

A **transformation** describes a new DataFrame: `select`, `where`, `withColumn`, `join`, `groupBy`. Spark only adds it to a plan. This is called **lazy**.

An **action** asks for a result: `count`, `show`, `collect`, or a write. Only then does Spark run the plan.

```python
from pyspark.sql import functions as F

orders = spark.read.parquet("orders/")                 # lazy
paid = orders.where(F.col("status") == "paid")         # lazy
small = paid.select("customer_id", "total")            # lazy
print(small.count())                                   # now it runs
```

You can see the same idea in plain Python with generators, which also do nothing until somebody asks:

```python
def read(rows):
    for row in rows:
        print("read", row)
        yield row


def big(rows):
    for row in rows:
        if row > 10:
            yield row


plan = big(read([5, 20, 30]))
print("plan is ready")
print("sum:", sum(plan))
```

Output:
```text
plan is ready
read 5
read 20
read 30
sum: 50
```

### Why waiting helps

Spark sees the whole plan before it starts. So it can change it. In the example, it reads only the columns `status`, `customer_id` and `total` from the file. It can also pass the filter to the reader, which skips parts of the file that cannot match. If Spark ran each line at once, it would load all columns of all rows first.

### Two surprises

**Errors come late.** A wrong column name is found at once, because Spark checks names while it builds the plan. But a problem in the data, such as a text that is not a number, appears at the action, maybe fifty lines further down.

**Each action starts from the beginning.** A DataFrame does not keep its result. This code reads the files twice:

```python
print(small.count())
small.write.mode("overwrite").parquet("paid/")
```

If you use a result several times, you can keep it with `cache()`. A later lesson explains when this pays.

### Jobs, stages and tasks

When an action runs, Spark creates a **job**. It cuts the job into **stages**. A stage is a chain of steps that each partition can do alone, without seeing other partitions. Reading, filtering and adding a column fit into one stage.

A `groupBy` is different. All rows of one city must come together, but they are in many partitions. So Spark has to move rows between machines. This is a **shuffle**, and it is the border between two stages.

```text
job: orders by city
  stage 1 (one task for each input partition)
      read -> filter -> count inside the partition -> write shuffle files
  ---------------------- shuffle ----------------------
  stage 2 (one task for each shuffle partition)
      read shuffle files -> add the parts -> write the result
```

Each stage has one **task** for each partition. So the words fit together like this: an application has jobs, a job has stages, and a stage has tasks. In the UI, you go down the same levels.

A step that works inside each partition is called **narrow**. A step that needs a shuffle is called **wide**.

| Narrow | Wide |
|---|---|
| `select`, `withColumn`, `where` | `groupBy`, `distinct`, `orderBy` |
| `union`, `coalesce` | most joins, `repartition` |
| `limit` within a partition | window functions |

### If a task fails

Spark knows how each partition was made, from which source and with which steps. This history is the **lineage**. If a machine dies, Spark repeats only the lost partitions on another one. By default, it tries a task four times. If the same task fails four times, the job stops, because the problem is then probably in the code or in the data.

This works only if your steps give the same result each time. A function that sends an email for each row will send some of them twice.

### Exercise

How many jobs does this code start, and which lines are lazy? How many times are the files read?

```python
events = spark.read.schema("user STRING, kind STRING").json("events/")
clicks = events.where("kind = 'click'")
print(clicks.count())
clicks.groupBy("user").count().show()
```

### Solution

The first two lines are lazy. With a given schema, even the read starts no work. `count()` and `show()` are actions, so there are at least two jobs. `show` may split its work into more jobs in the UI. The files are read twice, because each action starts from the source.

### Key points

- Transformations build a plan. Actions run it.
- Because Spark sees the full plan, it reads only the needed columns and filters early.
- Each action computes the plan again, unless you cache.
- A shuffle ends a stage. Each stage runs one task for each partition.

### Questions

Question: Why can Spark skip most columns of a file even if your first line reads the whole table?
Answer: Reading is lazy, so Spark first sees the full plan. It finds that only a few columns are used later and, with a columnar format such as Parquet, reads only those.

Question: What is the relation between jobs, stages and tasks?
Answer: An action starts a job. The job is cut into stages at each shuffle. Each stage has one task for each partition, and a task runs on one core.

Question: Your code logs "transformation finished in 20 ms" after a join of two huge tables. Is that good news?
Answer: No, it says nothing. The join is lazy, so only the plan was built. Measure the time of an action, or better, look at the stages in the UI.

Question: What does Spark do when an executor dies in the middle of a job?
Answer: It runs the lost tasks again on other executors. If shuffle files or cached partitions were lost, it computes them again from their lineage. The job goes on, only slower, unless a task fails too many times.
