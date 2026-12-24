---
title: In depth
level: advanced
---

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

### Key points

- The query runs every time Airflow reads the file, which loads the database and slows the reading of DAGs.

### Questions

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

### Key points

- Sensors in poke mode keep their slot while they wait, and the tasks that would create the awaited data cannot get one.

### Questions

Question: All worker slots are taken by sensors and nothing else moves. What happened, and how do you prevent it?
Answer: Sensors in poke mode keep their slot while they wait, and the tasks that would create the awaited data cannot get one. Use reschedule mode or deferrable sensors, and set timeouts.
