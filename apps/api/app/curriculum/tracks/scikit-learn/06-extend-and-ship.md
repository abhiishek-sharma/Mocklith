---
title: Extend, explain and ship models
level: advanced
---

## Write your own transformers and estimators
Your data will need steps that the library does not have: a ratio of two columns, a cap on extreme values, the hour from a time stamp. If you do them outside the pipeline, you lose its protection. So you write them as transformers.

### The short way: FunctionTransformer

If the step learns nothing, a function is enough.

```python
import numpy as np
import pandas as pd
from sklearn.preprocessing import FunctionTransformer


def trip_features(table):
    return pd.DataFrame(
        {
            "speed": table["km"] / table["hours"].clip(lower=0.1),
            "night": (table["start"].dt.hour >= 22).astype(int),
        }
    )


trips = pd.DataFrame(
    {
        "km": [30, 5],
        "hours": [0.5, 0.0],
        "start": pd.to_datetime(["2026-03-01 23:10", "2026-03-02 09:00"]),
    }
)
step = FunctionTransformer(trip_features)
print(step.fit_transform(trips))
```

Output:
```text
   speed  night
0   60.0      1
1   50.0      0
```

Define such functions in a module that you can import and not as a `lambda`. A saved pipeline stores only the name of the function, and a lambda cannot be saved with `pickle` at all.

### The full way: a class

As soon as the step must remember something from the training data, write a class. This one learns limits for each column and cuts values that lie outside.

```python
import numpy as np
from sklearn.base import BaseEstimator, OneToOneFeatureMixin, TransformerMixin
from sklearn.utils.validation import check_is_fitted, validate_data


class Clipper(OneToOneFeatureMixin, TransformerMixin, BaseEstimator):
    def __init__(self, low=0.01, high=0.99):
        self.low = low
        self.high = high

    def fit(self, X, y=None):
        X = validate_data(self, X, dtype=float)
        self.lower_ = np.quantile(X, self.low, axis=0)
        self.upper_ = np.quantile(X, self.high, axis=0)
        return self

    def transform(self, X):
        check_is_fitted(self)
        X = validate_data(self, X, dtype=float, reset=False)
        return np.clip(X, self.lower_, self.upper_)


train = np.arange(101.0).reshape(-1, 1)
clip = Clipper(low=0.1, high=0.9).fit(train)
print(clip.lower_, clip.upper_, clip.transform([[-5], [50], [400]]).ravel())
print(clip, clip.get_params())
```

Output:
```text
[10.] [90.] [10. 50. 90.]
Clipper(high=0.9, low=0.1) {'high': 0.9, 'low': 0.1}
```

### The rules

1. `__init__` only stores its arguments under the same names. No checks, no calculation, no `*args`. `clone` and `get_params` depend on this. `BaseEstimator` then gives you `get_params`, `set_params` and the printed form.
2. All checks and all learning happen in `fit`. It accepts `y=None`, because pipelines pass a target, and it returns `self`.
3. Learned values end in an underscore.
4. `transform` changes nothing in the object and nothing in its input.
5. `validate_data`, which exists since version 1.6, checks the input, turns it into an array and stores the number and names of columns in `fit`. With `reset=False` it compares new data with them.
6. `TransformerMixin` adds `fit_transform`. `OneToOneFeatureMixin` adds `get_feature_names_out` for steps that keep the columns, and with it `set_output` works too. Write the mixins before `BaseEstimator`.

For a classifier, use `ClassifierMixin`, store `self.classes_ = np.unique(y)` in `fit`, and write `predict`. The mixin adds `score`. `RegressorMixin` does the same for numbers.

### A model with its own rule

A small classifier shows that nothing more is needed to work with the tools:

