---
title: Reliable pipelines
level: intermediate
---

## Tasks that can run twice
At 2:10, a worker inserts yesterday's sales into a table. At 2:11, before it can report success, the machine dies. Airflow sees a dead task and runs it again. Now every sale is in the table twice. This is not a rare accident. Retries, reruns and backfills are the daily use of Airflow, so each task will run more than once in its life.

A task is **idempotent** if running it again for the same run gives the same result as running it once.

### Replace the period

The most useful pattern: a run owns exactly one period and replaces it completely.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE staging (day TEXT, total INTEGER)")
db.execute("CREATE TABLE sales (day TEXT, total INTEGER)")
db.executemany("INSERT INTO staging VALUES (?, ?)",
               [("2026-05-01", 50), ("2026-05-01", 70), ("2026-05-02", 10)])


def load_append(ds):
    with db:
        db.execute("INSERT INTO sales SELECT * FROM staging WHERE day = ?", (ds,))


def load_replace(ds):
    with db:
        db.execute("DELETE FROM sales WHERE day = ?", (ds,))
        db.execute("INSERT INTO sales SELECT * FROM staging WHERE day = ?", (ds,))


def total():
    return db.execute("SELECT sum(total) FROM sales").fetchone()[0]


load_append("2026-05-01")
load_append("2026-05-01")
print("append twice: ", total())
load_replace("2026-05-01")
load_replace("2026-05-01")
print("replace twice:", total())
```

Output:
```text
append twice:  240
replace twice: 120
```

The `with db:` block is a transaction. Without it, a crash between the two statements leaves an empty day, and readers may see the gap. For files, write to a path that contains the date, `sales/day=2026-05-01/`, and overwrite it. For very large tables, load into a new partition and swap it in at the end.

### Merge by key

If changes arrive for old rows too, there is no period to replace. Use an upsert or `MERGE` with the business key: insert new rows and update known ones. The same input applied twice gives the same table.

### Four rules

1. **No current time.** `datetime.now()`, `CURRENT_DATE` or "the newest file" give another answer next week. Use the dates of the run.
2. **Clear input.** Read a given period or a given file, not "everything new since the last time", unless you store the position with the result.
3. **Atomic output.** The result is complete or not visible. Use a transaction, or write to a temporary place and rename.
4. **One effect for each task.** If a task writes a table **and** sends an email, a retry sends a second email.

### Effects that cannot be replaced

An email cannot be replaced. A payment must not be repeated. Put such a step into its own task, as late as possible, and protect it. Send an idempotency key to the other side if it supports one, or store a mark in a table with a unique key:

```python
@task(retries=0)
def send_report(ds=None):
    if not claim("report-email", ds):
        print("was sent before")
        return
    send_email(subject=f"Sales for {ds}")
```

`claim` inserts a row with the name and the date, and returns false if it exists. If the process dies between both steps, the email is missing, not doubled. For an email, this is usually the better mistake. For an important message, turn the order around.

### Small steps, and data in between

A pipeline of `extract`, `transform` and `load` with files between the steps has a big advantage. If `load` fails, only `load` runs again, with exactly the same input. Keep the raw data as it came. When you find a mistake in the transformation in June, you can build January again, even if the source has deleted its old rows.

### Do not depend on the run before

If the run of May 3 needs a result of May 2, runs must go one after the other, and a backfill is slow. Sometimes this is necessary, for example for a running balance. Then set `depends_on_past=True` on the task or `max_active_runs=1` on the DAG. But first think about a design in which each day can be computed alone from raw data.

### Exercise

This task runs hourly. Find three reasons why it is not idempotent, and describe a better version.

```python
@task(retries=3)
def import_events():
    files = sorted(os.listdir("/in"))
    rows = read(files[-1])
    db.execute("INSERT INTO events VALUES ...", rows)
    os.remove(f"/in/{files[-1]}")
