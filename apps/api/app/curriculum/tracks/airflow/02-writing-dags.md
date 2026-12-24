---
title: Writing DAGs
level: basic
---

## Operators and providers
Most tasks are the same everywhere: run a command, run a query, copy a file, start a job in a cloud. An **operator** is a ready class for one kind of task. You fill in the details and do not write the code.

### Common operators

```python
from airflow.providers.common.sql.operators.sql import SQLExecuteQueryOperator
from airflow.providers.standard.operators.bash import BashOperator
from airflow.providers.standard.operators.empty import EmptyOperator

compress = BashOperator(
    task_id="compress",
    bash_command="gzip -c /data/{{ ds }}.csv > /archive/{{ ds }}.csv.gz",
)
refresh = SQLExecuteQueryOperator(
    task_id="refresh",
    conn_id="warehouse",
    sql="sql/refresh_sales.sql",
)
done = EmptyOperator(task_id="done")
compress >> refresh >> done
```

Each operator needs a `task_id`, which must be unique in the DAG. `conn_id` names a stored connection, so no password stands in the code. `{{ ds }}` is a template that becomes the date of the run. Later lessons explain both.

| Operator | Work |
|---|---|
| `BashOperator` | runs a shell command; a non-zero exit code means failure |
| `PythonOperator`, `@task` | runs a Python function |
| `SQLExecuteQueryOperator` | runs SQL on almost any database |
| `EmptyOperator` | does nothing; useful to join arrows |
| `DockerOperator` | runs a container on one machine |
| `KubernetesPodOperator` | runs a container as a pod |
| `TriggerDagRunOperator` | starts a run of another DAG |
| sensors, such as `FileSensor` | wait for something |

### Providers

The core of Airflow is small. Code for other systems comes in separate packages, the **providers**: `apache-airflow-providers-postgres`, `-amazon`, `-google`, `-snowflake`, `-http` and many more. You install only what you use, and you can update a provider without updating Airflow. In version 3, even `BashOperator` and `PythonOperator` live in a provider, named `standard`. Before that, they were imported from `airflow.operators.bash` and `airflow.operators.python`.

### Arguments that every operator has

```python
BashOperator(
    task_id="download",
    bash_command="fetch.sh ",
    retries=3,
    retry_delay=timedelta(minutes=5),
    execution_timeout=timedelta(minutes=30),
    pool="partner_api",
    owner="data-team",
)
```

You do not repeat them for each task. Put them into `default_args` of the DAG. Each task takes them, unless it sets its own value.

> There is a space at the end of `"fetch.sh "`. If a command ends with `.sh`, Airflow believes that it is the name of a template file and tries to load it. The space prevents that. This puzzles everybody once.

### Which one to choose

Ask who does the heavy work.

1. **The data is in a database**: run SQL there. Do not pull rows into Python to push them back.
2. **There is an operator for the system**: use it. It handles sign-in, waiting and errors.
3. **Small logic**: a `@task` function.
4. **Other libraries or another language**: run a container. The task then has its own Python version and its own packages, and nobody has to agree on one version of pandas.

For the last case without containers, `@task.virtualenv` creates an environment for a task, and `@task.external_python` uses one that already exists.

### An operator is not a function call

```python
refresh = SQLExecuteQueryOperator(...)   # creates a task, runs nothing
```

Creating an operator in the file only describes a task. A common error follows from this:

```python
@task
def wrong():
    BashOperator(task_id="inner", bash_command="ls")   # never runs
```

Inside a running task, this creates an object that nobody executes. To use the same systems inside a function, use a **hook**, which a later lesson shows.

This small model shows the difference between describing and running:

```python
class Bash:
    def __init__(self, task_id, command):
        self.task_id, self.command = task_id, command

    def execute(self):
        return f"ran: {self.command}"


tasks = [Bash("compress", "gzip a.csv"), Bash("upload", "cp a.csv.gz /archive")]
print("file was read,", len(tasks), "tasks known, nothing ran")
print(tasks[0].execute())
```

Output:
```text
file was read, 2 tasks known, nothing ran
ran: gzip a.csv
```

