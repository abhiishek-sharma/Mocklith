---
title: Airflow in production
level: advanced
---

## Test DAGs before they run
A typing error in a DAG file is found at 2:00 at night, when the pipeline does not start. Most such errors can be found in seconds, on each change, without a running Airflow.

### Four levels of tests

| Level | Finds | Time |
|---|---|---|
| load all files | syntax errors, missing imports, loops, double ids | seconds |
| rules for all DAGs | missing retries, missing owner, wrong names | seconds |
| tests of the logic | wrong calculations | seconds |
| run a DAG with test data | wrong SQL, connections, arguments | minutes |

### Load every file

This is the most valuable test, and it has only a few lines:

```python
import pytest
from airflow.models import DagBag


@pytest.fixture(scope="session")
def dags():
    bag = DagBag(dag_folder="dags/", include_examples=False)
    assert bag.import_errors == {}
    return bag.dags


def test_all_dags_follow_the_rules(dags):
    for dag_id, dag in dags.items():
        assert dag.tags, f"{dag_id} has no tags"
        for task in dag.tasks:
            assert task.retries >= 1, f"{dag_id}.{task.task_id} has no retries"
            assert task.execution_timeout, f"{dag_id}.{task.task_id} has no timeout"
```

A `DagBag` is the object that reads a folder of DAG files. The second test turns the rules of your team into code. A rule that is checked by a machine needs no discussion in a review.

If a file needs a variable while it is read, this test fails in the build, where the variable does not exist. That is a useful sign, because the file should not do that.

### Test the structure of important DAGs

```python
def test_check_runs_before_load(dags):
    dag = dags["daily_sales"]
    assert "load" in dag.get_task("check").downstream_task_ids
```

Do this only for relations that matter. A test that repeats the whole graph breaks at each change and finds nothing.

### Test the logic without Airflow

Keep the logic in functions that take data and return data:

```python
from datetime import date


def choose_files(names, day):
    wanted = f"orders_{day:%Y%m%d}"
    return sorted(n for n in names if n.startswith(wanted) and n.endswith(".csv"))


names = ["orders_20260501_b.csv", "orders_20260502_a.csv", "orders_20260501_a.csv",
         "orders_20260501_a.csv.tmp"]
print(choose_files(names, date(2026, 5, 1)))
print(choose_files([], date(2026, 5, 1)))
```

Output:
```text
['orders_20260501_a.csv', 'orders_20260501_b.csv']
[]
```

The task is then only `return choose_files(list_bucket(), day)`. For the function of a decorated task, call `my_task.function(...)`.

### Test an operator of your own

Create it and call `execute` with a small context. Replace the hook, so that no database is needed:

```python
from unittest.mock import patch


def test_row_count_check_fails_when_empty():
    operator = RowCountCheckOperator(
        task_id="check", table="orders", day="2026-05-01", minimum=1)
    with patch("operators.checks.PostgresHook") as hook:
        hook.return_value.get_first.return_value = (0,)
        with pytest.raises(ValueError, match="only 0 rows"):
            operator.execute(context={})
```

Patch the name in the module where it is **used**, here `operators.checks`, and not where it is defined.

### Run a whole DAG

`dag.test()` runs all tasks of a DAG in one process, without scheduler and workers:

```bash
airflow dags test daily_sales 2026-05-01
```

Use it against a test database with a few rows. Connections come from environment variables such as `AIRFLOW_CONN_WAREHOUSE`, so the DAG code is the same as in production. After the run, query the target table and compare. Then run it a **second** time and compare again. This one step checks whether the DAG is idempotent.

### Checks on the data

Tests check the code before it is deployed. They cannot know what the partner sends tomorrow. So put checks into the pipeline too: is the number of rows normal, are keys unique, is the newest date right? The provider `common.sql` has ready operators, such as `SQLColumnCheckOperator` and `SQLTableCheckOperator`. Place them **between** loading into a staging table and publishing.

### In the build

```yaml
name: dags
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt -c constraints.txt
      - run: airflow db migrate
      - run: ruff check dags src tests
      - run: pytest tests -q
```

`airflow db migrate` creates the small database that some parts of Airflow expect. Use the same versions of Airflow and providers as in production. A test with another version proves little. `ruff` also has rules for Airflow that find code which version 3 no longer accepts (the group `AIR`).

### Exercise

A pull request adds a DAG with the same `dag_id` as an existing one in another file. What happens in production, and which test prevents it?

### Solution

