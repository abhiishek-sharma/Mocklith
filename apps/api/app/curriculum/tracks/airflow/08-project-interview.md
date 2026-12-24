---
title: Project and interview preparation
level: advanced
---

## Project: a pipeline that you can repeat
You will build the nightly pipeline of a chain of bike rental shops. Partners drop one file for each city. The pipeline finds the files of the day, loads each into a staging table, checks the data, publishes it, and tells the next team. It must survive a missing file, a broken file and a rerun.

### The plan

```text
find_files --> load_file (one for each file) --> check --> publish --> asset
```

| Decision | Reason |
|---|---|
| explicit interval timetable | `ds` means the same in all versions |
| one mapped task for each file | a broken file is repeated alone |
| staging table, then publish | readers never see half of the data |
| replace the day | a rerun gives the same result |
| asset at the end | the report starts when the data is ready |

### Step 1: the logic as plain functions

This module, `rentals.py`, knows nothing about Airflow. It takes a database connection, so it can be tested with SQLite.

```python
import csv
import io
import sqlite3

SCHEMA = """
CREATE TABLE staging (day TEXT, file TEXT, bike TEXT, minutes INTEGER);
CREATE TABLE rentals (day TEXT, bike TEXT, minutes INTEGER);
"""


def load_text(db, day, file, text):
    lines = csv.DictReader(io.StringIO(text))
    rows = [(day, file, line["bike"], int(line["minutes"])) for line in lines]
    with db:
        db.execute("DELETE FROM staging WHERE day = ? AND file = ?", (day, file))
        db.executemany("INSERT INTO staging VALUES (?, ?, ?, ?)", rows)
    return len(rows)


def problems(db, day, expected):
    sql = "SELECT count(*), sum(minutes < 0) FROM staging WHERE day = ?"
    count, bad = db.execute(sql, (day,)).fetchone()
    if count != expected or bad:
        return f"{count} rows for {expected} loaded, {bad} with bad minutes"
    return ""


def publish(db, day):
    with db:
        db.execute("DELETE FROM rentals WHERE day = ?", (day,))
        db.execute("INSERT INTO rentals SELECT day, bike, minutes"
                   " FROM staging WHERE day = ?", (day,))


if __name__ == "__main__":
    db, day = sqlite3.connect(":memory:"), "2026-05-01"
    db.executescript(SCHEMA)
    for attempt in (1, 2):
        total = load_text(db, day, "oslo.csv", "bike,minutes\nb1,30\nb2,45\n")
        total += load_text(db, day, "lima.csv", "bike,minutes\nb9,5\n")
        print("attempt", attempt, "problems:", problems(db, day, total) or "none")
        publish(db, day)
        print(db.execute("SELECT count(*) FROM rentals").fetchone()[0], "published")
```

Output:
```text
attempt 1 problems: none
3 published
attempt 2 problems: none
3 published
```

The second attempt gives the same three rows. Each file replaces only its own rows in staging, so parallel tasks do not disturb each other.

`load_text` turns the minutes into a number, so a text such as `abc` raises an error for this one file. `problems` compares the number of rows in staging with the number that the tasks report. The two differ if an old file of an earlier attempt is still there, for example because the partner renamed it. `publish` is the only function that touches the table that people read.

### Step 2: the DAG

```python
from datetime import datetime, timedelta

from airflow.sdk import Asset, dag, task
from airflow.timetables.interval import CronDataIntervalTimetable

RENTALS = Asset("s3://warehouse-example/rentals/")


@dag(
    schedule=CronDataIntervalTimetable("0 3 * * *", timezone="UTC"),
    start_date=datetime(2026, 1, 1),
    catchup=False,
    max_active_runs=2,
    tags=["rentals"],
    default_args={"retries": 3, "retry_delay": timedelta(minutes=3),
                  "execution_timeout": timedelta(minutes=20)},
    on_failure_callback=run_failed,
)
def rentals_daily():
    @task
    def find_files(ds=None) -> list[str]:
        files = list_bucket(f"rentals/{ds}/", suffix=".csv")
        if not files:
            raise ValueError(f"no files for {ds}")
        return files

    @task(pool="warehouse", max_active_tis_per_dagrun=8)
    def load_file(path: str, ds=None) -> int:
        return rentals.load_text(warehouse(), ds, path, read_text(path))

    @task(retries=0)
    def check(counts: list[int], ds=None) -> None:
        found = rentals.problems(warehouse(), ds, sum(counts))
        if found:
            raise ValueError(found)

    @task(outlets=[RENTALS])
    def publish(ds=None) -> None:
        rentals.publish(warehouse(), ds)

    check(load_file.expand(path=find_files())) >> publish()


rentals_daily()
```

