---
title: In depth
level: advanced
---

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

### Key points

- The current balance was not known when the loan was given, and it may even be a result of missed payments.

### Questions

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

### Key points

- The cause may be a broken data feed, and training on bad data would make things worse.

### Questions

Question: An alert says that one input has drifted. Why should you not retrain at once?
Answer: The cause may be a broken data feed, and training on bad data would make things worse. The shift may also have no effect on quality. Find the cause and check the real score first, then decide.
