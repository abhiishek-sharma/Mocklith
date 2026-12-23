---
title: scikit-learn
group: data
summary: Train, compare and save models in Python without leaking test data.
aliases: sklearn, scikit learn
---

# Basic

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

Question: Only 2 percent of your rows are positive. What does stratify do for you?
Answer: It keeps about 2 percent positives in both the training and the test part. A plain random split could leave too few positives in the test set to measure anything.

# Intermediate

## Pipelines and column transformers
A pipeline joins preparation steps and a model into one estimator. When you call `fit`, each step learns from the training data only, and `predict` applies the same steps to new data. That removes the most common source of leakage, and you have one object to test and save. `ColumnTransformer` sends different columns through different steps, for example filling gaps and scaling numbers while turning categories into 0 and 1 columns. Set `handle_unknown="ignore"` on the encoder, or a category that never appeared in training raises an error in production.

```python
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

prepare = ColumnTransformer(
    [
        ("numbers", make_pipeline(SimpleImputer(), StandardScaler()), ["age", "income"]),
        ("groups", OneHotEncoder(handle_unknown="ignore"), ["city"]),
    ]
)
model = make_pipeline(prepare, LogisticRegression(max_iter=1000))
model.fit(X_train, y_train)
```

Question: How does a pipeline prevent data leakage during cross-validation?
Answer: The whole pipeline is fitted again in each fold on that fold's training rows. So scaling, filling and encoding never learn from the rows used for scoring.

## Tuning with cross-validation
Settings you choose before training, such as tree depth, are called hyperparameters. `GridSearchCV` tries every combination, scores each with cross-validation and then trains the best one again on all the training data. `RandomizedSearchCV` tries a fixed number of random combinations, which is usually a better use of time when there are many settings. Reach a step inside a pipeline with its name and two underscores. The best score found is a little too optimistic, because it is the highest of many tries. So report the result on a test set that the search never saw.

```python
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import RandomizedSearchCV

search = RandomizedSearchCV(
    RandomForestClassifier(random_state=7),
    {"max_depth": [4, 8, 16, None], "min_samples_leaf": [1, 5, 20]},
    n_iter=8,
    cv=5,
    scoring="average_precision",
    random_state=7,
)
search.fit(X_train, y_train)
search.best_params_
search.score(X_test, y_test)
```

Question: Why is best_score_ from a large search usually a little higher than the score on a test set?
Answer: It is the best of many tries, so part of it is luck on those folds. A test set that played no part in choosing the settings gives a fairer number.

# Advanced

## Choosing a metric and a threshold
For classifiers, the default `score` is accuracy, which says little when classes are uneven. Pass `scoring` to searches and to cross-validation, for example `average_precision` for a rare class. `predict` normally cuts the probability at 0.5, which is only right if both kinds of mistake cost the same. You can pick a cutoff from `predict_proba` on validation data, or let `TunedThresholdClassifierCV`, available since version 1.5, choose one by cross-validation. `class_weight="balanced"` moves the decision too, but it also distorts the probabilities. If you need real probabilities, check them with a calibration curve and correct them with `CalibratedClassifierCV`.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import make_scorer
from sklearn.model_selection import TunedThresholdClassifierCV


def value(y_true, y_pred):
    misses = ((y_true == 1) & (y_pred == 0)).sum()
    alarms = ((y_true == 0) & (y_pred == 1)).sum()
    return -(10 * misses + alarms)


model = TunedThresholdClassifierCV(LogisticRegression(), scoring=make_scorer(value), cv=5)
model.fit(X_train, y_train)
model.best_threshold_
```

Question: Missing a fraud costs ten times more than a false alarm. What should you change, and where should the choice come from?
Answer: Lower the threshold so that more cases are flagged. Choose it by measuring the total cost on validation data or with cross-validation, not on the test set and not by keeping 0.5.

## Saving a model for production
A fitted model is a Python object, and people often save it with `joblib` or `pickle`. There are two risks. Loading such a file can run any code inside it, so never load one from a source you do not trust. And the file is tied to the library: loading it with another version of scikit-learn is not supported and can fail or give wrong predictions, with only a warning. So save the whole pipeline, not only the model, and record the exact package versions, the training data and the test score with it. After loading, compare predictions on a few stored rows. Formats such as ONNX avoid Python at prediction time, but they do not support every step.

```python
import joblib
import sklearn

joblib.dump(
    {
        "pipeline": model,
        "sklearn": sklearn.__version__,
        "columns": ["age", "income", "city"],
        "check_rows": X_test[:5],
        "check_scores": model.predict_proba(X_test[:5]),
    },
    "churn-v3.joblib",
)
```

Question: A saved model gives slightly different predictions on the server than on your laptop. What is a likely cause, and how would you have caught it?
Answer: The server may run a different version of scikit-learn, or prepare the data in another way. Pin the versions, save the whole pipeline, and compare predictions on stored check rows after loading.