Airflow does the same. It reads the file, knows the tasks, and calls `execute` of one of them at the right moment on a worker.

### Exercise

A task must delete files older than seven days in `/tmp/exports`, and it must fail after ten minutes. Write it with a `BashOperator`.

### Solution

```python
clean_up = BashOperator(
    task_id="clean_up",
    bash_command="find /tmp/exports -type f -mtime +7 -delete",
    execution_timeout=timedelta(minutes=10),
)
```

If `find` returns an error, the task fails. For a script with several lines, begin with `set -e`, so that it stops at the first error. For commands joined by `|`, bash looks only at the exit code of the last one, so add `set -o pipefail` as well. Without these two, a failed step in the middle can end as a green task.

### Key points

- An operator is a ready class for one kind of task. Creating it describes the task and runs nothing.
- Providers are separate packages with operators for databases, clouds and services.
- Let the database or the cluster do heavy work, and use containers for special libraries.
- Put common arguments into `default_args`.

### Questions

Question: What is an operator, and what is a provider?
Answer: An operator is a class that defines what one kind of task does, such as running SQL or a shell command. A provider is a package with operators, hooks and sensors for one system, installed and updated apart from Airflow itself.

Question: When do you prefer a KubernetesPodOperator or a DockerOperator to a Python task?
Answer: When the work needs its own libraries, another language or fixed limits for memory and processor. The image is tested by itself and runs the same everywhere, and it does not influence the packages of Airflow.

Question: Somebody creates a BashOperator inside a @task function, and the command never runs. Why?
Answer: An operator only describes a task. Airflow executes tasks that it finds when it reads the DAG file. An object that is created inside a running task is not part of the DAG. Create the operator at DAG level, or use a hook or the subprocess module inside the function.

## TaskFlow: tasks as Python functions
Much of the work in a DAG is small Python logic. The **TaskFlow** style, with the decorator `@task`, makes a task from a function and passes results between tasks like normal values. It removes most of the code that older DAGs needed.

### Before and after

The older style:

```python
def _extract(**context):
    context["ti"].xcom_push(key="path", value="raw/orders.csv")


def _load(**context):
    path = context["ti"].xcom_pull(task_ids="extract", key="path")
    print("loading", path)


extract = PythonOperator(task_id="extract", python_callable=_extract)
load = PythonOperator(task_id="load", python_callable=_load)
extract >> load
```

The same with TaskFlow:

```python
@task
def extract() -> str:
    return "raw/orders.csv"


@task
def load(path: str) -> None:
    print("loading", path)


load(extract())
```

You will still see the first form in many companies, so learn to read it.

### What the call returns

When the DAG file is read, `extract()` does not run your function. It returns a **placeholder** for the result, an object of the type `XComArg`. When you give it to `load`, Airflow notes two things: `load` depends on `extract`, and its argument is the result of `extract`.

This explains an error that almost everybody makes:

```python
path = extract()
if path.endswith(".csv"):      # wrong: path is a placeholder
    load(path)
```

The value does not exist yet, so you cannot test it here. Do the check inside a task, or use a branch, which comes later.

A model of the placeholder:

```python
class Placeholder:
    def __init__(self, source):
        self.source = source


class Task:
    def __init__(self, function):
        self.function = function

    def __call__(self, *args):
        self.upstream = [a.source.function.__name__ for a in args
                         if isinstance(a, Placeholder)]
        self.args = args
        print(self.function.__name__, "waits for", self.upstream)
        return Placeholder(self)

    def execute(self):
        values = [a.source.result if isinstance(a, Placeholder) else a
                  for a in self.args]
        self.result = self.function(*values)


extract = Task(lambda: "raw/orders.csv")
extract.function.__name__ = "extract"
load = Task(lambda path: "loaded " + path)
load.function.__name__ = "load"

load(extract())
for step in (extract, load):
    step.execute()
print(load.result)
```

Output:
```text
extract waits for []
load waits for ['extract']
loaded raw/orders.csv
```

First the graph is built, and later the values are filled in.

### Several results