Both files describe one id. The DAG that was read last wins, so the web page shows sometimes the one and sometimes the other, and runs mix. The loading test finds it: the `DagBag` reports a duplicate id as an import error, if both files are in the folder that is loaded. In addition, use a naming rule with the team's name as the first part of each id.

### Key points

- Loading all DAG files in the build finds most errors in seconds.
- Write team rules as a test over all DAGs.
- Keep logic in plain functions and test those. Replace hooks in tests of operators.
- Run a DAG twice with test data to check that it is idempotent.

### Questions

Question: What is the first test you add to a repository with DAGs?
Answer: A test that loads all files into a DagBag and expects no import errors. It finds syntax errors, missing packages, loops and double ids, takes seconds, and covers every new DAG without extra work.

Question: How do you test a task that writes to a database?
Answer: Keep the logic in a function without a database and test it with examples. For the SQL, run the DAG with dags test against a small test database and compare the table. Run it twice to see that nothing is doubled.

Question: What is the difference between a DAG test and a data quality check?
Answer: A DAG test runs in the build and checks code. A data quality check is a task in the pipeline that checks the real data of each run, such as row counts and unique keys, and stops the run before bad data is published.

Question: Why should the build use the same Airflow version as production?
Answer: Imports, defaults and arguments differ between versions, for example the default of catchup. A DAG that loads in one version can fail or behave differently in another.

## Deploy Airflow and your DAGs
There are two different things to deploy: Airflow itself, which changes a few times each year, and the DAGs, which change every day. Mixing them up makes both slow.

### Run Airflow

| Way | You take care of | Fits |
|---|---|---|
| managed service of a cloud | DAGs, packages, limits | teams without time to run it |
| Kubernetes with the official Helm chart | cluster, database, updates | teams that use Kubernetes already |
| containers on one or a few machines | everything | small teams |

For production you need, in all cases: PostgreSQL that is backed up, remote logs in object storage, at least one scheduler, a DAG processor, an API server, a triggerer, and workers that fit your executor. The Docker Compose file in the documentation is made for learning. It lacks backups, safe passwords and a plan for failures.

### Your own image

Build an image with your packages. Do not install packages when a container starts, because this is slow and gives a different result each time.

```dockerfile
FROM apache/airflow:3.1.0-python3.12
COPY requirements.txt /
RUN pip install --no-cache-dir "apache-airflow==${AIRFLOW_VERSION}" \
    -r /requirements.txt
COPY src/ /opt/airflow/src/
ENV PYTHONPATH=/opt/airflow/src
```

The line with `apache-airflow==${AIRFLOW_VERSION}` keeps `pip` from quietly changing Airflow's version to satisfy one of your packages. The variable is set in the official image.

### Bring the DAGs in

1. **Inside the image.** Each change of a DAG gives a new image and a restart. Everything fits together exactly. It is slower.
2. **Git sync.** A small helper copies the main branch into a folder every minute. A merge is live a minute later.
3. **DAG bundles** (version 3). You tell Airflow where the code is, and it loads it itself:

```ini
[dag_processor]
dag_bundle_config_list = [{
    "name": "team-dags",
    "classpath": "airflow.providers.git.bundles.git.GitDagBundle",
    "kwargs": {"git_conn_id": "dags_repo", "tracking_ref": "main", "subdir": "dags"}
  }]
```

A git bundle has versions. A run that started with one commit finishes with this commit, even if you deploy in the middle. Without versions, the second half of a run may use new code with the output of old code.

A shared network folder is a fourth way. It works, but slow folders make the reading of files slow, and nobody knows which version is active.

### Settings

All options stand in `airflow.cfg` or in environment variables with the form `AIRFLOW__SECTION__KEY`. The variable wins over the file. Keep them in your deployment repository. A small helper to build the names:

```python
def env_name(section, key):
    return f"AIRFLOW__{section.upper()}__{key.upper()}"


settings = {
    ("core", "executor"): "CeleryExecutor",
    ("core", "load_examples"): "False",
    ("core", "dags_are_paused_at_creation"): "True",
    ("logging", "remote_logging"): "True",
}
for (section, key), value in settings.items():
    print(f"{env_name(section, key)}={value}")
```

Output:
```text
AIRFLOW__CORE__EXECUTOR=CeleryExecutor
AIRFLOW__CORE__LOAD_EXAMPLES=False
AIRFLOW__CORE__DAGS_ARE_PAUSED_AT_CREATION=True
AIRFLOW__LOGGING__REMOTE_LOGGING=True
```

`airflow config list` shows what is really active.

### Test and production

Use at least two installations with the same version. The DAG code is identical. What differs is only outside the code: connections with the same ids that point to other systems, variables, and the size. Never write `if env == "prod"` around the logic, because then the tested path is not the real one.