```python
import numpy as np
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import GridSearchCV
from sklearn.utils.validation import check_is_fitted, validate_data


class OneColumn(ClassifierMixin, BaseEstimator):
    """Cut one column at the middle between the two class means."""

    def __init__(self, column=0):
        self.column = column

    def fit(self, X, y):
        X, y = validate_data(self, X, y)
        self.classes_ = np.unique(y)
        means = [X[y == c, self.column].mean() for c in self.classes_]
        self.cut_, self.rising_ = float(np.mean(means)), means[1] > means[0]
        return self

    def predict(self, X):
        check_is_fitted(self)
        X = validate_data(self, X, reset=False)
        above = X[:, self.column] > self.cut_
        return self.classes_[(above == self.rising_).astype(int)]


data = load_breast_cancer()
grid = {"column": list(range(30))}
search = GridSearchCV(OneColumn(), grid, cv=5).fit(data.data, data.target)
best = search.best_params_["column"]
print(data.feature_names[best], round(search.best_score_, 3))
```

Output:
```text
worst perimeter 0.917
```

One column with one cut already gives more than 90 percent. It is a baseline that every larger model must beat.

### Test it

`check_estimator` from `sklearn.utils.estimator_checks` runs dozens of tests: wrong shapes, NaN, one row, saving and loading. For real use, call `parametrize_with_checks` in a pytest file. Add your own tests for the actual effect, with small tables whose result you know.

> Give a pipeline step the same data in training and in use. If your transformer needs a column that is known only later, such as "delivery time", it will work in tests and fail in production.

### Exercise

A colleague writes `def __init__(self, columns): self.cols = list(columns)`. Then `clone` or a grid search fails. Explain, and write the correct version.

### Solution

`get_params` reads the argument names of `__init__` and looks for attributes with the same names. There is no attribute `columns`, so it fails with an `AttributeError`. Also, `clone` checks that the constructor did not change the argument. Correct is `self.columns = columns` and nothing else. The conversion to a list belongs in `fit`, stored for example as `self.columns_`.

### Key points

- Use `FunctionTransformer` for steps that learn nothing, and a class for the others.
- `__init__` only stores arguments; `fit` checks, learns and returns `self`.
- Learned attributes end in an underscore, and `transform` never changes them.
- The base classes give you `get_params`, `fit_transform` and `score`.
- `check_estimator` finds most mistakes in the interface.

### Questions

Question: Why must __init__ of an estimator not change its arguments?
Answer: `clone` creates a new object from `get_params()`. If the constructor changes or renames values, the copy differs from the original, and searches silently use other settings or fail. Checks and conversions belong in `fit`.

Question: When do you write a class and not use FunctionTransformer?
Answer: When the step learns something from the training data, such as limits, means or frequent values. A function has no memory, so it would compute them from the data it gets, including test data. Without learning, the function is simpler.

Question: What do the mixin classes add?
Answer: `TransformerMixin` adds `fit_transform` and the support for `set_output`. `ClassifierMixin` and `RegressorMixin` add `score` and mark the kind of the estimator, so that tools such as cross-validation choose stratified folds for classifiers.

Question: Why does transform call validate_data with reset=False?
Answer: In `fit`, the number and names of the columns are stored. In `transform`, the same function must compare the new data with these and not overwrite them. So wrong or reordered columns raise an error.

## Look inside a trained model
Someone will ask why the model says no. You also need to know yourself whether it uses sensible information. scikit-learn has tools for the whole model and for the effect of single columns.

### Built-in importances, and why to be careful

Tree models have `feature_importances_`. It adds up how much each column improved the splits during training. It is quick, but it has two faults: it is computed on training rows, and it favors columns with many different values, such as ids or exact amounts.

**Permutation importance** asks a better question: how much worse does the score get if the values of one column are shuffled? You can compute it on test rows and for any model.

```python
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.model_selection import train_test_split

rng = np.random.default_rng(0)
n = 1000
useful, weak = rng.integers(0, 3, n), rng.integers(0, 2, n)
noise = rng.normal(size=n)                      # no relation to the target
chance = 0.15 + 0.3 * useful + 0.08 * weak
y = (rng.random(n) < chance).astype(int)
X = np.column_stack([useful, weak, noise])
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)
forest = RandomForestClassifier(random_state=0).fit(X_train, y_train)
result = permutation_importance(
    forest, X_test, y_test, n_repeats=20, random_state=0
)
print("built in:   ", forest.feature_importances_.round(2))
print("permutation:", result.importances_mean.round(2))
```

