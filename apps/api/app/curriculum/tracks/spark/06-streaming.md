---
title: Structured Streaming
level: advanced
---

## Process data that never ends
New orders arrive all day in Kafka. A job that runs each night gives numbers that are up to a day old. You could run it every five minutes, but then you must remember which events were already handled, and what happens after a crash. **Structured Streaming** does this for you, with the DataFrame functions that you know.

### The idea: a table that grows

Think of the stream as a table to which rows are added all the time. You write a normal query on it. Spark runs it again and again on the new rows and updates the result. By default, it works in **micro-batches**: collect what is new, run a small job, save the progress, repeat.

```python
events = (
    spark.readStream.format("kafka")
    .option("kafka.bootstrap.servers", "kafka.example.com:9092")
    .option("subscribe", "shop.orders.events")
    .option("startingOffsets", "earliest")
    .option("maxOffsetsPerTrigger", 500_000)
    .load()
)

schema = "order_id STRING, city STRING, total DOUBLE, created_at TIMESTAMP"
orders = (
    events
    .select(F.from_json(F.col("value").cast("string"), schema).alias("o"))
    .select("o.*")
)

query = (
    orders.writeStream
    .format("parquet")
    .option("path", "clean/orders_stream/")
    .option("checkpointLocation", "checkpoints/orders_stream/")
    .trigger(processingTime="1 minute")
    .start()
)
query.awaitTermination()
```

Kafka gives `key` and `value` as bytes, so cast them first. `maxOffsetsPerTrigger` limits the size of one batch. Without it, the first batch after a long pause tries to read everything at once. `start()` returns immediately, and `awaitTermination()` keeps the program alive.

### Triggers

| Trigger | Behavior |
|---|---|
| none given | start the next batch as soon as the last one ends |
| `processingTime="1 minute"` | one batch each minute |
| `availableNow=True` | handle all that is there, in several batches, and stop |

The last one is very useful. You get the bookkeeping of a stream with the cost of a job that runs once an hour. Many teams need nothing faster.

### The checkpoint

The **checkpoint folder** is the memory of the query. Before each batch, Spark writes which offsets this batch will read. After the batch, it writes that the batch is done. After a crash, it looks here and repeats the batch that was not finished, with exactly the same offsets.

This model shows the logic:

```python
source = [f"order-{n}" for n in range(1, 8)]
planned, done, target = {}, set(), {}


def run_batch(batch, size, crash=False):
    if batch not in planned:
        start = planned[batch - 1][1] if batch else 0
        planned[batch] = (start, min(start + size, len(source)))
    start, end = planned[batch]
    target[batch] = source[start:end]
    if crash:
        return f"batch {batch}: wrote {target[batch]}, then crashed"
    done.add(batch)
    return f"batch {batch}: wrote {target[batch]}, done"


print(run_batch(0, 3))
print(run_batch(1, 3, crash=True))
print(run_batch(1, 99))
print("rows in target:", sum(len(rows) for rows in target.values()))
```

Output:
```text
batch 0: wrote ['order-1', 'order-2', 'order-3'], done
batch 1: wrote ['order-4', 'order-5', 'order-6'], then crashed
batch 1: wrote ['order-4', 'order-5', 'order-6'], done
rows in target: 6
```

The repeated batch reads the same rows, although a different size was asked for, and it replaces its earlier output. So the result is right. This needs two things: a source that can be read again, such as Kafka or files, and a sink that accepts a repeat without harm.

Rules for the folder: one for each query, on reliable storage, and never deleted without thinking. If it is lost, the query starts from the beginning or from the end, and you get repeats or gaps. Spark keeps the Kafka offsets here and does not commit them to a consumer group, so the usual Kafka tools do not show the lag.

### Output modes

- `append` (the default): only new rows that will never change again.
- `update`: only rows that changed in this batch.
- `complete`: the full result each time. Only for small aggregates.

### Write anywhere with foreachBatch

`foreachBatch` gives you each batch as a normal DataFrame, with its number:

```python
def upsert(batch, batch_id):
    batch.dropDuplicates(["order_id"]).createOrReplaceTempView("changes")
    batch.sparkSession.sql("""
        MERGE INTO shop.orders t USING changes s ON t.order_id = s.order_id
        WHEN MATCHED THEN UPDATE SET *
        WHEN NOT MATCHED THEN INSERT *
    """)


orders.writeStream.foreachBatch(upsert).option(
    "checkpointLocation", "checkpoints/orders_merge/").start()
```

