---
title: MLOps
group: data
summary: Take models from experiment to production and keep them working there.
aliases: ML Ops, machine learning operations, MLflow, Kubeflow
---

# Basic

## From notebook to repeatable pipeline
A model that exists only in someone's notebook cannot be trusted in production. Nobody can say which data and steps made it. MLOps applies the habits of software delivery to machine learning. The first step is a pipeline: load data, check it, prepare it, train, evaluate and save, each as a script with clear inputs and outputs that runs from start to finish with one command. Then you can train again after a fix or on new data. Machine learning adds something that ordinary software does not have. The behavior depends on data as well as on code, so both need versions and tests. Check the data first, because training on broken input often succeeds without an error.

```python
def check(rows):
    problems = []
    if len(rows) < 3:
        problems.append("too few rows")
    if any(r["age"] is None or not 0 <= r["age"] <= 120 for r in rows):
        problems.append("age missing or out of range")
    return problems


rows = [{"age": 34}, {"age": 420}, {"age": 51}]
found = check(rows)
print("stop:" if found else "train", *found)
```

Output:
```text
stop: age missing or out of range
```

Question: Why is versioning only the code not enough to reproduce a model?
Answer: A model also depends on its training data, settings and library versions. The same code with other data gives a different model, so you must record all of them.

## Tracking experiments
You will train many versions, and after a week nobody remembers which settings gave the best score. Experiment tracking records each run: the code commit, the version of the data, the settings, the scores and the model file. With tools such as MLflow, a few lines in the training script do this, and you compare runs in a table. Write down failed runs too, so that nobody repeats them. Compare only runs that used the same test data, because a better score on an easier test set proves nothing. Fix random seeds, but remember that small differences between runs can still be luck. Train with a few seeds before you call a small gain real.

```python
import mlflow

with mlflow.start_run(run_name="shallow-trees"):
    mlflow.set_tag("data_version", "orders-2026-03-01")
    mlflow.log_params({"max_depth": 4, "learning_rate": 0.05})
    score = train_and_score(max_depth=4, learning_rate=0.05)
    mlflow.log_metric("validation_auc", score)
    mlflow.log_artifact("model.joblib")
```

Question: Two runs report different scores. What must be the same before you can say that one model is better?
Answer: Both must be scored on the same test data with the same metric. Otherwise the difference may come from the data. For small gains, repeat with several seeds to rule out luck.

# Intermediate

## Batch predictions or an online service
There are two main ways to use a model. Batch prediction runs on a schedule, scores many rows and stores the results, for example a nightly list of customers likely to leave. It is simple and cheap, and a failed run can start again. An online service answers one request at a time, for example a fraud check during payment. It must be fast and always available, and it needs its features at that moment. Choose online only when the answer depends on something that has just happened. For a service, plan what to do when the model is slow or down, such as a time limit and a simple rule as a fallback. Report slow requests with a high percentile, because an average hides them.

```python
def decide(amount, score):
    if score is None:  # the model timed out
        return "review" if amount > 500 else "accept"
    return "review" if score > 0.8 else "accept"


print(decide(900, 0.2))
print(decide(900, None))
print(decide(20, None))
```

Output:
```text
accept
review
accept
```

Question: A shop wants weekly product emails chosen by a model. Would you build an online service or a batch job, and why?
Answer: A batch job, because the emails go out once a week and nothing depends on the last second. It can score all customers beforehand, and it is cheaper and easier to run again after a failure.

## Safe rollout of a new model
A better score on old data does not prove that a model is better in real use. A model registry holds each version with its scores, its data and its state, so you know what is running and can go back. Release in steps. In shadow mode, the new model gets real requests, but its answers are only stored. This finds crashes, slow replies and strange values before any user is affected. A canary then sends a small share of users to the new model, and you compare errors and results. An A/B test runs long enough to measure the effect on a business goal. Decide in advance what makes you roll back, and keep the old version ready to serve.

```python
from zlib import crc32


def version_for(user_id, canary_percent):
    bucket = crc32(user_id.encode()) % 100
    return "new" if bucket < canary_percent else "old"


users = [f"user-{n}" for n in range(1000)]
print({version_for(u, 0) for u in users}, {version_for(u, 100) for u in users})
print(version_for("user-7", 10) == version_for("user-7", 10))
```

Output:
```text
{'old'} {'new'}
True
```

Question: What can shadow mode show you, and what can it not show?
Answer: It shows whether the new model runs reliably, how fast it is and how its answers differ on real requests. It cannot show how users react, because they never see those answers.

# Advanced

## Training and serving must agree
A model can do well offline and badly live because its inputs differ. This is training-serving skew. Often the features are computed twice, in SQL for training and in service code for live use, with small differences such as another time zone or another default for gaps. Share one implementation, or store the features the service really used and train on those. The second cause is time. If you join each training row with today's values, the model learns from facts that were not known at that moment. Build training data with a point-in-time join: for each event, take the latest value known before it. A feature store can handle both, but it is one more system to run.

```python
balances = [(1, 100), (5, 40), (9, 0)]  # (day, balance) in time order


def balance_known_on(day):
    known = [value for when, value in balances if when < day]
    return known[-1] if known else None


loan_day = 6
print("right:", balance_known_on(loan_day))
print("leak:", balances[-1][1])
```

Output:
```text
right: 40
leak: 0
```

Question: A credit model uses each customer's current balance to predict whether past loans were repaid. What is wrong?
Answer: The current balance was not known when the loan was given, and it may even be a result of missed payments. The model learns from the future, so use the balance as it was just before each loan.

## Watching for drift and retraining
A model gets worse without any error, because the world changes. Data drift means that the inputs change, for example younger customers. Concept drift means that the link between inputs and the right answer changes, for example new kinds of fraud. True labels may arrive weeks later, so watch what you can see now: missing values, input ranges, and the spread of predictions. When labels come, follow the real score, also for each important group. Drift in an input is a reason to look, not always a reason to act, since a feature may shift with no effect on quality. A broken data feed looks like drift too, so check that first. Retrain on a schedule or on a clear signal, and let the new model pass the same tests before release.

```python
from math import log


def stability_index(expected, actual):
    return sum((a - e) * log(a / e) for e, a in zip(expected, actual))


training = [0.25, 0.50, 0.25]  # share of customers in three age groups
print(round(stability_index(training, [0.24, 0.51, 0.25]), 3))
print(round(stability_index(training, [0.50, 0.40, 0.10]), 3))
```

Output:
```text
0.001
0.333
```

Question: An alert says that one input has drifted. Why should you not retrain at once?
Answer: The cause may be a broken data feed, and training on bad data would make things worse. The shift may also have no effect on quality. Find the cause and check the real score first, then decide.
