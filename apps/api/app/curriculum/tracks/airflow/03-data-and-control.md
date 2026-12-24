---
title: Data, waiting and decisions
level: intermediate
---

## Pass values with XCom
One task exports a table and writes a file. The next task must know the name of the file. They may run on two different machines, so a Python variable or a local file cannot carry it. Airflow has a small mailbox for this, called **XCom**, short for cross communication.

### How it works

When a task returns a value, Airflow stores it under the name `return_value`, together with the DAG, the run and the task. The next task reads it. With TaskFlow, you do not see any of this:

```python
@task
def export_table(ds=None) -> dict:
    path = f"exports/orders/{ds}.parquet"
    rows = write_parquet(path)
    return {"path": path, "rows": rows}


@task
def check(export: dict) -> None:
    if export["rows"] == 0:
        raise ValueError(f"no rows in {export['path']}")


check(export_table())
```

With operators, you read it in a template or with the task instance:

```python
load = BashOperator(
    task_id="load",
    bash_command="load.py --file "
                 "{{ ti.xcom_pull(task_ids='export_table')['path'] }}",
)
```

A task can also store a value under its own key: `ti.xcom_push(key="rows", value=120)`, and `ti.xcom_pull(task_ids="export_table", key="rows")` reads it. Always name `task_ids`. In Airflow 3, a pull without it looks only at the current task.

You can look at the values in the web page, in the XCom tab of a task instance.

### Only small values

By default, XComs are stored in the **metadata database** of Airflow, the same database that the scheduler needs all the time. A value with 50 MB in each run slows down everything. So the rule is: pass a path, an id, a date or a count. Put the data itself into object storage or a table.

```python
import json


def store(value, limit=48_000):
    size = len(json.dumps(value))
    if size > limit:
        return f"refused, {size} bytes: save it to storage and pass the path"
    return f"stored, {size} bytes"


rows = [{"id": n, "city": "Oslo"} for n in range(10_000)]
print(store(rows))
print(store({"path": "exports/orders/2026-05-01.parquet", "rows": len(rows)}))
```

Output:
```text
refused, 298890 bytes: save it to storage and pass the path
stored, 60 bytes
```

Airflow itself does not have this limit. It is an idea for your own tasks, because nothing else will stop you.

### What can be stored

The value must be turned into JSON. Text, numbers, lists, dictionaries, `None`, dates and a few other types work. An open connection, a file handle or an object of your own class does not. If you return such a thing, the task fails at the very end, after the work was done. A set or a tuple may come back as another type, so use lists.

### A different place for large values

A **custom XCom backend** changes where values are stored. The provider for object storage includes one that keeps small values in the database and writes larger ones to a bucket. The tasks do not change. It is a convenience, and not a reason to pass a million rows. Loading them into the memory of each task is still slow.

`ObjectStoragePath` from `airflow.sdk` is another good tool. It is a path that works the same for local files and for buckets, and it can be passed between tasks:

```python
from airflow.sdk import ObjectStoragePath

base = ObjectStoragePath("s3://aws_default@data-example/exports/")


@task
def export(ds=None) -> ObjectStoragePath:
    path = base / f"{ds}.csv"
    path.write_text("id,total\n1,50\n")
    return path
```

### Never put secrets there

Everybody who may see the DAG can read XComs. Do not return passwords, tokens or personal data. Tasks should read a secret themselves, as the next lesson shows.

### XComs and retries

When a task instance starts again, its old XComs are deleted. So the next task never sees a value from an attempt that failed. The other side: do not use XCom to remember something between two attempts or between two runs. For that, use a table of your own.

### Exercise

This task works in tests and makes the scheduler slow in production. Say why, and rewrite it.

```python
@task
def load_customers():
    return fetch_all("SELECT * FROM customers")
```

### Solution

The full table goes into the metadata database in every run. Write the data to storage and return its place:

```python
@task
def load_customers(ds=None) -> str:
    path = f"s3://data-example/customers/{ds}.parquet"
    fetch_to_parquet("SELECT * FROM customers", path)
    return path
```

If both tables are in the same database, it is even better to move nothing: let one SQL statement copy the rows inside the database.

### Key points

- An XCom is a small value that is stored for a task instance. The return value of a task is one.
- Pass paths, ids and counts, not data. The default store is the database that Airflow itself needs.
- Values must fit into JSON, and everybody with access can read them.
- In Airflow 3, name the task when you pull a value.

### Questions

Question: Why is it wrong to return a table of a million rows from one task to the next?
Answer: The value would be stored in Airflow's own database, which slows everything and can fail. Save the table in shared storage and return only its path.