A batch can be repeated after a crash, so `foreachBatch` gives **at least once**. The `MERGE` makes the repeat harmless. For other targets, save the `batch_id` with the data and skip a number that is already there.

### Change a running query

You may restart a query with new code if the state still fits. Changing a filter or adding a column to the output is normally fine. Changing the keys of a group, or the number of sources, is not possible with the old checkpoint. Then start a new query with a new folder, and plan how to fill the past.

### Exercise

New CSV files arrive in a folder about once an hour. You want each file loaded exactly once into a Parquet table, without a process that runs all day. Describe the query.

### Solution

Use `spark.readStream.schema(...).csv("landing/")` and write with `writeStream`, a checkpoint folder and `.trigger(availableNow=True)`. Start it every hour with a scheduler. The checkpoint remembers which files were read, so each run takes only the new ones and then stops. The Parquet sink keeps a log of finished batches, so a repeated batch does not produce rows twice for readers in Spark.

### Key points

- A stream is a table that grows. The query runs in small batches.
- The checkpoint folder stores the progress. Use one for each query and do not delete it.
- `availableNow` gives the bookkeeping of a stream at the price of a scheduled job.
- `foreachBatch` can repeat a batch, so write with a merge or check the batch number.

### Questions

Question: How does Structured Streaming recover after a crash?
Answer: It writes the offsets of each batch to the checkpoint before running it and marks the batch as done after it. On restart, it runs the unfinished batch again with the same offsets. With a sink that handles repeats, the result is the same as without the crash.

Question: What do you need for end to end exactly once results?
Answer: A source that can be replayed, a checkpoint on reliable storage, and a sink that is idempotent or transactional, such as a merge by key or a table format. Without the last one, a repeated batch writes rows twice.

Question: Why would you use trigger availableNow and not a normal batch job?
Answer: Spark tracks which files or offsets were handled, so each run reads only new data and nothing is missed or read twice. The cluster runs only for the time of the work. A batch job would need its own bookkeeping.

Question: Your stream restarted after a week and fails with memory problems in its first batch. What is the reason?
Answer: The first batch tries to read the full backlog of a week. Set maxOffsetsPerTrigger for Kafka or maxFilesPerTrigger for files, so that it is handled in several batches.

## Watermarks, windows and state
"Count the orders for each city in windows of ten minutes." To count, Spark must remember numbers between batches. This memory is the **state**. Late events make it hard: when can Spark forget the window from 9:00 to 9:10?

### Windows on event time

```python
counts = (
    orders
    .withWatermark("created_at", "15 minutes")
    .groupBy(F.window("created_at", "10 minutes"), "city")
    .count()
)
```

`F.window` puts each row into a window by the time in the **event**, not by the time of arrival. A third argument makes windows that overlap: `F.window("created_at", "10 minutes", "5 minutes")`. For groups that end after a pause, there is `F.session_window("created_at", "30 minutes")`.

### The watermark

`withWatermark("created_at", "15 minutes")` says: I accept that events are up to 15 minutes late. Spark takes the newest event time it has seen and subtracts 15 minutes. This line is the **watermark**. Windows that end before it are finished. Their state is removed, and later events for them are dropped.

```python
def minutes(text):
    hour, minute = text.split(":")
    return int(hour) * 60 + int(minute)


def clock(value):
    return f"{value // 60:02}:{value % 60:02}"


state, newest, watermark = {}, 0, 0
batches = [["09:02", "09:08"], ["09:14", "09:05"], ["09:31"], ["09:07", "09:33"]]
for batch in batches:
    for text in batch:
        start = minutes(text) // 10 * 10
        if start + 10 <= watermark:
            print("  dropped", text)
            continue
        state[start] = state.get(start, 0) + 1
        newest = max(newest, minutes(text))
    watermark = max(watermark, newest - 15)
    for start in [s for s in sorted(state) if s + 10 <= watermark]:
        print("  final", clock(start), state.pop(start))
    print("watermark", clock(watermark), "open", [clock(s) for s in sorted(state)])
```

Output:
```text
watermark 08:53 open ['09:00']
watermark 08:59 open ['09:00', '09:10']
  final 09:00 3
watermark 09:16 open ['09:10', '09:30']
  dropped 09:07
watermark 09:18 open ['09:10', '09:30']
```

