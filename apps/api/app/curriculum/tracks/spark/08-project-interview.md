---
title: Project and interview preparation
level: advanced
---

## Project: daily sales that can run twice
You will build a complete batch job for a shop chain. Each night it takes the raw sales of one day, cleans them, joins them with the stores, writes a clean table and a report, and refuses bad data. It must be possible to run any day again without damage.

### The plan

```text
landing/sales/2026-05-01/*.csv    raw files, never changed
clean/sales/day=2026-05-01/       typed, checked, one row for each sale
bad/sales/day=2026-05-01/         rows that were refused, with the original line
reports/revenue/day=2026-05-01/   revenue for each region and category
```

Each layer can be built again from the one before. The day is an argument of the job.

### Step 1: read with a contract

```python
SCHEMA = """
    sale_id STRING, store_id INT, category STRING,
    quantity INT, price DECIMAL(10,2), sold_at TIMESTAMP, _bad STRING
"""


def read_raw(spark, day):
    return (
        spark.read.schema(SCHEMA)
        .option("header", True)
        .option("columnNameOfCorruptRecord", "_bad")
        .csv(f"landing/sales/{day}/")
        .withColumn("day", F.lit(day).cast("date"))
        .cache()
    )
```

The schema is fixed, so a new column or a text in the price cannot slip in. The cache is needed for the check of `_bad`, and it also saves a second reading, because good and bad rows are written separately.

### Step 2: split good from bad

```python
def split(raw):
    ok = (
        F.col("_bad").isNull()
        & F.col("sale_id").isNotNull()
        & (F.col("quantity") > 0)
        & (F.col("price") >= 0)
    )
    ok = F.coalesce(ok, F.lit(False))
    good = raw.where(ok).drop("_bad").dropDuplicates(["sale_id"])
    return good, raw.where(~ok)
```

The line with `coalesce` matters. If `quantity` is null, the condition is null, and then neither `ok` nor `~ok` is true. The row would vanish from **both** outputs. With `coalesce`, each row goes to exactly one side.

You can prove this with SQL:

```sql
CREATE TABLE raw (id TEXT, quantity INTEGER);
INSERT INTO raw VALUES ('a', 2), ('b', NULL), ('c', 0);
SELECT count(*) AS good FROM raw WHERE quantity > 0;
SELECT count(*) AS bad_wrong FROM raw WHERE NOT (quantity > 0);
SELECT count(*) AS bad_right FROM raw WHERE NOT coalesce(quantity > 0, 0);
```

Output:
```text
good
1
bad_wrong
1
bad_right
2
```

### Step 3: the report

```python
def revenue(sales, stores):
    return (
        sales
        .join(F.broadcast(stores.select("store_id", "region")), "store_id", "left")
        .withColumn("region", F.coalesce("region", F.lit("unknown")))
        .groupBy("day", "region", "category")
        .agg(
            F.sum(F.col("quantity") * F.col("price")).alias("revenue"),
            F.count("*").alias("sales"),
        )
    )
```

There are a few thousand stores, so a broadcast avoids the shuffle of the sales. A sale from an unknown store stays visible as `unknown`, so the total is still right.

### Step 4: check, then publish

```python
def check(good_count, bad_count, limit=0.02):
    total = good_count + bad_count
    if total == 0:
        raise ValueError("no sales at all, did the files arrive?")
    if bad_count / total > limit:
        raise ValueError(f"{bad_count} of {total} rows are bad")


check(980, 20)
for counts in [(0, 0), (90, 10)]:
    try:
        check(*counts)
    except ValueError as error:
        print("stopped:", error)
```

Output:
```text
stopped: no sales at all, did the files arrive?
stopped: 10 of 100 rows are bad
```

An empty day is an error here. Without this check, an empty report would replace a good one.

### Step 5: put it together

```python
def main(spark, day):
    spark.conf.set("spark.sql.session.timeZone", "UTC")
    raw = read_raw(spark, day)
    good, bad = split(raw)
    write(bad, f"bad/sales/day={day}/")
    check(good.count(), bad.count())
    write(good.repartition(8), f"clean/sales/day={day}/")
    clean = spark.read.parquet(f"clean/sales/day={day}/").withColumn(
        "day", F.lit(day).cast("date"))
    write(revenue(clean, spark.read.parquet("clean/stores/")).coalesce(1),
          f"reports/revenue/day={day}/")
    raw.unpersist()


def write(df, path):
    df.drop("day").write.mode("overwrite").parquet(path)
```