Question: Why can two tasks not simply share a local file?
Answer: They may run on different workers or in different containers, with different disks. It works on a laptop and fails in production. Use object storage, a database or a shared volume, and pass the path.

Question: What happens to the XComs of a task when it is retried or cleared?
Answer: They are deleted before the new attempt starts. The next tasks see only values from the attempt that succeeded. So XCom is not a place for state that must survive an attempt.

Question: What is a custom XCom backend for?
Answer: It changes how values are stored, for example large values in a bucket and only a reference in the database. The code of the tasks stays the same. It protects the database, but moving large data between tasks still costs time and memory.

## Connections, variables and hooks
A DAG file is stored in git and read by many people. A password must never be in it. The address of the database is different in test and in production. So Airflow keeps such things outside the code and gives them a name.

### Connections

A **connection** has an id, a type, a host, a user, a password, a port and extra options in JSON. Your code uses only the id. There are three usual places for it:

1. **The web page or the command line**. The values are saved in the metadata database, and the password is encrypted.
2. **Environment variables** with the name `AIRFLOW_CONN_` plus the id in capitals:

```bash
export AIRFLOW_CONN_WAREHOUSE='{
  "conn_type": "postgres", "host": "db.example.com", "schema": "sales",
  "login": "airflow_jobs", "password": "from-your-secret-store", "port": 5432
}'
```

3. **A secrets backend**, such as the secret manager of your cloud or HashiCorp Vault. This is the best choice for production.

Airflow looks in the secrets backend first, then in the environment, then in the database. If a connection has an unexpected value, a second one with the same id in an earlier place is the usual reason. Connections from the environment do not appear in the web page.

### Variables

A **variable** is a named value for all DAGs, such as the name of a bucket:

```python
from airflow.sdk import Variable, task


@task
def upload():
    bucket = Variable.get("data_bucket", default="data-dev")
    limits = Variable.get("limits", deserialize_json=True)
```

Read variables **inside** a task or in a template (`{{ var.value.data_bucket }}`). At the top of the file, each reading of the file asks the database for the value.

Do not use variables for everything. A value that belongs to the logic, such as a list of tables, is better in the code, where changes are reviewed and can be undone. Variables are right for values that differ between test and production.

### Hooks

A **hook** is a Python class that opens a connection by its id and offers handy methods. Operators use hooks inside. You use one when no operator fits:

```python
from airflow.providers.postgres.hooks.postgres import PostgresHook


@task
def export_new_orders(ds=None) -> int:
    hook = PostgresHook(postgres_conn_id="warehouse")
    rows = hook.get_records(
        "SELECT id, total FROM orders WHERE day = %s", parameters=(ds,))
    return send_to_partner(rows)
```

Create hooks inside the task, not at the top of the file. For the raw values of a connection, there is `BaseHook.get_connection("warehouse")`.

### Write your own operator

If five DAGs contain the same twenty lines, make an operator. It has a constructor and a method `execute`:

```python
from airflow.sdk import BaseOperator


class RowCountCheckOperator(BaseOperator):
    template_fields = ("table", "day")

    def __init__(self, *, table, day, minimum, conn_id="warehouse", **kwargs):
        super().__init__(**kwargs)
        self.table, self.day = table, day
        self.minimum, self.conn_id = minimum, conn_id

    def execute(self, context):
        hook = PostgresHook(postgres_conn_id=self.conn_id)
        count = hook.get_first(
            f"SELECT count(*) FROM {self.table} WHERE day = %s",
            parameters=(self.day,))[0]
        if count < self.minimum:
            raise ValueError(f"{self.table} has only {count} rows for {self.day}")
        return count
```

Rules for the constructor: pass `**kwargs` on to `BaseOperator`, assign each template field to an attribute with the same name, and do no work. The constructor runs each time the file is read. At that moment, templates are not filled yet, so `self.day` still holds the text `{{ ds }}`. All work belongs in `execute`.

The table name is put into the text here, because a database cannot take a table name as a parameter. This is safe only because the DAG author chooses it. Never do this with a value from a form.

The code for custom operators lives in a normal Python package that is installed together with Airflow, or in the folder `plugins`.

### Test a connection

```bash
airflow connections get warehouse
airflow connections add warehouse_test --conn-uri \
  'postgres://jobs:secret@db-test.example.com:5432/sales'
```

A special character in a password, such as `@` or `/`, must be encoded in the URI form (`%40`, `%2F`). The JSON form does not have this problem.

### Exercise

A developer writes this at the top of a DAG file. Name three problems and fix them.

```python
API_KEY = "demo-key-123"
TABLES = Variable.get("tables").split(",")
hook = PostgresHook("warehouse")
```