A dictionary can be split into separate values, so that the next tasks take only what they need:

```python
@task(multiple_outputs=True)
def export() -> dict:
    return {"path": "exports/a.parquet", "rows": 1200}


result = export()
check(result["rows"])
load(result["path"])
```

If you write the return type as `dict[str, ...]`, Airflow turns this on by itself. The result must be small, because it is stored in the database of Airflow. The lesson on XComs explains the limits.

### Settings for one task

```python
@task(task_id="load_orders", retries=5, pool="warehouse")
def load(path: str): ...


load.override(task_id="load_customers", retries=1)("raw/customers.csv")
```

If you call the same function twice, Airflow adds a number: `load`, `load__1`. Clear names with `override` are easier to read in the web page.

### Use the function again and test it

A decorated function keeps the original under `.function`. So you can test the logic without Airflow running:

```python
def test_check_refuses_empty():
    with pytest.raises(ValueError):
        check.function(0)
```

Still better: keep larger logic in normal modules, and let the task be a thin cover of two or three lines.

### Mix both styles

The result of a TaskFlow task can go into the arguments of an operator, if that argument allows templates:

```python
notify = BashOperator(task_id="notify", bash_command="echo $PATH_NAME",
                      env={"PATH_NAME": extract()}, append_env=True)
```

An operator's result is available as `.output`: `load(some_operator.output)`.

Other decorators follow the same idea: `@task.bash` returns a command to run, `@task.docker` and `@task.kubernetes` run the function in a container, `@task.branch` chooses a path, and `@task.sensor` waits.

### What a function may not do

Each task runs in its own process. So a task cannot change a variable that another task then sees, and a list that you fill at the top of the file is empty in the worker. Everything that one task gives to another must be returned and passed as an argument, or be written to storage. For the same reason, an object such as a database connection cannot be returned. It exists only in the process that opened it.

Results are also a promise to the next task. If you change what `extract` returns, change `load` in the same commit, and remember that a rerun of only `load` still reads the old result.

### Imports inside the function

```python
@task
def clean(path: str) -> str:
    import pandas as pd
    ...
```

An import of a heavy library at the top of the file is done every time the file is read. Inside the function, it happens only when the task runs. This is one of the few cases in which an import in a function is the better style.

### Exercise

Write three TaskFlow tasks: `list_shops` returns two shop names, `revenue` takes the list and returns a dictionary with a number for each shop, and `best` prints the shop with the largest number. Connect them.

### Solution

```python
@task
def list_shops() -> list[str]:
    return ["oslo", "lima"]


@task(multiple_outputs=False)
def revenue(shops: list[str]) -> dict[str, int]:
    return {shop: len(shop) * 100 + index for index, shop in enumerate(shops)}


@task
def best(numbers: dict[str, int]) -> None:
    print(max(numbers, key=numbers.get))


best(revenue(list_shops()))
```

`multiple_outputs=False` keeps the dictionary as one value, because here its keys are data and not separate results.

### Key points

- `@task` makes a task from a function. Calling it in the DAG draws arrows and returns a placeholder.
- You cannot test the value of a placeholder in the DAG file. It exists only when tasks run.
- `override` gives a task other settings or another name.
- Import heavy libraries inside the task.

### Questions

Question: What does a call to a @task function return inside a DAG file?
Answer: A placeholder for the future result, not the value itself. Airflow uses it to draw the dependency and to insert the real value when the next task runs.

Question: Why does `if extract() > 0:` in a DAG file not work as expected?
Answer: The file is read before any task runs, so there is no value yet, only a placeholder. A decision at run time must be made inside a task or with a branch or short circuit task.

Question: What is the difference between TaskFlow and the PythonOperator?
Answer: Both run a Python function. TaskFlow draws dependencies from the arguments and passes results automatically. With the PythonOperator, you write the callable, the XCom calls and the arrows yourself.

Question: How do you unit test a TaskFlow task?
Answer: Call the original function through the attribute function, for example check.function(0), or keep the logic in a normal module and test that. No scheduler or database is needed.

