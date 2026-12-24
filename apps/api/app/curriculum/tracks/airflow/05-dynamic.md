---
title: Dynamic and connected pipelines
level: intermediate
---

## One task for each item: dynamic mapping
Each night, a partner sends between 3 and 200 files. You want one task for each file, so that they run in parallel and a broken file can be repeated alone. But the graph is written before anybody knows how many files there are. **Dynamic task mapping** creates the copies while the run is going on.

### Expand

```python
@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False)
def process_files():
    @task
    def find_files(ds=None) -> list[str]:
        return list_bucket(f"incoming/{ds}/")

    @task(max_active_tis_per_dag=8)
    def load_file(path: str) -> int:
        return load(path)

    @task
    def summarize(rows: list[int]) -> None:
        print(f"{len(rows)} files, {sum(rows)} rows")

    summarize(load_file.expand(path=find_files()))


process_files()
```

`find_files` returns a list. `expand` creates one **mapped task instance** for each element. In the web page, it is still one task, shown as `load_file [12]`, and you can open it to see each copy with its own log and state.

`summarize` receives the results of all copies as a list, in the order of the input. This is the same idea as map and reduce.

The logic in plain Python:

```python
def find_files():
    return ["a.csv", "b.csv", "c.csv"]


def load_file(path):
    if path == "b.csv":
        raise ValueError("broken header")
    return len(path) * 10


states, results = {}, []
for index, path in enumerate(find_files()):
    try:
        results.append(load_file(path))
        states[index] = "success"
    except ValueError as error:
        states[index] = f"failed: {error}"
print(states)
print("summarize runs:", all(s == "success" for s in states.values()))
```

Output:
```text
{0: 'success', 1: 'failed: broken header', 2: 'success'}
summarize runs: False
```

One copy failed, the other two are done. After you fix the file, you clear only the copy with index 1. `summarize` waits for all copies, because of the default trigger rule.

### Fixed arguments with partial

Arguments that are the same for all copies go into `partial`:

```python
load_file.partial(table="orders", retries=3).expand(path=find_files())

BashOperator.partial(task_id="convert").expand(
    bash_command=["convert a.csv", "convert b.csv"])
```

Expanding over **two** lists creates every combination: 3 files and 2 formats give 6 copies. If you want pairs, build dictionaries and use `expand_kwargs`:

```python
@task
def plan() -> list[dict]:
    return [{"path": "a.csv", "table": "orders"},
            {"path": "b.csv", "table": "stores"}]


load_pair.expand_kwargs(plan())
```

You can only expand over a value that is a list or a dictionary. If a task returns a single text, the run fails with an error about an unmappable value.

### Names that people can read

Copies are numbered from 0. When number 137 fails, nobody knows which file that is. Give them a label:

```python
@task(map_index_template="{{ file_name }}")
def load_file(path: str) -> int:
    from airflow.sdk import get_current_context
    get_current_context()["file_name"] = path.split("/")[-1]
    return load(path)
```

### Several steps for each item

Often each file needs three steps. Map a whole **task group**:

```python
@task_group
def handle_file(path: str):
    publish(clean(download(path)))


handle_file.expand(path=find_files())
```

Now each file goes through its own chain, and a slow file does not hold back the others. If you mapped three single tasks one after the other, all downloads would have to finish before the first cleaning starts.

### Limits

- `max_map_length` limits the number of copies, 1024 by default. It protects the database and the scheduler.
- `max_active_tis_per_dag` limits how many copies of this task run at once over all runs. `max_active_tis_per_dagrun` does it for each run.
- An **empty list** creates no copy. The mapped task is skipped, and so is what follows it with the default rule. Decide whether "no files" is normal or an alarm.

For 50,000 tiny files, do not create 50,000 tasks. Starting a task costs more than handling a tiny file. Build groups of 500 files, and map over the 100 groups.

### Mapping or a loop in the file

```python
for table in ["orders", "customers", "stores"]:
    load_table.override(task_id=f"load_{table}")(table)
```

