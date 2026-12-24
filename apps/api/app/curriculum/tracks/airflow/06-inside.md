---
title: Inside Airflow
level: advanced
---

## The processes and the life of a task
When something is stuck, you must know which process is responsible. Airflow is not one program. It is a group of processes that work together through one database.

### Who does what

| Process | Work |
|---|---|
| DAG processor | reads the DAG files and stores a description of each DAG in the database |
| scheduler | creates runs, decides which tasks can start, hands them to the executor |
| executor | a part of the scheduler; knows how to start a task, for example as a pod |
| worker | runs the code of a task |
| triggerer | watches the waits of deferred tasks |
| API server | serves the web page and the REST API |
| metadata database | holds DAGs, runs, states, XComs, connections |

```text
DAG files --> DAG processor --> database <--> scheduler --> executor --> worker
                                   ^                                       |
                                   +-------- API server <------------------+
                                                 ^
                                              browser
```

In **Airflow 3**, workers never talk to the database. They ask the API server, for example for a connection or an XCom, and report their state there. So a task cannot damage the database, and workers can run in another network. In Airflow 2, the web page came from a process called webserver, workers had full access to the database, and the scheduler usually read the DAG files too. If old code opens a session on the metadata database inside a task, it stops working in version 3.

### The way of one task

1. The **DAG processor** reads `daily_sales.py`, runs its top level code and stores the structure as JSON. It never keeps your Python objects.
2. The **scheduler** sees that the next run is due and creates a DAG run with a task instance for each task.
3. It checks each task instance: are the upstream tasks finished as the trigger rule wants? If yes, the state becomes `scheduled`.
4. It checks the limits: pool, DAG, task, total. If there is room, the state becomes `queued`, and the **executor** gets it.
5. A **worker** takes it, loads the DAG file again to get your function, and reports `running`.
6. It fills the templates, runs the code, sends the log, stores the return value as an XCom, and reports `success` or `failed`. While it runs, it sends heartbeats.
7. The scheduler sees the new state and goes back to step 3 for the next tasks.

Two facts follow from this. The DAG file is executed in several places, by the processor and by each worker, so all of them need the same packages. And there is a little time between two tasks, because the state must travel through the database and the scheduler.

### A scheduler in thirty lines

```python
needs = {"extract": [], "clean": ["extract"], "report": ["clean"],
         "archive": ["extract"]}
state = {task: "none" for task in needs}
slots = 1


def loop():
    for task, upstream in needs.items():
        if state[task] == "none" and all(state[u] == "success" for u in upstream):
            state[task] = "scheduled"
    free = slots - sum(s == "queued" for s in state.values())
    for task in [t for t, s in state.items() if s == "scheduled"][:free]:
        state[task] = "queued"


def worker():
    for task, value in state.items():
        if value == "queued":
            state[task] = "success"
            return task


for round_number in range(1, 5):
    loop()
    waiting = [t for t, s in state.items() if s == "scheduled"]
    print(f"round {round_number}: ran {worker()}, waiting for a slot {waiting}")
```

Output:
```text
round 1: ran extract, waiting for a slot []
round 2: ran clean, waiting for a slot ['archive']
round 3: ran report, waiting for a slot ['archive']
round 4: ran archive, waiting for a slot []
```

With one slot, `archive` waits, although its conditions are met since round 2. That is exactly the state `scheduled`. In round 3, `report` was even taken first, because it comes earlier in the list. Real Airflow uses priorities for this decision, as a later lesson shows.

### More than one scheduler

You can run several schedulers at the same time. They share the work through row locks in the database. If one dies, the others go on. This needs PostgreSQL or a current MySQL. With only one scheduler, nothing new starts while it is down. Tasks that already run on separate workers can continue.

### If a part is down

| Down | Effect |
|---|---|
| scheduler | nothing new starts; running tasks go on |
| DAG processor | changes in files are not seen; known DAGs still run |
| triggerer | deferred tasks wait |
| API server | no web page; in version 3 tasks also cannot report, so work stops |
| database | everything stops |

### The database is the heart

All processes depend on it. So use PostgreSQL with backups, keep it in the same network, and do not read it directly with reports. For questions about runs, use the REST API: `GET /api/v2/dags/daily_sales/dagRuns` in version 3, `/api/v1/` in version 2.

Each process keeps several connections. With many of them, put PgBouncer in front of PostgreSQL.

### Exercise

You change a DAG file and add a task. The web page shows the new task. But when it runs, the log says that the task does not exist in the DAG. Explain what happened.

### Solution