Each write replaces exactly the folder of one day, so a repeat gives the same state. The bad rows are written **before** the check, so that somebody can look at them when the job stops. The column `day` is not stored in the files, because it is part of the folder name. The report reads the clean table again, so it does not repeat the cleaning and shows exactly what was stored.

### Step 6: run it and look

```bash
spark-submit --master "local[4]" sales.py 2026-05-01
spark-submit --master "local[4]" sales.py 2026-05-01
```

Run it twice on purpose. The second run must leave the same number of rows in every folder. If the clean folder has twice as many, a write uses `append`. Then open the UI, or the history server, and find the shuffle of `dropDuplicates`, the shuffle of the group, and the broadcast of the stores. The `repartition(8)` is one more shuffle that you asked for, to get eight files of a good size. Any other large exchange is a surprise that you should explain.

Now break it. Put a text into a price, and look for the row in the `bad` folder. Delete the raw folder of a day, and check that the job stops and that the old report is still there.

### Step 7: next steps

- Tests for `split` and `revenue` with ten rows each: a null quantity, a double sale, an unknown store.
- A loop over the last 30 days to fill the past, or better, an orchestrator that passes the date.
- A table format in place of plain folders, so that readers never see a folder in the middle of a write.

### Exercise

Sales arrive late: some files for May 1 come on May 3. Change the plan so that the numbers become right, and say what the readers of the report must know.

### Solution

Run the job each night not only for yesterday but also for the two days before. Because each run replaces the full day, this needs no new code, only three calls. A day is final after three nights. Add a column or a small table that shows when each day was last computed, so that readers know that recent numbers can still change.

### Key points

- Keep raw files unchanged, and make each later layer from the one before.
- One run handles one day and replaces that day, so it can be repeated.
- A condition can be null. Turn it into false, or rows vanish from both sides of a split.
- Check before you publish, and treat an empty input as an error.

### Questions

Question: How do you make a daily Spark job safe to run again?
Answer: The day is an argument, not the current date. The job reads only that day and replaces only the output of that day, with an overwrite of one partition or a merge by key. Then a second run gives the same result as the first.

Question: Why keep the raw files if you have a clean table?
Answer: Rules change and code has errors. With the raw files you can build the clean table again for any day. Without them, a mistake in the cleaning is permanent.

Question: A split into good and bad rows loses some rows. How can that be?
Answer: The condition is null for rows with missing values. where(cond) and where(~cond) both keep only true, so these rows are in neither part. Wrap the condition in coalesce with false, and check that both counts add up to the total.

## Spark questions that interviews repeat
Most Spark interviews circle around the same ten ideas. The difference between an average and a strong answer is a reason and a consequence. This lesson gives you both, together with the traps.

### Explain a query from code to cluster

A favorite opening: "What happens when I run this line?" Prepare this answer:

"The driver builds a logical plan, checks names and types, and optimizes it. Nothing runs until an action. Then the physical plan is cut into stages at each shuffle, and each stage gets one task for each partition. The tasks run on the cores of the executors. The first stage reads files, filters and combines partly. The shuffle moves rows by the hash of the key. The next stage finishes the aggregation, and the result goes to storage or to the driver."

If you can add where it usually gets slow (shuffle, skew, small files), you have answered the next three questions too.

### Pairs that people mix up

| Pair | Difference |
|---|---|
| `repartition` and `coalesce` | full shuffle and even pieces; no shuffle, only fewer |
| `cache` and `checkpoint` | keeps the lineage; cuts it and writes to storage |
| `groupByKey` and `groupBy` | RDD, moves everything; DataFrame, combines first |
| broadcast join and broadcast variable | a join strategy; a value for your functions |
| `rank` and `dense_rank` | gap after a tie; no gap |
| partition in memory and on storage | a piece for a task; a folder |
| pushdown and pruning | skip row groups; skip folders |
| executor memory and overhead | the Java heap; everything outside, also Python |

### True or false

- "Spark is fast because it works in memory." Partly. Shuffles write to disk, and data is normally not kept between steps. It is fast because of the optimizer, code generation, column formats and many cores. Memory helps when you cache.
- "More partitions are always better." False. Tiny tasks cost more to plan than to run.
- "`count()` on Parquet reads everything." False. Row counts are in the footers, so a plain count reads almost nothing.
- "A `limit(10)` is always cheap." Not after a sort or an aggregation, because these need all the data first.
- "`orderBy` before a write gives sorted files." The files follow the order, and each file covers a range. Reading them later gives no promise about the order.
- "Python makes DataFrame code slow." False, as long as you use built-in functions, because the work happens in the executors' Java process. UDFs are the exception.

### Small tasks at the whiteboard

