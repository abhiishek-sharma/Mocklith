---
title: Pipelines, features and labels
level: intermediate
---

## Pipelines that can fail and start again
Training a model takes several steps: load, check, build features, train, evaluate, register. If these are lines in one script, an error in the last step means that everything runs again, for hours. A **pipeline** describes the steps and what depends on what. A tool, the **orchestrator**, runs them in order, on time, and repeats what failed.

### A graph of steps

Steps with their dependencies form a **directed acyclic graph**, or DAG: arrows from one step to the next, without circles. From the graph follows which steps can run at the same time, and what must run again after a change.

```python
from graphlib import TopologicalSorter

STEPS = {
    "load_orders": [],
    "load_weather": [],
    "check": ["load_orders", "load_weather"],
    "features": ["check"],
    "train": ["features"],
    "evaluate": ["train", "features"],
    "register": ["evaluate"],
}


def run(steps, broken=()):
    plan, done, skipped = TopologicalSorter(steps), [], []
    plan.prepare()
    while plan.is_active():
        for step in sorted(plan.get_ready()):
            if any(s in skipped for s in steps[step]) or step in broken:
                skipped.append(step)
            else:
                done.append(step)
            plan.done(step)
    return done, skipped


order = TopologicalSorter(STEPS)
order.prepare()
print("can start at once:", sorted(order.get_ready()))
print("all good:", *run(STEPS)[0])
done, skipped = run(STEPS, broken={"train"})
print("done:", done)
print("failed or waiting:", skipped)
```

Output:
```text
can start at once: ['load_orders', 'load_weather']
all good: load_orders load_weather check features train evaluate register
done: ['load_orders', 'load_weather', 'check', 'features']
failed or waiting: ['train', 'evaluate', 'register']
```

When training fails, the features are already stored. After the repair, the pipeline starts again at `train` and not from zero.

### Rules for a good step

- **Inputs and outputs are files or tables**, not variables in memory. Only then can the next step run on another machine, or tomorrow.
- **Idempotent**: running the step twice gives the same result as once. Write to a place that is named after the run or the day, and replace it as a whole. A step that **appends** rows doubles them on the second try.
- **The date is an argument.** A step that asks the clock for "yesterday" cannot be repeated for last Tuesday.
- **All or nothing.** Write to a temporary name and rename at the end, so that nobody reads half a file.
- **Not too small.** Each step has a cost for starting and copying. Join what always runs together.

Running a pipeline for past days, for example after a new feature was added, is called a **backfill**. If steps are idempotent and get the date as an argument, a backfill is just a loop over dates.

```python
def daily_step(table, day, orders):
    """Replaces the whole day instead of adding to it."""
    table[day] = [o for o in orders if o["day"] == day]


orders = [{"day": 1, "id": 7}, {"day": 2, "id": 8}, {"day": 2, "id": 9}]
table = {}
for day in (1, 2, 2):
    daily_step(table, day, orders)
print({day: len(rows) for day, rows in table.items()})
```

Output:
```text
{1: 1, 2: 2}
```

Day 2 ran twice and still has two rows.

### Retries, time limits, alarms

Some errors pass by themselves: a network fault, a busy database. Repeat such steps two or three times with a growing pause. Errors in the data or the code do not pass, so stop and tell someone. Give each step a time limit, because a step that hangs is worse than one that fails. And send an alarm also when the pipeline **did not start at all**, since the absence of a run makes no noise.

### Tools

| Tool | Character |
|---|---|
| Cron and a script | enough for one or two simple jobs |
| Apache Airflow | very common, DAGs in Python, strong at schedules |
| Dagster, Prefect | newer, Python functions, easier local tests |
| Kubeflow Pipelines, Argo Workflows | each step a container on Kubernetes |
| Services of the cloud platforms | little operation, tied to the platform |

An orchestrator should start work and not do it. Heavy calculations belong in the database, a Spark cluster or a training machine. If the calculation runs inside the orchestrator, one large job blocks all others.

### When to start

- **By time**: every night at 3. Simple, but the data may be late.
- **By data**: when the new partition is complete. A step that waits for it is called a **sensor**.
- **By an event**: a drift alarm, or a change in the training code.

### Exercise

A step reads yesterday's orders, adds them to the table `training_rows`, and mails a report. It crashed while mailing, and the orchestrator started it again. What is wrong now, and how do you change the design?

### Solution

Yesterday's orders are in the table twice, because the step appends and ran two times. I split it: one step writes the partition for the given day and replaces it completely, so a repeat does no harm. A second step sends the mail. If the mail fails, only the second step is repeated. The day comes in as an argument, so that both can be run for any past day.

