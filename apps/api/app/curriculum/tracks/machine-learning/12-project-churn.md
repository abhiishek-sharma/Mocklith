---
title: Project: predict which customers leave
level: advanced
---

## Project: frame the problem and build the table
In this chapter you build a complete solution. A provider of a paid app loses customers and wants to call those who are about to leave. You go from the question to a tested package. All data is made by a small program, so you can run every step yourself.

### From wish to task

The manager says: "Tell us who will leave." You ask questions and write down the answers.

- **Who acts?** A team of callers. They can make 150 calls a month.
- **When?** The list is needed on the first day of each month.
- **What is leaving?** The subscription ends within the next 30 days.
- **What does it cost?** A call costs 5. A customer who stays because of a call is worth 60. About one in three customers who wanted to leave stays after a call.
- **What exists today?** The team calls customers who opened a support ticket.

From this follows one sentence: "On the first of each month, for each active customer, estimate the probability that the subscription ends within 30 days, using only data from before that day." It is a binary classification, and the measure should fit 150 calls: the number of real leavers among the 150 highest scores.

### Making the data

A good habit: put the creation or loading of data into one function, so that every step starts from the same table.

```python
import numpy as np
import pandas as pd


def load_customers(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    data = pd.DataFrame({
        "month": rng.integers(1, 7, n),
        "plan": rng.choice(["basic", "plus"], n),
        "age_days": rng.integers(30, 1500, n).astype(float),
        "logins_30": rng.poisson(12, n),
        "tickets_30": rng.poisson(0.4, n),
    })
    data["logins_90"] = data["logins_30"] + rng.poisson(24, n)
    data["trend"] = 3 * data["logins_30"] / (data["logins_90"] + 1)
    z = 0.7 - 3.2 * data["trend"] + 1.2 * data["tickets_30"]
    z -= data["age_days"] / 2000
    data["left"] = (rng.uniform(size=n) < 1 / (1 + np.exp(-z))).astype(int)
    data.loc[rng.uniform(size=n) < 0.05, "age_days"] = np.nan
    return data


data = load_customers()
print(data.head(3).round(2).to_string())
print("rows", len(data), "share of leavers", round(data["left"].mean(), 3))
print("missing", data.isna().sum().loc[lambda s: s > 0].to_dict())
```

Output:
```text
   month  plan  age_days  logins_30  tickets_30  logins_90  trend  left
0      1  plus     776.0         17           0         41   1.21     0
1      5  plus     699.0         12           0         38   0.92     0
2      4  plus     136.0          7           1         36   0.57     0
rows 6000 share of leavers 0.127
missing {'age_days': 317}
```

`rng.poisson(12, n)` draws counts around 12. The column `trend` compares the logins of the last 30 days with a usual month: 1 means as often as always, and 0.5 means half as often. The line with `z` is the hidden truth that the model has to find. In real life you never see it. About one in twenty values of `age_days` is missing, as in real tables.

### First look

Before any model, check whether the columns relate to the label in a sensible way.

```python
import pandas as pd

rows = pd.DataFrame({
    "tickets": [0, 0, 0, 0, 1, 1, 1, 2, 2, 2],
    "left": [0, 0, 0, 0, 0, 1, 0, 1, 0, 1],
})
print(rows.groupby("tickets")["left"].agg(["size", "mean"]).round(2))
```

Output:
```text
         size  mean
tickets
0           4  0.00
1           3  0.33
2           3  0.67
```

This is the pattern on ten rows: group by a feature, and compare the share of leavers. Do it for each column of the full table, with number columns cut into ranges by `pd.qcut`. A column with a perfect relation is suspicious. Ask when its value is written.

### What must not get in

The real database would have a column `cancel_reason`. It is filled when a customer leaves, so it is a copy of the label. The column `month` is needed for the split and must not be a feature: the model would learn "June", and there is no June in the next month's list.

### Exercise

The team wants to add the column "number of calls by our team in the last 30 days". What could go wrong? Suggest a rule.

### Solution

The team calls customers who seem to leave, and a call changes the result. So the column mixes the old selection with the effect of the call. A model might learn that called customers stay and give them a low score, so they are not called next time. I would leave the column out of the features. I would keep it in the data, because it is needed to judge the effect, and I would hold back a small random group that is never called. Only the comparison with that group shows what the calls achieve.

### Key points

- Ask who acts, when, how often and what each mistake costs, before you touch the data.
- Write the task as one sentence with the moment of prediction in it.
- Choose a measure that fits the capacity, such as hits among the top 150.
- Leave out columns that are written after the event, and columns that will not exist later.