## Schedules, logical dates and data intervals
A job for sales runs each night at 2:00. On Thursday, you find out that Monday's run failed. You start it again. Which day does it process? If the code asks for "yesterday", it processes Wednesday, and Monday stays empty. Each run must know **which period it belongs to**, whenever it really runs.

### Ways to write a schedule

| Schedule | Meaning |
|---|---|
| `"@daily"`, `"@hourly"`, `"@weekly"` | short names |
| `"30 2 * * 1-5"` | cron: at 2:30 from Monday to Friday |
| `timedelta(hours=6)` | every six hours |
| `None` | only by hand or from outside |
| `"@once"` | one single time |
| a list of assets | when data was updated, a later lesson |

The five fields of cron are minute, hour, day of the month, month, and day of the week. Schedules are in UTC, unless the `start_date` or the timetable has a time zone.

### Two ideas of a daily run

There are two ways to think about "the run of May 2", and they are the reason for much confusion.

**Interval**: a run covers a period and starts when the period is **over**. The run for May 1 starts at midnight on May 2, because only then is May 1 complete. Its **logical date** is the start of the period, May 1.

**Trigger**: a run is a moment. The run that starts at midnight on May 2 has the logical date May 2.

```python
from datetime import datetime, timedelta


def runs(first, count):
    for n in range(count):
        start = first + timedelta(days=n)
        end = start + timedelta(days=1)
        yield end, start, end


print("starts at        interval ds   trigger ds")
for moment, start, end in runs(datetime(2026, 5, 1), 3):
    print(moment.strftime("%Y-%m-%d %H:%M"), start.strftime("%Y-%m-%d"),
          "", end.strftime("%Y-%m-%d"))
```

Output:
```text
starts at        interval ds   trigger ds
2026-05-02 00:00 2026-05-01  2026-05-02
2026-05-03 00:00 2026-05-02  2026-05-03
2026-05-04 00:00 2026-05-03  2026-05-04
```

`ds` is the logical date as text. Both runs start at the same moment. Only the name of the date differs.

**In Airflow 2**, a cron text always meant the first way. **In Airflow 3**, a cron text means the second way by default. The same file can therefore select another day after an upgrade. You have two good ways to be safe.

Say it explicitly with a **timetable**:

```python
from airflow.timetables.interval import CronDataIntervalTimetable


@dag(
    schedule=CronDataIntervalTimetable("0 2 * * *", timezone="UTC"),
    start_date=datetime(2026, 1, 1),
    catchup=False,
)
def daily_sales(): ...
```

This means intervals in both versions: the run that starts at 2:00 on May 2 has the `ds` of May 1. Its counterpart is `CronTriggerTimetable` in `airflow.timetables.trigger`. Or let the administrator set `create_cron_data_intervals=True` in the section `[scheduler]` for all cron texts.

### Use the dates in a task

```python
@task
def export(ds=None, data_interval_start=None, data_interval_end=None):
    print(f"run for {ds}: from {data_interval_start} to {data_interval_end}")
```

Airflow fills these arguments by their names. With an interval timetable, select the data with `created_at >= start AND created_at < end`. The end is not included, so no event is counted twice.

**Never use `datetime.now()` to choose the data.** A run that is repeated next week must do the same work as the first time.

### Start date and end date

`start_date` is the earliest logical date, not the moment when the DAG is switched on. Give it a fixed value. `start_date=datetime.now()` moves with every reading of the file, and the run may never come.

After changing a schedule, check the next runs in the web page or with `airflow dags next-execution daily_sales`.

### Time zones

If the report must be ready at 8:00 in Oslo in summer and in winter, use a time zone:

```python
import pendulum

schedule = CronDataIntervalTimetable("0 6 * * *", timezone="Europe/Oslo")
start_date = pendulum.datetime(2026, 1, 1, tz="Europe/Oslo")
```

Airflow stores all times in UTC. `ds` is the date in UTC, so a run at midnight in Oslo has the day before in `ds`. For local dates, use `data_interval_start.in_timezone("Europe/Oslo")`.

> One day each year has 23 hours, and one has 25. Hourly jobs should use UTC, so that no hour is missing or doubled.