### Solution

The key is in the code and so in git. Store it in a connection and read it in the task. `Variable.get` runs at each reading of the file and fails for everybody if the variable is missing. Put the list of tables into the code. The hook is created at the top, for nothing. Create it inside the task that uses it.

```python
TABLES = ["orders", "customers"]


@task
def copy(table: str):
    hook = PostgresHook(postgres_conn_id="warehouse")
    key = BaseHook.get_connection("partner_api").password
```

### Key points

- Code uses connection ids. Hosts and passwords live in a secrets backend, in the environment or in the database.
- The order is secrets backend, environment, database. The first match wins.
- Read variables inside tasks, and keep logic in the code, not in variables.
- A hook talks to a system from Python code. A custom operator puts repeated work into `execute`.

### Questions

Question: What is the difference between a connection and a variable?
Answer: A connection describes how to reach a system: host, user, password and options. A variable is a general named value, such as a bucket name. Passwords are always encrypted in connections, and hooks and operators use connections by their id.

Question: What is the difference between a hook and an operator?
Answer: A hook is a client for a system that you use inside Python code. An operator is a task in the DAG. Operators usually call hooks in their execute method.

Question: You changed a connection in the web page, but tasks still use the old host. Why?
Answer: A connection with the same id probably exists in the secrets backend or as an environment variable, and these are found first. Check both places on the machine where the task runs.

Question: Why must a custom operator do no work in its constructor?
Answer: The constructor runs each time Airflow reads the DAG file, not when the task runs. Work there slows down reading and runs at the wrong time, and template fields still contain the unfilled text.

## Wait for data with sensors
A partner puts a file on a server at some time between 3:00 and 6:00. You could start the DAG at 6:00 and lose three hours on good days. Better: start at 3:00 and wait for the file. A task that waits for something is a **sensor**.

### A sensor

```python
from airflow.providers.standard.sensors.filesystem import FileSensor

wait_for_file = FileSensor(
    task_id="wait_for_file",
    filepath="/data/incoming/{{ ds }}.csv",
    mode="reschedule",
    poke_interval=300,
    timeout=3 * 60 * 60,
)
```

Every five minutes, it looks for the file. After three hours, it gives up and fails. Other sensors wait for a key in a bucket, a row in a table, a finished job in a cloud, or a task in another DAG.

> The default timeout of a sensor is seven days. A file that never comes then blocks something for a week, and nobody hears about it. Always set your own timeout.

### Three ways to wait

A worker has a limited number of **slots**, places for running tasks. How much does waiting cost?

| Way | Uses a worker slot | Good for |
|---|---|---|
| `mode="poke"` (default) | the whole time | waits of seconds or a few minutes |
| `mode="reschedule"` | only during each check | long waits, checks every few minutes |
| deferrable | no slot | long waits, many at the same time |

The first way has a famous trap. This model has two slots. Two sensors wait, and the task that would create their files cannot start:

```python
def simulate(mode, slots=2, minutes=4):
    waiting = ["wait_a", "wait_b"]
    created = False
    for minute in range(1, minutes + 1):
        used = len(waiting) if mode == "poke" and not created else 0
        if not created and slots - used > 0:
            created = True
            return f"files created in minute {minute}, sensors can finish"
    return f"still stuck after {minutes} minutes: {used} of {slots} slots wait"


print("poke:      ", simulate("poke"))
print("reschedule:", simulate("reschedule"))
```

Output:
```text
poke:       still stuck after 4 minutes: 2 of 2 slots wait
reschedule: files created in minute 1, sensors can finish
```

This is called a **sensor deadlock**. Everything looks busy, and nothing moves.

### Deferrable operators

A **deferrable** operator starts the wait and then steps aside. It hands a small asynchronous check, the **trigger**, to a separate process, the **triggerer**, and frees its slot. One triggerer can watch many hundreds of things at once, because waiting costs almost nothing there. When the event happens, the task gets a slot again and finishes.

Many operators and sensors support this with an argument:

```python
wait_for_file = FileSensor(
    task_id="wait_for_file", filepath="/data/incoming/{{ ds }}.csv",
    deferrable=True, timeout=3 * 60 * 60)
```

You can make it the default for all with the option `default_deferrable` in the section `[operators]`. The triggerer must run, or deferred tasks wait forever.

The same helps with long jobs. An operator that starts a Spark job and waits two hours holds a slot for two hours. The deferrable form does not.

### Your own sensor

```python
from airflow.sdk import PokeReturnValue


@task.sensor(poke_interval=60, timeout=3600, mode="reschedule")
def wait_for_rows(ds=None) -> PokeReturnValue:
    count = count_rows("staging_orders", ds)
    return PokeReturnValue(is_done=count > 0, xcom_value=count)


process(wait_for_rows())
```