This loop runs when the file is **read**. Use it if the list is fixed and lives in the code. Each task has its own name and its own history. Use mapping if the list is known only during the run. Never do the loop over a list that comes from a database or a bucket at the top of the file.

### Exercise

A task returns a list of 12,000 customer ids. For each, a report must be made, which takes one second. Design the tasks, with at most 10 at the same time.

### Solution

```python
@task
def make_batches(ids: list[int], size: int = 300) -> list[list[int]]:
    return [ids[i:i + size] for i in range(0, len(ids), size)]


@task(max_active_tis_per_dag=10, retries=2)
def make_reports(batch: list[int]) -> int:
    for customer_id in batch:
        make_report(customer_id)
    return len(batch)


make_reports.expand(batch=make_batches(find_customers()))
```

This gives 40 copies of about five minutes each. With 10 at a time, it needs about 20 minutes. If one copy fails, 300 reports are repeated at most, so `make_report` must overwrite its file. For very long lists, store the ids in a table and pass ranges, not the ids themselves.

### Key points

- `expand` creates one task instance for each element of a list that is known only during the run.
- `partial` holds the fixed arguments, and `expand_kwargs` takes pairs of arguments.
- The next task gets the results as a list. An empty list means that the task is skipped.
- Group tiny items into batches, and limit how many copies run at once.

### Questions

Question: What is dynamic task mapping, and what did people do before?
Answer: It creates copies of a task during the run, one for each element of an earlier result. Before that, people read the list at the top of the DAG file, which changed the graph at each reading, or handled all items in one large task without separate retries.

Question: What happens if the list for expand is empty?
Answer: No copies are created, and the mapped task is marked as skipped. Tasks behind it with the default rule are skipped too. If an empty list is a problem, check it in the task before and fail there.

Question: One of 200 mapped copies fails. What do you have to repeat?
Answer: Only that copy. Clear it with its downstream tasks. The other 199 keep their results, and the task that collects the results runs once all copies are successful.

Question: When do you use a normal for loop in a DAG file and not expand?
Answer: When the list is fixed in the code and changes only with a new version, such as five tables. Each task then has its own name. expand is for lists that are known only at run time.

## Assets and dependencies between DAGs
The team for sales has a DAG that builds the table `orders`. The team for marketing has a DAG that needs it. Marketing starts at 5:00, because sales is "always done by 4:30". One day it is not. A time is a guess about another pipeline. Say what you really need instead.

### Assets

An **asset** is a name for a piece of data: a table, a file, a model. A task says that it updates the asset, and a DAG says that it depends on it.

```python
from airflow.sdk import Asset, dag, task

orders = Asset("s3://warehouse-example/sales/orders/")


@dag(schedule="0 3 * * *", start_date=datetime(2026, 1, 1), catchup=False)
def build_orders():
    @task(outlets=[orders])
    def load(): ...

    load()


@dag(schedule=[orders], start_date=datetime(2026, 1, 1), catchup=False)
def marketing_report():
    @task
    def report(): ...

    report()
```

When `load` succeeds, Airflow records an **asset event** and starts `marketing_report`. The two DAGs can be in different files and belong to different teams. They share only the name of the asset. The web page draws the graph of assets and DAGs. In Airflow 2, assets were called **datasets**, imported from `airflow.datasets`.

Airflow does not look into the table. The name is only a text, and the event means "this task succeeded", not "the data is good". So put your checks before or into the task that has the outlet.

### Several assets

```python
schedule=[orders, customers]                 # both were updated
schedule=(orders | customers)                # one of them was updated
schedule=(orders & (customers | stores))     # a combination
```

With a list, the DAG waits until **each** asset has at least one new event since its last run:

```python
class Consumer:
    def __init__(self, needs):
        self.needs, self.seen, self.runs = set(needs), {}, 0

    def event(self, asset):
        self.seen[asset] = self.seen.get(asset, 0) + 1
        if self.needs <= set(self.seen):
            self.runs += 1
            print(f"run {self.runs} uses {dict(sorted(self.seen.items()))}")
            self.seen = {}


report = Consumer(["orders", "customers"])
for asset in ["orders", "orders", "customers", "customers", "orders"]:
    report.event(asset)
```