The DAG processor has the new file and stored the new structure, so the web page and the scheduler know the task. The worker has an older copy of the file and cannot find the function. The code was not delivered to all places at the same time. Use one way of delivery for all processes, such as one image or one git version. In version 3, versioned DAG bundles solve this, because the worker loads the version of the code that belongs to the run.

### Key points

- The DAG processor reads files, the scheduler decides, the executor starts, the worker runs.
- All state is in the metadata database. In version 3, workers reach it only through the API server.
- The DAG file is executed by the processor and again by each worker.
- Several schedulers can run together for safety.

### Questions

Question: What does the scheduler do in its loop?
Answer: It creates DAG runs that are due, checks for each task instance whether its upstream conditions are met, applies the limits of pools and DAGs, and hands ready tasks to the executor. It also notices finished tasks and tasks that lost their heartbeat.

Question: What changed for workers in Airflow 3?
Answer: They have no direct access to the metadata database any more. They talk to the API server for connections, variables, XComs and states. This is safer and allows workers in other networks, but code that used a database session inside tasks must be changed.

Question: The scheduler was down for an hour. What happened to the tasks?
Answer: Tasks that were already running on separate workers could go on. No new task was started and no new run was created. After the restart, the scheduler continues, and the due runs are created, depending on catchup.

Question: Why does a worker need the DAG file if the structure is already in the database?
Answer: The database holds only a description, such as names, dependencies and arguments, but not your Python code. To run a task, the worker loads the file and gets the real function or operator.

## Executors: where tasks run
The scheduler decides **what** starts. The **executor** decides **how** and **where**. You choose it once in the configuration, and your DAGs do not change.

### The choices

| Executor | Tasks run | Good for |
|---|---|---|
| `LocalExecutor` | as processes next to the scheduler | learning, small teams on one machine |
| `CeleryExecutor` | on a fixed group of workers, through a queue | many short tasks |
| `KubernetesExecutor` | each in its own pod | isolation, very different needs |
| `EdgeExecutor` (provider) | on machines in other places, over HTTP | a second site, a factory |

```ini
[core]
executor = CeleryExecutor
```

Each setting can also be given as an environment variable: `AIRFLOW__CORE__EXECUTOR=CeleryExecutor`, with two underscores between the parts.

### LocalExecutor

There is nothing else to run. The scheduler starts a process for each task. The limit is the machine. If the machine fails, all fails. It is a very reasonable start for a team with some dozens of DAGs whose heavy work happens in a database.

### CeleryExecutor

Workers are processes that wait for work all the time. The scheduler puts a message into a **broker** (Redis or RabbitMQ), and a free worker takes it. Starting a task is fast, because the worker already runs.

`worker_concurrency` is the number of tasks for each worker, 16 by default. All tasks on a worker share its memory and its Python packages. One greedy task can hurt 15 others.

With **queues**, you send tasks to special workers:

```python
@task(queue="big_memory")
def train(): ...
```

```bash
airflow celery worker --queues big_memory
```

If no worker listens to the queue of a task, the task stays in `queued`, until Airflow gives up on it after `task_queued_timeout`, ten minutes by default. A typing error in the name is enough.

### KubernetesExecutor

Each task gets a new pod, which ends with the task. Nothing runs when nothing is due. Each task can have its own image and its own limits:

```python
from kubernetes.client import models as k8s

resources = k8s.V1ResourceRequirements(
    requests={"cpu": "2", "memory": "8Gi"}, limits={"memory": "8Gi"})
container = k8s.V1Container(name="base", resources=resources)


@task(executor_config={
    "pod_override": k8s.V1Pod(spec=k8s.V1PodSpec(containers=[container]))})
def train(): ...
```

The container must have the name `base`, because this is the container that Airflow uses for the task.

The price is the start: scheduling a pod, loading an image and starting Python take from some seconds to a minute or more. For a task of ten minutes, this does not matter. For 1,000 tasks of two seconds each, it matters very much.

When the pod is gone, its log is gone too. So **remote logging** to object storage is required here.

### Compare the start costs

```python
def total_minutes(tasks, seconds_each, start_cost, parallel):
    return round(tasks * (seconds_each + start_cost) / parallel / 60, 1)


loads = [("many short tasks", 2000, 3), ("few long tasks", 40, 900)]
for name, tasks, seconds in loads:
    print(name)
    print("  celery:    ", total_minutes(tasks, seconds, 1, 32), "minutes")
    print("  kubernetes:", total_minutes(tasks, seconds, 25, 32), "minutes")
```

Output:
```text
many short tasks
  celery:     4.2 minutes
  kubernetes: 29.2 minutes
few long tasks
  celery:     18.8 minutes
  kubernetes: 19.3 minutes
```