```

### Solution

First, it takes the newest file, so a retry an hour later reads another one. Second, the plain insert adds the rows again after a crash. Third, it deletes the input, so a rerun has nothing to read. Better: build the file name from the run, such as `events_{{ ts_nodash }}.csv`. Delete and insert the rows of that hour in one transaction. Leave the file in place, and let another task delete files older than 30 days.

### Key points

- Every task will run more than once. The second run must not change the result.
- Replace a whole period in one transaction, or merge by key. Do not only append.
- Take dates from the run, never from the clock.
- Give emails and payments their own task with their own protection.

### Questions

Question: A task inserts rows, then the worker dies before it reports success. What happens on the retry, and how do you keep the data right?
Answer: The task runs again and would insert the same rows twice. Make it idempotent, for example by deleting that day's rows and inserting them again in one transaction.

Question: Why is "load everything newer than the last run" risky?
Answer: The result depends on what ran before. After a failure, a rerun or a manual run, rows are missed or doubled. A run that loads a fixed period from its own dates gives the same result every time.

Question: How do you handle a step that sends an email in a pipeline with retries?
Answer: Put it in a separate task at the end, so that failures of other steps do not repeat it. Store a mark for the run with a unique key before sending, or use an idempotency key if the service has one.

Question: Why keep raw data between extract and transform?
Answer: You can repeat the transformation without asking the source again, even when the source has changed or deleted rows. It also lets a single failed step run again with exactly the same input.

## Retries, timeouts and alerts
Networks break for a minute. Databases restart. Most failures at night go away if you try again. Others do not, and somebody must know. A good setup handles the first kind alone and is loud about the second.

### Retries

```python
from datetime import timedelta

default_args = {
    "retries": 3,
    "retry_delay": timedelta(minutes=2),
    "retry_exponential_backoff": True,
    "max_retry_delay": timedelta(minutes=30),
    "execution_timeout": timedelta(hours=1),
}
```

`retries=3` means up to four attempts in total. With **exponential backoff**, the pause grows after each attempt:

```python
def delays(first, retries, longest):
    return [min(first * 2 ** attempt, longest) for attempt in range(retries)]


for retries in (3, 6):
    waits = delays(2, retries, 30)
    print(retries, "retries wait", waits, "minutes, together", sum(waits))
```

Output:
```text
3 retries wait [2, 4, 8] minutes, together 14
6 retries wait [2, 4, 8, 16, 30, 30] minutes, together 90
```

Airflow adds small random changes to these times, so that many tasks do not all come back in the same second. Think about the total. If your database needs ten minutes to restart, three retries after ten seconds each are useless.

Retries are safe only for idempotent tasks. And they hide problems. A task that succeeds each night at the third attempt is sick. Look at the number of attempts from time to time.

### Timeouts

Without a limit, a call that never answers blocks a slot forever.

| Setting | Limits |
|---|---|
| `execution_timeout` on the task | one attempt of a task |
| `timeout` on a sensor | the whole wait |
| `dagrun_timeout` on the DAG | the whole run |

Set `execution_timeout` in `default_args`, about three times the normal duration. When it is reached, the attempt fails and the normal retries follow. Set timeouts in your clients too, such as `requests.get(url, timeout=30)`.

### Callbacks

A **callback** is a function that Airflow calls when a state is reached:

```python
def tell_team(context):
    ti = context["task_instance"]
    post_to_chat(
        f"{ti.dag_id}.{ti.task_id} failed for {context['run_id']}\n"
        f"log: {ti.log_url}")


@dag(schedule="@daily", start_date=datetime(2026, 1, 1), catchup=False,
     default_args={"on_failure_callback": tell_team})