### Manual runs

A run that you start by hand has a logical date too, but do not rely on its interval. If your task needs a date, pass it as a parameter, which the next lesson shows. In version 3, the logical date of a manual run can even be empty, so handle `None`.

### Exercise

A DAG uses `CronDataIntervalTimetable("0 4 * * 1", timezone="UTC")`. It runs each Monday at 4:00. One run starts on Monday, May 11, 2026. What are the start and the end of its interval and its `ds`? Which one does the next Monday's run have?

### Solution

The interval goes from Monday, May 4, 4:00 to Monday, May 11, 4:00. The `ds` is `2026-05-04`. The run on May 18 covers May 11 to May 18 and has the `ds` `2026-05-11`. With a `CronTriggerTimetable`, the first run would have `2026-05-11`.

### Key points

- The logical date names the period or moment of a run. It is not the time when the task really runs.
- With intervals, a run starts after its period has ended, and `ds` is the start of the period.
- A plain cron text means intervals in Airflow 2 and moments in Airflow 3. Use an explicit timetable.
- Choose data by the dates of the run, never by the current time.

### Questions

Question: Why should a task use the run's logical date and not today's date to select data?
Answer: A retry or a rerun may happen days later. With the logical date it processes the same day as the first time, while today's date would select other data and leave a gap.

Question: A daily DAG with an interval timetable shows the date May 1 but ran on May 2. Is something wrong?
Answer: No. The run covers the period of May 1 and can start only when the period is complete, at the beginning of May 2. The logical date is the start of the period.

Question: What changed for cron schedules between Airflow 2 and Airflow 3?
Answer: In Airflow 2, a cron text created runs with a data interval, and the logical date was the start of that interval. In Airflow 3, by default the logical date is the moment of the trigger and the interval has no length. An explicit timetable or a config option brings back the old meaning.

Question: Why is start_date=datetime.now() a mistake?
Answer: The value changes each time Airflow reads the file. The scheduler then never finds a stable first date, so runs may not be created as expected. Use a fixed date in the past.

## Templates, context and params
The query for a daily export needs the date of the run. You cannot write the date in the file, because the file is the same for all runs. Airflow fills such values in just before a task starts. This is called **templating**, and it uses the Jinja syntax with double braces.

### A template

```python
copy_day = SQLExecuteQueryOperator(
    task_id="copy_day",
    conn_id="warehouse",
    sql="""
        DELETE FROM sales_daily WHERE day = '{{ ds }}';
        INSERT INTO sales_daily
        SELECT * FROM sales_staging WHERE day = '{{ ds }}';
    """,
)
```

For the run with the logical date May 1, the database gets `day = '2026-05-01'`. You can see the final text in the web page, in the tab **Rendered Template** of the task instance. Look there first when a query does something strange.

### Common values

| Template | Example value |
|---|---|
| `{{ ds }}` | `2026-05-01` |
| `{{ ds_nodash }}` | `20260501` |
| `{{ ts }}` | `2026-05-01T00:00:00+00:00` |
| `{{ data_interval_start }}`, `{{ data_interval_end }}` | the borders of the period |
| `{{ run_id }}` | unique name of the run |
| `{{ params.city }}` | a parameter of the run |
| `{{ var.value.bucket }}` | an Airflow variable |
| `{{ ti.try_number }}` | the number of this attempt |

You can calculate a little: `{{ macros.ds_add(ds, -7) }}` is the date seven days earlier, and `{{ data_interval_start.strftime('%Y/%m/%d') }}` builds a path. In Airflow 3, old names such as `execution_date`, `prev_ds` and `next_ds` are gone.

### Only some arguments are templates

Each operator lists the arguments that it renders, in `template_fields`. For the `BashOperator`, these are the command and the environment. If you put `{{ ds }}` into another argument, it arrives as plain text with the braces, which is a common puzzle. Look into the documentation of the operator.

If a templated argument ends with certain endings, such as `.sql`, Airflow loads the file and renders its content: `sql="sql/refresh_sales.sql"`. The path is relative to the DAG file, or to `template_searchpath` of the DAG. Files are better for long queries, because editors and reviews can handle them.