Output:
```text
built in:    [0.27 0.01 0.72]
permutation: [0.11 0.02 0.01]
```

The columns are useful, weak and noise. The built-in numbers put the noise first, because the forest used its many values to memorize training rows. On test rows, shuffling the noise hardly changes the score.

Permutation has its own trap. If two columns say the same thing, shuffling one does little harm, since the other still has the information. Both look unimportant. Then shuffle groups of related columns together, or keep one of each group.

### The direction of an effect

Importance says that a column matters, not how. **Partial dependence** sets the column to a value for all rows, takes the mean prediction, and repeats this for other values.

```python
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import partial_dependence

rng = np.random.default_rng(0)
temperature, weekend = rng.uniform(0, 35, 3000), rng.integers(0, 2, 3000)
sales = 100 - 0.4 * (temperature - 22) ** 2 + 20 * weekend
X = np.column_stack([temperature, weekend])
model = HistGradientBoostingRegressor(random_state=0).fit(X, sales)
grid = {0: np.array([5.0, 15.0, 22.0, 30.0])}
result = partial_dependence(
    model, X, features=[0], custom_values=grid, method="brute"
)
print(result["average"][0].round(0))
```

Output:
```text
[ -5.  90. 110.  84.]
```

Sales rise until about 22 degrees and then fall. `method="brute"` does exactly what the text above describes. The faster default for boosting leaves out the constant starting value of the model, so its curve has the same shape but is shifted. With matplotlib installed, `PartialDependenceDisplay.from_estimator(model, X, [0])` draws the curve. The option `kind="individual"` draws one line per row, which shows when the effect differs between rows and the mean hides it. If columns are strongly related, the method asks about impossible rows, such as a temperature of 35 degrees in January, so do not trust it there.

### One decision

For a linear model, the contribution of a column to one prediction is its weight times its prepared value. For other models, use the separate package `shap`, which splits a prediction fairly among the columns. To explain a decision to a customer, name the few columns with the largest contribution, in plain words.

### Look at the errors

The most useful inspection needs no special tool. Take the predictions on validation rows, sort by error, and read the 30 worst. You will find wrong labels, missing information and groups for which the model is bad. Compute the score for each group, such as country, product or age range. An average of 0.9 can hide a group with 0.6.

### What inspection does not say

All these methods describe the **model**, not the world. If the model uses the number of umbrellas to predict rain, taking away umbrellas does not stop rain. For "what happens if we change this?", you need an experiment.

### Exercise

A model for sick leave has the `employee_id` as the most important column in `feature_importances_`. Give two possible reasons and your next steps.

### Solution

First, the built-in measure favors columns with many different values, so the trees may have memorized training rows. Second, the id may carry real information, for example because ids were given in order of the start date, or because one person has several rows on both sides of the split. Next steps: compute permutation importance on test rows, remove the id, split by employee, and compare the scores. An id does not belong in a model for new employees in any case.

### Key points

- Built-in tree importances favor columns with many values and look at training rows.
- Permutation importance on test rows works for any model; related columns hide each other.
- Partial dependence shows the direction and shape of an effect.
- Read the worst errors and the scores per group.
- Inspection explains the model and does not prove causes.

### Questions

Question: Why can feature_importances_ of a random forest mislead you?
Answer: It measures improvement on the training rows and favors columns with many distinct values, because these offer more places to split. A random number can get a high value. Permutation importance on held-out rows shows whether the column helps on new data.

Question: Two features are nearly identical, and both have low permutation importance. Are they useless?
Answer: Not necessarily. When one is shuffled, the model still reads the information from the other. I would shuffle both together or remove one, train again and see if the importance of the other rises.

Question: How do you explain a single rejection by a logistic regression?
Answer: For each column I multiply its weight by the scaled value of this person, and sort by size. The largest negative parts are the main reasons. I put them into plain words and check that they are allowed and make sense.