def daily_sales(): ...
```

- `on_failure_callback` runs when a task has finally failed, after all retries.
- `on_retry_callback` runs before each retry.
- `on_success_callback` runs after success.

On the DAG itself, `on_failure_callback` runs once for the whole run. This is often better. If 20 tasks fail because one database is down, you want one message, not 20. Such a function should use `context["dag_run"]`, because it is about the run and not about one task.

Ready classes, the **notifiers**, exist for email, chat tools and on-call services in the providers. They are used in the same place: `on_failure_callback=SmtpNotifier(...)`.

> An error in the callback itself does not show in the task's log. Test it once with a task that fails on purpose. A silent alarm is worse than none, because everybody trusts it.

### What to put into a message

At 3 a.m., the reader wants to know: what is broken, who is affected, and what can I do. So include the DAG, the date, a link to the log, and a link to a page with steps for this pipeline. Write this text into `doc_md` of the DAG, which the web page shows.

### Late is also a failure

A run that hangs does not fail. A scheduler that is down starts nothing, and no callback runs. The report is simply missing. So you also need an alarm for "not finished by 7:00". In Airflow 2, this was called SLA, and it did not work well. Version 3 removed it, and version 3.1 brought **deadline alerts** as the replacement. They are still marked as experimental, so read the notes of your version. An independent check outside Airflow is a good addition: a small job that looks at the target table and asks whether today's data is there.

### Which alarm for which case

- A task was retried: no message, only a number in a report.
- A run failed that nobody needs before noon: a message in the chat.
- A run failed that is needed at 7:00: wake somebody.

If each failure wakes somebody, people stop reading. This is called alarm fatigue, and it is how the important failure gets lost.

### Fail fast, or go on

If one of 50 independent tables fails, the other 49 should be loaded. That is the normal behavior. If all work is useless after the first failure, `fail_fast=True` on the DAG stops the running tasks. (In version 2, it was called `fail_stop`.)

### Exercise

A task calls a partner's API. It normally takes 2 minutes. The partner has a maintenance window of 20 minutes some nights. When the login is wrong, the account is locked after five attempts. Choose the settings.

### Solution

Use `retries=4`, `retry_delay=timedelta(minutes=3)` with exponential backoff. This waits about 3, 6, 12 and 24 minutes, so it survives the window. Set `execution_timeout` to about 10 minutes. In the code, turn a wrong login (status 401) into `AirflowFailException`, so that no retry follows and the account is not locked.

### Key points

- Use retries with growing pauses, and choose them by how long an outage normally lasts.
- Set `execution_timeout` for every task and timeouts in every client.
- Send one message for each failed run with a link to the log, and test the callback.
- A missing run raises no error. Check for data that is late from outside as well.

### Questions

Question: You set retries=2. How often can the task run in one DAG run?
Answer: Up to three times: the first attempt and two retries. If all fail, the task is failed, and the failure callback runs.

Question: What is the difference between execution_timeout and dagrun_timeout?
Answer: execution_timeout limits a single attempt of one task and is followed by the normal retries. dagrun_timeout limits the whole run, and when it is reached, the run is marked as failed and tasks that are not finished are stopped or skipped.

Question: Why is it dangerous to rely only on failure callbacks?
Answer: They run only if something was started and failed. If the scheduler is down, the DAG is paused or a run hangs, there is no failure and no message. Add a check that the data has arrived by a certain time, outside of Airflow.

Question: When should a task not be retried?
Answer: When the error cannot go away, such as a wrong password or an invalid file, or when the step is not idempotent, such as a payment without a key. Raise AirflowFailException or set retries to zero.

## Catchup, backfill and reruns
You write a new DAG in May, and the business wants the numbers since January. Or you find an error in a calculation that has been there for three weeks. In both cases, you need runs for the past. This is where dates that come from the run pay off.

### Catchup

`start_date` is January 1, the schedule is daily, and today is May 10. With `catchup=True`, Airflow creates all missing runs, about 130, as fast as the limits allow. With `catchup=False`, it creates only the newest one and goes on from there.

```python
from datetime import date, timedelta


def missing_runs(start, today, existing, catchup):
    days = [start + timedelta(days=n) for n in range((today - start).days)]
    missing = [d for d in days if d not in existing]
    return missing if catchup else missing[-1:]


start, today = date(2026, 1, 1), date(2026, 5, 10)
for catchup in (True, False):
    runs = missing_runs(start, today, set(), catchup)
    print("catchup", catchup, "->", len(runs), "runs, first", runs[0])
```

Output:
```text
catchup True -> 129 runs, first 2026-01-01
catchup False -> 1 runs, first 2026-05-09
```

The default was `True` in Airflow 2 and is `False` in Airflow 3. Always write it into the file, so that the behavior does not depend on the version. Many teams have a story about a new DAG with an old start date that started 700 runs and sent 700 emails.

Catchup also works when a DAG was paused for a week. With `True`, the missed days are made up when you switch it on. With `False`, they stay missing, and you must fill them yourself.

### Backfill

A **backfill** creates runs for a chosen range, whatever the catchup setting is. In Airflow 3, the scheduler does this. You start it in the web page or here:

```bash
airflow backfill create --dag-id daily_sales \
  --from-date 2026-01-01 --to-date 2026-04-30 \
  --max-active-runs 4 --reprocess-behavior failed --dry-run
```

`--dry-run` shows which runs would be created. `--reprocess-behavior` says what to do with dates that already have a run: `none` leaves them alone, `failed` repeats failed ones, `completed` repeats all. `--run-backwards` starts with the newest day, which is good when recent numbers matter most. In Airflow 2, the command was `airflow dags backfill` with `--start-date` and `--end-date`.

### Clear: run again what exists

To repeat a run that exists, you **clear** its task instances. The state is removed, and the scheduler starts them again:

```bash
airflow tasks clear daily_sales --start-date 2026-04-10 --end-date 2026-04-30 \
  --task-regex 'transform' --downstream
