---
title: Experiments and model versions
level: basic
---

## Track every experiment
After a week of trying ideas, a folder holds `model_final`, `model_final_2` and `model_really_final`. One of them was good. Which one, and with which settings? **Experiment tracking** writes this down automatically for each training run, so that you can compare, repeat and explain.

### What to record

- **Code**: the commit, and whether there were uncommitted changes.
- **Data**: the versions of training, validation and test data.
- **Settings**: all of them, not only those you changed.
- **Scores**: on validation data, also for important groups, and the training time.
- **Files**: the model, plots, a list of wrong predictions.
- **Surroundings**: library versions, machine.
- **A sentence**: what did you want to find out?

Record failed runs too. "A deeper tree did not help" saves the next person a day.

### A tracker in thirty lines

A tracker is a list of records with a way to search it. Seeing how small it is helps you to judge the tools.

```python
import json
import tempfile
from pathlib import Path


class Tracker:
    def __init__(self, folder):
        self.path = Path(folder) / "runs.jsonl"

    def log(self, **run):
        with self.path.open("a") as file:
            file.write(json.dumps(run, sort_keys=True) + "\n")

    def runs(self, **where):
        rows = [json.loads(x) for x in self.path.read_text().splitlines()]
        return [r for r in rows if all(r[k] == v for k, v in where.items())]


with tempfile.TemporaryDirectory() as folder:
    tracker = Tracker(folder)
    tracker.log(id=1, commit="a1f3", data="d7", depth=3, auc=0.781)
    tracker.log(id=2, commit="a1f3", data="d7", depth=6, auc=0.803)
    tracker.log(id=3, commit="b202", data="d8", depth=6, auc=0.846)
    tracker.log(id=4, commit="b202", data="d7", depth=9, auc=0.799)
    everything = max(tracker.runs(), key=lambda r: r["auc"])
    fair = max(tracker.runs(data="d7"), key=lambda r: r["auc"])
    print("best number:", everything["id"], "on", everything["data"])
    print("best on the same data:", fair["id"], "depth", fair["depth"])
```

Output:
```text
best number: 3 on d8
best on the same data: 2 depth 6
```

Run 3 has the highest score, but on other data. It may be better, or the data `d8` may simply be easier. Compare only runs with the same test data and the same measure. This is the most frequent mistake when people read a table of experiments.

### With a real tool

MLflow is a widely used open tool for this. Others work in a similar way. A few lines in the training script are enough:

```python
import mlflow

mlflow.set_experiment("late-orders")
with mlflow.start_run(run_name="shallow-trees"):
    mlflow.set_tags({"commit": commit, "data_version": "d7"})
    mlflow.log_params({"max_depth": 4, "learning_rate": 0.05})
    for epoch, loss in enumerate(train()):
        mlflow.log_metric("loss", loss, step=epoch)
    mlflow.log_metric("validation_auc", auc)
    mlflow.log_artifact("reports/wrong_predictions.csv")
```

**Parameters** are inputs and are written once. **Metrics** are numbers that can change over the steps, so you get curves. **Artifacts** are files. **Tags** are for searching. A web page shows all runs in a table and draws comparisons. Run the tracking server in one place for the whole team, with a database and shared storage behind it. A tracker on each laptop does not help anyone else.

### Searching for good settings

Most runs come from a search over settings:

- **Grid**: all combinations. Simple, and quickly too many: 4 settings with 5 values each are 625 runs.
- **Random**: draw combinations by chance. Usually better than a grid with the same number of runs, because it tries more different values of the settings that matter.
- **Guided search** (Bayesian optimization): uses the results so far to choose the next try.
- **Early stopping**: end bad runs after a short time and give the time to the good ones.

Each search looks at the validation score many times. With 500 runs, the best one is partly the luckiest one, so its validation score is too good. The honest number comes from a **test set** that is used once, at the end.

```python
import random

rng = random.Random(0)
for tries in (1, 10, 500):
    best = [max(rng.gauss(0.80, 0.01) for _ in range(tries))
            for _ in range(200)]
    print(f"{tries:3} equal models: best looks like {sum(best) / 200:.3f}")
```

