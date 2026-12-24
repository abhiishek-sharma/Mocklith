---
title: Going further
level: intermediate
---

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

### Key points

- The task runs again and would insert the same rows twice.

### Questions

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

### Key points

- The value would be stored in Airflow's own database, which slows everything and can fail.

### Questions

Question: Why is it wrong to return a table of a million rows from one task to the next?
Answer: The value would be stored in Airflow's own database, which slows everything and can fail. Save the table in shared storage and return only its path.
