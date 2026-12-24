---
title: Project, warn about late orders
level: advanced
---

## Project: from a question to a compared model
A shop sends orders with three carriers. About a quarter arrive late, and annoyed customers call. If the shop could warn a customer in advance, most would not mind. You will build the model for that: the question, the table, a baseline, and an honest comparison. The next lesson turns it into a decision and a tested file.

### Say it in one sentence

"When an order is placed, predict the chance that it arrives late, so that we can send a warning." This sentence settles a lot. The row is one order. The moment is when the order is placed, so only facts that are known then may be used. The answer is a probability. A warning costs something too, because it makes customers nervous.

### The table

Save this as `orders.py`, without the lines after the function that only show the result. It creates data that behaves like a real export, with gaps and some hidden rules.

```python
import numpy as np
import pandas as pd

CITIES = ["Pune", "Delhi", "Kochi", "Jaipur", "Agra", "Surat"]
CARRIERS = ["swift", "metro", "local"]


def make_orders(n=12000, seed=0):
    rng = np.random.default_rng(seed)
    day = np.sort(rng.uniform(0, 180, n))
    ordered = pd.Timestamp("2026-01-01") + pd.to_timedelta(day, unit="D")
    table = pd.DataFrame(
        {
            "ordered": ordered.floor("min"),
            "city": rng.choice(CITIES, n, p=[0.3, 0.3, 0.2, 0.1, 0.06, 0.04]),
            "carrier": rng.choice(CARRIERS, n, p=[0.5, 0.3, 0.2]),
            "distance_km": rng.lognormal(5, 0.8, n).round(1),
            "items": rng.integers(1, 9, n),
        }
    )
    weekend = table["ordered"].dt.day_of_week >= 5
    score = 0.6 * np.log(table["distance_km"]) + 0.1 * table["items"] - 5.2
    score += 1.2 * (table["city"] == "Kochi")
    score += 2.2 * ((table["carrier"] == "metro") & weekend)
    late = rng.random(n) < 1 / (1 + np.exp(-score))
    table.loc[rng.random(n) < 0.08, "distance_km"] = np.nan
    table["driver_calls"] = rng.poisson(0.3 + 1.5 * late)
    table["late"] = late.astype(int)
    return table


orders = make_orders()
print(orders.iloc[:3, 1:].to_string())
print("late:", round(orders["late"].mean(), 3))
for column in ("carrier", "city"):
    print(orders.groupby(column)["late"].mean().round(2).to_dict())
```

Output:
```text
    city carrier  distance_km  items  driver_calls  late
0  Delhi   swift        628.8      8             2     1
1  Delhi   swift        116.0      3             0     0
2  Delhi   swift        169.7      6             1     0
late: 0.244
{'local': 0.19, 'metro': 0.33, 'swift': 0.21}
{'Agra': 0.17, 'Delhi': 0.19, 'Jaipur': 0.21, 'Kochi': 0.43, 'Pune': 0.2, 'Surat': 0.19}
```

Read this with the question in mind. Kochi is late twice as often, and one carrier is worse. And one column is dangerous: `driver_calls` counts how often the driver phoned the customer. That happens **after** the order is placed, and more often when it is late.

### Split by time

The rows are sorted by date. The model will predict orders of next month, so the test part is the latest fifth, from the end of May on. For comparing models, `TimeSeriesSplit` makes five cuts inside the first 80 percent.

### The pipelines

Save this as `model.py`.

```python
import numpy as np
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder
from sklearn.preprocessing import StandardScaler

NUMBERS = ["distance_km", "items"]
GROUPS = ["city", "carrier", "weekday"]


def add_columns(table):
    table = table.copy()
    table["weekday"] = table["ordered"].dt.day_name()
    weekend = table["ordered"].dt.day_of_week >= 5
    ending = weekend.map({True: " weekend", False: ""})
    table["carrier_weekend"] = table["carrier"] + ending
    return table


def linear(groups=GROUPS):
    numbers = make_pipeline(
        SimpleImputer(strategy="median", add_indicator=True),
        FunctionTransformer(np.log1p, feature_names_out="one-to-one"),
        StandardScaler(),
    )
    prepare = ColumnTransformer(
        [
            ("num", numbers, NUMBERS),
            ("cat", OneHotEncoder(handle_unknown="ignore"), groups),
        ]
    )
    return make_pipeline(
        FunctionTransformer(add_columns), prepare, LogisticRegression()
    )


def boosted(groups=GROUPS):
    encode = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
    prepare = ColumnTransformer(
        [("num", "passthrough", NUMBERS), ("cat", encode, groups)]
    )
    return make_pipeline(
        FunctionTransformer(add_columns),
        prepare,
        HistGradientBoostingClassifier(learning_rate=0.05, random_state=0),
    )
```

The column `carrier_weekend` is prepared here but not used yet. `add_columns` works on a copy, so the caller's table stays as it is.

### Compare