`list_bucket`, `read_text`, `warehouse` and `run_failed` stand for small helpers of your own, most of them built on hooks. `check` has no retries, because bad data does not get better in three minutes. The parameter style of the SQL (`?` or `%s`) depends on your database.

Two small things carry much of the weight. `check(...) >> publish()` draws an arrow without data, because `publish` needs only the permission to go on. And `find_files` raises an error for an empty list. Without this, `expand` would create no copies, everything behind it would be skipped, and the run would be green on a day without data.

### Step 3: see it fail

- Remove all files of a day. `find_files` retries for some minutes and then fails with a clear text.
- Put the word `abc` into the minutes of one file. Only this copy fails. Repair the file, and clear the copy with its downstream tasks.
- Clear the whole run. The number of rows in `rentals` stays the same.
- Stop the worker during `load_file`. After some minutes, the task runs again, and the rows are not doubled.

### Step 4: fill the past

```bash
airflow backfill create --dag-id rentals_daily --from-date 2026-04-01 \
  --to-date 2026-04-30 --max-active-runs 2 --dry-run
```

Look at the list, and then run it without `--dry-run`. The pool protects the database while this happens.

### Step 5: the next team

Their DAG has `schedule=[RENTALS]`. It starts after `publish`, whether that is at 3:05 or, on a bad day, at 9:40.

### Exercise

Files for a day sometimes arrive after the run. Extend the design, so that a late file is still loaded, without a person who watches.

### Solution

Add a second DAG that runs each hour. It lists the files of the last three days, compares them with the names in `staging`, and starts `rentals_daily` for each day with a missing file, through `TriggerDagRunOperator` with a param for the day. For this, the first DAG reads the day from the param if it is given, and from `ds` if not. Because a day is always replaced, a second run for it is safe.

### Key points

- Write the logic as plain functions, and let the DAG show only the structure.
- Load into staging, check, and then publish the whole day in one transaction.
- Test by breaking things: a missing file, a broken file, a rerun, a dead worker.
- The next team depends on the asset, not on a time.

### Questions

Question: Why does the pipeline load into staging first?
Answer: Files arrive in parallel and may be broken. In staging, they can be checked together. Only when the checks pass is the day replaced in the final table in one transaction, so readers never see partial or wrong data.

Question: Why does the check task have no retries?
Answer: It fails when the data is wrong, and waiting does not change the data. Retries would only delay the alarm. The loading tasks keep their retries, because network errors do go away.

Question: One of 40 files is broken. What do you do in this design?
Answer: The other 39 copies are done. I repair or replace the file, clear only the failed copy together with the check and publish tasks behind it, and they run with all 40 files.

## Airflow questions that interviews repeat
Interviewers for data roles ask about Airflow because it shows whether you have run pipelines or only written them. The best answers contain a reason and something that went wrong. This lesson collects the usual questions and the traps in them.

### Explain it in one minute

"Airflow is an orchestrator. I describe pipelines in Python as graphs of tasks. The DAG processor reads the files. The scheduler creates runs and hands tasks that are ready to an executor, which starts them on workers. All state is in a metadata database. The heavy work happens in other systems, such as a warehouse or Spark. I make each task safe to repeat, so that retries and backfills cannot damage data."

### Pairs that people mix up

| Pair | Difference |
|---|---|
| logical date and start time | the period or moment of the run; when it really began |
| catchup and backfill | automatic for missed runs; by hand for a chosen range |
| clear and mark success | runs the work again; changes only the state |
| operator and hook | a task; a client inside code |
| executor and operator | where all tasks run; what one task does |
| pool and parallelism | protects one system; limits the whole installation |
| variable and param | shared and stored; given to one run |
| task group and SubDAG | only for display; an old construct that is gone in version 3 |
| `poke` and `reschedule` | holds the slot; frees it between checks |

### The date question

Nearly every interview has one: "A DAG with `@daily` and the start date May 1. When does the first run start, and what is its date?"

Give both answers. With data intervals, as in Airflow 2: the first run covers May 1 and starts on May 2 at 00:00, with the logical date May 1. With the default of Airflow 3: the run starts at May 1, 00:00, and has the logical date May 1, if the DAG was already active then. Add that you set the timetable explicitly, so that nobody has to guess.

```python
from datetime import datetime, timedelta


def first_run(start_date, style):
    if style == "interval":
        return start_date + timedelta(days=1), start_date
    return start_date, start_date


for style in ("interval", "trigger"):
    begins, logical = first_run(datetime(2026, 5, 1), style)
    print(f"{style}: begins {begins:%b %d}, logical date {logical:%b %d}")
```

Output:
```text
interval: begins May 02, logical date May 01
trigger: begins May 01, logical date May 01
```

### What is wrong with this DAG