```

In the web page, click on a task and then on Clear. You choose whether also the later tasks (**downstream**), the earlier ones (**upstream**) or other dates are included. After you fix a calculation, clear the task with everything downstream, or the report keeps the old numbers.

Clearing is not the same as **Mark success**. That only changes the color. The work is not done. Use it when you did the step by hand.

### Before a large backfill

1. **Is each task idempotent?** If not, you double the data for 130 days.
2. **Does the source still have the old data?** Many systems keep 30 days only.
3. **Is there any effect outside?** Emails, calls to partners. Skip them with `LatestOnlyOperator` or a param.
4. **How much load does it make?** 16 days at the same time can stop the production database. Set `--max-active-runs`, and use a pool for the shared system.
5. **Try one day first**, compare the result, then run the rest.

### Large ranges in fewer runs

130 daily runs that each scan a large table are expensive. If the logic allows it, make the period a param and let one manual run process a whole month in one query. Use the same code, with another start and end.

### Limits for the past

`max_active_runs` on the DAG says how many runs may be active at the same time, 16 by default. For DAGs whose runs depend on each other, set it to 1. With `depends_on_past=True`, a task waits until the same task in the run before has succeeded. One old failure then stops all later days, which is right for a running balance and wrong for most other pipelines.

### Exercise

A tax rate was wrong from April 10 to April 30. The DAG has `extract`, `transform`, `report` and `send_email`. The raw files still exist. Describe the steps to repair it, without a second email to customers.

### Solution

Fix the rate in `transform`, ideally as a table with dates from which each rate is valid. Test one day with `airflow tasks test daily_sales transform 2026-04-10`, and compare. Then clear `transform` and `report` for April 10 to 30, without `send_email`, or make sure that this task skips old runs. `extract` does not run again, because the raw files are right. At the end, compare the totals before and after.

### Key points

- Catchup creates all missing runs since the start date. Its default differs between versions, so always write it.
- A backfill creates runs for a chosen range. Clearing repeats runs that exist.
- Check idempotence, old source data, outside effects and load before a large backfill.
- Marking a task as success does not do its work.

### Questions

Question: You deploy a DAG with a start date two years ago, and hundreds of runs start. Why, and how do you avoid it?
Answer: Catchup is on, so Airflow creates a run for every missed period since the start date. Set catchup to False, or choose a later start date. If the past is needed, use a backfill with a limit on active runs.

Question: What is the difference between clearing a task and marking it as success?
Answer: Clearing removes the state, so the scheduler runs the task again. Marking as success only sets the state, so later tasks may continue, but the work of this task is not done.

Question: What do you check before you backfill six months?
Answer: That tasks are idempotent and use the run's dates, that the source still has the data, that no emails or outside calls are repeated, and that the load on shared systems is limited. Then I run one day, compare the result, and start the rest.

Question: When is depends_on_past useful, and what is its price?
Answer: When each period needs the result of the one before, such as a running balance. The price is that one failed day stops all later days, and that a backfill can only run one day after the other.

## Find out why a task failed or did not start
There are two kinds of trouble. A task failed: then there is a log. Or a task does not start: then there is no log, and people are lost. Both can be solved with a fixed order of questions.

### A task failed

Open the task instance and its log. Read from the bottom up. The last lines name the error, and above them stands the stack trace. Then ask:

1. **Which attempt?** The page has a tab for each attempt. The first one may show the real error, and the later ones only its result.
2. **Is it my code or the environment?** `KeyError` is code. `Connection refused` is the environment.
3. **Did it work for other dates?** If only one date fails, the data of that day is special.
4. **Which values did it use?** Look at the rendered template and at the XComs of the tasks before it.

Then repeat it alone: `airflow tasks test my_dag my_task 2026-05-01` with the same date, on a test system.

### Failed without an error in the log

The log simply stops in the middle of the work. No exception. Usually the process was killed from outside.

- **Out of memory** is the most common reason. The operating system or Kubernetes kills the process. In Kubernetes, the pod has the reason `OOMKilled`. Load less data into Python, or give the task more memory.
- **The worker disappeared**, for example because of an update. Running tasks send heartbeats. If they stop, the scheduler decides that the task is dead and fails or retries it. Older texts call this a **zombie task**.
- **Somebody** cleared the task or marked it by hand. The audit log shows it.

### A task does not start

Go along the way that a task takes, and ask at each station:

```python
def why_not_running(facts):
    questions = [
        ("dag is paused", facts["paused"]),
        ("no scheduler heartbeat", not facts["scheduler_ok"]),
        ("start date is in the future", facts["starts_later"]),
        ("limit of active runs reached", facts["active_runs"] >= facts["max_runs"]),
        ("waits for upstream tasks", not facts["upstream_ok"]),
        ("no free slot in the pool", facts["pool_free"] == 0),
        ("limit of active tasks", facts["active_tasks"] >= facts["max_tasks"]),
        ("no free worker", facts["worker_slots_free"] == 0),
    ]
    return next((reason for reason, true in questions if true), "should run soon")


