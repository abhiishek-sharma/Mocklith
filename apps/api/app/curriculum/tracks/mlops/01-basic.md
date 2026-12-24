---
title: The basics
level: basic
---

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

### Key points

- A model also depends on its training data, settings and library versions.

### Questions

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

### Key points

- Both must be scored on the same test data with the same metric.

### Questions

Question: Two runs report different scores. What must be the same before you can say that one model is better?
Answer: Both must be scored on the same test data with the same metric. Otherwise the difference may come from the data. For small gains, repeat with several seeds to rule out luck.