### Questions

Question: A manager asks for a churn model. What do you clarify first?
Answer: What exactly counts as leaving, at which moment we predict, how long before the event the warning is useful, and what the team will do with the list and how many customers it can contact. I also ask how it is done today, because that is the baseline.

Question: Why is accuracy the wrong measure for this project?
Answer: Few customers leave, so always saying "stays" would be very accurate. The team can call 150 customers, so what counts is how many real leavers are among the 150 highest scores, or the expected gain from these calls.

Question: Why keep a random group of customers without calls?
Answer: Without it we cannot tell whether called customers stay because of the call or would have stayed anyway. The group also gives labels that are not changed by our own action, which keeps later training data honest.

## Project: compare models with an honest split
Now you train. The plan: hold back the last months for testing, set two baselines, compare three models in a pipeline by cross-validation, and test the winner once.

### The split

The model will be used on future months, so the test part is the latest one. Months 1 to 4 are for training, month 5 is for choosing the number of calls, and month 6 is for the final test.

The program repeats the loading function from the last lesson, because every example here runs on its own. In your project you would import it.

```python
import numpy as np
import pandas as pd
from sklearn.compose import make_column_transformer
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler


def load_customers(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    data = pd.DataFrame({
        "month": rng.integers(1, 7, n),
        "plan": rng.choice(["basic", "plus"], n),
        "age_days": rng.integers(30, 1500, n).astype(float),
        "logins_30": rng.poisson(12, n),
        "tickets_30": rng.poisson(0.4, n),
    })
    data["logins_90"] = data["logins_30"] + rng.poisson(24, n)
    data["trend"] = 3 * data["logins_30"] / (data["logins_90"] + 1)
    z = 0.7 - 3.2 * data["trend"] + 1.2 * data["tickets_30"]
    z -= data["age_days"] / 2000
    data["left"] = (rng.uniform(size=n) < 1 / (1 + np.exp(-z))).astype(int)
    data.loc[rng.uniform(size=n) < 0.05, "age_days"] = np.nan
    return data


data = load_customers()
train = data[data["month"] <= 4]
numbers = ["age_days", "logins_30", "logins_90", "tickets_30", "trend"]
prepare = make_column_transformer(
    (make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numbers),
    (OneHotEncoder(handle_unknown="ignore"), ["plan"]),
)
print("share of leavers", round(train["left"].mean(), 3))
for model in (LogisticRegression(),
              RandomForestClassifier(200, min_samples_leaf=20, random_state=0),
              HistGradientBoostingClassifier(learning_rate=0.03, random_state=0)):
    pipe = make_pipeline(prepare, model)
    scores = cross_val_score(
        pipe, train, train["left"], cv=5, scoring="average_precision"
    )
    print(f"{type(model).__name__:31} {scores.mean():.2f} +- {scores.std():.2f}")
```

Output:
```text
share of leavers 0.128
LogisticRegression              0.40 +- 0.05
RandomForestClassifier          0.37 +- 0.04
HistGradientBoostingClassifier  0.35 +- 0.03
```

`make_column_transformer` drops every column that you do not name. So `month` and `left` never reach the model, although the whole table goes in. Still, look twice at this list, because it is the place where a leak would enter.

### Reading the result

The measure is average precision, whose baseline is the share of leavers. All three models are far above it. The difference between them is small compared with the spread of the folds. The hidden rule is a weighted sum passed through a sigmoid, so the simple model has everything it needs, thanks to the feature `trend`.

Which one do we take? Logistic regression. It is not worse, it can be explained to the calling team, it is fast, and its output is usually close to a real probability, which we need for the cost calculation.

This is a normal ending. A strong feature often makes the complex model unnecessary. If boosting had won clearly in every fold, the answer would be different.

### What to do when a model disappoints

- Print the 20 worst errors: leavers with the lowest scores and stayers with the highest.
- Check the learning curve: is there a gap that more data would close?
- Try the features without `trend` to see how much each idea contributes. Removing one part at a time and measuring the loss is called an **ablation**.

### The test

Train on months 1 to 4, look at month 6 once, and compare with the rule that is used today, "call customers with a ticket".