### Key points

- A pipeline is a graph of steps without circles, and the orchestrator runs, repeats and reports.
- Steps exchange files or tables, get the date as an argument and can be repeated without harm.
- Replace a partition instead of appending to it.
- Retry faults that pass, stop on errors in data or code, and raise an alarm when nothing ran.

### Questions

Question: What does an orchestrator do that a shell script does not?
Answer: It knows the dependencies, runs independent steps at the same time, repeats failed steps, starts again in the middle, runs past dates, keeps logs and history, and raises alarms. A script with cron is enough for one simple job.

Question: What does idempotent mean for a pipeline step, and how do you reach it?
Answer: Running it again gives the same state as running it once. I write the output for a given date or run to its own place and replace it as a whole, use computed keys with upserts, and never append without a check.

Question: The nightly pipeline did not run for three days, and nobody noticed. How do you prevent this?
Answer: An alarm on failure does not help if nothing starts. I add a check from outside that looks at the age of the newest result, and an alarm when it is too old. The service can also report the age of its model or data.

Question: You must recompute a feature for the last two years. What makes this easy or hard?
Answer: It is easy if raw data was kept unchanged by day, and each step takes the date as an argument and replaces its partition. It is hard if steps use the current time, append rows, or read tables that only hold the present state.

## Training and serving must agree
A model has an AUC of 0.85 offline and behaves like 0.70 in production. There is no bug in the model. It just gets other numbers than in training. This is called **training-serving skew**, and it is one of the most common and most expensive errors in machine learning systems.

### Cause 1: the feature is computed twice

For training, an analyst writes SQL: orders of the last 30 days per customer. For serving, a developer writes the same in another language. Small differences creep in: the time zone, whether today counts, how a missing value is filled, how text is cleaned.

```python
def training_version(orders, today):
    return sum(1 for day in orders if today - 30 <= day < today)


def serving_version(orders, today):
    return sum(1 for day in orders if today - 30 < day <= today)


customers = {"a": [70, 75, 99], "b": [100, 100, 98], "c": [20, 40]}
for name, orders in customers.items():
    old, live = training_version(orders, 100), serving_version(orders, 100)
    print(name, old, live, "" if old == live else "<- differs")
```

Output:
```text
a 3 2 <- differs
b 1 3 <- differs
c 0 0
```

One sign makes the difference, and only some customers are hit. That is why such an error survives a quick look.

Cures, from best to weakest:

1. **One implementation** for both: a shared library, or a table that is computed once and read by both.
2. **Log at serving time.** Store the features that the live model really got, and train the next model on these logs. Then there is no second version at all.
3. **Compare all the time.** Take a sample of live requests each day, compute their features with the training code, and count the differences.

### Cause 2: knowledge from the future

In training you look back. The tables hold today's values, but the prediction would have been made at an earlier moment. If you join each training row with the **current** value, the model learns from facts that were not known then.

Say you want to predict whether a loan is paid back, and one feature is the account balance. The balance today is low **because** the customer did not pay. The model looks brilliant offline and is useless live. This is a kind of **data leakage**.

The right way is a **point-in-time join**: for each training row, take the latest value that was known **before** the moment of the prediction.

```python
import pandas as pd

loans = pd.DataFrame({
    "customer": ["a", "a", "b"],
    "at": pd.to_datetime(["2026-01-05", "2026-03-01", "2026-02-10"]),
    "paid_back": [1, 0, 1],
})
balances = pd.DataFrame({
    "customer": ["a", "b", "a", "a"],
    "known": pd.to_datetime(
        ["2026-01-01", "2026-02-10", "2026-02-20", "2026-03-15"]),
    "balance": [900, 300, 150, 0],
})
right = pd.merge_asof(
    loans.sort_values("at"), balances.sort_values("known"),
    left_on="at", right_on="known", by="customer",
    allow_exact_matches=False, tolerance=pd.Timedelta(days=60),
)
latest = balances.sort_values("known").groupby("customer")["balance"].last()
right["wrong"] = right["customer"].map(latest)
print(right[["customer", "at", "balance", "wrong"]].to_string(index=False))
```

Output:
```text
customer         at  balance  wrong
       a 2026-01-05    900.0      0
       b 2026-02-10      NaN    300
       a 2026-03-01    150.0      0
```