You often get a piece of code to review. Go through this list:

1. Is there work at the top level (queries, `Variable.get`, heavy imports)?
2. Is `start_date` fixed, and is `catchup` written down?
3. Does a task use the current time?
4. Can each task run twice without damage?
5. Are there retries **and** a timeout?
6. Do large data or secrets go through XCom?
7. Do sensors hold slots, and do they have a timeout?
8. Are passwords in the code?

### True or false

- "Airflow runs tasks in the order of the file." False. Only the arrows count.
- "If a task is retried, the tasks before it run again." False. Only this task runs again.
- "Tasks of one DAG share memory." False. They are separate processes, often on separate machines.
- "Airflow processes streams." False. It starts batch runs. Very frequent runs are possible, but not event by event.
- "A green run means correct data." False. It means that no task raised an error. Only checks tell you about the data.
- "More workers make each DAG faster." Only if tasks were waiting for a slot. A single long chain does not get faster.

### Compare with other tools

- **cron**: only time, no dependencies, no history.
- **dbt**: transforms data inside a warehouse with SQL and knows the order of models. Airflow often starts it and handles everything around it.
- **Dagster and Prefect**: orchestrators as well. Dagster puts data assets in the center, and Prefect makes flows from normal Python functions with little ceremony. Airflow has the largest number of ready integrations and is known by most teams.
- **Services of a cloud**, such as step functions: little to run, tied to one cloud, good for smaller flows.

Do not call one of them bad. Say what decides: the systems you use, the skills of the team, and who will run it.

### Exercise

Review this DAG. Name five problems in the order of danger.

```python
@dag(schedule="@daily", start_date=datetime.now())
def sales():
    rows = PostgresHook("prod").get_records("SELECT * FROM sales")

    @task(retries=5)
    def load():
        PostgresHook("dwh").insert_rows("sales_copy", rows)

    load()
```

### Solution

(1) The insert is not idempotent, and with 5 retries the rows can be added up to six times. (2) The query runs at the top level, so the production table is read completely at each reading of the file. (3) There is no filter for the day, so each run copies everything again. (4) `start_date` moves, so runs may never be created. (5) There is no timeout, and all data passes through the memory of one Python process. A better version selects the day by `ds` inside the task, deletes and inserts this day in one transaction, and has a fixed start date.

### Key points

- Have one minute ready that names the processes and says why tasks must be repeatable.
- Answer date questions for both styles, and say that you set the timetable explicitly.
- Review a DAG with a fixed list: top level, dates, repeats, limits, data size, secrets.
- A green run is not proof of correct data.

### Questions

Question: What makes a good Airflow task?
Answer: It does one thing that can fail and be repeated alone. It is idempotent, takes its period from the run, has a timeout and retries, passes only small values, and leaves heavy work to another system.

Question: A daily DAG has start_date May 1. When does the first run start?
Answer: With data intervals, the default in Airflow 2, it starts on May 2 after the period has ended, with the logical date May 1. With the trigger style, the default for cron in Airflow 3, it starts on May 1 itself. I set the timetable explicitly to avoid doubt.

Question: How do you limit the load of 30 DAGs on one database?
Answer: With a pool that all tasks on this database use, over all DAGs. In addition, spread the start times or use assets, and limit active runs during backfills. A lower global parallelism would slow down unrelated work too.

Question: Does a successful run mean that the data is right?
Answer: No. It means that no task ended with an error. An empty source file or a wrong join can be green. Add checks on row counts, keys and dates between loading and publishing, and let them fail the run.

## Airflow scenarios with full answers
In these questions, there is no single right word. The interviewer wants to see an order in your thinking: where do I look first, what do I rule out, what do I change, and how do I keep it from coming back.

### Scenario 1: nothing runs at 2:00

"In the morning you see that no DAG has run since midnight."

All DAGs at once means that the cause is shared. Look at the health page: is the scheduler alive, is the database reachable? Then at what changed last evening: a deployment, an expired password for the database, a full disk. If the scheduler lives and tasks are `queued`, look at the workers and the broker.

After the repair, ask what is missing. DAGs with `catchup=False` create only the newest run. For hourly DAGs, the runs of the night are missing and must be filled with a backfill. Close with the alarm: a canary checked from outside would have called at 0:15.

### Scenario 2: the report is late, a bit more each week

"Our pipeline must be ready at 7:00. In January, it was done at 5:00, and now at 6:50."

Find the **longest chain** of tasks, because only this chain decides the end:

