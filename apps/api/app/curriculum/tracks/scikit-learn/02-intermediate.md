---
title: Going further
level: intermediate
---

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

### Key points

- The whole pipeline is fitted again in each fold on that fold's training rows.

### Questions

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

### Key points

- It is the best of many tries, so part of it is luck on those folds.

### Questions

Question: Why is best_score_ from a large search usually a little higher than the score on a test set?
Answer: It is the best of many tries, so part of it is luck on those folds. A test set that played no part in choosing the settings gives a fairer number.
