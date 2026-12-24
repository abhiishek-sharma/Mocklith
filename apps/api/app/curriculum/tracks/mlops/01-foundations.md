---
title: Foundations
level: basic
---

## What MLOps is and the life of a model
A data scientist trains a model that predicts which orders will arrive late. In the notebook it works well. Half a year later nobody uses it, or worse, it runs and is wrong, and nobody has noticed. **MLOps**, machine learning operations, is the set of habits and tools that prevents both. It covers everything between a good result in a notebook and a model that helps every day.

### Why normal software practice is not enough

Teams that build software already use version control, tests, automatic releases and monitoring. Machine learning needs all of this, and three things are different:

- **Behavior comes from data.** The same code with other data gives another model. So data needs versions and tests too.
- **Failure is silent.** A broken program crashes. A bad model returns a number that looks normal.
- **It gets old.** Even if nobody touches the code, the world changes, and the model fits it less and less.

| Point | Ordinary software | A system with a model |
|---|---|---|
| What defines the behavior | code | code, data and settings |
| Tests | right or wrong | a rate, compared with a limit |
| Release | when the code changes | also when the data changes |
| Monitoring | errors and speed | also inputs, predictions and quality |

### The life of a model

1. **Problem**: which decision gets better, how is it measured, and what happens today without a model?
2. **Data**: find it, check it, get labels, build features.
3. **Training**: try ideas, record each run, choose.
4. **Evaluation**: compare with the current solution on data the model has not seen.
5. **Packaging and release**: a version with everything it needs, brought to users step by step.
6. **Serving**: predictions once a day or within milliseconds.
7. **Monitoring**: is it running, are inputs as expected, is it still right?
8. **Retraining**, and back to an earlier step.

It is a loop and not a line. MLOps makes one round of this loop quick, repeatable and safe. A useful question to a team is: "How long does it take from an idea to a tested model in production, and how long to go back?"

### Levels of maturity

1. **By hand.** Someone runs a notebook and sends a file. Fine for a first test.
2. **Automatic training.** A pipeline trains with one command or on a schedule, and checks data and results.
3. **Automatic delivery.** Changes of code or data run through tests, and a good model is released with little manual work.

Not every model needs level 3. A forecast for one yearly plan does not. A fraud model that decides thousands of times per hour does. Match the effort to the damage a bad model would do and to the number of rounds you expect.

### Who does what

A **data engineer** builds the flow of data. A **data scientist** finds and evaluates the model. A **machine learning engineer** turns it into a reliable part of a product. A **platform team** offers common tools. In small companies, one person does all of this. The roles matter less than one rule: somebody must be responsible for the model **after** the release, with the time to care for it.

### Start with the baseline

Before any platform, ask whether a simple rule is enough: "orders to islands take two days longer". A rule needs no training and no drift alarm. It is also the measure for the model. If the model is not clearly better than the rule, the cost of running it is not justified.

```python
def worth_it(errors_rule, errors_model, cost_per_error, cost_to_run):
    saved = (errors_rule - errors_model) * cost_per_error
    return saved - cost_to_run


for errors_model in (900, 600):
    gain = worth_it(1000, errors_model, cost_per_error=8, cost_to_run=2500)
    print(errors_model, "errors per month -> gain", gain)
```

Output:
```text
900 errors per month -> gain -1700
600 errors per month -> gain 700
```

The first model is better than the rule and still loses money, because it costs more to run than it saves. Include the hours of people in the cost to run.

### Exercise

A team has a churn model in a notebook. Every month a data scientist runs it by hand and mails a table. This person leaves the company. List three things that may now go wrong, and the first two steps you would take.

### Solution

Nobody may know which data and which version of the notebook made the table. The notebook may need libraries or files that exist only on her computer. And nobody checks whether the predictions are still right. First step: put code, library versions and a description of the data into version control, and make the run start with one command. Second: store each month's predictions and compare them with who really left. Only then would I think about more automation.

### Key points

- MLOps makes models repeatable, safe to release and visible in operation.
- A model depends on code, data and settings, fails silently and gets old.
- The life of a model is a loop, and the goal is a short and safe loop.
- Match the effort to the damage a bad model can do, and compare with a simple rule.

### Questions

Question: What is MLOps, and why is DevOps not enough?
Answer: MLOps applies versioning, testing, automatic delivery and monitoring to systems with models. DevOps covers code, but a model also depends on data, its tests are rates instead of yes or no, it fails without an error, and it gets worse when the world changes. So data, training and quality must be managed too.

