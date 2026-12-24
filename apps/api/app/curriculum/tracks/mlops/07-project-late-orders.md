---
title: Project: predict late orders
level: advanced
---

## Project: a training pipeline with checks and a gate
In this project you build the complete loop for one model, small enough to run on a laptop: a pipeline that checks data, trains, compares and registers, and in the next lesson a service with monitoring and retraining. A shop wants to warn customers when their order will probably be late.

### From the wish to a task

The questions and answers before the first line of code:

- **Decision**: customers with a high risk get a message on the day of the order.
- **Moment**: right after the order. Only what is known then may be a feature.
- **Label**: late means more than one day after the promise. It is known about a week later.
- **Today**: a rule warns for all distances over 600 km.
- **Costs**: a missed late order costs an angry call, a wrong warning costs a little trust.
- **Way**: the shop system needs the answer at once, so online, with the rule as fallback.

### Step 1: data, checks and a fair comparison

The function `orders` stands for the read of one week from the warehouse. It gives the same rows for the same week every time, as an unchangeable partition would. In the project it lives in `data.py`.

```python
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score

FEATURES = ["distance", "weight", "express"]


def orders(week, rows=1500):
    rng = np.random.default_rng(week)
    data = pd.DataFrame({
        "week": week, "distance": rng.gamma(2, 250, rows),
        "weight": rng.gamma(2, 2, rows), "express": rng.integers(0, 2, rows)})
    z = data["distance"] / 250 - 1.2 * data["express"] - 3
    data["late"] = (rng.random(rows) < 1 / (1 + np.exp(-z))).astype(int)
    return data


def check(data, weeks):
    problems = []
    if (counts := data["week"].value_counts()).min() < 1000:
        problems.append("a week with too few rows")
    if len(counts) != weeks:
        problems.append(f"{len(counts)} weeks instead of {weeks}")
    if not data["distance"].between(0, 20_000).all():
        problems.append("distance out of range")
    if data[FEATURES].isna().mean().max() > 0.05:
        problems.append("too many missing values")
    return problems


data = pd.concat([orders(week) for week in range(1, 11)])
print("problems:", check(data, weeks=10), f"late: {data['late'].mean():.0%}")
train, test = data[data["week"] <= 8], data[data["week"] > 8]
model = HistGradientBoostingClassifier(max_depth=3, max_iter=60, random_state=0)
model.fit(train[FEATURES], train["late"])
p = model.predict_proba(test[FEATURES])[:, 1]
print(f"far is late: {roc_auc_score(test['late'], test['distance']):.3f}")
print(f"model:       {roc_auc_score(test['late'], p):.3f}")
broken = data.assign(distance=data["distance"] * 1000)
print("broken data:", check(broken, weeks=11))
```

Output:
```text
problems: [] late: 23%
far is late: 0.794
model:       0.825
broken data: ['10 weeks instead of 11', 'distance out of range']
```

The split is by time: weeks 1 to 8 for training, 9 and 10 for the test. The model will be used on the future, so it is tested on the future. The baseline sorts orders by distance only, which is the idea behind today's rule. The model is better by three points. If the gain were 0.002, you would keep the rule and stop here.

The last line shows what happens when the source sends meters instead of kilometers and a week is missing. The pipeline would stop, and the old model stays in use.

### Step 2: a threshold from costs

A probability is not yet a decision. Choose the limit from the costs. Say a missed late order costs 6 and a wrong warning costs 1. Then a warning pays off when `p * 6 > (1 - p) * 1`, so when `p` is above 1/7, about 0.14. This holds if the probabilities are honest, so check that among orders with a predicted 20 percent, about 20 percent are late.

### Step 3: package and register

