---
title: First steps with Airflow
level: basic
---

## What an orchestrator does
Every night, a company copies orders from a database, cleans them, computes a report and sends it by email. Somebody wrote four scripts and four lines in cron: at 1:00, at 1:30, at 2:00 and at 3:00. One night the copy takes 40 minutes. The cleaning starts at 1:30 anyway and reads half of the data. The report is wrong, and nobody notices for a week.

Cron knows only the time. It does not know that one job needs the result of another, that a job failed, or that last Tuesday must be done again. A program that knows all this is called an **orchestrator**, and **Apache Airflow** is one of the most used.

### Pipelines as graphs

In Airflow you describe a pipeline in Python as a **DAG**, which means directed acyclic graph. It consists of **tasks** and arrows between them. An arrow says "this must finish first". Acyclic means that there is no loop.

```text
copy_orders ----> clean ----> report ----> send_email
copy_customers -----^
```

From the arrows, Airflow works out what can start, what must wait, and what can run at the same time. This is a small version of the idea:

```python
needs = {
    "copy_orders": set(),
    "copy_customers": set(),
    "clean": {"copy_orders", "copy_customers"},
    "report": {"clean"},
    "send_email": {"report"},
}

done = set()
step = 1
while len(done) < len(needs):
    ready = sorted(t for t in needs if t not in done and needs[t] <= done)
    if not ready:
        raise RuntimeError("there is a loop")
    print("step", step, ready)
    done.update(ready)
    step += 1
```

Output:
```text
step 1 ['copy_customers', 'copy_orders']
step 2 ['clean']
step 3 ['report']
step 4 ['send_email']
```

If the graph had a loop, each task in it would wait for another one, and none could ever start. That is why loops are forbidden.

### What Airflow gives you

- **Schedules**: start each night, every hour, or when new data exists.
- **Dependencies**: a task starts only when the tasks before it have succeeded.
- **Retries**: a task that failed because of a short network problem runs again by itself.
- **History**: a web page shows each run, each task, how long it took and its log.
- **Reruns**: run one task, one day or a whole month again.
- **Connections**: ready code for databases, clouds and services.

### What it is not

Airflow is the planner, not the engine. A task may ask a database to join a billion rows, or start a Spark job. The heavy work happens there. If you load ten gigabytes into a Python task inside Airflow, you use the planner as the engine, and its workers run out of memory.

It is also not a tool for streams. Runs start, do their work and end. If you must react to each event within a second, use Kafka or a similar system. And starting a task takes from a part of a second up to several seconds or more, so a pipeline of thousands of tiny tasks is slow.

### When something simpler is enough

One script that runs each night and needs nothing else can stay in cron or in the scheduler of your cloud. Airflow needs a database and several processes that must be run and updated. It pays off when you have many jobs that depend on each other, when failures must be visible, and when you often need to run old days again.

| Need | Good choice |
|---|---|
| one independent script | cron or a cloud scheduler |
| many jobs with dependencies and history | Airflow |
| react to single events at once | a stream or a queue |
| a user clicks and waits for a result | a normal web service |

### Exercise

A pipeline has the tasks `a`, `b`, `c`, `d`. `c` needs `a` and `b`. `d` needs `c`. Each takes ten minutes. How long does a run take at least? What changes if `d` needs only `a`?

### Solution

`a` and `b` run together, then `c`, then `d`: 30 minutes. If `d` needs only `a`, it can run at the same time as `c`, so the run takes 20 minutes. The length of the longest chain decides, not the number of tasks.

### Key points

- A DAG is a set of tasks with arrows and no loops. The arrows say what must finish first.
- Airflow plans, starts, repeats and records tasks. The heavy work belongs in other systems.
- It fits batch jobs that depend on each other, not events that need an answer at once.

### Questions

Question: Why may the graph of tasks not contain a loop?
Answer: Each task waits for the tasks before it. In a loop, every task would wait for another one in the loop, so none of them could ever start.

Question: What can Airflow do that cron cannot?
Answer: It knows dependencies between tasks, repeats failed tasks, keeps a history with logs, limits how much runs at the same time, and can run old dates again. Cron only starts a command at a time.

Question: Would you process a 50 GB file inside an Airflow task with pandas?
Answer: No. The task would need far more memory than a worker should have and would block it. Airflow should start the work in a database, a Spark cluster or a separate container and wait for the result.

## Install Airflow and run a first DAG
Airflow is a Python package with several processes: one plans, one reads your files, one serves the web page. For learning, one command starts all of them together.

### Install

Airflow has many dependencies, and a new version of one of them can break it. So each release has a list of versions that were tested together, the **constraints file**. Always install with it:

```bash
python -m venv .venv && source .venv/bin/activate
AIRFLOW_VERSION=3.1.0
PYTHON_VERSION=3.12
BASE=https://raw.githubusercontent.com/apache/airflow
pip install "apache-airflow==${AIRFLOW_VERSION}" --constraint \
  "${BASE}/constraints-${AIRFLOW_VERSION}/constraints-${PYTHON_VERSION}.txt"
export AIRFLOW_HOME=~/airflow
airflow standalone
```

