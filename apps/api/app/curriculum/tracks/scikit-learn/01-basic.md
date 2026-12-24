---
title: The basics
level: basic
---

## Fit, predict and transform
scikit-learn gives every algorithm the same small interface. You create an estimator with its settings, call `fit` to learn from data, and call `predict` for new rows. Steps that prepare data, such as scaling, have `transform` in place of `predict`. Input `X` is a table with one row per example, and `y` holds the answers. Whatever is learned gets a name that ends in an underscore, such as `coef_`. The shared interface lets you swap one model for another by changing a line. The trap is calling `fit` on test data: a scaler must learn from the training rows only and then be applied to the test rows.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

X_train = [[20, 1], [35, 3], [50, 8], [65, 9]]
y_train = [0, 0, 1, 1]
X_test = [[60, 7]]

scaler = StandardScaler().fit(X_train)
model = LogisticRegression().fit(scaler.transform(X_train), y_train)
model.predict(scaler.transform(X_test))
model.predict_proba(scaler.transform(X_test))
```

### Key points

- The scaler should use the mean and spread learned from the training data.

### Questions

Question: Why do you call only transform, and not fit, on the test data?
Answer: The scaler should use the mean and spread learned from the training data. Fitting on test data would leak information about it and would also scale the two sets in different ways.

## Splitting data the right way
`train_test_split` keeps some rows aside so you can test on data the model has not seen. Rows are shuffled first, so set `random_state` if you want the same split each time. For classification, pass `stratify=y`, which keeps the share of each class the same in both parts. Without it, a rare class may be almost missing from the test set. A random split is wrong when rows depend on each other. If one patient has ten rows, some will land on each side and the score will look too good. Use a group splitter for that, and `TimeSeriesSplit` when you predict the future.

```python
from sklearn.model_selection import GroupShuffleSplit, train_test_split

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=7)

splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=7)
train_rows, test_rows = next(splitter.split(X, y, groups=patient_ids))
```

### Key points

- It keeps about 2 percent positives in both the training and the test part.

### Questions

Question: Only 2 percent of your rows are positive. What does stratify do for you?
Answer: It keeps about 2 percent positives in both the training and the test part. A plain random split could leave too few positives in the test set to measure anything.