Question: Which steps are in the life of a model?
Answer: Define the problem and the baseline, prepare data and labels, train and record experiments, evaluate on unseen data, package and release step by step, serve, monitor, and retrain. It is a loop, because monitoring leads back to the data or the problem.

Question: A company wants to buy a large MLOps platform for its first model. What do you advise?
Answer: Start small: version control, a script for training, recorded runs, a registry in simple form and monitoring of predictions. The first model shows where time is really lost. A platform pays off when several teams have the same problems again and again.

## From a notebook to a run with one command
Notebooks are good for exploring. They are bad for running again: cells can be executed in any order, hidden variables survive, and nobody sees which version made a result. The first practical step of MLOps is to turn the notebook into a small project that anyone can run from start to end.

### What makes a run repeatable

You need to fix five things:

1. **Code**: in version control, with no uncommitted changes.
2. **Data**: a named, unchangeable version.
3. **Settings**: in a file and not spread through the code.
4. **Libraries**: exact versions in a lock file.
5. **Randomness**: fixed seeds.

### A simple structure

```text
late-orders/
  pyproject.toml        library versions
  config/train.yaml     settings
  src/late_orders/
    data.py             load and check
    features.py         the same code for training and serving
    train.py            settings in, model and scores out
    evaluate.py
  tests/
  notebooks/            exploring only, imports from src
```

The notebook may stay, but it calls functions from `src`. As soon as you copy a cell a second time, it belongs in a module.

### Settings in one place

```python
import hashlib
import json
from dataclasses import asdict, dataclass

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score


@dataclass(frozen=True)
class Config:
    rows: int = 2000
    strength: float = 1.0
    seed: int = 7

    def name(self):
        text = json.dumps(asdict(self), sort_keys=True)
        return hashlib.sha256(text.encode()).hexdigest()[:8]


def make_data(config):
    rng = np.random.default_rng(config.seed)
    X = rng.normal(size=(config.rows, 3))
    y = rng.random(config.rows) < 1 / (1 + np.exp(-X[:, 0] + X[:, 1]))
    return X, y


def run(config):
    X, y = make_data(config)
    cut = int(config.rows * 0.8)
    model = LogisticRegression(C=config.strength).fit(X[:cut], y[:cut])
    score = roc_auc_score(y[cut:], model.predict_proba(X[cut:])[:, 1])
    return {"config": config.name(), "auc": round(float(score), 3)}


print(run(Config()) == run(Config()))
print(run(Config())["auc"], run(Config(seed=8))["auc"])
print(Config().name() != Config(strength=0.1).name())
```

Output:
```text
True
0.799 0.834
True
```

`frozen=True` forbids changing a setting in the middle of a run. `name` computes a short fingerprint of all settings, so two runs with the same settings get the same name. The random generator is created from the seed and passed on. Avoid the global `np.random.seed`, because any library can use up its numbers and change your results.

Look at the second line: another seed gives another score. This difference is pure luck. If a new idea gains less than that, it has not shown anything yet. Run important comparisons with several seeds.

### Commands

Give each step a command, for example with `make` or the scripts of your package tool:

```bash
python -m late_orders.data --date 2026-03-01 --out data/raw
python -m late_orders.train --config config/train.yaml --out runs/
python -m late_orders.evaluate --run runs/latest
```

Paths and dates come in as arguments. A path such as `/home/mina/Desktop/data.csv` in the code works on one computer only. A setting may be changed on the command line for a quick test, but the run must save the values that it really used, next to its result. Otherwise the file in version control says one thing and the model was trained with another.

### Libraries

A version range such as "at least 1.4" gives another environment next month. A **lock file** names the exact version of every package, also of the indirect ones. Commit it. For full control, build a container image: it also fixes the Python version and system libraries. Models are sensitive here: a file that was saved with one version of a library may not load with another, or, worse, load and predict something else.

### How equal is equal?

Even with all seeds fixed, training on a graphics card or with several threads can give tiny differences, because additions happen in another order and rounding differs. Most libraries have a switch for deterministic work that costs some speed. Decide what you need. Usually it is enough that the scores agree within a small tolerance and that you can explain where a model came from.

> Repeatable does not mean right. A run with an error in the data gives the same wrong result every time.

### Exercise

A colleague's script prints another score on each run. It contains `rng = np.random.default_rng()`, loads `SELECT * FROM orders`, and was started with last week's libraries. Name the three causes and the repairs.

### Solution