Question: A partial dependence plot shows that a higher price leads to more sales. Do you raise prices?
Answer: No. The plot describes how the model uses the price, and popular or seasonal products may simply cost more. To know the effect of a change I need an experiment or a careful causal analysis.

## Save, load and serve a model
The model works in your notebook. Now another program must use it, perhaps on another machine and for a year. The model has to be stored, loaded safely, called in the right way, and watched.

### Store it

`joblib.dump` writes any fitted estimator to a file. It is based on Python's `pickle` and is efficient for large arrays.

```python
import hashlib
import json
import pathlib

import joblib
import numpy as np
import sklearn
from sklearn.datasets import load_wine
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_wine(return_X_y=True, as_frame=True)
model = make_pipeline(StandardScaler(), LogisticRegression()).fit(X, y)

joblib.dump(model, "wine.joblib")
data = pathlib.Path("wine.joblib").read_bytes()
card = {
    "sklearn": sklearn.__version__,
    "columns": list(X.columns),
    "sha256": hashlib.sha256(data).hexdigest(),
    "check_rows": X.iloc[:3].to_numpy().tolist(),
    "check_answers": model.predict_proba(X.iloc[:3]).tolist(),
}
pathlib.Path("wine.json").write_text(json.dumps(card))

loaded = joblib.load("wine.joblib")
rows = X.iloc[:3]
same = np.allclose(loaded.predict_proba(rows), card["check_answers"])
print("columns:", len(card["columns"]), "same answers:", same)
```

Output:
```text
columns: 13 same answers: True
```

The second file is as important as the first. It says which versions made the model and which columns it expects, and it holds a few rows with their answers. After each load on the server, compute these rows again. If the numbers differ, do not start.

### Two dangers

**Safety.** Loading a pickle file can run any code inside it. Load only files that your own build made, and compare the checksum. The package `skops` offers a format that lists unknown types and loads them only if you allow it.

**Versions.** A file from one version of scikit-learn is not supported by another. You may see an `InconsistentVersionWarning`, an error, or slightly other results. Pin exact versions in training and serving, for example with a lock file or by using the same container image. For an upgrade, train again. So keep the training data and the code.

Your own classes and functions must be importable under the same module path where the file is loaded. A transformer that was written in a notebook lives in `__main__` and will not be found.

### Without Python

ONNX is an open format for models that many languages can run. The package `skl2onnx` converts most common estimators and pipelines. Compare the answers on real rows after converting, because numbers are often stored in 32 bits, and steps you wrote yourself need extra work.

### Serve it

```python
from contextlib import asynccontextmanager

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

models = {}


@asynccontextmanager
async def lifespan(app):
    models["late"] = joblib.load("late.joblib")
    yield


class Order(BaseModel):
    distance_km: float = Field(gt=0, le=2000)
    items: int = Field(ge=1, le=500)
    carrier: str


app = FastAPI(lifespan=lifespan)


@app.post("/predict")
def predict(order: Order):
    row = pd.DataFrame([order.model_dump()])
    risk = float(models["late"].predict_proba(row)[0, 1])
    return {"risk": round(risk, 4), "model": "late-v3"}
```

The model is loaded once at the start. The input is checked by type and range. The row becomes a table with column names, because the pipeline picks columns by name. The answer names the version of the model.

Not every model needs a service. If answers are needed once a day, a job that reads a table, calls `predict_proba` for all rows and writes the results is simpler, cheaper and easier to repeat.

### Speed of single answers

The cost of one call is mostly checking the input and preparing it, not the calculation. For many rows, call the model once with a table and not in a loop. `sklearn.set_config(assume_finite=True)` skips the check for NaN, if you have checked already.

### Watch it

Log inputs, answers and the model version. Compare the distribution of each column and of the answers with those from training, each day or week. When the true results arrive, compute the real quality. Decide in advance what triggers a new training, and keep the last version ready to return to.

### Exercise

The service was moved to a new server, and the scores changed slightly for some customers. The model file is the same. List three checks in order.

### Solution