Follow the second batch. The event of 09:05 arrives after the one of 09:14 and is still counted. After the third batch, the newest time is 09:31, so the watermark is 09:16. The window that began at 9:00 is final. The late event of 09:07 is dropped. The window from 9:10 stays open, because it ends at 9:20, after the watermark.

The watermark moves only when newer events arrive. If a topic becomes silent, the last windows stay open and are not written in `append` mode. This surprises people in tests.

### Which output mode

- `append` writes a window once, when it is final. The result comes late (window end plus the delay) but never changes. It is the only mode for plain files.
- `update` writes a window each time its number changes. It is fast, but the target must accept an update by key.

### Without a watermark

An aggregation without a watermark keeps **all** groups forever. The state grows, batches get slower, and one day the executors run out of memory. Each stateful step needs a limit: a watermark, or keys that are few by nature.

### Remove duplicates

```python
unique = (
    orders
    .withWatermark("created_at", "1 hour")
    .dropDuplicatesWithinWatermark(["order_id"])
)
```

Spark keeps the ids for one hour and drops repeats. This function exists since version 3.5. The older form, `dropDuplicates(["order_id", "created_at"])`, needs the time column in the key, so a repeat with another time is not found.

### Join two streams

Each side must be stored until a partner can come. So both sides need a watermark, and the condition needs a limit in time:

```python
views = views.withWatermark("viewed_at", "10 minutes")
clicks = clicks.withWatermark("clicked_at", "20 minutes")
matched = views.join(clicks, F.expr("""
    click_view_id = view_id
    AND clicked_at BETWEEN viewed_at AND viewed_at + INTERVAL 1 HOUR
"""), "left_outer")
```

A view without a click appears with nulls, but only after the time limit and the watermark have passed. Joining a stream with a normal table is simpler and needs no state. The table side is planned again for each batch, so changes in a Delta or Iceberg table become visible.

### Where the state lives

Each shuffle partition has its own state store on an executor, with a copy of the changes in the checkpoint folder. The number of shuffle partitions is therefore fixed when the query first starts. A later change of the setting is ignored until you begin with a new checkpoint.

For large state, use the RocksDB store, which keeps data on local disk and not in the Java memory:

```python
spark.conf.set(
    "spark.sql.streaming.stateStore.providerClass",
    "org.apache.spark.sql.execution.streaming.state.RocksDBStateStoreProvider")
```

For logic that windows cannot express, such as "raise an alarm if no heartbeat came for five minutes", version 4 has `transformWithState`, with your own state and timers.

### Watch a query

`query.lastProgress` and the Structured Streaming tab show the most important numbers: input rows per second, processed rows per second, the time for a batch, the watermark, and the number of rows in the state. If the input rate stays above the processed rate, the query falls behind. If the state only grows, look for a missing watermark.

### Exercise

A dashboard shows the number of rides for each five minutes. Phones can send up to two minutes late. The target table supports updates by key. Which watermark and output mode do you choose, and when is the window from 10:00 to 10:05 closed?

### Solution

Use a watermark of two minutes, a tumbling window of five minutes, and the `update` mode with a merge on the window start. So the number appears at once and is corrected with late events. The window closes when an event with a time of at least 10:07 has been seen. If the table did not support updates, `append` would write each window once, at that later moment.

### Key points

- State is what Spark remembers between batches. It must have a limit.
- The watermark is the newest event time minus the allowed delay. It closes windows and drops later events.
- `append` writes final windows once. `update` writes changes at once.
- The number of shuffle partitions of a stateful query is fixed in its checkpoint.

### Questions

Question: What is a watermark, and what two things does it do?
Answer: It is the newest event time seen so far minus the delay that you accept. It decides when a window is final, so that its result can be written and its state removed. And it lets Spark drop events that belong to windows that are already closed.

Question: A windowed count in append mode writes nothing for the last window. Is it broken?
Answer: No. The window is final only when the watermark passes its end, and the watermark moves only with newer events. When the stream goes silent, the last window waits.

Question: A streaming job gets slower each day until it fails. What is the likely cause?
Answer: State that grows without a limit, such as an aggregation, a duplicate check or a stream join without a watermark. Look at the number of state rows in the progress, add a watermark, and use the RocksDB store if the state is large by nature.

Question: How do you choose the delay for the watermark?
Answer: Measure how late events really arrive and take a value that covers nearly all, for example 99.9 percent. A longer delay gives more complete results but keeps more state and makes final results later. Handle the rest in a batch job if they matter.