```python
needs = {"extract_a": [], "extract_b": [], "clean": ["extract_a", "extract_b"],
         "model": ["clean"], "stats": ["clean"], "report": ["model", "stats"]}
minutes = {"extract_a": 20, "extract_b": 70, "clean": 30, "model": 15,
           "stats": 60, "report": 5}

end, before = {}, {}
for task in needs:
    before[task] = max(needs[task], key=lambda t: end[t], default=None)
    end[task] = minutes[task] + (end[before[task]] if before[task] else 0)

chain, task = [], "report"
while task:
    chain.append(task)
    task = before[task]
print(" > ".join(reversed(chain)), "=", end["report"], "minutes")
```

Output:
```text
extract_b > clean > stats > report = 165 minutes
```

Making `extract_a` or `model` faster changes nothing. Look at `extract_b` and `stats` in the duration view. Which one grew? Often an extract reads the full table each day and the table grows. Read only the changed day. Often a query needs another plan, because a table passed a certain size. Check also whether tasks **wait** between the steps, which points to a pool or to workers.

### Scenario 3: rows are doubled

"Since Tuesday, some orders are in the table twice."

Look at the task instances of that day: was there a second attempt, or did somebody clear the task? If yes, the task is not idempotent. Repair the data first: delete the affected days and load them again with a fixed task. Then replace the insert by a delete and insert in one transaction, or a merge by order id. Add a check on the uniqueness of the key before publishing. At the end, search for the same pattern in the other DAGs, because it was probably copied.

### Scenario 4: design a platform for five teams

"Five teams, 400 tables, some hourly, some daily. How do you set it up?"

Ask first: what do the sources look like, how late may the data be, who is called at night? Then:

- One repository with a folder for each team and named owners, and tests that load all DAGs.
- A factory that builds the load DAGs from a reviewed config file, so that all 400 tables behave the same: retries, timeouts, checks, tags.
- Assets between the teams, not clock times.
- A pool for each source system.
- Connections in a secrets backend, with one identity for each team.
- Work in the warehouse or in pods. Airflow's workers stay small.
- One dashboard: late data, failed runs, import errors.

**The price**: a shared installation means shared risk. A bad file from one team slows the reading for all. If this happens often, or the teams need different versions, split it into two installations.

### Scenario 5: a task succeeds, but the data is empty

"The DAG is green, and the dashboard shows zero for yesterday."

The source file existed but was empty, because the partner had a problem. Airflow did what it was told. Add checks: at least a minimum number of rows, compared with the same weekday of earlier weeks. The check stands before publishing, so the dashboard shows the day before with its date, and not a zero. Agree with the partner on a small control file with the number of rows, so that both sides can compare.

### Scenario 6: from cron to Airflow

"We have 90 cron jobs on one server. Move them."

Do not move all in one night. List them with owner, schedule, input and output. Some will turn out to be dead. Begin with the chain that causes the most trouble. Put the scripts into containers as they are, and start them from Airflow, with the arrows between them. Let both systems run side by side for some days and write to different tables, and compare. Then switch cron off for this chain. Improve the inside of the scripts later. Moving and rewriting at the same time makes errors hard to find.

### Exercise

"A sensor waits for another DAG and times out every first day of the month. The other days are fine." Answer with cause, check, fix and prevention.

### Solution

**Cause**: on the first day, the other DAG probably runs at another time or not at all, for example because a monthly schedule replaces the daily one, so no run with the same logical date exists. **Check**: compare the logical dates of both DAGs for that day. **Fix**: give the sensor a function for the right date, or better, remove the sensor and schedule the DAG on the asset that the other DAG updates. **Prevention**: no pair of DAGs depends on equal clock times, and a test loads both schedules and compares the next dates.

### Key points

- If everything fails, look for a shared cause. If one task fails, look at its log and its data.
- Only the longest chain decides when a pipeline ends.
- After a repair, ask which data is missing or wrong, and what would have told you earlier.
- Move old jobs in small steps, side by side, and rewrite them later.

### Questions

Question: A pipeline should finish earlier. Which task do you improve first?
Answer: A task on the longest chain, the critical path, and there the one with the most time or the most growth. Tasks on shorter branches do not change the end. I also check the waiting time between tasks, which points to missing slots.

Question: All DAGs stopped at the same time. What do you look at?
Answer: Shared parts: the scheduler, the metadata database, the workers or the broker, and the last deployment or an expired password. The states help: no new runs point to the scheduler, and queued tasks point to workers.

Question: How do you find out why rows are doubled in a target table?
Answer: I look for tasks with more than one attempt or cleared runs on the affected days. If the task only inserts, a repeat adds the rows again. I reload the days with a version that replaces them in one transaction and add a check for unique keys.

Question: How would you move 90 cron jobs to Airflow?
Answer: Make a list with owners and dependencies, remove dead jobs, and move one chain at a time. Run the old scripts unchanged in containers, compare the results of both systems for a few days, and then switch cron off. Improvements of the scripts come after the move.