Take the newest version in place of `3.1.0`. `standalone` creates a small database, a user with a password that it prints, and starts everything. Open `http://localhost:8080` and sign in.

> `airflow standalone` uses SQLite and is only for one developer. A real installation needs PostgreSQL or MySQL. Airflow does not run directly on Windows. Use WSL or containers there.

### Write a DAG file

Create the file `~/airflow/dags/daily_sales.py`:

```python
from datetime import datetime

from airflow.sdk import dag, task


@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False)
def daily_sales():
    @task
    def extract() -> list[int]:
        return [120, 80, 45]

    @task
    def summarize(sales: list[int]) -> int:
        return sum(sales)

    @task
    def report(total: int) -> None:
        print(f"total sales: {total}")

    report(summarize(extract()))


daily_sales()
```

Line by line:

- `@dag` turns the function into a description of a DAG. Its name, `daily_sales`, becomes the **DAG id**.
- `schedule="@daily"` starts one run each day at midnight, in UTC.
- `start_date` is the earliest date for which a run may exist.
- `catchup=False` means: do not create runs for all days between the start date and today.
- `@task` turns a function into a task.
- The nested call at the end does not run the functions now. It draws the arrows and says that the result of one is the input of the next.
- The last line calls the DAG function. If you forget it, Airflow finds nothing, and there is no error.

In Airflow 2, the import was `from airflow.decorators import dag, task`. The rest is the same.

### See it run

After a short time, the DAG appears in the list. New DAGs are **paused**. Switch it on, and press the trigger button. Open the run, click a task, and read its log. The number 245 stands in the log of `report`.

In the **grid** view, each column is a run and each row is a task. The **graph** view shows the arrows. These two views are where you will spend most of your time.

### The same from the terminal

```bash
airflow dags list
airflow dags list-import-errors
airflow dags trigger daily_sales
airflow tasks test daily_sales extract 2026-01-05
airflow dags test daily_sales 2026-01-05
```

`tasks test` runs one task without saving its state and prints the log. `dags test` runs a whole DAG in one process. Both are the fastest way to try a change. `list-import-errors` tells you why a DAG does not appear, for example a syntax error or a missing package.

You can also run the file itself. Add this at the end, and start it with `python daily_sales.py` in your editor's debugger:

```python
if __name__ == "__main__":
    daily_sales().test()
```

### A DAG file is a description

This is the most important idea for beginners. Airflow **reads** this file again and again to learn the structure. It **runs** the code inside a `@task` function only when that task is due, usually in another process and maybe on another machine. So a `print` at the top of the file appears each time the file is read, and a `print` inside a task appears in the task's log. Never put real work at the top of the file.

### Exercise

Add a task `check` between `summarize` and `report`. It raises an error if the total is 0, and passes the total on. Which tasks run if the total is 0?

### Solution

```python
@task
def check(total: int) -> int:
    if total == 0:
        raise ValueError("no sales found")
    return total


report(check(summarize(extract())))
```

`extract` and `summarize` succeed. `check` fails. `report` does not run and gets the state `upstream_failed`. The whole run counts as failed, so somebody can see it.

### Key points

- Install Airflow with the constraints file, and use `airflow standalone` only for learning.
- A DAG file describes tasks and arrows. Code in tasks runs later, elsewhere.
- Call the decorated DAG function at the end of the file, or the DAG does not exist.
- `airflow dags test` and `airflow tasks test` try a change quickly.

### Questions

Question: Your new DAG does not appear in the web page. What do you check?
Answer: First the import errors, in the web page or with airflow dags list-import-errors. Then whether the file is in the right folder, whether the DAG function is called at the end of the file, and whether the process that reads the files is running.

Question: What is the difference between code at the top of a DAG file and code inside a task?
Answer: Top level code runs every time Airflow reads the file, to learn the structure. Code inside a task runs only when the task runs, in its own process. So slow or changing work belongs in tasks.

Question: Why do you install Airflow with a constraints file?
Answer: Airflow has many dependencies with open version ranges. A new release of one of them can break a fresh installation. The constraints file fixes versions that were tested together for this Airflow and Python version.

## Tasks, dependencies and states
You know that arrows decide the order. Now look at the ways to draw them, and at the states that a task goes through. If you understand the states, you can read the colors of the web page.

### Draw arrows

```python
extract >> transform >> load
[copy_orders, copy_customers] >> clean
clean >> [report, archive]
```

`a >> b` means that `b` runs after `a`. `b` is **downstream** of `a`, and `a` is **upstream** of `b`. A list stands for several tasks at once. Two lists side by side are not allowed (`[a, b] >> [c, d]`). For this, there are helpers:

```python
from airflow.sdk import chain, cross_downstream

chain(start, [a, b], [c, d], end)
cross_downstream([a, b], [c, d])
```

`chain` connects lists of equal length in pairs: `a` to `c` and `b` to `d`. `cross_downstream` connects each with each.

With `@task` functions, passing a result draws the arrow by itself. If a task must wait but needs no data, use `>>` on the results of the calls:

```python
prepared = create_table()
prepared >> load(extract())
```

### Several arrows are an AND

If a task has three upstream tasks, it waits for all three. By default, all must **succeed**. This is the trigger rule `all_success`. A later lesson shows other rules, such as "run even if something failed".

### Task groups

A DAG with 60 tasks is hard to read. A **task group** puts tasks into a box that you can open and close:

```python
from airflow.sdk import task_group


@task_group
def load_table(name: str):
    rows = extract_table(name)
    check_table(rows) >> publish_table(rows)


for table in ["orders", "customers", "stores"]:
    load_table.override(group_id=f"load_{table}")(table)
```

The group's id becomes part of the task ids: `load_orders.extract_table`. A group changes nothing about how tasks run. It is only for people. (Older code used SubDAGs for this. They had many problems and do not exist in version 3.)

### From DAG to task instance

Learn these four words, because the documentation and interviewers use them exactly.

| Word | Meaning |
|---|---|
| DAG | the description |
| DAG run | one execution of the DAG, for one date or trigger |
| task | one step in the description |
| task instance | one task in one run |

"The task `load` failed" really means: the task instance of `load` in the run of May 3 failed.

### The states

```text
none -> scheduled -> queued -> running -> success
                                  |
                                  +--> up_for_retry -> scheduled ...
                                  +--> failed
                                  +--> deferred / up_for_reschedule (waiting)
```

- `scheduled`: all conditions are fulfilled, and the task should run.
- `queued`: it was given to the executor and waits for a free place.
- `running`: a worker is doing it.
- `success`, `failed`, `skipped`: finished.
- `up_for_retry`: it failed, and another attempt will follow after a pause.
- `upstream_failed`: it never ran, because a task before it failed.
- `deferred` and `up_for_reschedule`: it waits for something without using a worker.

This model shows how a failure travels through a graph:

```python
def run(needs, broken):
    state = {}
    while len(state) < len(needs):
        for task, upstream in needs.items():
            if task in state or not all(u in state for u in upstream):
                continue
            if any(state[u] in ("failed", "upstream_failed") for u in upstream):
                state[task] = "upstream_failed"
            else:
                state[task] = "failed" if task in broken else "success"
    return state


needs = {"extract": [], "clean": ["extract"], "archive": ["extract"],
         "report": ["clean"]}
for task, state in run(needs, broken={"clean"}).items():
    print(task, state)
```

Output:
```text
extract success
clean failed
archive success
report upstream_failed
```

`archive` does not depend on `clean`, so it still runs. That is a good reason to draw only the arrows that are really needed. A long single chain, "to be safe", makes one failure stop everything and makes the run slower.

### How big should a task be

A task is the unit that can fail and run again. So one task should do one thing that can be repeated alone. If one task downloads, cleans and loads, a problem in the last step repeats the download too. If you make 500 tasks for 500 rows, starting them costs more than the work.

A good test: when this task fails at 3 a.m., would I want to repeat exactly this, and nothing else?

### Exercise

You have the tasks `download`, `check`, `load_a`, `load_b`, `load_c` and `notify`. The three loads need the check and can run together. `notify` comes at the end. Write the arrows in one line. Then: `load_b` fails. Which states do the others have?

### Solution

```python
download >> check >> [load_a, load_b, load_c] >> notify
```

`download`, `check`, `load_a` and `load_c` are `success`. `load_b` is `failed`, after its retries. `notify` is `upstream_failed`, because it waits for all three to succeed.

### Key points

- `a >> b` means that b runs after a. Lists connect several tasks, and `chain` connects lists.
- A task instance is one task in one DAG run. States belong to task instances.
- A failure makes the tasks behind it `upstream_failed`. Other branches go on.
- One task should be one step that can fail and be repeated alone.

### Questions

Question: What is the difference between a task and a task instance?
Answer: A task is a step in the description of the DAG. A task instance is this step in one run, for example for May 3. State, start time, log and number of attempts belong to the task instance.

Question: What is the difference between the states scheduled, queued and running?
Answer: Scheduled means that all conditions are met. Queued means that the scheduler handed the task to the executor and it waits for a free worker slot. Running means that a worker process is executing it.

Question: A task has the state upstream_failed. What do you do?
Answer: Nothing on this task, because it never ran. Find the failed task before it, fix the cause and clear that task together with its downstream tasks. The later ones then run by themselves.

Question: Why is one long chain of all tasks a bad design if some are independent?
Answer: Independent tasks could run at the same time, so the run takes longer than needed. And one failure stops all later tasks, even those that do not need its result.