Output:
```text
  1 equal models: best looks like 0.800
 10 equal models: best looks like 0.816
500 equal models: best looks like 0.830
```

All these models are equally good, with a true score of 0.80 and some noise. The best of 500 still looks like a clear improvement. It is not.

### Habits that keep it useful

Name the question of an experiment before you start. Change one thing at a time when you want to learn why. Write a short summary when a series is done, and mark the run that goes on. A table with 3,000 runs and no notes is only a larger folder of `model_final`.

### Exercise

A colleague says: "My new features raise the AUC from 0.803 to 0.811." Which four questions do you ask?

### Solution

Was it the same test data and the same split? Were the other settings the same, and were both variants tuned with the same effort? How large is the spread between seeds or folds, so is 0.008 more than luck? And how many variants were tried before this one? If the answers are recorded in the tracker, the talk takes two minutes.

### Key points

- Record code, data, settings, scores, files and the question for every run, also for failed ones.
- Compare only runs with the same test data and the same measure.
- The best of many runs is partly luck, so check it once on an untouched test set.
- Use one shared tracking server for the team.

### Questions

Question: What do you record for each training run?
Answer: The code commit, the versions of all data sets, all settings and seeds, library versions, scores also per group, the model file, and a sentence about the purpose. With this I can repeat the run and compare it fairly.

Question: Two runs report different scores. What must be equal before you say that one model is better?
Answer: Both must be scored on the same test data with the same measure. Then I compare the difference with the spread between seeds. Otherwise the difference can come from easier data or from luck.

Question: Why is random search often better than grid search?
Answer: Usually only a few settings matter. A grid tries the same few values of these again and again, while random search tries a new value each time. With the same number of runs it explores the important settings better.

Question: You tried 500 settings and the best validation score is 0.83. What will you see on new data?
Answer: Probably less, because the best of many tries is partly lucky on this validation set. I check the chosen model once on a test set that played no part in the search, and report that number.

## Package a model so that it runs elsewhere
A trained model is an object in the memory of a Python program. To be used, it must become a file that another program on another machine can load, next year too, and give the same answers. The file alone is not enough. A useful package holds everything that a prediction needs.

### What belongs in the package

1. **The whole pipeline**, with scaling, filling of gaps and encoding, not only the last model. Otherwise every user must rebuild these steps, and one of them will do it slightly differently.
2. **The signature**: names, order and types of the inputs, and the meaning of the output.
3. **The library versions.**
4. **Origin**: code commit, data version, run id, date.
5. **Example inputs with expected outputs**, as a test after loading.

```python
import io
import json

import joblib
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["distance_km", "weight_kg"]
X = np.array([[10, 1.0], [300, 2.0], [900, np.nan], [1200, 9.0]])
y = np.array([0, 0, 1, 1])
model = make_pipeline(SimpleImputer(), StandardScaler(), LogisticRegression())
model.fit(X, y)

examples = X[:2].tolist()
package = {
    "model": model,
    "card": {"features": FEATURES, "data": "d7", "commit": "b202",
             "output": "probability that the order is late"},
    "examples": examples,
    "expected": model.predict_proba(examples)[:, 1].tolist(),
}
file = io.BytesIO()
joblib.dump(package, file)


def load(file):
    package = joblib.load(file)
    now = package["model"].predict_proba(package["examples"])[:, 1]
    if not np.allclose(now, package["expected"], atol=1e-6):
        raise RuntimeError("the model predicts something else than before")
    return package


file.seek(0)
loaded = load(file)
print(json.dumps(loaded["card"]["features"]))
print(loaded["model"].predict_proba([[1000, np.nan]])[:, 1].round(2))
```

Output:
```text
["distance_km", "weight_kg"]
[0.67]
```

`load` proves at each start that the model behaves as it did at training time. If a new library version changes the result, the service refuses to start, instead of being wrong in silence. The program writes into memory so that it runs anywhere. In real use you write to a file.

### File formats

| Format | Content | Remember |
|---|---|---|
| pickle, joblib | any Python object | can run code when loaded, tied to library versions |
| ONNX | the calculation as a graph | runs without Python and the training library |
| safetensors | only the numbers of a neural network | safe to load, needs the code of the network |
| Native formats, for example of tree libraries | the model of that library | stable over versions, readable from other languages |
| MLflow model | a folder with model, signature and environment | one way to load many kinds |