The generator has no seed, so give it one from the settings. The query reads a table that grows every minute, so read a fixed version, for example a stored extract or a condition on the date plus a stable sort. And the library versions are not fixed, so use a lock file and record it with the run. Without an `ORDER BY`, even an unchanged table may return rows in another order, which changes the split between training and test.

### Key points

- A repeatable run fixes code, data, settings, libraries and seeds.
- Put settings in one place, and give each combination a fingerprint.
- Keep notebooks for exploring, and move code that is used twice into modules.
- The difference between seeds shows how much of a gain may be luck.

### Questions

Question: Why is versioning only the code not enough to reproduce a model?
Answer: The model also depends on the training data, the settings, the library versions and random choices. The same code with other data gives another model. All five must be recorded together.

Question: What is wrong with running a notebook in production?
Answer: Cells can be run in any order, state is hidden, tests are hard, and changes are hard to review. I move the logic into modules with a command, tests and settings from a file, and keep the notebook for exploring.

Question: Two runs with the same seed give slightly different scores on a graphics card. Why?
Answer: Parallel additions happen in changing order, and floating point rounding depends on the order. Some operations are not deterministic by default. If exact repetition is needed, I switch on deterministic mode and accept slower training. Otherwise I define a tolerance.

Question: How do you decide whether a gain of 0.3 points is real?
Answer: I repeat both variants with several seeds or data splits and compare the difference with the spread between runs. If the spread is as large as the gain, it may be luck. I also check that both used the same test data.

## Give your data a version
"Which data was this model trained on?" If the answer is "the orders table", you cannot repeat the training, because the table has changed since. This lesson shows how to give data a version, from a simple habit to special tools.

### The basic rule: never change, only add

Raw data is **immutable**. A daily extract goes into a new folder, and nobody edits it by hand. If a value is wrong, the correction is a step in the code, so that it can be seen and repeated.

```text
data/
  raw/orders/date=2026-03-01/part-0.parquet
  raw/orders/date=2026-03-02/part-0.parquet
  features/v12/...          made by code from raw
```

A partition per day has another advantage. A failed day can be loaded again without touching the others.

### A fingerprint for a data set

A name such as `orders_final_2` promises nothing. A hash of the content does: if one byte changes, the hash changes.

```python
import hashlib
import json


def digest(data):
    return hashlib.sha256(data).hexdigest()[:10]


def manifest(files):
    entries = {name: digest(data) for name, data in sorted(files.items())}
    whole = digest(json.dumps(entries).encode())
    return {"version": whole, "files": entries}


day1 = {"orders-01.csv": b"id,late\n1,0\n2,1\n"}
day2 = {**day1, "orders-02.csv": b"id,late\n3,0\n"}
edited = {"orders-01.csv": b"id,late\n1,0\n2,0\n"}

old, new = manifest(day1), manifest(day2)
print("same files kept:", old["files"].items() <= new["files"].items())
print("new version:", old["version"] != new["version"])
print("edit found:", manifest(edited)["version"] != old["version"])
```

Output:
```text
same files kept: True
new version: True
edit found: True
```

The small file with names and hashes is called a **manifest**. It is short enough for version control, while the large files stay in cheap storage. The training run stores the version of the manifest. Now you can answer the question from the start, and you notice when somebody has edited an old file.

### Tools

| Way | How it works | Good for |
|---|---|---|
| Dated folders and a manifest | a habit, no tool | small teams, files |
| DVC | small pointer files in Git, data in object storage | files up to many gigabytes |
| Table formats such as Delta Lake and Apache Iceberg | each write makes a new snapshot that you can still read | large tables |
| lakeFS and similar | branches and commits over a whole storage | many data sets that change together |
| Snapshots in the warehouse | a copy or a query "as of" a time | data that lives in a warehouse |

With DVC, daily work looks like this:

```bash
dvc add data/raw/orders-2026-03.parquet
git add data/raw/orders-2026-03.parquet.dvc data/raw/.gitignore
git commit -m "Orders for March"
dvc push

git checkout model-v12
dvc pull
```

Git keeps the small `.dvc` file with the hash, and `dvc push` copies the data to the shared storage. After a `git checkout` of an old state, `dvc pull` brings the matching data back.

With a table format, you read an old state by its number or time. This is called **time travel**. Old states are deleted after a while to save space, so set the time long enough, or copy the training data of released models to a safe place.

### Version the way, not only the result

Data goes through several steps: raw, cleaned, features. For each result, record its **lineage**: which inputs, which code version, when. Then you can answer two questions that come up in every serious incident:

- **Backward**: this prediction looks strange. Which data led to it?
- **Forward**: the price column was wrong from 3 to 5 March. Which models were trained on it?

Good pipeline tools record lineage by themselves. Without one, a line per output in a table is enough to start.

### Deletion and privacy

"Never change" conflicts with the right of a person to be deleted. Solutions: store personal fields apart, linked by a random key, and delete the key; rewrite the affected files as a documented exception; or keep raw personal data only for a limited time. Decide this at the start. Afterwards, no old copy may bring the person back.

### Keep the test set fixed

Give the test data its own version, and change it rarely. If it changes with each training, the scores of two models cannot be compared. When it must be renewed, because the old one no longer represents the present, score the current model again on the new set as well.

### Exercise

A model trained in January had an AUC of 0.81. The same code in April gives 0.76. The team stored only the code version. What can you not find out, and what do you introduce?

### Solution

You cannot tell whether the training data, the test data or the libraries changed. All three could explain the drop, and so could a real change in the world. From now on each run stores the version of training and test data, the lock file, the settings and the scores. To compare April with January fairly, both models would have to be scored on the same test data, so the old model file must be kept as well.

### Key points

- Raw data is never edited. Corrections are steps in code.
- A hash over the content identifies a data set better than any name.
- Keep manifests or pointer files in Git and the data in object storage.
- Record lineage in both directions: from a result to its inputs and from an input to its results.
- Give the test set its own version, and plan for deletion of personal data.

### Questions

Question: How do you version a data set of 500 GB?
Answer: Not in Git itself. The data stays in object storage or in a table format with snapshots, and a small manifest or pointer with a hash goes into Git. The training run stores this version, so code and data can be matched later.

Question: What is data lineage, and when do you need it?
Answer: It is the record of where data came from and which steps and code made it. I need it backward to explain a strange prediction, and forward to find all models that used a faulty input. It is also needed for audits.

Question: Why should raw data not be corrected by hand?
Answer: The change cannot be seen or repeated, and models trained before and after it look the same in the records. A correction as code is reviewed, documented and applied again when the data is loaded again.

Question: A person asks for deletion of their data, but your raw data is immutable. What do you do?
Answer: I plan for it: personal fields stand apart and are linked by a random key that can be deleted, or affected files are rewritten in a documented step. Copies, features and backups with a time limit must be covered, and I check what the law demands for trained models.

## Check data before you train
Training on broken data usually succeeds. There is no error message, only a bad model. A column that is suddenly empty, a price in cents instead of euros, or a table loaded twice: code runs through all of it. So the data needs tests, and they run **before** the training.

### What to check

| Check | Example of an error it finds |
|---|---|
| Columns and types | a renamed column, numbers as text |
| Amount | half of the rows, or twice as many |
| Missing values | the share jumps from 2 to 60 percent |
| Ranges | an age of 420, a negative price |
| Allowed values | a new category "unknwon" |
| Unique keys | orders loaded twice |
| Relations | delivery date before order date |
| Freshness | the newest row is five days old |
| Distribution | the mean price moved by a factor of 100 |

The first eight are rules that you can write down. The last compares with earlier data.

### Rules in code

```python
import pandas as pd

RULES = {
    "order_id": {"unique": True, "missing": 0.0},
    "age": {"low": 0, "high": 120, "missing": 0.10},
    "country": {"allowed": {"NO", "SE", "DK"}, "missing": 0.0},
}


def check(data, rules, minimum_rows):
    found = []
    if len(data) < minimum_rows:
        found.append(f"only {len(data)} rows")
    for name, rule in rules.items():
        if name not in data:
            found.append(f"{name}: column is missing")
            continue
        column = data[name]
        if column.isna().mean() > rule["missing"]:
            found.append(f"{name}: {column.isna().mean():.0%} missing")
        values = column.dropna()
        if rule.get("unique") and values.duplicated().any():
            found.append(f"{name}: {values.duplicated().sum()} duplicates")
        if "low" in rule and not values.between(rule["low"], rule["high"]).all():
            found.append(f"{name}: outside {rule['low']} to {rule['high']}")
        if "allowed" in rule and (odd := set(values) - rule["allowed"]):
            found.append(f"{name}: unknown {sorted(odd)}")
    return found


orders = pd.DataFrame({
    "order_id": [1, 2, 3, 3],
    "age": [34, None, 420, 51],
    "country": ["NO", "SE", "FI", "DK"],
})
for problem in check(orders, RULES, minimum_rows=3):
    print(problem)
```