Output:
```text
run 1 uses {'customers': 1, 'orders': 2}
run 2 uses {'customers': 1, 'orders': 1}
```

Two updates of `orders` led to one run. So a run is **not** the same as one update. If your report must handle each day, do not assume "one event, one day". Read the events:

```python
@task
def report(triggering_asset_events=None):
    for asset, events in triggering_asset_events.items():
        for event in events:
            print(asset, event.source_run_id, event.extra)
```

The task that produces the asset can add facts to the event, for example the day that it loaded, by yielding `Metadata(orders, {"day": ds})` from `airflow.sdk`.

### Time and data together

Sometimes you want "when the data is new, but at least each morning". `AssetOrTimeSchedule` from `airflow.timetables.assets` combines a timetable with assets.

An event can also come from outside Airflow. A system can send one through the REST API, and in version 3 an `AssetWatcher` can listen to a message queue.

### Other ways to connect DAGs

**Trigger another DAG.** The first DAG decides:

```python
from airflow.providers.standard.operators.trigger_dagrun import (
    TriggerDagRunOperator,
)

start_cleanup = TriggerDagRunOperator(
    task_id="start_cleanup",
    trigger_dag_id="cleanup",
    conf={"day": "{{ ds }}"},
    wait_for_completion=False,
)
```

This fits when the first DAG is in control and must pass values. The price: it must know the name of the other DAG.

**Wait for another DAG.** `ExternalTaskSensor` waits until a task in another DAG has succeeded for the **same logical date**. If the schedules differ, you must give the distance with `execution_delta`, or it waits for a run that never exists. This mistake is so common that you should check it first when such a sensor hangs.

| Way | Who decides | Good when |
|---|---|---|
| asset | the consumer says what it needs | teams are independent; the default choice |
| `TriggerDagRunOperator` | the producer | values are passed, or a child DAG is started many times |
| `ExternalTaskSensor` | the consumer waits | dates must match exactly |

### One large DAG or several

Put tasks in one DAG if they belong to one team, have one schedule and are always repeated together. Split them if the owners, the schedules or the times of change differ. A DAG with 800 tasks from five teams is hard to read, and nobody dares to deploy it. Fifty DAGs that depend on each other only by clock times are just as bad.

### Exercise

`daily_costs` needs the assets `orders` (updated each night) and `exchange_rates` (updated each hour). How often does it run with `schedule=[orders, exchange_rates]`? And with `|`? What would you choose?

### Solution

With the list, it needs a new event from both. `orders` comes once a night, so it runs once a day, and 24 updates of the rates are collected into one run. With `|`, each update of the rates starts a run, about 25 each day, most of them without new orders. The list is right here. The report should use the rates of the correct day from the table, and not simply the newest.

### Key points

- An asset is a name for data. A task lists it in `outlets`, and a DAG uses it as its schedule.
- An event means that the task succeeded. Airflow does not look at the data.
- Several updates can lead to one run, so read the events if each one matters.
- An `ExternalTaskSensor` looks for the same logical date, and hangs when the schedules differ.

### Questions

Question: Two DAGs of different teams depend on each other by fixed start times. What is the problem, and what is better?
Answer: The second one starts even if the first is late or failed, and reads incomplete data. If the first is early, time is wasted. Let the first update an asset and schedule the second on that asset, so it starts exactly when the data is ready.

Question: What is the difference between an asset schedule and TriggerDagRunOperator?
Answer: With an asset, the consumer declares what it needs, and the producer does not know its consumers. With the operator, the producer names the DAG to start and can pass values. Assets couple teams less, and the operator gives more control.

Question: An ExternalTaskSensor waits forever, although the other DAG is finished. Why?
Answer: It looks for a run with the same logical date. If the other DAG has a different schedule, no such run exists. Set execution_delta or a function that computes the right date, or use an asset.

Question: Does an asset event guarantee that the table has new and correct data?
Answer: No. It only says that a task with this asset as outlet has succeeded. Quality checks must run before that, so that the event is sent only for good data.