### Change a DAG that is running

- **Add a task**: new runs have it. In old runs, it appears without a state.
- **Rename a task**: for Airflow, it is a new task. The history of the old name is not connected.
- **Rename a DAG**: it is a new DAG without history. With `catchup=True`, it runs everything since the start date again.
- **Change the schedule**: check the next run dates before you switch it on.
- **Remove a DAG**: delete the file, and then delete its history with `airflow dags delete`, if you want it gone.

For a large change, create `daily_sales_v2`, let both run for some days, compare the results, and pause the old one.

### Go back

If a deployment is wrong, revert the commit. That is easy if DAGs come from git and all steps can be repeated. The data that the wrong version wrote needs a rerun of the affected dates. Plan this before each risky change: which dates, how long does it take.

### Exercise

A team copies DAG files by hand to the server. Last week, two people overwrote each other's changes, and one file had a syntax error for two hours. Describe a better process in five steps.

### Solution

(1) All DAGs live in one git repository, and the server takes files only from there. (2) A change is a pull request with a review by a second person. (3) The build loads all DAGs and runs the tests. (4) After the merge, a git bundle or git sync brings the main branch to all processes. (5) New DAGs start paused, and the author switches them on and watches the first run. A wrong change is undone by a revert.

### Key points

- Deploy Airflow rarely and DAGs often, in two separate ways.
- Build an image with fixed versions, and never install packages at start.
- Deliver DAGs from git. Versioned bundles keep one run on one version of the code.
- Test and production differ in connections and variables, not in code.

### Questions

Question: How do your DAGs get to production?
Answer: Through git. A pull request runs tests that load every DAG. After the merge, a git bundle, git sync or a new image brings the code to the DAG processor and the workers. Nobody copies files by hand, and a revert undoes a change.

Question: What is the problem if a new version of a DAG is deployed in the middle of a run?
Answer: The first tasks ran with the old code and the later ones with the new code, so their data may not fit together. Versioned bundles in Airflow 3 keep a run on its version. Without them, deploy when no run is active, or keep changes compatible.

Question: How do you handle different settings for test and production?
Answer: The code uses connection ids and variables with the same names in both. The values come from the secret store or the environment of each installation. So exactly the same DAG code is tested and run.

Question: What happens when you rename a DAG?
Answer: Airflow sees a new DAG. The old history stays under the old id, and the new one starts from its start date. With catchup on, it would run all old periods again, so set catchup to False or a new start date.

## Secrets, users and safe access
Airflow has the keys to every system of a company: databases, clouds, partners. Whoever controls Airflow controls all of them. And whoever can change a DAG file can run any code with these keys. So treat it as one of your most sensitive systems.

### Where secrets are kept

By order of preference:

1. **A secrets backend**: the secret manager of your cloud or Vault. Airflow reads a connection when a task needs it. Changes and access are recorded there.
2. **Environment variables** filled by the platform.
3. **The metadata database**, encrypted with the **Fernet key**.

```ini
[secrets]
backend = airflow.providers.hashicorp.secrets.vault.VaultBackend
backend_kwargs = {"connections_path": "connections", "mount_point": "airflow",
  "url": "https://vault.example.com:8200"}
```

The Fernet key encrypts passwords and extra fields in the database. If you lose it, these values cannot be read again. If somebody has the key and the database, they have all secrets. Store it apart from the database backups. To change it, put the new key in front of the old one, separated by a comma, run `airflow rotate-fernet-key`, and then remove the old one.

> The best secret is none. In a cloud, give the workers an identity with rights, such as a role or a service account. Then no password has to be stored or changed.

### Hide values in logs

Airflow replaces known secrets in logs with `***`, for example passwords of connections, and variables whose names contain words such as `password`, `secret` or `token`.

```python
def mask(text, secrets):
    for secret in sorted(secrets, key=len, reverse=True):
        if len(secret) >= 5:
            text = text.replace(secret, "***")
    return text


known = {"blue-river-77", "abc"}
print(mask("login with blue-river-77 on db.example.com", known))
print(mask("part of it: blue-river", known))
print(mask("abc is too short to hide", known))
```

Output:
```text
login with *** on db.example.com
part of it: blue-river
abc is too short to hide
```

This model shows the limits of the idea. A changed, cut or encoded form is not recognized. So do not print secrets and hope that they are hidden. For a value that Airflow does not know, call `mask_secret(value)` from `airflow.sdk.log` in your task before anything can log it. In version 2, the function is in `airflow.utils.log.secrets_masker`.