facts = {"paused": False, "scheduler_ok": True, "starts_later": False,
         "active_runs": 1, "max_runs": 16, "upstream_ok": True, "pool_free": 0,
         "active_tasks": 3, "max_tasks": 16, "worker_slots_free": 5}
print(why_not_running(facts))
print(why_not_running(facts | {"pool_free": 4, "worker_slots_free": 0}))
print(why_not_running(facts | {"paused": True}))
```

Output:
```text
no free slot in the pool
no free worker
dag is paused
```

The state tells you how far the task came:

| State | Look at |
|---|---|
| no run at all | paused DAG, start date, schedule, import errors, scheduler |
| `none` | upstream tasks, trigger rule, `depends_on_past` |
| `scheduled` for a long time | pool, limits for DAG and task |
| `queued` for a long time | workers, their number of slots, the queue name |
| `deferred` for a long time | is the triggerer running? |

### The DAG is missing or old

If the DAG is not in the list, look at import errors. Typical causes are a syntax error, a package that is missing on the machine that reads the files, or a variable that does not exist there.

If an old form of the DAG runs, the new file has perhaps not arrived everywhere. The process that reads the files, the workers and the triggerer must all see the same version of the code. In version 3, each run remembers the version of the DAG that it used, and the web page can show the older structure.

### Useful commands

```bash
airflow dags list-import-errors
airflow dags list-runs daily_sales
airflow tasks states-for-dag-run daily_sales scheduled__2026-05-01T00:00:00+00:00
airflow config get-value core parallelism
airflow info
```

### Log what the next person needs

A log with "done" helps nobody. Write how many rows were read and written, which file, which period, and how long it took. `print` and the normal `logging` module both end up in the task log. Never log passwords or full personal records. Airflow hides values of connections that it knows as secret, but it cannot know them all.

### Exercise

At 2:08 at night, an alarm wakes you. 30 tasks are `queued` since 2:00. The scheduler is healthy, and no task is running. What is the most likely cause, and what are your next two steps?

### Solution

`queued` means that the scheduler has done its part. No worker takes the tasks. So the workers are down, or they listen to another queue, or they cannot reach the message broker. First, look at the workers: do the processes or pods exist, and what do their logs say? Second, compare the queue of the tasks with the queues of the workers. If the workers are back soon, the tasks run by themselves. Tasks that stay in `queued` longer than `task_queued_timeout`, ten minutes by default, are tried again or marked as failed, so you may have to clear them.

### Key points

- Read the log of the first attempt from the bottom, then check the rendered values.
- A log that stops without an error usually means that the process was killed, often for lack of memory.
- For a task that does not start, the state shows the place: none, scheduled, queued or deferred.
- All parts of Airflow must see the same version of the code.

### Questions

Question: A task has been scheduled for an hour but not queued. What do you check?
Answer: The limits: free slots in its pool, the maximum of active tasks for the DAG, the maximum for this task and the global parallelism. The conditions of the task are met, but something does not allow it to be handed over.

Question: A task is queued for many minutes. What does this tell you?
Answer: The scheduler has given it to the executor, but no worker has taken it. Workers may be down, full, or listening to another queue. On Kubernetes, the pod may wait for resources or fail to load its image.

Question: The log of a failed task just ends without an exception. What is the likely reason?
Answer: The process was killed, most often because it used too much memory, or the machine went away. Check the events of the container for an out of memory reason, and reduce the data that is held in Python or raise the limit.

Question: What is a zombie task?
Answer: A task instance that is marked as running although its process no longer lives or no longer sends heartbeats. The scheduler notices the missing heartbeats and marks it as failed, and the normal retries follow.