`merge_asof` looks for each loan backward in time for the last balance of the same customer. `allow_exact_matches=False` excludes a value from the very same moment, since it may have been written after the decision. `tolerance` ignores values older than 60 days. Customer `b` gets no value, because the only one is from the same moment. That is honest: in production, nothing would have been known either.

For this you need the **history** of the values with the time when each became known. A table that is overwritten each day has lost it. So start to store history early, long before you need it.

Two times matter: when something **happened**, and when your system **knew** it. A payment from Friday that arrives in your database on Monday must not be used for a prediction on Saturday.

### Cause 3: the live world is different

The live service may get other cases than the training data had: another country, bots, or requests that an earlier rule used to filter out. Fields that were always filled in the training table may be empty in the first seconds of a real order. Test the service with the data as it is at that moment, not with the finished row from the warehouse.

### A test you can run every week

Send some thousand past cases through the live service, compare its predictions with the offline ones, and look at every difference. Do this before the first release too. It finds skew in features, in the package and in rounding, all in one step.

### Exercise

A model predicts at the time of the order whether it will be late. One feature is "number of support calls about this order". Offline it is the best feature. What is wrong?

### Solution

People call because the order is late, so the calls happen after the moment of the prediction. At the time of the order the number is always 0. In training, the table holds the final number, so the model learns from the future. With a point-in-time join the value would be 0 in every row, which shows that the feature is useless. "Support calls about **earlier** orders of this customer" would be allowed.

### Key points

- Training-serving skew means that the live model gets other inputs than in training.
- Use one implementation for both, or train on features that were logged at serving time.
- For each training row, use only values that were known before the moment of prediction.
- Store history with the time when each value became known.
- Compare offline and online predictions for the same cases regularly.

### Questions

Question: What is training-serving skew, and how do you detect it?
Answer: The features in production differ from those in training, because of a second implementation, future knowledge or other data. I send past cases through the live service and compare features and predictions with the offline ones, and I do this check regularly on a sample.

Question: What is a point-in-time join?
Answer: For each training row, I take the latest feature value that was already known at the time of the prediction, not the present one. So the model sees the same information it would have had live, and nothing leaks from the future.

Question: A credit model uses the customer's current balance to learn from past loans. What is wrong?
Answer: The current balance was not known when the loan was given, and it may even be a result of missed payments. The model learns from the future, so its offline score is too good. I must use the balance as it was just before each loan.

Question: Why is it useful to log features at serving time?
Answer: The logs hold exactly what the model saw, with the right time and all gaps. If I train on them later, there is no second implementation and no leakage. They also help to explain single predictions. The drawback is that a new feature has no history at first.

## Feature stores
Five teams compute "orders in the last 30 days", each in its own way. The fraud model needs it within milliseconds, the churn model needs its history for two years. A **feature store** is a system for exactly this: define a feature once, and read it for training with its history and for serving with its newest value.

### The parts

- **Definitions**: name, owner, meaning, source and code of each feature, for an **entity** such as a customer.
- **Offline store**: the full history, in a warehouse or files. It serves training with point-in-time joins.
- **Online store**: only the newest value per entity, in a fast key-value store. It serves live requests within milliseconds.
- **Materialization**: the job that copies the newest values from offline to online.

```python
class FeatureStore:
    def __init__(self):
        self.history, self.online = [], {}

    def write(self, customer, known, **values):
        self.history.append((customer, known, values))

    def materialize(self, now):
        for customer, known, values in sorted(
            self.history, key=lambda row: row[1]
        ):
            if known <= now:
                self.online[customer] = (known, values)

    def for_training(self, customer, at):
        rows = [r for r in self.history if r[0] == customer and r[1] < at]
        return max(rows, key=lambda r: r[1])[2] if rows else None

    def for_serving(self, customer, now, maximum_age):
        known, values = self.online.get(customer, (None, None))
        if known is None or now - known > maximum_age:
            return None
        return values


store = FeatureStore()
store.write("a", known=1, orders_30=4)
store.write("a", known=8, orders_30=9)
store.materialize(now=5)
print("training, day 7:", store.for_training("a", at=7))
print("training, day 9:", store.for_training("a", at=9))
print("serving, day 9: ", store.for_serving("a", now=9, maximum_age=10))
store.materialize(now=9)
print("after the copy: ", store.for_serving("a", now=9, maximum_age=10))
print("much later:     ", store.for_serving("a", now=30, maximum_age=10))
```

Output:
```text
training, day 7: {'orders_30': 4}
training, day 9: {'orders_30': 9}
serving, day 9:  {'orders_30': 4}
after the copy:  {'orders_30': 9}
much later:      None
```