The numbers are only examples, but the relation is real.

### Two at the same time

Since version 2.10, you can configure several executors, and in version 3 this replaces the older mixed ones:

```ini
[core]
executor = CeleryExecutor,KubernetesExecutor
```

The first is the default. A single task can choose another: `@task(executor="KubernetesExecutor")`. So short tasks run on ready workers, and the few heavy ones get their own pod.

### Executor or operator

Two things with "Kubernetes" in the name are often mixed up in interviews.

- The **KubernetesExecutor** decides that each Airflow task runs in a pod. The pod contains Airflow and your DAG code.
- The **KubernetesPodOperator** is one task that starts a pod with **any** image, which does not need Airflow or even Python. It works with every executor.

With a fixed Celery worker and a pod operator, the worker only watches the pod. In the deferrable form, it does not even hold a slot.

### Exercise

A team has 300 DAGs. Most tasks run SQL in a warehouse for 10 to 60 seconds. Five tasks each night train models and need 60 GB of memory. The team has a Kubernetes cluster. Which setup do you suggest?

### Solution

Use the `CeleryExecutor` with a few workers for the SQL tasks, because they are many, short and need little memory. Run the five training tasks as pods, either with `executor="KubernetesExecutor"` or with a `KubernetesPodOperator` and an own image. So no Celery worker needs 60 GB. The workers themselves can run in the Kubernetes cluster and grow with the length of the queue.

### Key points

- The executor decides where tasks run. The DAG code stays the same.
- Celery starts tasks fast on shared workers. Kubernetes gives each task its own pod and takes longer to start.
- Queues send tasks to special workers. Tasks in a queue without a worker never start.
- The KubernetesExecutor and the KubernetesPodOperator are different things.

### Questions

Question: When do you choose the KubernetesExecutor and when the CeleryExecutor?
Answer: Kubernetes when tasks need isolation, their own images or very different resources, or when the load comes in waves and nothing should run in between. Celery when there are many short tasks and a fast start matters, and all tasks can share one environment.

Question: What is the difference between the KubernetesExecutor and the KubernetesPodOperator?
Answer: The executor runs every Airflow task in a pod with Airflow and the DAG code inside. The operator is one task that starts a pod with any image and works with any executor. The first is a decision for the installation, the second for a single task.

Question: Tasks with queue="gpu" are queued and never start, others run. What do you check?
Answer: Whether a worker is running that listens to exactly this queue. The name may have a typing error, or the worker was started without the option for this queue. Then check that this worker has free slots.

Question: Why is remote logging important with the KubernetesExecutor?
Answer: Each task runs in a pod that is removed at the end, together with its local disk. Without sending the log to object storage or a log system, you cannot read it afterwards.

## Limits, pools and priorities
At 2:00, 60 DAGs start. Forty tasks open connections to the same small database, which stops answering. The next morning, somebody lowers a global limit, and now everything is slow. Airflow has limits at several levels. Each solves another problem.

### The levels

| Setting | Limits | Default |
|---|---|---|
| `parallelism` in `[core]` | running tasks for each scheduler | 32 |
| `worker_concurrency` in `[celery]` | tasks for each Celery worker | 16 |
| `max_active_tasks` on the DAG | tasks of one run at the same time; in version 2, of all runs of the DAG together | 16 |
| `max_active_runs` on the DAG | runs of this DAG at the same time | 16 |
| `max_active_tis_per_dag` on the task | copies of this task over all runs | none |
| pool | tasks that share a resource, over all DAGs | 128 in `default_pool` |

A task starts only if **every** level has room. So the smallest limit wins:

```python
limits = {
    "parallelism": (30, 32),
    "max_active_tasks of the DAG": (4, 16),
    "pool warehouse": (5, 5),
    "worker slots": (30, 48),
}
for name, (used, size) in limits.items():
    print(f"{name}: {size - used} free")
free = min(size - used for used, size in limits.values())
blocked = [name for name, (used, size) in limits.items() if used >= size]
print("can start", free, "more; blocked by", blocked)
```

Output:
```text
parallelism: 2 free
max_active_tasks of the DAG: 12 free
pool warehouse: 0 free
worker slots: 18 free
can start 0 more; blocked by ['pool warehouse']
```

This also shows how to search. When tasks stay in `scheduled`, compare used and size at each level. Raising `parallelism` here would change nothing.

### Pools protect other systems

A **pool** is a named number of slots. All tasks that use the same fragile system go into one pool, whatever DAG they belong to:

```bash
airflow pools set warehouse 5 "at most five heavy queries"
```

```python
@task(pool="warehouse", pool_slots=2)
def heavy_query(): ...
```

This task takes two of the five slots, because it needs more power than others. A `pool_slots` larger than the pool means that the task never starts.

If a pool name does not exist, the task does not run either. So create pools as part of the deployment, not by hand.

Give each limited system a pool from the first day: the production database, the partner's API with a limit on calls, a license for five users.

### Priorities

If ten tasks wait for one slot, which goes first? Each task has a `priority_weight`, 1 by default. The highest number wins. By default, a task's **effective** weight is its own plus the weights of all tasks downstream of it (`weight_rule="downstream"`). So tasks at the beginning of long chains go first, which is usually good, because much waits for them.

With `weight_rule="upstream"`, the tasks at the end of a chain are preferred, so runs that have begun are finished before new ones start. With `"absolute"`, only your number counts. This is the clearest form if you set numbers by hand.

Priority matters only among tasks that wait for the same place. It does not stop a running task, and it does not help if there is enough room.

### A plan for a full night

1. **Move start times.** If 60 DAGs start at 2:00, spread them over the hour. Better, start them by assets when their data is ready.
2. **Pools for shared systems.**
3. **`max_active_runs=1`** for DAGs whose runs must not overlap, and `catchup=False`.
4. **Deferrable waits**, so that slots are used for work.
5. Then raise `parallelism` and add workers, if the machines still have room and tasks still wait.

### A trap: runs that overlap

A DAG runs every ten minutes, and one run normally takes four. One day it takes 25. Now three runs work on the same table at the same time. With `max_active_runs=1`, the next run waits. If the runs that waited are useless later, combine this with `catchup=False` and an interval that covers all missing time.

### Exercise

A partner's API allows 4 connections at the same time. Three DAGs call it. DAG A has a mapped task with 100 copies, and DAG B and C have one task each. C is urgent. Set it up.

### Solution

Create a pool `partner_api` with 4 slots, and put all three tasks into it. Give the task of C `priority_weight=100` with `weight_rule="absolute"`, so that it gets the next free slot before the waiting copies of A. If B should not wait for all 100 copies either, set `max_active_tis_per_dag=3` on the mapped task, so that one slot always stays free for others.

### Key points

- A task starts only if every limit has room. Look for the smallest one before you change settings.
- A pool limits the load on a shared system over all DAGs.
- Among waiting tasks, the highest weight goes first. By default, the weights of downstream tasks are added.
- Use `max_active_runs=1` when runs must not overlap.

### Questions

Question: What is a pool, and when do you use it?
Answer: It is a named number of slots that tasks from all DAGs share. You use it to protect a system with limited capacity, such as a database or an API with a limit on connections. Tasks wait in the state scheduled until a slot is free.

Question: You raised parallelism from 32 to 100, but no more tasks run. Why?
Answer: Another limit is smaller. The pool may be full, the DAG may have reached max_active_tasks, or the workers have no free slots. All levels must have room, so compare used and size for each.

Question: How do you stop two runs of the same DAG from working at the same time?
Answer: Set max_active_runs to 1 on the DAG. The next run waits until the current one ends. For a single critical task, max_active_tis_per_dag=1 does the same only for that task.

Question: What does weight_rule="downstream" do?
Answer: The effective priority of a task is its own weight plus the weights of all tasks behind it. So a task on which many others wait goes first. It is the default.

## Keep DAG files light, and generate them well
A team has 200 DAG files. New runs start minutes late, and changes appear after half an hour. The machine that reads the files is busy all day. The reason is what the files do when they are **read**.

### What happens at each reading

The DAG processor looks for new files and runs each known file again and again, by default about every 30 seconds at the earliest. It runs the **whole top level** of the file: imports, function calls, loops. Code inside tasks is not run.

```python
import json


def read_dag_file(source, reads):
    calls = []

    def query(sql):
        calls.append(sql)
        return ["orders", "stores"]

    for _ in range(reads):
        exec(source, {"query": query})
    return len(calls)


bad = "tables = query('SELECT name FROM tables')\nfor t in tables: pass"
good = "def task():\n    return query('SELECT name FROM tables')"
day = 24 * 60 * 60 // 30
print("query at the top:  ", read_dag_file(bad, day), "database calls a day")
print("query in a task:   ", read_dag_file(good, day), "database calls a day")
print(json.dumps({"reads a day": day}))
```

Output:
```text
query at the top:   2880 database calls a day
query in a task:    0 database calls a day
{"reads a day": 2880}
```

And that is one file with one process. Each task that starts also loads the file.