XComs and params are visible to everybody who can see the DAG. Never put secrets there.

### Users and roles

An **auth manager** decides who may do what. Version 3 comes with a simple one that is meant only for development. For production, use the FAB auth manager from its provider, or the one of your platform, and connect it to the sign-in of your company. The usual roles are:

| Role | May do |
|---|---|
| Viewer | look at DAGs and logs |
| User | also start, clear and mark runs |
| Op | also change connections, variables and pools |
| Admin | everything, also users |

Give most people `User` or less. `Op` can change where a connection points, which is as strong as having the password. Rights can also be limited to single DAGs, so that each team sees its own.

### People who write DAGs

A DAG author can read every connection that the workers can read, by writing a task that does it. Roles in the web page do not prevent this. The protection is the way of the code into production: only through reviewed pull requests. If teams must be strictly separated, give them separate installations, or run their work in pods with an own identity for each team, so that the worker itself has few rights.

### The network

Do not put the web page on the open internet. Put it behind the company's sign-in and use HTTPS. The database and the message broker accept connections only from Airflow's own machines. In version 3, only the API server and the scheduler side need the database, so workers need no access to it.

The REST API can start any DAG. Give each calling system its own user with the rights for its DAGs, and use tokens with a short life.

### Values from outside

A run can be started with a `conf` from another system. Treat it like input from a web form. Check types and allowed values with `Param`, and never put it into a shell command as text:

```python
unsafe = BashOperator(
    task_id="unsafe", bash_command="process.sh '{{ params.file }}'")
safe = BashOperator(
    task_id="safe", bash_command='process.sh "$FILE_NAME"',
    env={"FILE_NAME": "{{ params.file }}"}, append_env=True)
```

In the first form, a file name such as `x'; rm -rf /data; '` becomes part of the command. In the second one, it is only the content of a variable.

### Exercise

You take over an Airflow installation. The web page is public with one shared admin user. Passwords are in the DAG files. What do you do in the first week, and in which order?

### Solution

First, close the door: put the page behind the company network or sign-in, and change the admin password today. Second, change every password that stands in a DAG file, because git keeps them forever, and move the new ones into a secrets backend. Third, create personal users with small roles. Fourth, allow DAG changes only through reviewed pull requests. Then check the audit log for changes that nobody can explain.

### Key points

- Keep secrets in a secrets backend, and prefer identities of the cloud to passwords.
- The Fernet key protects secrets in the database. Store it apart from the backups.
- Masking in logs is a net, not a permission to print secrets.
- Whoever can deploy a DAG can use all connections, so review every change.

### Questions

Question: How should passwords for databases reach an Airflow task?
Answer: Through a connection whose value lies in a secrets backend, read by its id when the task runs. Even better is an identity of the platform without a password. They must not be in DAG files, XComs, params or plain variables.

Question: What is the Fernet key?
Answer: The key with which Airflow encrypts passwords and other sensitive fields in its metadata database. Without it, stored connections cannot be read. It must be the same for all processes, be stored safely, and can be rotated.

Question: Can roles in the web page stop a DAG author from reading a connection?
Answer: No. The author can write a task that reads any connection that the worker may read. The protection is a review of all code, separate installations, or workers with few rights and separate identities for each team.

Question: How can a manual run with parameters become a security problem?
Answer: The values are pasted into templates. In SQL or a shell command, a prepared value can run other commands. Limit the values with Param, pass them as bound query parameters or as environment variables, and limit who may start the DAG.

## Monitor, maintain and upgrade
An installation that ran well for a year slowly gets worse. The web page needs ten seconds, the disk fills, tasks start late. Airflow collects history and needs some care. And one day, the next large version must be installed.

### Is Airflow itself healthy?

`GET /api/v2/monitor/health` (in version 2: `/health`) reports the state of the database, scheduler, triggerer and DAG processor. Ask it from **outside**, because Airflow cannot tell you that Airflow is down.

A good second test is a **canary**: a tiny DAG that runs every five minutes and writes the time to a table or a metric. If the time is older than fifteen minutes, something between the schedule and the worker is broken, whatever the single parts say.

Airflow sends metrics to StatsD or OpenTelemetry. Watch these first:

| Metric idea | Tells you |
|---|---|
| heartbeat of the scheduler | is it alive |
| delay between due time and start of a run | is the scheduler overloaded |
| time to read all DAG files | are files too heavy |
| number of import errors | did a deployment break something |
| free and used slots for each pool | where do tasks wait |
| queued tasks | are there enough workers |

### Late is relative

Compare the duration of a task with its own past, not with a fixed number:

```python
from statistics import median


def is_unusual(history, today, factor=2.0):
    normal = median(history)
    return today > normal * factor, normal


history = [11, 12, 10, 13, 55, 12, 11]
for today in (14, 31):
    unusual, normal = is_unusual(history, today)
    print(f"{today} minutes, normal {normal}:", "look at it" if unusual else "fine")
```

Output:
```text
14 minutes, normal 12: fine
31 minutes, normal 12: look at it
```

The median ignores the one bad day with 55 minutes, which an average would not. A task that grows by two percent each week will one day not fit into the night. The duration view in the web page shows this early.

### Clean the database

Runs, task instances, logs of events and XComs stay forever unless you remove them. Do it regularly:

```bash
airflow db clean --clean-before-timestamp '2026-02-01T00:00:00+00:00' --dry-run
```

First with `--dry-run`, and after a backup without it. The command copies the removed rows into archive tables, unless you add `--skip-archive`. Keep as much history as you need for comparisons and audits, for example 90 days. Logs in object storage get a rule that deletes them after some months.

### Upgrade within a version

1. Read the release notes.
2. Install the new version with **its** constraints file in a test installation, and load all DAGs.
3. Back up the metadata database.
4. Stop the processes, install, and run `airflow db migrate`.
5. Start, look at the health page and the canary, and then watch the first real runs.

Providers have their own versions and their own breaking changes. Update them separately from Airflow, so that you know which change caused a problem.

### From version 2 to version 3

First move to a late version of 2 and remove all deprecation warnings. The most important differences for people who write DAGs:

| Version 2 | Version 3 |
|---|---|
| `from airflow.decorators import dag, task` | `from airflow.sdk import dag, task` |
| `airflow.operators.bash` | `airflow.providers.standard.operators.bash` |
| `Dataset` | `Asset` |
| `schedule_interval=` | `schedule=` |
| `execution_date` in the context | `logical_date` |
| catchup on by default | off by default |
| cron text gives a data interval | cron text gives a moment |
| SubDAGs, SLAs | removed; task groups, deadline alerts |
| tasks may use the metadata database | not possible; use the API |
| `airflow webserver` | `airflow api-server`, and `airflow dag-processor` as its own process |
| `airflow dags backfill` | `airflow backfill create` |

`ruff check dags --select AIR30` finds much of the old code, and with `--fix` it changes the simple cases. The scheduling change is the dangerous one, because nothing fails. The DAG runs and loads another day. So give each DAG an explicit timetable **before** the upgrade, or set `create_cron_data_intervals=True`, and compare `ds` for one run.

`airflow config update` lists settings that were renamed or removed.

### Clean up DAGs too

Once in a quarter, list DAGs that are paused for months, that fail every day without anyone caring, or whose result nobody reads. Remove them. Each useless DAG costs reading time, slots and attention.

### Exercise

After the upgrade to version 3, all runs are green. Two days later, finance says that the daily numbers are shifted by one day. Explain the reason and the repair.

### Solution

The DAG uses a cron text and `ds`. In version 2, `ds` was the start of the interval, the day before the run. In version 3, it is the day of the run itself, so the DAG loads a day that has only just begun. Set `CronDataIntervalTimetable` with the same cron text, so that the old meaning is back. Then run the affected dates again. The tasks replace the data of a day, so the wrong rows disappear.

### Key points

- Check Airflow from outside, with the health page and a canary DAG.
- Compare durations with the median of the past.
- Clean the metadata database regularly, after a backup and a dry run.
- Before moving to version 3, make the timetables explicit, because the meaning of `ds` changes without an error.

### Questions

Question: How do you notice that Airflow itself is not working?
Answer: With a check from outside: the health endpoint, the age of the last run of a canary DAG, and an alarm if no data has arrived by a certain time. Callbacks inside Airflow do not run when the scheduler is down.

Question: The web page and the scheduler get slower each month. What is a likely reason?
Answer: The metadata database has grown, with years of runs, XComs and event logs. Remove old rows with airflow db clean after a backup, check for tasks that return large values, and look at the health of the database, such as vacuum and indexes.

Question: Which change in Airflow 3 can give wrong data without an error?
Answer: The meaning of a cron schedule. The logical date is now the trigger moment and not the start of a data interval, so ds may be one day later than before. Use an explicit timetable, or turn on the setting for cron data intervals.

Question: How do you upgrade Airflow safely?
Answer: Read the notes, load all DAGs with the new version in a test installation, back up the database, run the migration, and then watch health, canary and the first runs. Update providers in a separate step. For version 3, first remove all deprecated code.