```python
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler


def load_customers(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    data = pd.DataFrame({
        "month": rng.integers(1, 7, n),
        "plan": rng.choice(["basic", "plus"], n),
        "age_days": rng.integers(30, 1500, n).astype(float),
        "logins_30": rng.poisson(12, n),
        "tickets_30": rng.poisson(0.4, n),
    })
    data["logins_90"] = data["logins_30"] + rng.poisson(24, n)
    data["trend"] = 3 * data["logins_30"] / (data["logins_90"] + 1)
    z = 0.7 - 3.2 * data["trend"] + 1.2 * data["tickets_30"]
    z -= data["age_days"] / 2000
    data["left"] = (rng.uniform(size=n) < 1 / (1 + np.exp(-z))).astype(int)
    data.loc[rng.uniform(size=n) < 0.05, "age_days"] = np.nan
    return data


data = load_customers()
train, test = data[data["month"] <= 4], data[data["month"] == 6]
features = ["age_days", "logins_30", "logins_90", "tickets_30", "trend"]
model = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                      LogisticRegression()).fit(train[features], train["left"])
left = test["left"].to_numpy()
score = model.predict_proba(test[features])[:, 1]
top = np.argsort(-score)[:150]
rng = np.random.default_rng(0)
rule = rng.choice(np.flatnonzero(test["tickets_30"] > 0), 150, replace=False)
chance = rng.choice(len(test), 150, replace=False)
print("customers", len(test), "leavers", left.sum())
for name, called in (("model", top), ("rule", rule), ("random", chance)):
    print(f"{name:7} leavers among 150 calls: {left[called].sum()}")
```

Output:
```text
customers 1003 leavers 130
model   leavers among 150 calls: 67
rule    leavers among 150 calls: 38
random  leavers among 150 calls: 16
```

This table is what you present to the team. Nobody outside of your group knows what an average precision means, but everybody understands how many of the 150 calls reach somebody who is about to leave. The rule of today is better than chance, and the model is clearly better than the rule.

### Exercise

A colleague suggests using all six months with shuffled folds, because "more data is better". When is that acceptable, and what do you answer here?

### Solution

It is acceptable when rows are independent and the world does not change, so that a random row looks like a future row. Here the model is used on the next month. Prices, campaigns and seasons change, and one customer can appear in several months. Shuffled folds would hide both effects. I use later months for testing and, inside the training months, I group by customer if customers repeat. After the test is done, the final model may be trained on all six months.

### Key points

- Split by time when the model will be used on later data.
- Compare models in the same pipeline on the same folds, and look at the spread.
- Prefer the simpler model when the difference is within the noise.
- Present the result in units that people know, such as hits among 150 calls.

### Questions

Question: Three models are within the noise of each other. Which one do you choose?
Answer: The one that is simplest to run and explain, here logistic regression. It gives readable weights and usable probabilities, trains fast and is easy to monitor. I keep the others in mind if new data opens a clear gap.

Question: What is an ablation study?
Answer: You remove one part of the solution at a time, such as a feature group, and measure how much the score falls. It shows what really contributes and which parts only add cost.

Question: Why compare with the current rule of the team and not only with a random choice?
Answer: The decision is whether to replace what is used today. A model that beats chance but not the existing rule brings no gain and new costs. The current process is the baseline that matters.

## Project: decide, explain and deliver
You have a model with probabilities. Now it has to become a list of customers, an explanation for the callers and a package that runs next month without you.

### From probability to decision

A call costs 5. If the customer would have left, the call saves about one in three, and each saved customer is worth 60. So the expected gain of calling somebody with probability `p` is:

```text
gain = p * 1/3 * 60 - 5 = 20 * p - 5
```

It is positive when `p` is above 0.25. So you call customers above 0.25, in order of `p`, up to 150 of them.

```python
import numpy as np


def plan_calls(p, cost=5, saved=1 / 3, value=60, capacity=150):
    gain = p * saved * value - cost
    order = np.argsort(-gain)
    chosen = [int(i) for i in order[:capacity] if gain[i] > 0]
    return chosen, round(float(gain[chosen].sum()), 1)


p = np.array([0.80, 0.10, 0.30, 0.26, 0.05, 0.55])
print(plan_calls(p))
print(plan_calls(p, capacity=2))
print(plan_calls(p, saved=0.1))
```

Output:
```text
([0, 5, 2, 3], 18.2)
([0, 5], 17.0)
([], 0.0)
```

The last line asks: what if a call saves only one in ten? Then no call is worth its cost. So the decision depends as much on this guess as on the model. Say this openly, and use the group without calls to measure the real number.

This step needs true probabilities. Check the calibration on month 5: among the customers with a score of about 0.3, did about 30 percent leave?

