---
title: The basics
level: basic
---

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

### Key points

- Each task waits for the tasks before it.

### Questions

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

### Key points

- A retry or a rerun may happen days later.

### Questions

Question: Why should a task use the run's logical date and not today's date to select data?
Answer: A retry or a rerun may happen days later. With the logical date it processes the same day as the first time, while today's date would select other data and leave a gap.