```python
import hashlib
import json
import tempfile
from pathlib import Path


def register(folder, model_bytes, card):
    versions = sorted(int(p.name) for p in folder.glob("[0-9]*"))
    number = versions[-1] + 1 if versions else 1
    target = folder / str(number)
    target.mkdir()
    (target / "model.bin").write_bytes(model_bytes)
    card["sha256"] = hashlib.sha256(model_bytes).hexdigest()
    (target / "card.json").write_text(json.dumps(card))
    return number


def promote(folder, number):
    def card(n):
        return json.loads((folder / str(n) / "card.json").read_text())

    pointer = folder / "production.json"
    if pointer.exists():
        live = card(json.loads(pointer.read_text())["version"])
        if card(number)["test"] != live["test"]:
            return "refused: other test data"
        if card(number)["auc"] < live["auc"]:
            return "refused: worse than the live model"
    draft = folder / "production.tmp"
    draft.write_text(json.dumps({"version": number}))
    draft.replace(pointer)
    return f"version {number} is live"


with tempfile.TemporaryDirectory() as name:
    folder = Path(name)
    for auc in (0.794, 0.825, 0.810):
        card = {"auc": auc, "test": "weeks 9-10", "commit": "a1f3"}
        print(promote(folder, register(folder, b"model", card)))
    print((folder / "production.json").read_text())
```

Output:
```text
version 1 is live
version 2 is live
refused: worse than the live model
{"version": 2}
```

This registry is a folder. Each version has its own directory that is never changed, and a small file points to the live one. `replace` swaps the pointer in one step, so a reader never sees half a file. The bytes stand for the saved pipeline, which you would write with `joblib` as shown in the lesson on packaging. The hash allows the service to refuse a damaged or exchanged file.

### Put the steps together

As a pipeline: `load(week)` for each new week, `check`, `train`, `evaluate`, `register`, `promote`. Each step reads and writes files under the name of the run. The scheduler starts it on Monday at 5, passes the week as an argument, and reports if no new version was registered by 8.

### Exercise

A colleague wants to add the feature "number of delivery attempts". It raises the AUC to 0.93. Accept?

### Solution

No. The number of attempts is known only after the delivery has started, and the prediction is made right after the order. The feature carries information from the future, so the model would be great in the test and useless live. A jump of this size is a warning sign by itself. What would be allowed is the average number of attempts in this postal area over the last weeks, computed only from orders finished before the moment of the prediction.

### Key points

- Fix the decision, the moment, the label, the present rule and the costs before you train.
- Split by time and compare with the rule that is used today.
- Let the pipeline stop on bad data, and keep the old model.
- Choose the threshold from the costs of both errors.
- A registry can be a folder with unchangeable versions and one pointer.

### Questions

Question: Why does the project split the data by week and not by chance?
Answer: The model will predict future orders, so the test must lie in the future of the training data. A random split mixes both, so the test looks better than reality, above all when things change over time.

Question: How do you choose the threshold for a warning?
Answer: From the costs. If a miss costs six times as much as a false warning, a warning pays off above a probability of one in seven. This needs well calibrated probabilities, and I check the result on the test data in terms of cost.

Question: A new feature raises the AUC from 0.82 to 0.93. What is your first thought?
Answer: Leakage. I ask when the value is known and whether it can depend on the result. If it is written after the prediction would be made, it must go. Only then do I look at other explanations.

## Project: serve, watch and retrain
The model is registered. Now it goes live, and the world changes. You will see in numbers how a model gets worse without any error, how monitoring shows it, and how a gate decides about the successor.

### Step 4: the service

The service from the lesson on FastAPI needs only small changes: it reads `production.json` at the start, checks the hash, loads that version, tests it with the stored examples, and reports ready. Each answer contains the version, and each prediction is written with the order id. If the model fails or is too slow, the old rule decides, and the record says `"source": "rule"`.

### Step 5: weeks go by

From week 13 on, a new rule at the warehouse sends heavy parcels by a slow route. Nothing in the inputs changes. There are as many heavy parcels as before. But now they arrive late. This is concept drift.

```python
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import roc_auc_score

FEATURES = ["distance", "weight", "express"]


def orders(week, rows=1500):
    rng = np.random.default_rng(week)
    data = pd.DataFrame({
        "week": week, "distance": rng.gamma(2, 250, rows),
        "weight": rng.gamma(2, 2, rows), "express": rng.integers(0, 2, rows)})
    slow_route = 2.5 * (data["weight"] > 5) * (week >= 13)
    z = data["distance"] / 250 - 1.2 * data["express"] - 3 + slow_route
    data["late"] = (rng.random(rows) < 1 / (1 + np.exp(-z))).astype(int)
    return data


def train(weeks):
    data = pd.concat([orders(w) for w in weeks])
    model = HistGradientBoostingClassifier(
        max_depth=3, max_iter=60, random_state=0)
    return model.fit(data[FEATURES], data["late"])


def score(model, week):
    data = orders(week)
    p = model.predict_proba(data[FEATURES])[:, 1]
    return p, data, roc_auc_score(data["late"], p)


live = train(range(1, 9))
print("week  weight  warned  late   AUC (known a week later)")
for week in range(11, 17):
    p, data, auc = score(live, week)
    print(f"{week:4}  {data['weight'].mean():6.2f}  {(p > 0.14).mean():6.0%}"
          f"  {data['late'].mean():4.0%}  {auc:.3f}")

candidates = {"last 4 weeks": range(12, 16), "all weeks": range(1, 16)}
print("test on week 16, live:", round(score(live, 16)[2], 3))
for name, weeks in candidates.items():
    print(f"  trained on {name}:", round(score(train(weeks), 16)[2], 3))
```