1. Compare the versions of scikit-learn, NumPy and pandas with those stored next to the model, and look for an `InconsistentVersionWarning` in the log.
2. Run the stored check rows. If they differ, the environment is the cause.
3. If they agree, the inputs differ. Log one customer's row on both servers and compare the column types, the units, the time zone and the way missing values are written.

This order separates "the model calculates differently" from "the model gets something different".

### Key points

- Save the whole pipeline with versions, columns and some check rows.
- Never load a pickle or joblib file from an untrusted source.
- Use the same versions for training and serving, and train again for an upgrade.
- Load once, check inputs, pass named columns, and return the model version.
- A daily batch job is often better than a service.

### Questions

Question: What are the risks of joblib and pickle files?
Answer: Loading one can execute code, so the source must be trusted. They also depend on the versions of the libraries and on the import paths of your own classes. Therefore I pin versions, keep custom code in a package and test stored rows after loading.

Question: How do you make sure the model in production gives the same answers as in training?
Answer: I ship the full pipeline, pin the versions and store some rows with their expected answers. The service computes them at each start and refuses to run if they differ. In addition, I log real inputs and compare their distribution with the training data.

Question: When would you convert a model to ONNX?
Answer: When the application is not written in Python, when the service should not carry the Python packages, or when an ONNX engine answers faster for single rows. I check that all steps are supported and compare outputs on real data.

Question: Batch scoring or an online service: how do you decide?
Answer: By when the input is known and how fast the answer is needed. If all inputs exist the evening before, a daily job is simpler and can be repeated. If the input appears with the request, such as a payment, it must be online.

## Speed, memory and data that does not fit
Most scikit-learn work runs in seconds. When it does not, find out what is slow before you change anything. Usually it is the number of fits, not a single fit.

### Count the fits

A search with 100 combinations and 5 folds trains 501 models. Make this number smaller first: use a random search with fewer tries, 3 folds for a first look, or a sample of the rows. Quality on 20,000 rows usually tells you which settings are good on 2 million.

### Use all cores, once

Many tools have `n_jobs`. The value -1 means all cores. Searches and forests work in parallel with it. Some models, such as `HistGradientBoosting`, use threads by themselves. If a search starts 8 processes and each of them uses 8 threads, 64 threads fight for 8 cores, and everything gets slower. Parallelize one level only, normally the outer one. The number of threads can be limited with the environment variable `OMP_NUM_THREADS`.

Each process needs memory for its copy of the data. When memory runs out, reduce `n_jobs` before anything else.

### Do not repeat preparation

A grid over the last step repeats the same preparation for each combination. The `memory` option of a pipeline stores the result of steps on disk and reuses it:

```python
import tempfile

from sklearn.datasets import load_digits
from sklearn.decomposition import PCA
from sklearn.linear_model import RidgeClassifier
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import make_pipeline

X, y = load_digits(return_X_y=True)
with tempfile.TemporaryDirectory() as folder:
    model = make_pipeline(
        PCA(30, random_state=0), RidgeClassifier(), memory=folder
    )
    grid = {"ridgeclassifier__alpha": [0.1, 1, 10, 100]}
    search = GridSearchCV(model, grid, cv=3).fit(X, y)
print(search.best_params_, round(search.best_score_, 3))
```

Output:
```text
{'ridgeclassifier__alpha': 0.1} 0.9
```

Without the store, PCA would run 12 times in the search; with it, 3 times. This pays off only if the step is expensive.

### Smaller data

- `float32` needs half the memory of `float64`. Many estimators keep it, some convert it.
- Sparse matrices store only values that are not zero. With one-hot columns and text this often saves 99 percent. Do not center sparse data: use `StandardScaler(with_mean=False)` or `MaxAbsScaler`.
- Drop columns that you do not use before you fit and not after.

### Learn in pieces

If the data does not fit in memory, some models can learn part by part with `partial_fit`: `SGDClassifier`, `SGDRegressor`, `MultinomialNB`, `MiniBatchKMeans`, `IncrementalPCA` and `StandardScaler`.