**The top three products for each category.** Aggregate, number the rows, filter:

```sql
CREATE TABLE sales (category TEXT, product TEXT, amount INTEGER);
INSERT INTO sales VALUES
  ('home', 'lamp', 5), ('home', 'desk', 9), ('home', 'lamp', 3),
  ('home', 'chair', 2), ('garden', 'hose', 4), ('garden', 'rake', 7);
SELECT category, product, total FROM (
  SELECT category, product, sum(amount) AS total,
         row_number() OVER (
           PARTITION BY category ORDER BY sum(amount) DESC, product) AS nr
  FROM sales GROUP BY category, product
) AS t
WHERE nr <= 2
ORDER BY category, nr;
```

Output:
```text
category | product | total
garden | rake | 7
garden | hose | 4
home | desk | 9
home | lamp | 8
```

Say aloud what happens with ties, and that `rank` would keep both. The sum in the window is allowed, because windows are computed after the grouping.

**Sessions from clicks.** A new session starts after 30 minutes without a click. Use `lag` to get the time before, mark a 1 when the gap is larger, and build a running sum of these marks. The sum is the number of the session:

```python
w = Window.partitionBy("user").orderBy("at")
sessions = (
    clicks
    .withColumn("before", F.lag("at").over(w))
    .withColumn("new", F.when(
        F.col("before").isNull()
        | (F.unix_timestamp("at") - F.unix_timestamp("before") > 1800), 1
    ).otherwise(0))
    .withColumn("session", F.sum("new").over(w))
)
```

### If you do not know

Say what you would look at. "I do not remember the setting, but I would open the stage page and compare the median and the maximum of the tasks" is a much better answer than an invented name.

### Exercise

An interviewer asks: "This job takes two hours. You may change one line." Which line do you improve, and why?

```python
logs = spark.read.json("logs/")
bad = logs.where(is_error_udf("message"))
bad = bad.repartition(1000)
top = bad.groupBy("service").count().orderBy(F.desc("count"))
top.coalesce(1).write.csv("top/")
```

### Solution

The best single change is the filter. Replace the UDF by a built-in condition, for example `F.col("message").contains("ERROR")`. All rows then stay in the Java process. Then name the other problems: the JSON has no schema, so it is read twice; the `repartition(1000)` is a useless shuffle before a group that shuffles again; and the logs should be stored as Parquet with a folder for each day. The interviewer wants to hear that you see all of them and can put them in order.

### Key points

- Prepare one clear answer for the way from code to tasks.
- Give a reason and a consequence with every definition.
- For ranking tasks: aggregate, number the rows, filter, and mention ties.
- If you do not know a detail, explain how you would find it.

### Questions

Question: Explain in a few sentences what happens when you call an action.
Answer: Spark optimizes the logical plan and creates a physical plan. It cuts the plan into stages at shuffles and creates a task for each partition. The driver sends the tasks to the executors. Results go to storage or back to the driver.

Question: Is it true that Spark keeps all data in memory?
Answer: No. Data flows through the steps of a stage, shuffles write files to disk, and large sorts spill. Data is kept in memory only when you cache it, and then the rest goes to disk by default.

Question: How would you find sessions with a pause of 30 minutes in click data?
Answer: Use lag over a window for each user, ordered by time, to get the click before. Mark a click as the start of a new session when the gap is above 30 minutes or there is none before. A running sum of the marks gives a session number.

Question: Why can a count on a Parquet table be very fast?
Answer: Each file stores the number of rows for its row groups in the footer. Spark reads only this metadata for a plain count. With a filter on a normal column, it must look at data, except for row groups that the statistics exclude.

## Spark scenarios with full answers
In these questions, you get symptoms and must find the cause, or you get a goal and must design. A good answer has the same form each time: what I would look at, what I expect to find, what I would change, and how I check that it worked.

### Scenario 1: slow since Monday

"A join job took 12 minutes for a year. Since Monday it needs 90 minutes. The code did not change."

**Look**: Compare Friday and Monday in the history server. The input is almost the same. The SQL tab shows a `BroadcastHashJoin` on Friday and a `SortMergeJoin` on Monday.

**Cause**: The small table has grown just above the limit of 10 MB, so Spark now shuffles both sides.

**Change**: Add `F.broadcast(small)`, because the table is still far below what the executors can hold. Or raise the limit for this job.

**Check**: The plan shows the broadcast, and the shuffle of the large side is gone. Add a note on the size of the table, so that the next growth does not surprise you.

### Scenario 2: copy a whole database each night

"We want all 400 tables of our shop database in the data lake each morning. How do you load them?"