Look at the third line. The online store still has the old value, because the copy job last ran on day 5. The history for training would give 9 orders for the same moment. So even a feature store can cause skew, if the copy is late. That is why each feature has a maximum age, and why the age is watched.

### How fresh must a feature be?

| Kind | Computed | Example |
|---|---|---|
| Batch | every night | average order value in the last year |
| Streaming | seconds after an event | number of payments in the last 10 minutes |
| On request | from the request itself | distance between shop and address |

Freshness costs. A streaming feature needs a permanently running system and must also be computed for the past in exactly the same way. Ask for each feature how much the model loses if it is a day old. Often it is very little.

For features on request, the same function must run in training and serving. A good store lets you register such a function next to the others.

### What it brings, and what it costs

It brings one definition instead of five, reuse between teams, correct history for training, and quick reading for serving. It costs one more system with two databases that must stay in step, jobs that can fail, and rules about owners and names.

You probably **do not** need one if you have one or two models, if all predictions are made in batch, or if the features come from the request. A well tested table in the warehouse with a time column, and a shared function, do the same job. You may need one if several teams share features, models serve live, and point-in-time errors keep coming back.

Known tools are Feast, which is open source and uses databases that you already have, and the stores that are built into the large data and cloud platforms.

### Rules for features

- Give each a **version**. If the meaning changes, make a new feature. A silent change damages every model that uses it.
- Name an **owner** and describe unit and meaning: "orders, count, without cancelled ones, last 30 full days in UTC".
- Watch the share of missing values and the age, per feature.
- Know which models use which feature, so that you can warn them or remove what nobody needs.

### Exercise

For a live fraud model, sort these features into batch, streaming or on request: (a) age of the account in days, (b) payments with this card in the last 5 minutes, (c) whether the delivery country equals the card's country, (d) average payment in the last 12 months.

### Solution

(a) On request, computed from the stored opening date, which hardly costs anything. Batch would work as well. (b) Streaming, since the pattern of quick repeated payments is gone after a night. (c) On request, because both values are in the request. (d) Batch, because one more day changes a yearly average very little. Only (b) needs the expensive system, so I would check how much it adds to the model before I build it.

### Key points

- A feature store holds the definition, the full history for training and the newest value for serving.
- It gives point-in-time correct training data and fast reads, but the copy between both stores can lag.
- Choose the slowest freshness that the model can accept.
- For few models or batch predictions, a table with a time column is enough.

### Questions

Question: What problem does a feature store solve?
Answer: Features are defined once and used for training with their history and for serving with the newest value. This reduces training-serving skew, avoids that each team builds the same feature again, and gives correct point-in-time data.

Question: Why does a feature store have an offline and an online part?
Answer: Training reads large amounts of history, which fits a warehouse or files. Serving reads a few values for one customer within milliseconds, which fits a key-value store. A job copies the newest values from one to the other.

Question: Would you introduce a feature store for a team with two batch models?
Answer: No. A table with a time column, shared code and tests is enough, and it means less to operate. I would think about it when several teams share features or when models serve live and need the same features quickly.

Question: Predictions are wrong although the feature definitions are shared. What could still be different between training and serving?
Answer: The online value may be old, because the copy job is late or failed. Defaults for missing values may differ, or an entity may be missing online. I watch the age of features, define a maximum, and compare logged online values with the history.

## Labels: get them, check them, wait for them
A model learns from labels. If the labels are wrong, late or missing, no tool in this course helps. Yet labels get much less attention than models. This lesson covers where they come from, how good they are, and how to live with the delay.

### Where labels come from

- **From the business**: the order was late, the customer left, the card holder reported fraud. Cheap and plentiful, but often late and shaped by your own actions.
- **From people**: someone marks pictures or texts. Exact definitions are possible, but it costs time and money.
- **From rules or other models**: quick and noisy, called **weak labels**. Useful for a start, not for the final test.

### A definition first

"Is this message a complaint?" Two people will disagree on "It works, but took ages." Write a guide with a definition, examples and borderline cases. Let two people label the same 100 items, compare, talk about each difference, improve the guide, and repeat. Only then label thousands.

Plain agreement misleads when one label is rare, because two people who always say "no" agree nearly always. **Cohen's kappa** corrects for chance: 1 is perfect, 0 is chance.