```python
from sklearn.dummy import DummyClassifier
from sklearn.model_selection import TimeSeriesSplit, cross_val_score

from model import boosted, linear
from orders import make_orders

orders = make_orders()
cut = int(len(orders) * 0.8)
X, y = orders[:cut].drop(columns="late"), orders["late"][:cut]
folds = TimeSeriesSplit(5)
models = {"dummy": DummyClassifier(), "linear": linear(), "boosted": boosted()}
for name, model in models.items():
    ap = cross_val_score(model, X, y, cv=folds, scoring="average_precision")
    print(name, ap.mean().round(3))
```

The mean average precision over the five cuts, including the steps that follow, is:

| Model | Average precision |
|---|---|
| dummy | 0.248 |
| linear | 0.489 |
| boosted | 0.499 |
| linear with `driver_calls` | 0.801 |
| linear with `carrier_weekend` | 0.536 |
| boosted with `carrier_weekend` | 0.505 |

The first three lines show that there is something to learn, and that both models are about equal.

### A result that is too good

Adding `driver_calls` lifts the score to 0.80. A beginner celebrates. You ask: would I have this value when the order is placed? No, so the number is worthless, and the column must go. A sudden large jump is a reason for suspicion, and the first suspect is always a column from the future.

### Learn from the errors

Take the predictions of the linear model on the last cut and group them:

| Carrier | Weekend | Predicted | Really late |
|---|---|---|---|
| metro | no | 0.27 | 0.19 |
| metro | yes | 0.44 | 0.61 |
| swift | no | 0.17 | 0.22 |
| swift | yes | 0.31 | 0.23 |

The carrier "metro" is bad only at weekends. A linear model has one weight for the carrier and one for the day, so it spreads the effect over the wrong rows. Trees find such a combination by themselves, but they pay for it with more noise elsewhere. Give the linear model a column for the pair of carrier and weekend, `linear(["city", "carrier_weekend", "weekday"])`, and it becomes the best of all, with 0.536. This is typical: one feature that comes from looking at errors brought more than a stronger algorithm.

### Exercise

The team asks to add the column `customer_late_share`, the share of late orders of each customer. How do you compute it without looking into the future?

### Solution

For each order, use only orders of the same customer that were **delivered before** this one was placed. Sort by time, and count with a shifted running sum, so the current row is excluded. For a customer without a past, leave the value empty and let the imputer with its indicator handle it. If you take the share over the whole table, the row's own answer is part of its feature, and the score will be too high.

### Key points

- Write the question so that the row, the moment and the use are clear.
- A column that is known only later is a leak, whatever it does for the score.
- Compare on splits that copy the use, here by time.
- Reading errors by group leads to features that help more than a new algorithm.

### Questions

Question: Your model improves from 0.49 to 0.80 after adding one column. What do you do?
Answer: I am suspicious and ask when this value becomes known. If it is created after the moment of prediction, it is a leak and I remove it. If it is known in time, I check that its history was stored correctly and not overwritten later.

Question: Why is a time-based split right for the order data?
Answer: The model will predict future orders from past ones. Carriers, seasons and customers change, so later rows are the fair test. A random split would let the model learn from orders after the ones it predicts.

Question: When can a linear model beat gradient boosting?
Answer: When the true relation is close to additive, data is limited or noisy, and important combinations are given as columns. Then boosting spends its freedom on noise. It is worth comparing both on every project.

## Project: decide, test and deliver the model
You have a pipeline with an average precision of 0.536. A number like this helps nobody yet. Now you tune it, turn the probability into a decision, measure once on the untouched rows, and pack it with tests.

### Tune, briefly

A search over the penalty with `alpha` from 0.01 to 100 gave 0.536, 0.536, 0.536, 0.537 and 0.529. The curve is flat, so you keep the default of 1. This is a result too: more tuning is not worth the time. If your version of scikit-learn is older than 1.10, the setting is called `C`, with `C = 1 / alpha`.

### From probability to decision

The shop gives two numbers. A warning costs 3, whether the order is late or not. A late order without a warning costs 20 in calls and vouchers. So a warning pays if `p * 20 > 3`, which means `p > 0.15`. Check this on the last cut of the training data:

| Warn above | Total cost |
|---|---|
| 0 (warn all) | 4,800 |
| 0.05 | 4,763 |
| 0.10 | 4,415 |
| 0.15 | 4,202 |
| 0.20 | 4,552 |
| 0.30 | 5,159 |
| 0.50 | 6,067 |
| never | 7,640 |

The measured best value agrees with the calculation, which also tells you that the probabilities are reliable. The default of 0.5 would be worse than warning everyone.

### Measure once

