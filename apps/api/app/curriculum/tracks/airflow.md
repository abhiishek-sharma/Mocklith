---
title: Apache Airflow
group: data
summary: Schedule data pipelines that can fail, retry and run again safely.
aliases: Airflow, Airflow DAGs
---

# Basic

## Dags and tasks
Airflow runs pipelines that you describe in Python. A pipeline is a DAG, a directed acyclic graph: tasks with arrows between them and no loops. A task is one unit of work, such as copying a file or running a query. The arrows say what must finish before something else starts. Airflow starts tasks at the right time, runs them on workers, retries failures and shows the history in a web page. Think of it as the planner, not the engine that processes the data: let a database or a cluster do the heavy work. The DAG file is only a description, so real work belongs inside the tasks.

```python
from datetime import datetime

from airflow.sdk import dag, task  # Airflow 3; in version 2 use airflow.decorators


@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False)
def daily_sales():
    @task
    def extract() -> str:
        return "raw/sales.csv"

    @task
    def load(path: str) -> None:
        print(f"loading {path}")

    load(extract())


daily_sales()
```

Question: Why may the graph of tasks not contain a loop?
Answer: Each task waits for the tasks before it. In a loop, every task would wait for another one in the loop, so none of them could ever start.

## Runs, dates and catching up
Each run of a DAG has a logical date, which names the period or moment the run belongs to. It is not the time when the task really starts. Use it, and not the current time, to choose which data to process, so that a rerun next week handles the same day again. `start_date` is the first moment a run may exist. With `catchup=True`, Airflow creates a run for every schedule since then that has not run. This is useful for filling history and a nasty surprise if the start date is two years ago. Defaults and the exact meaning of the date changed between Airflow 2 and 3, so set `catchup` yourself and check a run.

```python
from datetime import datetime

from airflow.sdk import dag, task


@dag(schedule="0 2 * * *", start_date=datetime(2026, 1, 1), catchup=False)
def export_orders():
    @task
    def export(ds=None):
        # ds is the logical date as text. Check which day it names in your setup.
        print(f"exporting orders of {ds}")

    export()


export_orders()
```

Question: Why should a task use the run's logical date and not today's date to select data?
Answer: A retry or a rerun may happen days later. With the logical date it processes the same day as the first time, while today's date would select other data and leave a gap.

# Intermediate

## Tasks that can run twice
Networks fail and workers restart, so Airflow retries tasks and people rerun old days. A task should be idempotent: running it again for the same date leaves the same result as running it once. Plain inserts break this, because the second run adds the rows again. Replace the whole partition for that date, or delete and insert in one transaction, or merge by key. Set `retries` with a delay for errors that go away on their own, and a time limit so that a stuck task does not hold a slot forever. Keep each task to one step that can fail as a whole, so a retry does not repeat finished work.

```python
from datetime import timedelta

from airflow.sdk import task


@task(retries=3, retry_delay=timedelta(minutes=5), execution_timeout=timedelta(hours=1))
def load_day(ds=None):
    with connect() as db:  # commits at the end, rolls back on error
        db.execute("DELETE FROM daily_sales WHERE day = %s", (ds,))
        db.execute("INSERT INTO daily_sales SELECT * FROM staging_sales WHERE day = %s", (ds,))
```

Question: A task inserts rows, then the worker dies before it reports success. What happens on the retry, and how do you keep the data right?
Answer: The task runs again and would insert the same rows twice. Make it idempotent, for example by deleting that day's rows and inserting them again in one transaction.

## Passing small values between tasks
Tasks may run on different machines, so they cannot share variables or local files. XCom passes small values: the return value of one task is stored and given to the next. By default it is stored in the Airflow metadata database, so it is meant for things such as a path, an id or a row count, and not for a whole table. Large values slow the database down for every DAG. Put the data in object storage or a table and pass its address. Keep passwords out of XCom as well, since values can be seen in the web page. Use connections or a secrets backend for those.

```python
from airflow.sdk import task


@task
def export_table(ds=None) -> dict:
    path = f"exports/orders/{ds}.parquet"
    rows = write_parquet(path)
    return {"path": path, "rows": rows}


@task
def check(export: dict) -> None:
    if export["rows"] == 0:
        raise ValueError(f"no rows in {export['path']}")
```

Question: Why is it wrong to return a table of a million rows from one task to the next?
Answer: The value would be stored in Airflow's own database, which slows everything and can fail. Save the table in shared storage and return only its path.

# Advanced

## Why the top of a dag file must be light
Airflow reads every DAG file again and again to notice changes, and code at the top level runs on each read. A database query or a web request there runs every time, even when no pipeline is due. It slows the appearance of new runs, loads other systems, and if the call fails, the whole DAG disappears with an import error. Keep only the description at the top, and put imports of heavy libraries and all calls inside tasks. If the number of tasks depends on data, use dynamic task mapping: `expand` creates one task for each item while the run is in progress. The graph structure then stays the same between reads.

```python
from airflow.sdk import dag, task


@dag(schedule=None)
def process_files():
    # Wrong: files = list_bucket() here would run on every read of this file

    @task
    def find_files() -> list[str]:
        return list_bucket()

    @task(max_active_tis_per_dag=8)
    def process(path: str) -> None:
        print(path)

    process.expand(path=find_files())


process_files()
```

Question: A DAG file reads a list of customers from a database at the top level. Name two problems this causes.
Answer: The query runs every time Airflow reads the file, which loads the database and slows the reading of DAGs. And if the database is down, the file fails to import, so the DAG vanishes or keeps an old form.

## Sensors, slots and pools
A sensor is a task that waits for something, such as a file. In the default `poke` mode it holds a worker slot for the whole wait. Enough waiting sensors can fill every slot, and then the tasks they wait for can never start. Use `mode="reschedule"`, which frees the slot between checks, or a deferrable operator, which hands the wait to a separate triggerer process that can watch many at once. Always set a timeout. A pool solves a different problem: it limits how many tasks may use a shared system at the same time, across all DAGs. When tasks stay queued, check pool slots, the limits on the DAG and worker capacity in that order.

```python
from airflow.providers.standard.sensors.filesystem import FileSensor
from airflow.sdk import task

wait_for_file = FileSensor(
    task_id="wait_for_file",
    filepath="/data/incoming/{{ ds }}.csv",
    mode="reschedule",
    poke_interval=300,
    timeout=6 * 60 * 60,
)


@task(pool="warehouse", pool_slots=1)
def heavy_query():
    run_query()
```

Question: All worker slots are taken by sensors and nothing else moves. What happened, and how do you prevent it?
Answer: Sensors in poke mode keep their slot while they wait, and the tasks that would create the awaited data cannot get one. Use reschedule mode or deferrable sensors, and set timeouts.