The function returns whether the wait is over, and can pass a value to the next task. Keep the check cheap, because it runs often. A full scan of a large table every minute is not a check.

### What if it never comes

With `soft_fail=True`, a sensor that reaches its timeout is **skipped** and not failed. The tasks after it are skipped too. Use this for optional data. For data that must come, let it fail and raise an alarm.

If the check itself has an error, for example a server that cannot be reached, the task fails and its `retries` count. The timeout covers all attempts of a sensor in `reschedule` mode together, so a retry does not start a new three hours.

### Is the file complete?

A sensor sees the file as soon as it exists, even if the partner is still writing. Then you read half of it. Agree on a rule: the sender writes under another name and renames the file at the end, or puts a small second file such as `2026-05-01.done` next to it. Wait for that one.

### Do not wait if you can be called

If you control the other side, you do not need a sensor. Another DAG can mark an **asset** as updated, which starts your DAG. An outside system can call the REST API of Airflow and start the run. Both are shown later.

### Exercise

Forty DAGs each wait up to four hours for a file from a different partner. The workers have 32 slots together. The current sensors use the default mode. What happens at 3:00, and what do you change?

### Solution

At 3:00, 32 sensors take all slots, and 8 wait in the queue. No other task of any DAG can run until files arrive. Change the sensors to `deferrable=True` and run a triggerer. If this is not possible, use `mode="reschedule"` with a check every five or ten minutes. Set a timeout of four hours in both cases.

### Key points

- A sensor is a task that waits for a condition. Always set a timeout.
- `poke` holds a slot during the whole wait, `reschedule` only for each check, and deferrable none.
- Too many waiting sensors in poke mode can block the tasks that they wait for.
- Agree on a sign that a file is complete.

### Questions

Question: All worker slots are taken by sensors and nothing else moves. What happened, and how do you prevent it?
Answer: Sensors in poke mode keep their slot while they wait, and the tasks that would create the awaited data cannot get one. Use reschedule mode or deferrable sensors, and set timeouts. A separate pool for sensors also limits the damage.

Question: What is a deferrable operator, and which process does it need?
Answer: It gives its wait to an asynchronous trigger that runs in the triggerer process, and it frees the worker slot. When the trigger fires, the task continues on a worker. Without a running triggerer, deferred tasks never continue.

Question: When is poke mode still the right choice?
Answer: For short waits with frequent checks, such as up to a minute or two. The overhead of stopping and starting the task again for each check would be larger than the cost of the slot.

Question: What does soft_fail do?
Answer: When the sensor reaches its timeout, it is marked as skipped, and so are the tasks behind it with the default rule. The run is not failed. It is right for optional data, and wrong for data that must arrive.

## Branches, skipped tasks and trigger rules
On the first day of a month, the pipeline must also build a monthly report. On days with no data, it should stop without an error. The graph is fixed, but not every task must run each time.

### Choose a path

```python
@task.branch
def daily_or_monthly(ds=None) -> str:
    return "monthly_report" if ds.endswith("-01") else "daily_report"


choice = daily_or_monthly()
choice >> [daily_report, monthly_report]
```

A **branch** task returns the id of the task that should run, or a list of ids. The other tasks directly behind it are **skipped**. If the task is in a group, the id must include the group, such as `reports.monthly_report`.

### Stop early

```python
@task.short_circuit
def has_rows(count: int) -> bool:
    return count > 0


has_rows(count_new_rows()) >> transform_rows() >> load_rows()
```

A **short circuit** task lets the rest run if its value is true. If not, everything behind it is skipped, and the run still counts as successful. A task can also skip itself:

```python
from airflow.exceptions import AirflowFailException, AirflowSkipException

if not is_working_day(ds):
    raise AirflowSkipException("holiday")
if bad_credentials:
    raise AirflowFailException("a retry will not help")
```

The second one fails at once, without retries.

### Skipped is contagious

Now the part that surprises everybody. Both paths meet again:

```text
          /--> daily_report ----\
choice --<                       >--> send_email
          \--> monthly_report --/
```

`send_email` waits for both. By default, both must be `success`. One of them is `skipped`, so `send_email` is skipped as well, and nobody gets an email. The way out is a different **trigger rule**: `trigger_rule="none_failed_min_one_success"`.