Output:
```text
week  weight  warned  late   AUC (known a week later)
  11    4.04     47%   26%  0.843
  12    4.01     46%   22%  0.834
  13    4.09     45%   36%  0.763
  14    4.07     45%   36%  0.749
  15    4.11     46%   36%  0.754
  16    3.93     43%   34%  0.752
test on week 16, live: 0.752
  trained on last 4 weeks: 0.844
  trained on all weeks: 0.802
```

Read the table like an operator:

- The mean weight and the share of warnings hardly move. All alarms on inputs and predictions stay silent, and rightly so, because the inputs did not change.
- The share of late orders and the AUC show the change from week 13 on, but only after the labels have arrived, one week later.
- So the alarm in this project must watch the **quality**, and there should be a quicker substitute, for example the number of orders that are already one day behind after two days.

### Step 6: find the cause before you retrain

The alarm fires. Split the errors by feature: distance, weight, express. For heavy parcels, far more orders are late than predicted. A question to the warehouse brings the reason: the new route. This took ten minutes, and it matters. If the route is a mistake that is corrected tomorrow, a new model would be wrong again.

### Step 7: which weeks for the new model?

The output compares two candidates on week 16. Both beat the live model. The one trained on recent weeks has seen mostly the new behavior, although one of its four weeks lies before the change. The one trained on all weeks has more rows, but most show the old behavior. With slow change, more data often wins. After a sudden break, recent data often wins. Do not decide by belief. Let the gate decide, on the newest week that neither candidate has seen.

### Step 8: release

The winner is registered, gets a canary of 10 percent for some days, and then all traffic. Version 2 stays ready. In the records you can later compare both versions on the same weeks. Write a short note into the model card: "Retrained in week 17, because heavy parcels take a slower route since week 13."

### What to improve next

- A feature "route" from the warehouse system would show the change at once, instead of leaving it to be learned.
- A test of direction: more distance must not lower the risk.
- A random one percent of the customers gets no message, so that you can measure whether the warnings really reduce calls.
- Weekly numbers for the shop team: warnings, hits, misses, cost saved.

### Exercise

In week 20 the slow route is closed again. What will the monitoring show, and what will the live model, trained on weeks 12 to 15, do wrong?

### Solution

Inputs and share of warnings stay the same. The model still expects that heavy parcels are late, so it warns too often: precision falls, and the share of late orders drops while warnings do not. The quality alarm comes a week later. The quick repair is the archived version 2 from before the change, which is right again. The better one is the feature "route", because then the model reacts by itself.

### Key points

- Concept drift can happen while all inputs look the same, so watch the quality with labels.
- Find the cause before you retrain.
- After a sudden change, a short recent window is often better than all history. Test both on the newest data.
- Keep older versions, because the world sometimes changes back.

### Questions

Question: In the project all input checks are green, but the model gets worse. How can that be?
Answer: The relation between inputs and result changed: heavy parcels now take a slow route. The parcels themselves look the same, so no input alarm fires. Only the labels show it, so quality must be measured, with a quicker substitute until labels arrive.

Question: Would you train the new model on all data or only on recent weeks?
Answer: I test both on the newest week that neither has seen. After a sudden break, recent data usually wins, because old rows teach the old behavior. With slow or no change, more data is usually better. Weights by age are a middle way.

Question: Why find the cause of a quality loss before retraining?
Answer: The cause may be broken data or a temporary error, and a new model would learn it. The cause may also suggest a better feature. And if the change is undone soon, returning to the old version is quicker and safer.