Do not read all tables fully each night. Split them into groups. Small tables: a full copy that replaces the old one. Large tables with a reliable change column: read only changed rows, and merge by key. Large tables with deletes: use change data capture, because a change column never shows deleted rows. Limit the number of connections with `numPartitions` and a limited number of tables at the same time. Keep a small table with the last loaded value for each source, and write it only **after** the merge has succeeded.

### Scenario 3: exact counts of users

"Show the number of different users for each day, and for any range of days that somebody picks."

The trap: you cannot add daily numbers. A user who comes on two days would count twice.

```python
days = {"mon": {"amy", "ben"}, "tue": {"ben", "cy"}, "wed": {"amy"}}
added = sum(len(users) for users in days.values())
true = len(set().union(*days.values()))
print("added daily counts:", added)
print("different users:", true)
```

Output:
```text
added daily counts: 5
different users: 3
```

If a small error is fine, store a **sketch** for each day. This is a small summary that can be merged. Spark has `hll_sketch_agg` to build one, `hll_union_agg` to merge them, and `hll_sketch_estimate` to read the number. A range of 90 days then merges 90 small rows. If the number must be exact, store one row for each user and day, and count over that much smaller table.

### Scenario 4: the lake is full of tiny files

"Queries on the event table take minutes, even for one hour of data. A stream writes to it every 30 seconds."

Each batch writes at least one file for each partition. That gives thousands of files each day. Three changes help. Ask whether anyone needs data after 30 seconds, and use a trigger of 5 or 10 minutes if not. Compact finished days, with `OPTIMIZE` in a table format or a job that rewrites one folder. And check the partition columns: a folder for day and hour and country is probably too fine. To check, compare the number of files for a day and the planning time before and after.

### Scenario 5: numbers do not match

"Finance has 1,204,000 for April, and your report has 1,198,500."

Do not begin with the code. Agree on the definition first: with tax or without, order date or payment date, cancelled orders, time zone. Then cut the problem in halves. Compare for each day. If one day differs, compare for each store on that day. Then compare single orders with a `left_anti` join in both directions. Typical findings: a time zone moves the last hour of a month, a join with a missing partner drops rows, a join with double keys adds rows, or a bad cast made nulls that `sum` ignores. At the end, add a check to the job, so that this difference cannot return without notice.

### Scenario 6: choose the tool

"We have 20 GB for each day. Do we need Spark?"

20 GB for a day fits on one good machine, and a database for analysis or a library for a single machine will probably do. Ask what grows, how much history a query needs, and what the team can run. If they need joins over three years, that is 20 TB, and Spark or a warehouse makes sense. An honest "not yet" is a strong answer.

### Exercise

"A nightly job fails about once a week with a lost executor and `FetchFailedException`. A restart always works." Write your answer in the form look, cause, change, check.

### Solution

**Look**: the reason why the executor was lost, in the cluster events, and the size of the tasks in that stage. **Cause**: probably memory. On days with more data, some tasks go over the limit, the container is killed, and its shuffle files are gone. A restart may work because the tasks are placed differently. **Change**: more shuffle partitions so that each task is smaller, and more overhead if Python functions are used. If machines are taken away by the provider, use stable machines for the driver and turn on decommissioning. **Check**: the maximum memory and the spill of that stage on a day with much data, not only that the job is green for one night.

### Key points

- Answer in four parts: look, cause, change, check.
- When the code did not change, the data did. Compare two runs.
- Distinct counts cannot be added. Store sketches or one row for each user and day.
- When numbers differ, agree on the definition first and then cut the problem in halves.

### Questions

Question: A job is slower although neither code nor input size changed much. What is a typical reason?
Answer: A plan that flipped. A table grew above the broadcast limit, so the join is now a sort merge join, or a key became skewed. Compare the final plans and task summaries of a good and a bad run.

Question: Why can you not compute monthly active users from daily active users?
Answer: The same user appears on several days and would be counted several times. You need the set of users for the month, either exactly from a table with one row for each user and day, or approximately with sketches that can be merged.

Question: How do you load only changed rows from a source table, and what do you miss?
Answer: Save the highest value of a change column from the last successful run and read rows above it, then merge by key. You miss deleted rows, and rows whose change time is set late. Read a small overlap again, and use change data capture if deletes matter.

Question: Two reports show different totals for the same month. What are your first steps?
Answer: Agree on the definition: dates, time zone, tax and cancelled orders. Then narrow it down by day, by store and by single order with anti joins in both directions. Look for lost rows after inner joins, repeated keys and null values from bad casts.