### In a Python task

Python functions need no braces. Ask for values by name:

```python
@task
def export(day: str, ds=None, ti=None, **context):
    print(ds, ti.try_number, context["run_id"], day)


export(day="{{ macros.ds_add(ds, -1) }}")
```

Arguments that you pass are rendered, and arguments with known names are filled by Airflow. `**context` collects everything. Deeper in your code, `get_current_context()` from `airflow.sdk` returns the same dictionary.

Do not call `get_current_context()` or use `ds` at the top of the DAG file. There is no run at that moment.

### Quotes and safety

A template is text replacement. `'{{ params.city }}'` in SQL breaks for a city with an apostrophe, and somebody could pass a piece of SQL in it. For values that come from people, pass real parameters to the database:

```python
report = SQLExecuteQueryOperator(
    task_id="report", conn_id="warehouse",
    sql="SELECT * FROM sales_daily WHERE city = %(city)s AND day = %(day)s",
    parameters={"city": "{{ params.city }}", "day": "{{ ds }}"},
)
```

The way to write a placeholder (`%(city)s`, `:city`, `?`) depends on the database driver. This runnable example shows the reason:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE sales (city TEXT, total INTEGER)")
db.executemany("INSERT INTO sales VALUES (?, ?)", [("Oslo", 5), ("Lima", 7)])

city = "x' OR '1'='1"
by_text = db.execute(f"SELECT count(*) FROM sales WHERE city = '{city}'")
print("built as text:", by_text.fetchone()[0], "rows")
by_value = db.execute("SELECT count(*) FROM sales WHERE city = ?", (city,))
print("as parameter:", by_value.fetchone()[0], "rows")
```

Output:
```text
built as text: 2 rows
as parameter: 0 rows
```

### Params: input for a run

**Params** are values that a person can set when starting a run by hand. The web page builds a form from them:

```python
from airflow.sdk import Param, dag


@dag(
    schedule=None,
    params={
        "city": Param("Oslo", type="string", enum=["Oslo", "Lima"]),
        "days": Param(7, type="integer", minimum=1, maximum=90),
    },
)
def rebuild_city(): ...
```

Wrong values are refused before the run starts. From the terminal: `airflow dags trigger rebuild_city --conf '{"city": "Lima"}'`. If a DAG is scheduled, all params need defaults, because no person fills the form at night.

### Exercise

A partner stores files under `/in/2026/05/orders_20260501.csv`. Write the template for the path for the logical date of the run. How do you check it before the DAG runs for real?

### Solution

```python
path = "/in/{{ logical_date.strftime('%Y/%m') }}/orders_{{ ds_nodash }}.csv"
```

Use it in an argument that is a template field, for example in a `bash_command`. Then render it without running the task: `airflow tasks render my_dag my_task 2026-05-01`. This prints the final arguments for that date.

### Key points

- Templates in double braces are filled just before the task runs.
- Only the arguments in `template_fields` are rendered. Check the tab Rendered Template.
- Python tasks get values such as `ds` and `ti` by their argument names.
- Pass values from people as query parameters, not as text in a template.

### Questions

Question: You wrote {{ ds }} in an operator argument, and the literal text arrives. Why?
Answer: The argument is not in the template_fields of that operator, so it is not rendered. Use an argument that supports templates, or make a small subclass that adds the field. In Python functions, use the argument ds in place of braces.

Question: How do you see what query a task really ran?
Answer: Open the task instance in the web page and look at the rendered template. Before a run, use airflow tasks render with the DAG, the task and a date.

Question: What are params, and how do they differ from variables?
Answer: Params belong to a DAG and can be set for each run, with types and checks, for example a date range for a manual rebuild. Variables are stored in Airflow for all DAGs and change rarely, such as the name of a bucket.

Question: What is the risk of putting a param directly into SQL text?
Answer: It is pasted as text, so special characters break the query, and a person who may start the DAG can run other SQL. Pass it as a bound parameter, and restrict the allowed values in the definition of the param.