```python
from sklearn.metrics import cohen_kappa_score

first = ["no"] * 90 + ["yes"] * 10
second = ["no"] * 88 + ["yes"] * 2 + ["no"] * 6 + ["yes"] * 4
same = sum(a == b for a, b in zip(first, second)) / 100
print("agreement", same, "kappa", round(cohen_kappa_score(first, second), 2))
```

Output:
```text
agreement 0.92 kappa 0.46
```

92 percent agreement sounds good, but they agree on only 4 of the 12 messages that at least one of them called a complaint. The guide is not clear yet. A model cannot become much better than its labels, so this number also limits what you can reach.

### Which items to label

Labeling random items is honest but slow when the interesting class is rare. **Active learning** asks for the items from which the model learns most, usually those where it is least sure. Mix both: uncertain items for training, and a **random** sample for testing. A test set of only hard or chosen cases does not show how the model does in real life.

### Labels arrive late

Whether an order is late is known after a few days. Whether a loan fails is known after months. This has three effects:

1. The newest data has no complete labels yet. An order from yesterday that has not arrived is not "on time". It is **unknown**. If you treat it as on time, the model learns that new orders are never late.
2. The quality of the live model is visible only later, so you need early signs, which the chapter on monitoring describes.
3. Each prediction must be stored with an id, so that the label can be joined later.

```python
def label(order, today, promised=5):
    if order["arrived"] is not None:
        return int(order["arrived"] - order["ordered"] > promised)
    if today - order["ordered"] > promised:
        return 1
    return None


orders = [
    {"id": "a", "ordered": 1, "arrived": 4},
    {"id": "b", "ordered": 1, "arrived": 9},
    {"id": "c", "ordered": 2, "arrived": None},
    {"id": "d", "ordered": 9, "arrived": None},
]
labels = {o["id"]: label(o, today=10) for o in orders}
print(labels)
ready = {k: v for k, v in labels.items() if v is not None}
print(f"{len(ready)} of {len(orders)} can be used for training")
```

Output:
```text
{'a': 0, 'b': 1, 'c': 1, 'd': None}
3 of 4 can be used for training
```

Order `c` has not arrived, but the promised time is over, so it is late for sure. Order `d` is still open. A simple and safe rule is to train only on orders that are older than the time a label needs. Otherwise a young order enters the data only if it arrived quickly, while the slow ones of the same days are missing, and the share of late orders looks too low.

### Your own action changes the label

A fraud model blocks payments. Was a blocked payment really fraud? You will never know, because it did not happen. The next model learns only from payments that were let through. This is a **feedback loop**. Ways out: let a small random share pass although the model would block it, and check it closely; let people review a sample of the blocked ones; and record for each case what was decided and why.

### Look for errors in the labels

Sort the training data by how strongly the model disagrees with the label, and look at the top 100. A good part of them is usually wrongly labeled. Repairing these is often the cheapest improvement of all. Correct them in both training **and** test data, and give the labels a version.

### Exercise

A model predicts whether customers cancel within 30 days. On 1 March you build training data with all customers who were active on 20 February. What is wrong with these labels?

### Solution

From 20 February to 1 March only 9 days have passed. Customers who will cancel on day 15 count as "stays", so many labels are wrong in one direction. For a complete label I need a starting day at least 30 days ago, here 30 January or earlier. If I want to use newer data as well, I would need a method that can handle incomplete observation, such as survival analysis.

### Key points

- Write a labeling guide, measure agreement with kappa, and improve the guide before you label thousands.
- Use uncertain items for training and a random sample for testing.
- A label that has not arrived yet is unknown and not negative.
- Your own decisions change which labels you see, so keep a small random share free.
- Search for wrong labels where the model strongly disagrees.

### Questions

Question: How do you make sure that labels made by people are good?
Answer: I write a guide with definitions and borderline cases, let two people label the same sample and measure agreement with kappa. I discuss the differences and improve the guide until agreement is good. Later I mix in known items to check quality over time.

Question: Fraud labels arrive after six weeks. How does this change training and monitoring?
Answer: I train only on payments older than that, or treat younger ones without a report as unknown and not as harmless. Predictions are stored with ids so that labels can be joined later. Until then I monitor inputs, scores and a reviewed sample.

Question: What is a feedback loop in labels? Give an example.
Answer: The model's decisions influence the data for the next model. If a model rejects loans, we never learn whether these people would have paid. A small random group that is accepted anyway, or careful review of a sample, keeps the data honest.

Question: What is active learning, and what is its danger?
Answer: The model picks the unlabeled items from which it can learn most, often those where it is least sure, so fewer labels are needed. The danger is a set that does not represent reality, so the test set must be a random sample.