A **pickle** file is a small program. Loading it can delete files or open a connection. So load pickles only from storage that you control, and check a signature or a hash. Never load one that a user uploads.

**ONNX** describes the model as a graph of standard operations. A separate runtime executes it, often faster than the training library, and also from other languages. Not every operation can be exported, so compare the outputs on some thousand rows after the conversion. Differences around one millionth are normal, and larger ones are a warning.

### The environment

A model needs the same library versions as in training. The usual way is a container image:

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock
COPY src/ src/
COPY model/ model/
RUN useradd app
USER app
CMD ["uvicorn", "src.serve:app", "--host", "0.0.0.0", "--port", "8000"]
```

The lock file is copied before the code, so that Docker can reuse the installed layer when only the code changes. The program runs as a normal user and not as root.

Should the model be **inside** the image or loaded at the start? Inside: the image is complete, and a rollback is one step. But each new model needs a new image, and large models make it heavy. Loaded at the start from storage: a small image and quick changes, but the service needs the storage at that moment, and you must record which model ran. Both are common. Small models usually go inside.

### Keep it small and quick

Training needs notebooks, plots and tracking tools. Serving does not. A separate, short list of packages makes the image smaller, faster to start and safer, because each package can have security holes.

### Exercise

A team stores only the trained classifier. The scaling is done "in the application, it is just minus the mean, divided by the deviation". Describe an error that will happen, and the repair.

### Solution

After the next training, mean and deviation are different, but the application still uses the old values. The model gets shifted inputs and its quality falls without any error message. Another variant: someone computes the deviation in another way, with `n` instead of `n - 1`. The repair is to save the whole pipeline as one object, so that the numbers for scaling always belong to the model, and to store example inputs with expected outputs as a test.

### Key points

- Package the full pipeline with signature, versions, origin and test examples.
- Check at loading time that the examples still give the expected outputs.
- A pickle can run code, so load it only from trusted storage.
- ONNX separates serving from the training library, but compare outputs after the conversion.
- Use a container with locked versions and only the packages that serving needs.

### Questions

Question: Why should the preprocessing be saved together with the model?
Answer: The numbers for scaling, filling gaps and encoding were learned from the same training data. If they are kept elsewhere, they can differ from what the model expects, and predictions get worse without an error. One package makes training and serving use the same steps.

Question: What is the risk of pickle files?
Answer: Loading a pickle can run any code that its author put inside, and the file depends on library versions. I load only files from my own storage, verify a hash or signature, and use a data-only format such as ONNX or safetensors where possible.

Question: What does ONNX give you?
Answer: A description of the model as a graph of standard operations that a separate runtime can execute. So serving needs neither the training library nor Python, and it is often faster. I must check after the export that the outputs match.

Question: Would you put the model file into the container image?
Answer: For small models yes, because the image is then complete and rollback is simple. For very large or often changing models I load the file at the start from storage by its exact version, and accept the dependence on that storage.

## A registry for models
The training pipeline makes a new model each week. Which one is in production? Which one was there on 3 March? Who approved it? A **model registry** is the place that answers these questions. It holds each version of each model with its origin, its scores and its state.

### What it stores

| Field | Example |
|---|---|
| name and version | `late-orders`, 14 |
| location of the package and its hash | a path in object storage |
| origin | run id, commit, data version |
| scores | total and per group, on which test set |
| state or label | `candidate`, `production`, `archived` |
| history | who moved it, when, and why |

The versions are never changed. If something is wrong with version 14, you make version 15. Only the **labels** move. Tools call them aliases, tags or stages. The service asks for "the version of `late-orders` that is labeled `production`" and need not know the number.

### Rules when a label moves

```python
class Registry:
    def __init__(self):
        self.versions, self.labels, self.history = {}, {}, []

    def register(self, **facts):
        for needed in ("run", "data", "auc"):
            if needed not in facts:
                raise ValueError(f"missing: {needed}")
        number = len(self.versions) + 1
        self.versions[number] = facts
        return number

    def promote(self, number, by, reason):
        live = self.labels.get("production")
        if live and reason != "rollback":
            old, new = self.versions[live], self.versions[number]
            if new["data"] != old["data"]:
                raise ValueError("scored on another test set")
            if new["auc"] < old["auc"]:
                raise ValueError(f"worse: {new['auc']} < {old['auc']}")
        self.labels["production"] = number
        self.history.append((number, by, reason))