```python
from sklearn.metrics import average_precision_score, precision_score
from sklearn.metrics import recall_score

from model import linear
from orders import make_orders

orders = make_orders()
cut = int(len(orders) * 0.8)
train, test = orders[:cut], orders[cut:]
model = linear(["city", "carrier_weekend", "weekday"])
model.fit(train.drop(columns="late"), train["late"])

p = model.predict_proba(test.drop(columns="late"))[:, 1]
warn, late = p >= 0.15, test["late"] == 1
print("average precision", round(average_precision_score(late, p), 3))
print("precision", round(precision_score(late, warn), 2))
print("recall", round(recall_score(late, warn), 2))
print("cost", 3 * warn.sum() + 20 * (~warn & late).sum())
```

On the 2,400 latest orders the average precision is 0.558. With the cut at 0.15 the precision is 0.33, the recall 0.84 and the cost 6,267. Without any warnings it would be 11,680, and warning everyone costs 7,200. So the model saves about 930 compared with the simplest good rule. Always compare with that rule and not only with doing nothing.

Check groups as well. In each city, compare the mean prediction with the real share: for Kochi 0.44 against 0.45, for Pune 0.20 against 0.19. Small cities differ more, for example Surat with 0.21 against 0.16 on only 80 orders, which may be chance.

### Tests

```python
import joblib
import numpy as np
import pandas as pd
import pytest

from model import linear
from orders import make_orders

GROUPS = ["city", "carrier_weekend", "weekday"]


@pytest.fixture(scope="module")
def fitted():
    data = make_orders(n=3000)
    return linear(GROUPS).fit(data.drop(columns="late"), data["late"])


def order(**changes):
    row = {"ordered": pd.Timestamp("2026-07-04 12:00"), "city": "Pune",
           "carrier": "metro", "distance_km": 120.0, "items": 2}
    return pd.DataFrame([row | changes])


def test_unknown_city_and_missing_distance_get_an_answer(fitted):
    p = fitted.predict_proba(order(city="Goa", distance_km=np.nan))[0, 1]
    assert 0 < p < 1


def test_weekend_with_metro_is_riskier(fitted):
    saturday = fitted.predict_proba(order())[0, 1]
    monday = fitted.predict_proba(
        order(ordered=pd.Timestamp("2026-07-06 12:00"))
    )[0, 1]
    assert saturday > monday


def test_saved_model_gives_the_same_answers(fitted, tmp_path):
    joblib.dump(fitted, tmp_path / "m.joblib")
    loaded = joblib.load(tmp_path / "m.joblib")
    row = order()
    assert np.allclose(loaded.predict_proba(row), fitted.predict_proba(row))
```

The first test covers the two things that will certainly happen in use. The second fixes a fact that everyone in the company knows, so a mix-up of columns would be found. Note that the rows have no `driver_calls`: the pipeline must not need it.

### Deliver

Fit the pipeline on all rows, the test part included, save it with the versions, the cut of 0.15 and some check rows, and write one page:

- **What it does**: chance of a late order at the moment of ordering.
- **Data**: orders from January to June 2026, 24 percent late.
- **Quality**: average precision 0.558 on the last five weeks, cost 13 percent below warning everyone.
- **Limits**: only known cities and carriers are tested; small cities are uncertain.
- **Watch**: weekly share of warnings, share of late orders among them, gaps in the distance.
- **Train again**: monthly, or when a new carrier starts.

There is one more trap. Once warnings are sent, the shop may treat these orders differently, for example send them first. Then late orders become rarer because of the model, and new data no longer shows what would have happened without it. Keep a small random share of orders without this special treatment, so you can still measure.

### Exercise

The price of a warning falls from 3 to 1. Which cut do you use now, and must the model be trained again?

### Solution

The new cut is `1 / 20 = 0.05`. The model stays the same, because it predicts a probability that does not depend on costs. That is the benefit of keeping the prediction and the decision apart: a change in the business changes one number and not the model. At 0.05 nearly all orders get a warning, so ask whether the model is then still worth its upkeep.

### Key points

- A flat tuning curve tells you to stop tuning.
- Derive the cut from costs and confirm it on validation rows.
- Compare the final result with the simplest rule, such as warning everyone.
- Tests cover unknown values, missing values, known facts and saving.
- Decisions based on the model change future data, so keep an untouched sample.

### Questions

Question: Why keep probability and decision separate?
Answer: The probability describes the order, while the decision depends on costs, which change. With both apart, a new price only moves the cut. It also lets different teams use the same prediction with their own rules.

Question: What is a sensible baseline for a warning system?
Answer: Not only "no warnings" but the best simple rule, such as warning everyone or everyone in one city. The model must beat this rule by enough to pay for its upkeep. Here warning everyone was already much better than doing nothing.

Question: How can using a model spoil its future training data?
Answer: Actions based on the prediction change the result. If risky orders are sent first, they arrive in time and look harmless in the new data. A small random group without special treatment keeps the true relation visible.

Question: Which tests do you write for a prediction pipeline?
Answer: Unknown categories, missing values and a single row must give an answer. Known relations must have the right direction. Saving and loading must not change results. I also test that columns from the future are not required.