### What does not belong at the top

- Queries, HTTP calls, reading of buckets.
- `Variable.get` and `BaseHook.get_connection`.
- Heavy imports such as pandas, machine learning libraries or large clients. Move them into the task.
- Anything that differs between two readings: `datetime.now()`, random values, a list that changes. The DAG then looks different each time. In version 3, each change creates a new version of the DAG, so you may get hundreds of versions.

If a call at the top fails, for example because the database restarts, the whole DAG shows an import error. Its next run does not start, although nothing was wrong with the pipeline.

### Measure it

```bash
time python dags/daily_sales.py
airflow dags report
```

Running the file with Python should take well below a second, not counting the start of Airflow's own packages. A file that needs longer than `dagbag_import_timeout`, 30 seconds by default, is stopped. A file `.airflowignore` lists folders that should not be read, such as tests and helper modules.

### Many similar DAGs

You load 80 tables in the same way. Copying a file 80 times is a mess. A loop can create them, a so called **DAG factory**:

```python
from datetime import datetime

from airflow.sdk import dag, task

SOURCES = {
    "orders": {"schedule": "@hourly", "key": "order_id"},
    "stores": {"schedule": "@daily", "key": "store_id"},
}


def make_dag(name: str, schedule: str, key: str):
    @dag(dag_id=f"load_{name}", schedule=schedule, tags=["load"],
         start_date=datetime(2026, 1, 1), catchup=False)
    def load_table():
        @task
        def copy(ds=None) -> str:
            return copy_table(name, ds)

        @task
        def merge(path: str) -> None:
            merge_table(path, name, key)

        merge(copy())

    return load_table()


for source, options in SOURCES.items():
    make_dag(source, **options)
```

`make_dag` is a function for a good reason. If the DAG were defined directly in the loop, the tasks would see the variable `name` of the **last** round when they run. As a parameter of a function, each DAG keeps its own value.

Decorated DAGs register themselves when they are created. In older code, you see `globals()[dag_id] = dag`, because Airflow then looked only at global names of the file.

The list can also stand in a YAML file **next to the DAG file**. Reading a small local file is cheap, and the change goes through a review. It must not come from a database.

### One DAG for each table, or one for all

With one DAG for each table, each has its own schedule, its own history and its own switch. With one DAG and a mapped task for all tables, you have one place to look, but one schedule for all. Choose by the question: would I pause, repeat or move one of them alone?

### A good structure for a repository

```text
dags/
  sales/daily_sales.py
  sales/sql/refresh_sales.sql
  load_tables.py
  load_tables.yaml
src/company_pipelines/      normal Python code with the logic
tests/
```

DAG files stay short and show only the structure. The logic lives in a package with normal tests. Then the same logic can also run outside of Airflow.

### Exercise

Find four problems at the top level of this file, and say where each line belongs.

```python
import tensorflow as tf
from datetime import datetime

START = datetime.now()
bucket = Variable.get("bucket")
files = [f for f in list_bucket(bucket) if f.endswith(".csv")]
```

### Solution

The import of `tensorflow` takes seconds at each reading, so it belongs into the task that uses it. `START` changes at each reading, so use a fixed date. `Variable.get` asks for a value at each reading, so read it in the task. `list_bucket` makes a network call, and the list changes the graph. Put it into a task `find_files`, and use `expand` for the files.

### Key points

- The top level of a DAG file runs at each reading. Keep only the description there.
- No queries, no variables and no heavy imports at the top.
- Create similar DAGs with a function in a loop, from a fixed list in the code or a file beside it.
- Keep logic in a normal package and DAG files short.

### Questions

Question: A DAG file reads a list of customers from a database at the top level. Name two problems this causes.
Answer: The query runs every time Airflow reads the file, which loads the database and slows the reading of DAGs. And if the database is down, the file fails to import, so the DAG shows an error and new runs do not start.

Question: How do you create 80 similar DAGs without 80 files?
Answer: Write a function that builds one DAG from parameters, and call it in a loop over a fixed list or a small config file in the repository. A function is needed so that each DAG keeps its own values. The list must not come from a database.

Question: Why do changes to a DAG file take long to appear?
Answer: The DAG processor may be slow because other files do heavy work at their top level, or it looks for new files only every few minutes. Measure the time for each file, move work into tasks, and add parsing processes if needed. Also check that the new file has reached that machine.

Question: Why should the structure of a DAG not change from one reading to the next?
Answer: Runs in progress could lose or gain tasks, the history becomes hard to read, and version 3 stores a new version for each change. Use dynamic mapping if the number of tasks depends on data.