registry = Registry()
for auc, data in ((0.80, "t1"), (0.79, "t1"), (0.86, "t2"), (0.82, "t1")):
    registry.register(run=f"r{auc}", data=data, auc=auc)
for number, reason in ((1, "first"), (2, "newer"), (3, "newer"),
                       (4, "better"), (1, "rollback")):
    try:
        registry.promote(number, by="mina", reason=reason)
        print(number, "is live:", reason)
    except ValueError as error:
        print(number, "refused:", error)
```

Output:
```text
1 is live: first
2 refused: worse: 0.79 < 0.8
3 refused: scored on another test set
4 is live: better
1 is live: rollback
```

Version 3 has the best number but was scored on other test data, so a comparison has no meaning. The registry demands a new scoring on the same set. A **rollback** skips the comparison on purpose. In an emergency, going back must be quick and must not depend on scores.

### Where the registry sits

```text
training pipeline -> registry (candidate) -> tests and approval
                                                  |
service <- loads what is labeled "production" <----
```

The registry is the border between training and operation. Training only writes candidates. Serving only reads what is released. No one copies a file to a server by hand.

How does a running service notice that the label moved? Either the release starts new servers, which load the new version, or the servers ask the registry from time to time and swap the model in memory. The first is easier to understand and to undo. In both cases, each prediction must be logged with the **number** of the version, not with the label "production", since the label moves.

### Tools or your own

MLflow has a registry, and so do the large cloud platforms. In MLflow you set an alias such as `champion` on a version and load the model as `models:/late-orders@champion`. A small team can also start with a table in a database and a folder in object storage. The rules matter more than the tool:

- versions cannot be changed,
- each version can be traced back to code and data,
- a label moves only after checks, and the move is recorded,
- the last good version is always ready.

### How long to keep versions

Keep every version that was ever in production for as long as someone may ask about its decisions. For loans or medical use that can be many years, by law. Keep its code, data version and environment too, or you have a file that nobody can run. Candidates that were never released can be deleted after some months.

### Exercise

At 14:05 the new version 15 goes live. At 15:00 many orders are flagged as late. List what you need from the registry to get back to normal, and to understand the event afterwards.

### Solution

To get back, I need the number of the previous version, 14, and one command that moves the label, plus the package and image of 14, which must still exist. To understand, I need the origin of 15: commit, data version, settings and scores per group, and the same for 14, so that I can compare them. The history says who released it and which checks passed. The logs must hold the version number with each prediction, so that I can find all decisions of version 15 and correct them.

### Key points

- A registry holds unchangeable versions with origin and scores, and movable labels such as production.
- Training writes candidates, and serving loads only what is released.
- A promotion needs the same test set and passed checks, and a rollback must be quick.
- Log the version number with each prediction.
- Keep released versions with everything needed to run them.

### Questions

Question: What is a model registry, and how does it differ from an experiment tracker?
Answer: The tracker records all runs, also failed tries, for the people who develop. The registry holds only versions that may be released, with state, approval and history, and the service loads from it. A registered version points back to its run in the tracker.

Question: Why use a label such as "production" instead of a fixed version number in the service?
Answer: The label can move to another version without a change in the service, and a rollback is only moving it back. Each prediction is still logged with the real version number, so decisions can be traced.

Question: Version 3 has a higher score than the live version. Why might the registry still refuse it?
Answer: It may have been scored on another test set, so the numbers cannot be compared. It may also be worse for an important group, too slow or not approved. I score both on the same data first.

Question: How would you find all predictions that a faulty model made?
Answer: Each logged prediction holds the version number, an id of the case and the time. I select by the version, check the affected cases again with a good version, and correct or report the decisions.