| Rule | The task runs when |
|---|---|
| `all_success` (default) | all upstream tasks succeeded |
| `none_failed` | none failed; skipped is fine |
| `none_failed_min_one_success` | none failed, and at least one succeeded |
| `all_done` | all are finished, in whatever state |
| `one_failed` | at least one failed; does not wait for the others |
| `one_success` | at least one succeeded; does not wait for the others |
| `all_failed` | all failed |
| `always` | without looking at them |

This program computes the result for the common rules:

```python
def decide(rule, states):
    failed = any(s in ("failed", "upstream_failed") for s in states)
    success = "success" in states
    skipped = "skipped" in states
    if rule == "all_success":
        return "upstream_failed" if failed else "skipped" if skipped else "run"
    if rule == "none_failed":
        return "upstream_failed" if failed else "run"
    if rule == "none_failed_min_one_success":
        if failed:
            return "upstream_failed"
        return "run" if success else "skipped"
    if rule == "all_done":
        return "run"
    if rule == "one_failed":
        return "run" if failed else "skipped"


cases = [["success", "skipped"], ["success", "failed"], ["skipped", "skipped"]]
for states in cases:
    print(states)
    for rule in ("all_success", "none_failed_min_one_success", "all_done"):
        print("   ", rule, "->", decide(rule, states))
```

Output:
```text
['success', 'skipped']
    all_success -> skipped
    none_failed_min_one_success -> run
    all_done -> run
['success', 'failed']
    all_success -> upstream_failed
    none_failed_min_one_success -> upstream_failed
    all_done -> run
['skipped', 'skipped']
    all_success -> skipped
    none_failed_min_one_success -> skipped
    all_done -> run
```

### A trap with clean up tasks

You add a last task `clean_up` with `all_done`, so that it always runs. Then a task fails, `clean_up` runs and succeeds, and the whole run is **green**. The state of a run is decided by its last tasks, the **leaves**. The only leaf is `clean_up`, and it succeeded.

The right tool is **setup and teardown**:

```python
from airflow.sdk import setup, task, teardown


@setup
def create_cluster() -> str: ...


@teardown
def delete_cluster(cluster_id: str): ...


cluster = create_cluster()
cluster >> run_job(cluster) >> delete_cluster(cluster)
```

A teardown task runs even if the work failed, as long as its setup succeeded. By default, its own result does not decide the state of the run, so a failure of the job stays visible. If you clear the job for a second try, Airflow also runs the setup and the teardown again. This is made for things that cost money while they exist.

### A choice with data

The branch task often needs a value from an earlier task. Pass it in, as with every TaskFlow function: `choice = pick_path(count_rows())`. Keep the decision simple and log the reason, such as `print(f"{count} rows, small path")`. When somebody asks in three months why the large path did not run, this line is the answer.

If a branch only selects between two ways to do the same step, you may not need it. An `if` inside one task is shorter and easier to test. Use a branch when the paths have several tasks each, or when people should see the decision in the graph.

### Only the newest run

`LatestOnlyOperator` skips the tasks behind it for all runs except the newest one. Use it in front of "send email", so that a backfill of 90 days does not send 90 emails.

### Exercise

A DAG has `load`, then a branch to `small_path` or `big_path`, then `join`, then `notify`. `join` never runs. Fix it. What should happen to `notify` when `big_path` fails?

### Solution

Set `trigger_rule="none_failed_min_one_success"` on `join`. `notify` keeps the default rule, because `join` succeeds. When `big_path` fails, `join` and `notify` are `upstream_failed`, and the run is failed. If somebody must hear about failures, use a callback on the DAG, and do not turn `notify` into an `all_done` task.

### Key points

- A branch returns the ids of the tasks to run. The others behind it are skipped.
- With the default rule, one skipped upstream task means that the task is skipped too.
- Use `none_failed_min_one_success` where branches meet.
- Clean up with setup and teardown, so that a failed run stays failed.

### Questions

Question: After a branch, the task that joins both paths is always skipped. Why, and how do you fix it?
Answer: The path that was not chosen is skipped, and the default rule all_success is then not met, so the skip is passed on. Set the trigger rule of the joining task to none_failed_min_one_success.

Question: A run is green although a task in the middle failed. How is that possible?
Answer: The state of the run depends on its last tasks. A final task with the rule all_done ran after the failure and succeeded. Use a teardown task for cleaning, which is ignored for the state, or add the important tasks as leaves.

Question: What is the difference between a branch and a short circuit?
Answer: A branch chooses which of the tasks directly behind it run. A short circuit decides whether everything behind it runs or is skipped. The second is right for "stop here if there is nothing to do".

Question: When do you raise AirflowFailException and not a normal error?
Answer: When a retry cannot help, for example with a wrong password or an invalid configuration. A normal error uses the configured retries, which costs time and may lock an account.