A deeper thought: the best person to call is not the one who is most likely to leave, but the one whose mind the call can change. Models for this difference are called **uplift models**. They need data from an experiment in which calls were made at random.

### Reasons for the callers

A caller wants to know why a customer is on the list. For logistic regression, the contribution of a feature is its weight times its scaled value.

```python
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

rng = np.random.default_rng(0)
X = pd.DataFrame({
    "login trend": rng.normal(1, 0.3, 3000),
    "tickets": rng.poisson(0.4, 3000),
    "account age": rng.uniform(1, 48, 3000),
})
z = 0.5 - 2.5 * X["login trend"] + 0.9 * X["tickets"] - 0.02 * X["account age"]
left = (rng.uniform(size=3000) < 1 / (1 + np.exp(-z))).astype(int)

scaler = StandardScaler().fit(X)
model = LogisticRegression().fit(scaler.transform(X), left)
customer = pd.DataFrame({"login trend": [0.4], "tickets": [2], "account age": [30]})
scaled = scaler.transform(customer)
parts = pd.Series(model.coef_[0] * scaled[0], index=X.columns)
print("probability", round(float(model.predict_proba(scaled)[0, 1]), 2))
print(parts.sort_values(ascending=False).round(1).to_string())
```

Output:
```text
probability 0.65
tickets        1.5
login trend    1.4
account age   -0.1
```

The two largest positive parts become a sentence: "Two tickets this month, and logs in much less than usual." Turn codes into words that a caller can use, and never show the number of the weight.

### The package

What the next person needs:

```text
churn/
  features.py      builds the table for a given day, used for training and scoring
  train.py         trains, tests against the live model, writes the package
  score.py         runs on the first of the month, writes the list
  tests/           small tables with known results
  model_card.md    purpose, data, results, limits, owner
```

Tests for a model project check the parts that break silently:

- `features.py` gives the same row for the same customer and day, also when later data is added to the source. This is the test against leakage.
- The pipeline accepts missing values and an unknown plan.
- More tickets with everything else equal do not lower the score.
- A fixed set of 20 customers gets the same scores as before, within a small tolerance.

### After the release

In the first month, run in shadow: write the list, but let the team work as before, and compare. Then start with half of the calls. Each month look at the share of leavers in the list, in the rest and in the group without calls. Retrain every quarter, with a gate: the new model must beat the live one on the last month.

### Exercise

Write a test function `check_direction(predict)` that raises an error if one more ticket lowers the score. Use it with a correct and a wrong toy model.

### Solution

```python
def check_direction(predict):
    base = {"tickets": 0, "trend": 1.0}
    last = predict(base)
    for tickets in range(1, 5):
        score = predict({**base, "tickets": tickets})
        if score < last:
            raise AssertionError(f"score falls at {tickets} tickets")
        last = score
    return "ok"


print(check_direction(lambda row: 0.1 + 0.1 * row["tickets"]))
try:
    check_direction(lambda row: 0.5 - 0.1 * row["tickets"])
except AssertionError as error:
    print(error)
```

Output:
```text
ok
score falls at 1 tickets
```

Such a check needs no labels, so it can run on every new version before the release. It catches swapped columns and broken encodings.

### Key points

- Turn probabilities into decisions with costs, values and the capacity of the team.
- Say which assumptions the decision rests on, and plan an experiment to measure them.
- Give reasons in words that the user of the list understands.
- Test features, edge cases and directions, not only the score of the model.
- Release in steps and compare with a group that is left alone.

### Questions

Question: How do you turn churn probabilities into a list of customers to call?
Answer: I compute the expected gain for each customer: probability times the chance that a call works times the value of the customer, minus the cost of the call. I sort by it and take the positive ones up to the capacity of the team. This needs calibrated probabilities.

Question: What is an uplift model, and when is it better than a churn model?
Answer: It predicts how much the action changes the outcome for a person, not how likely the outcome is. Some people leave whatever we do, and others would stay without a call. An uplift model targets those who can be persuaded, but it needs data from a randomized experiment.

Question: Which tests do you write for a machine learning project?
Answer: Unit tests for the feature code, including a check that later data does not change old features. Tests with missing values and unknown categories. Direction tests, such as more complaints never lowering the risk. And a comparison of a fixed set of rows between the old and the new version.

Question: Three months after the release, fewer people from the list leave. Does this prove that the project works?
Answer: No, the season or a price change could be the reason. I compare with the random group that was not called in the same months. Only the difference between the two shows the effect of the calls.