Output:
```text
order_id: 1 duplicates
age: 25% missing
age: outside 0 to 120
country: unknown ['FI']
```

The function collects **all** problems instead of stopping at the first. Whoever repairs the data then sees everything at once. Ready tools such as Great Expectations, Pandera or the tests in dbt do the same with more features: reports, many built-in rules and connections to databases. The idea stays the same.

### Stop, warn or repair

Decide for each rule what happens:

- **Stop** the pipeline when training would be senseless: missing columns, empty tables, duplicate keys. The old model keeps running, and that is usually better than a new bad one.
- **Warn** when a person should look: a new category, a moved mean.
- **Set aside** single bad rows in a separate table, and go on if there are few. Set a limit: if more than, say, 1 percent of the rows are bad, stop.

Never drop rows silently. Write how many were removed and why. A filter that removes all orders of one country is a serious error that looks like cleaning.

### Compare with the last run

Rules cannot foresee everything. A comparison finds changes that nobody thought of.

```python
def compare(name, before, now, limit=0.2):
    if before == 0:
        return f"{name}: was 0, now {now}"
    change = (now - before) / before
    if abs(change) > limit:
        return f"{name}: {change:+.0%}"
    return None


last = {"rows": 50_000, "mean_price": 42.0, "share_late": 0.08}
today = {"rows": 51_200, "mean_price": 4180.0, "share_late": 0.079}
for name in last:
    if message := compare(name, last[name], today[name]):
        print("look at", message)
```

Output:
```text
look at mean_price: +9852%
```

Somebody now sends prices in cents. No range rule fails, since 4180 is a possible price. The comparison sees it at once. Save such summary numbers with each run, and you get this check for free.

### Where the checks belong

Check at the border where data enters your responsibility, right after loading, and again after your own steps, since your code can also break something. A join that multiplies rows is a classic: 50,000 orders go in and 63,000 come out, because a customer appears twice in another table. Test the number of rows before and after each join.

For data from another team, agree on a **data contract**: columns, types, meaning, units, how fresh it is, and who announces changes. Then a break is found on their side, before it reaches your model.

The same rules should also run in production on the live inputs of the model. A later chapter comes back to this.

### Exercise

A table holds `ordered` and `delivered` as day numbers. Write `bad_rows(rows)` that returns the ids of rows where the delivery is before the order or more than 60 days after it. A missing delivery is allowed.

### Solution

```python
def bad_rows(rows):
    return [
        row["id"] for row in rows
        if row["delivered"] is not None
        and not 0 <= row["delivered"] - row["ordered"] <= 60
    ]


rows = [
    {"id": 1, "ordered": 10, "delivered": 14},
    {"id": 2, "ordered": 10, "delivered": 9},
    {"id": 3, "ordered": 10, "delivered": None},
    {"id": 4, "ordered": 10, "delivered": 99},
]
print(bad_rows(rows))
```

Output:
```text
[2, 4]
```

Missing deliveries are orders on the way. They are correct data, so the rule must not remove them. Removing them would teach the model that every order arrives.

### Key points

- Broken data does not stop a training, so test it before you train.
- Check columns, amounts, gaps, ranges, categories, keys, relations and freshness.
- Compare summary numbers with the last run to find what no rule foresaw.
- Decide for each rule whether to stop, warn or set rows aside, and never drop rows silently.
- Agree on a contract with the teams that deliver the data.

### Questions

Question: Which checks do you run on data before training?
Answer: Columns and types, number of rows, share of missing values, ranges, allowed categories, unique keys, relations between fields and freshness. Then I compare summary numbers such as means with the last good run, because that finds errors nobody wrote a rule for.

Question: A data check fails at night. Should the pipeline go on?
Answer: It depends on the rule. For missing columns, empty tables or duplicates it should stop, and the current model stays in use. For a few bad rows it can set them aside and go on below a limit. For unusual but possible changes it warns a person.

Question: After a join, the training table has more rows than before. What happened, and why does it matter?
Answer: The key is not unique in the joined table, so some rows were multiplied. These cases get too much weight, and copies can land in both training and test data, which makes the score too good. I test uniqueness of the key and the row count around each join.

Question: What is a data contract?
Answer: An agreement between the team that produces data and the teams that use it: columns, types, meaning, units, freshness and how changes are announced. It is checked automatically, so a breaking change is found by the producer before it damages a model.