```python
import numpy as np
from sklearn.linear_model import SGDClassifier
from sklearn.preprocessing import StandardScaler


def chunks(parts, rows, seed):
    rng = np.random.default_rng(seed)
    for _ in range(parts):
        X = rng.normal([50, 5, 0], [10, 2, 1], size=(rows, 3))
        noise = rng.normal(0, 0.5, rows)
        y = ((X[:, 0] - 50) / 10 - (X[:, 1] - 5) / 2 + noise > 0).astype(int)
        yield X, y


scaler = StandardScaler()
model = SGDClassifier(loss="log_loss", random_state=0)
X_test, y_test = next(chunks(1, 2000, seed=99))
for i, (X, y) in enumerate(chunks(20, 500, seed=0), start=1):
    scaler.partial_fit(X)
    model.partial_fit(scaler.transform(X), y, classes=[0, 1])
    if i in (1, 5, 20):
        score = model.score(scaler.transform(X_test), y_test)
        print(f"after {i:2} parts: {score:.3f}")
```

Output:
```text
after  1 parts: 0.783
after  5 parts: 0.861
after 20 parts: 0.887
```

The first call must name all `classes`, because the first part may not contain each of them. The rows of a part should be mixed. If one part holds only January and the next only February, the model drifts to the latest part.

Often a random sample of a few hundred thousand rows is as good, and it allows better models such as boosting. Draw a learning curve first. If it is flat, more rows bring nothing.

### Slow because of the model

| Slow | Alternative |
|---|---|
| `SVC` on many rows | `LinearSVC`, `SGDClassifier`, `Nystroem` before it |
| `GradientBoosting...` | `HistGradientBoosting...` |
| `KNeighbors...` prediction | fewer rows or columns, a vector search library |
| forests with many deep trees | larger `min_samples_leaf`, fewer trees |

### Extra information for fit

Sometimes a step needs more than `X` and `y`, such as weights per row or groups. For a single model, call `fit(X, y, sample_weight=w)`. In a pipeline with a plain setup, name the step: `model.fit(X, y, logisticregression__sample_weight=w)`. For searches over pipelines there is **metadata routing**, which you switch on with `sklearn.set_config(enable_metadata_routing=True)`. Then each part says what it wants, for example `LogisticRegression().set_fit_request(sample_weight=True)`.

### Exercise

A random search with 60 tries, 5 folds and `n_jobs=-1` on 16 cores is killed for lack of memory. The table has 2 million rows with 40 `float64` columns. Compute the size of the table, and give three changes.

### Solution

The table needs `2,000,000 * 40 * 8` bytes, which is 640 MB. Sixteen processes with their own folds and copies can need far more than 10 GB. Changes: search on a random sample of 200,000 rows and train the winner on all rows, convert to `float32`, and set `n_jobs=4`. If the model uses threads by itself, `n_jobs=1` with 16 threads may be just as fast and needs one copy only.

### Key points

- Reduce the number of fits before you speed up a single fit.
- Use parallel work on one level only, and lower `n_jobs` when memory is short.
- Keep wide data sparse and do not center it.
- `partial_fit` learns in parts; name all classes in the first call.
- A learning curve on samples shows whether more rows are worth the cost.

### Questions

Question: Your grid search takes ten hours. What do you do?
Answer: I count the fits and reduce them: random search, fewer folds for a first round, narrower ranges. I run it on a sample and only train the best settings on all rows. Then I check that parallel work happens on one level, that preparation is not repeated, and that the model suits the size of the data.

Question: What does n_jobs=-1 do, and when can it hurt?
Answer: It uses all cores with several processes or threads. It hurts when nested parts are parallel too, because the threads compete, and when each process copies large data, so memory runs out.

Question: How can scikit-learn learn from data that does not fit in memory?
Answer: Some estimators have `partial_fit` and can be fed part by part, such as SGDClassifier. The scaler must learn in parts as well, and all classes must be named in the first call. Often a good sample with a stronger model is the better solution.

Question: Why should you not center a sparse matrix?
Answer: Subtracting the mean turns nearly all zeros into other numbers, so the matrix becomes dense and may need a hundred times more memory. Scale it without centering, for example with MaxAbsScaler.
