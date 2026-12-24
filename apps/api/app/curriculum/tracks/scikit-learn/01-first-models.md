---
title: First models with one interface
level: basic
---

## What scikit-learn is and a first model
You have a table of past cases and the answers for each: flowers with their kind, customers who stayed or left, houses with prices. You want a program that gives a good answer for a new case. Writing rules by hand is slow and breaks when the data changes. **Machine learning** lets an algorithm find the rules from the examples. **scikit-learn** is the Python library that holds the common algorithms for tables, together with everything around them: preparing data, testing and comparing.

It is the right tool for tables with up to some millions of rows, for text turned into numbers, and for grouping data. It is not made for deep neural networks on pictures or sound. Those need a graphics processor and a library such as PyTorch.

### Install

```bash
python -m venv .venv
source .venv/bin/activate
pip install scikit-learn pandas
python -c "import sklearn; print(sklearn.__version__)"
```

You install `scikit-learn` but import `sklearn`. This difference confuses nearly everyone once. This course was checked with version 1.10. Where an older version behaves differently, the text says so.

### The data: X and y

Every model wants the same two things.

- `X` is a table with one row for each example and one column for each **feature**, a property that you know. Its shape is `(rows, columns)`.
- `y` holds the answer for each row, called the **target** or label. Its shape is `(rows,)`.

If `y` is a category, the task is **classification**. If it is a number, the task is **regression**. Without `y`, you look for structure on your own, which is **unsupervised learning**.

The library brings a few small datasets that need no download. `load_wine` has 178 wines from three growers, with 13 measurements each.

```python
from sklearn.datasets import load_wine
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

wine = load_wine()
X, y = wine.data, wine.target
print(X.shape, y.shape, wine.feature_names[:3])

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.25, random_state=0
)
model = DecisionTreeClassifier(max_depth=3, random_state=0)
model.fit(X_train, y_train)
print("guess:", model.predict(X_test[:5]), "truth:", y_test[:5])
print("train", round(model.score(X_train, y_train), 3))
print("test", round(model.score(X_test, y_test), 3))
```

Output:
```text
(178, 13) (178,) ['alcohol', 'malic_acid', 'ash']
guess: [0 2 1 0 1] truth: [0 2 1 0 1]
train 0.992
test 0.933
```

### Line by line

1. `train_test_split` puts a random quarter of the rows aside. The model never sees them while learning.
2. `DecisionTreeClassifier(...)` creates an **estimator**, an object that can learn. The arguments are settings that you choose. Nothing has been learned yet.
3. `fit` learns from the training rows. A decision tree finds a series of questions such as "is the alcohol above 12.8?" that separates the kinds.
4. `predict` gives an answer for each new row.
5. `score` compares answers with the truth. For classifiers it is **accuracy**, the share of correct answers.

`random_state=0` fixes the random choices, so that you get the same split and the same tree each time. Any number works. The number has no meaning, and you should not search for a lucky one.

### Why the test score is the one that counts

The score on the training rows only shows how well the model repeats what it has seen. A tree without a depth limit can store every training row and reach 1.0 there. The question is how it does on rows it has never seen, and only the test part answers that. A large gap between the two scores means **overfitting**: the model learned details of the training rows that do not hold in general.

### Exercise

Load the iris data with `load_iris`, keep 30 percent for testing with `random_state=0`, fit a `DecisionTreeClassifier(random_state=0)` and print both scores.

### Solution

```python
from sklearn.datasets import load_iris
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

X, y = load_iris(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.3, random_state=0
)
model = DecisionTreeClassifier(random_state=0).fit(X_train, y_train)
print(model.score(X_train, y_train), round(model.score(X_test, y_test), 3))
```

Output:
```text
1.0 0.978
```

`return_X_y=True` gives only the two arrays. The tree has no depth limit, so the training score is perfect. The test score is a little lower, and it is the honest one.

### Key points

- `X` has one row per example and one column per feature, and `y` has one answer per row.
- The steps are always: split, create the estimator, `fit`, `predict`, `score`.
- Judge a model on rows that it has not seen.
- Set `random_state` for repeatable results, not for better ones.

### Questions

Question: What is the difference between classification and regression?
Answer: In classification the target is a category, such as "will leave" or a kind of flower. In regression it is a number with a meaningful size, such as a price. The kind of target decides which estimators and which measures you use.

Question: Why do you hold back a test set?
Answer: A model can memorize its training rows, so its score there says little. Rows that took no part in learning show how the model does on new cases, which is what matters in use.

Question: When would you not use scikit-learn?
Answer: For deep learning on pictures, sound or long text, where networks on a graphics processor are needed, and for data that does not fit on one machine. For tables of normal size it is the usual first choice.

Question: What does random_state do in train_test_split?
Answer: It fixes the starting point of the random generator, so the same rows land in the same part each time. This makes results comparable between runs and between people. It does not improve the model.

## Estimators: fit, predict, transform and params
There are more than a hundred algorithms in scikit-learn, and you can use nearly all of them after learning one interface. This is the main reason for its success. If you know the rules of this interface, you can read any example and swap parts freely.

### Three kinds of objects

- An **estimator** is anything with `fit`. It learns something from data.
- A **predictor** is an estimator with `predict`. Classifiers and regressors are predictors. Many classifiers also have `predict_proba`, which returns one probability per class.
- A **transformer** is an estimator with `transform`. It changes the data, for example by scaling it. `fit_transform` does both on the same rows.

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

X_train = np.array([[20, 1000], [30, 2000], [40, 6000], [50, 7000]])
y_train = np.array(["no", "no", "yes", "yes"])
X_new = np.array([[45, 5000]])

scaler = StandardScaler()
X_scaled = scaler.fit_transform(X_train)
print("learned means:", scaler.mean_)

model = LogisticRegression().fit(X_scaled, y_train)
new_scaled = scaler.transform(X_new)
print(new_scaled.round(2), model.predict(new_scaled))
print(model.classes_, model.predict_proba(new_scaled).round(2))
```

Output:
```text
learned means: [  35. 4000.]
[[0.89 0.39]] ['yes']
['no' 'yes'] [[0.29 0.71]]
```

The new row is scaled with the mean and spread of the **training** rows. That is why you call `transform` on it and never `fit_transform`. A mean of one single row would turn every value into 0.

The columns of `predict_proba` follow the order of `classes_`, which is sorted. Check this order before you pick a column. For classes 0 and 1, `[:, 1]` is the probability of class 1.

### Settings and learned values

Settings that you pass when you create the object are called **hyperparameters**. They are stored under the same name, without change. What `fit` learns gets a name with an underscore at the end: `mean_`, `coef_`, `classes_`, `feature_importances_`. If you read such a value before `fit`, you get an error. `fit` returns the object itself, so you can write `Model().fit(X, y)` in one line. A second `fit` starts from zero and forgets the first, unless you set an option such as `warm_start`.

```python
from sklearn.base import clone
from sklearn.exceptions import NotFittedError
from sklearn.neighbors import KNeighborsClassifier

model = KNeighborsClassifier(n_neighbors=3)
print(model.get_params()["n_neighbors"], model)
model.set_params(n_neighbors=1).fit([[0], [10]], ["low", "high"])
print(model.predict([[2]]))

fresh = clone(model)
try:
    fresh.predict([[2]])
except NotFittedError as error:
    print("not fitted:", type(error).__name__, fresh.n_neighbors)
```

Output:
```text
3 KNeighborsClassifier(n_neighbors=3)
['low']
not fitted: NotFittedError 1
```

`clone` makes a new object with the same settings and without what was learned. Tools that try many settings use `get_params`, `set_params` and `clone` all the time. This is how one search tool can tune any model.

### What the input may look like

| Input | Accepted |
|---|---|
| NumPy array with two axes | yes |
| pandas or polars table | yes, column names are remembered |
| sparse matrix from SciPy | by many estimators |
| list of lists | yes, for small tests |
| one single row as `[1, 2]` | no, it needs two axes: `[[1, 2]]` |

One row must be a table with one row: `X[0]` fails and `X[[0]]` works. The message is "Expected 2D array, got 1D array instead".

If you fit with a table that has column names, the estimator stores them in `feature_names_in_`. It raises an error if later data has other names or another order. This is a gift, because it finds mixed-up columns.

By default, transformers return plain arrays, so names get lost. Turn on tables with `scaler.set_output(transform="pandas")`, or for the whole program with `sklearn.set_config(transform_output="pandas")`.

### Exercise

You fit a scaler on the training data and then write `X_test = scaler.fit_transform(X_test)`. Explain what goes wrong. Show it with training values 0, 10, 20 and one test value 20.

### Solution

```python
from sklearn.preprocessing import StandardScaler

train, test = [[0], [10], [20]], [[20]]
scaler = StandardScaler().fit(train)
print("right:", scaler.transform(test).round(2))
print("wrong:", StandardScaler().fit_transform(test))
```

Output:
```text
right: [[1.22]]
wrong: [[0.]]
```

`fit_transform` learns the mean of the test data and forgets the training mean. The same value 20 now means something else than in training, and the model gives wrong answers without an error.

### Key points

- Estimators have `fit`, predictors have `predict`, transformers have `transform`.
- `fit` belongs to training data only; new data gets `transform` and `predict`.
- Hyperparameters go into the constructor, and learned values end in an underscore.
- The columns of `predict_proba` follow `classes_`.
- One row must still be a two-dimensional table.

### Questions

Question: What is the difference between fit, transform and fit_transform?
Answer: `fit` learns values from data, such as a mean. `transform` applies what was learned to any data. `fit_transform` does both on the same data and is meant for the training part. For test data and new data you only call `transform`.

Question: How do you recognize learned attributes in scikit-learn?
Answer: Their names end in an underscore, for example `coef_` or `classes_`. They exist only after `fit`. Hyperparameters have no underscore and are set by you.

Question: Why does scikit-learn need clone?
Answer: Tools such as cross-validation must train the same settings several times on different rows without mixing results. `clone` gives a new unfitted object with equal hyperparameters, so each training starts clean.

Question: Which column of predict_proba belongs to which class?
Answer: The order is the one in `classes_`, which holds the sorted class labels. I look the column up there and do not assume it, above all when labels are text.

## Split data without fooling yourself
A test score is only worth something if the test rows are like the rows the model will meet later, and if they are really new to it. A careless split breaks one of these conditions, and the score looks good until the model is in use.

### A plain split and a stratified split

`train_test_split` shuffles the rows and cuts them. In classification, pass `stratify=y`. Then each class has the same share in both parts. Without it, a rare class can almost vanish from one part by chance.

```python
import numpy as np
from sklearn.model_selection import train_test_split

y = np.array([1] * 20 + [0] * 980)
X = np.arange(1000).reshape(-1, 1)

for options in ({}, {"stratify": y}):
    counts = []
    for seed in range(5):
        parts = train_test_split(X, y, test_size=0.2, random_state=seed, **options)
        counts.append(int(parts[3].sum()))
    print("stratified" if options else "plain     ", counts)
```

Output:
```text
plain      [4, 6, 3, 3, 2]
stratified [4, 4, 4, 4, 4]
```

The test part has 200 rows and should hold 4 of the 20 positive ones. The plain split gives a different number for each seed. With so few cases, the measured quality would depend mostly on luck.

The four results always come in the order `X_train, X_test, y_train, y_test`. Mixing them up is a common typing error. You can pass more arrays, for example an id column, and all are cut in the same way.

### Three parts

If you compare many models on the test part and take the best, the test part has taken part in your choice. Its score is then too good. So use three parts:

- **training**: `fit`
- **validation**: compare models and settings
- **test**: one final measurement

Call `train_test_split` twice, or keep a test part and use cross-validation on the rest, which a later chapter explains.

### When rows belong together

Imagine five photos of each patient, or many orders of each customer. A random split puts photos of one patient on both sides. The model recognizes the patient, not the illness, and the score is too good. Keep each **group** whole:

```python
import numpy as np
from sklearn.model_selection import GroupShuffleSplit

patients = np.repeat(["ana", "ben", "cho", "dev", "eli"], 3)
X = np.arange(15).reshape(-1, 1)
splitter = GroupShuffleSplit(n_splits=1, test_size=0.4, random_state=0)
train, test = next(splitter.split(X, groups=patients))
print("train:", sorted(set(patients[train].tolist())))
print("test: ", sorted(set(patients[test].tolist())))
```

Output:
```text
train: ['ben', 'dev', 'eli']
test:  ['ana', 'cho']
```

A splitter gives row numbers, not data. `split` returns a generator, and `next` takes the first pair.

### When time matters

If you predict the future, the model must be tested on later rows than it learned from. A random split lets it learn from next week to predict this week. For one split, sort by date and cut: the oldest 80 percent for training. For several splits, `TimeSeriesSplit` always trains on the past and tests on the part that follows:

```python
import numpy as np
from sklearn.model_selection import TimeSeriesSplit

days = np.arange(12)
for train, test in TimeSeriesSplit(n_splits=3, gap=1).split(days):
    print("train", train.tolist(), "test", test.tolist())
```

Output:
```text
train [0, 1] test [3, 4, 5]
train [0, 1, 2, 3, 4] test [6, 7, 8]
train [0, 1, 2, 3, 4, 5, 6, 7] test [9, 10, 11]
```

`gap=1` leaves a day out between the two parts. You need a gap when the features of a day use the days before, or when the answer is known only some time later.

### Which split fits?

| Situation | Splitter |
|---|---|
| Independent rows, regression | `train_test_split` |
| Independent rows, classes | the same with `stratify=y` |
| Several rows per person, machine or shop | `GroupShuffleSplit`, `GroupKFold` |
| Groups and rare classes | `StratifiedGroupKFold` |
| Predicting later events | cut by date, `TimeSeriesSplit` |

Ask: "What will be new when the model is in use?" A new customer, a new day, a new shop? The test part must be new in the same way.

> Split before you prepare anything. If you compute a mean, choose columns or fill gaps with all rows and split afterwards, the test rows have already influenced the training. This is called **data leakage**.

### Exercise

You predict the sales of each of 50 shops for the next month from three years of history. Which split do you use? What changes if the model should also work for shops that open next year?

### Solution

For existing shops, cut by time: train on the first months of all shops and test on the last ones, best with several cuts as in `TimeSeriesSplit`. A split by shop is not needed, because the model knows these shops. For new shops, test on shops that are missing from the training rows, and still only on later months. So you split by shop and by time together, and you report both results, because the second will be worse.

### Key points

- Use `stratify=y` in classification so that rare classes are in both parts.
- Keep all rows of one person or machine on the same side.
- For predictions of the future, train on the past and test on later rows.
- Split first, then prepare, and use the final test part once.

### Questions

Question: What does stratify do, and when is it important?
Answer: It keeps the share of each class equal in the training and the test part. It matters most for small datasets and rare classes, where a random split could leave almost no positive case on one side.

Question: You have 10 X-ray pictures of each of 200 patients. How do you split?
Answer: By patient, with a group splitter, so that all pictures of one patient are on one side. Otherwise the model could recognize the patient, and the test score would be too high for new patients.

Question: Why is a random split wrong for forecasting?
Answer: It trains on rows that are later than some test rows, so the model learns from the future. In use it never has this. The split must cut by date, with a gap if features or labels overlap in time.

Question: Can you use the test set to choose between two models?
Answer: Then it is no longer a test set, because it took part in the decision, and its score is a little too good. I choose with validation data or cross-validation and use the test set once at the end.

## Score models and compare with a dummy
"The model is 95 percent accurate" may be excellent or worthless. If 95 percent of all payments are honest, a program that always says "honest" reaches the same number. So you need the right measure and something to compare it with.

### Start with a dummy

A **baseline** is the simplest thing that could work. `DummyClassifier` and `DummyRegressor` ignore `X` and always give the most common class or the mean.

```python
from sklearn.datasets import make_classification
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import train_test_split

X, y = make_classification(
    n_samples=2000, weights=[0.95], flip_y=0.02, class_sep=1.5, random_state=3
)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, stratify=y, random_state=0
)
for model in (DummyClassifier(), LogisticRegression()):
    guess = model.fit(X_train, y_train).predict(X_test)
    print(type(model).__name__, round(accuracy_score(y_test, guess), 3))

print(confusion_matrix(y_test, guess))
print(classification_report(y_test, guess, digits=2))
```

Output:
```text
DummyClassifier 0.942
LogisticRegression 0.966
[[469   2]
 [ 15  14]]
              precision    recall  f1-score   support

           0       0.97      1.00      0.98       471
           1       0.88      0.48      0.62        29

    accuracy                           0.97       500
   macro avg       0.92      0.74      0.80       500
weighted avg       0.96      0.97      0.96       500
```

The accuracy of both looks fine. The table below tells the real story.

### Read the confusion matrix

Rows are the truth, columns are the predictions, both in sorted order of the classes. So for classes 0 and 1:

| Truth | Predicted 0 | Predicted 1 |
|---|---|---|
| **0** | true negative | false positive, a false alarm |
| **1** | false negative, a miss | true positive |

From these four numbers come the main measures for the class you look for:

- **Precision**: of all rows that were flagged, how many were right? `TP / (TP + FP)`
- **Recall**: of all real cases, how many were found? `TP / (TP + FN)`
- **F1**: a mean of both that is low if either is low. `2 * P * R / (P + R)`

In the output above, the recall of class 1 is 0.48: the model found 14 of 29 real cases, although its accuracy is 0.97. Which measure matters depends on the cost of a mistake. A test for an illness needs high recall, since a miss is dangerous. A filter that deletes mail needs high precision, since a lost mail is worse than some spam.

> The order of arguments is always `(y_true, y_pred)`. If you swap them, accuracy stays the same, but precision and recall change places, and nothing warns you.

### Measures for numbers

| Function | Meaning |
|---|---|
| `mean_absolute_error` | average size of an error, in the unit of the target |
| `root_mean_squared_error` | like it, but large errors count much more |
| `mean_absolute_percentage_error` | average error relative to the true value; breaks near zero |
| `r2_score` | 1 is perfect, 0 is as good as always predicting the mean, negative is worse |

```python
import numpy as np
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.metrics import root_mean_squared_error

truth = np.array([10, 20, 30, 40])
steady = np.array([12, 18, 32, 38])
one_big = np.array([10, 20, 30, 48])
for name, guess in (("steady", steady), ("one big", one_big)):
    print(
        name,
        "MAE", mean_absolute_error(truth, guess),
        "RMSE", root_mean_squared_error(truth, guess),
        "R2", round(r2_score(truth, guess), 3),
    )
```

Output:
```text
steady MAE 2.0 RMSE 2.0 R2 0.968
one big MAE 2.0 RMSE 4.0 R2 0.872
```

Both have the same mean absolute error, but RMSE doubles for the single large error. Choose RMSE when a big miss is much worse than several small ones.

`root_mean_squared_error` exists since version 1.4. Older code writes `mean_squared_error(y, guess, squared=False)`, an argument that newer versions no longer have.

### What score does by default

`model.score` is accuracy for classifiers and R squared for regressors. That is fine for a first look only. For real work, call a function from `sklearn.metrics` that fits your costs, or pass `scoring=` to the tools for comparison, which come later.

### Exercise

A model flags 50 of 1,000 payments as fraud, and 30 of them really are. In total there are 40 frauds. Compute precision, recall and accuracy by hand.

### Solution

True positives are 30, false positives 20, false negatives 10, and true negatives `1000 - 60 = 940`. Precision is `30 / 50 = 0.6`, recall is `30 / 40 = 0.75`, and accuracy is `970 / 1000 = 0.97`. The accuracy looks great and hides that 10 frauds were missed. Flagging nothing at all would give 0.96.

### Key points

- Compare every model with a dummy that ignores the features.
- Accuracy misleads when classes are uneven; read the confusion matrix.
- Precision looks at flagged rows, recall at real cases.
- RMSE punishes large errors more than MAE.
- Metric functions take the truth first and the prediction second.

### Questions

Question: Why is accuracy a bad measure for fraud detection?
Answer: Fraud is rare, so a model that never flags anything has an accuracy near 100 percent and finds nothing. Precision and recall for the fraud class, or the cost of the mistakes, show what the model is worth.

Question: What is the difference between precision and recall?
Answer: Precision is the share of flagged cases that are correct. Recall is the share of real cases that were found. Usually you can raise one only by lowering the other, by moving the threshold.

Question: What does an R squared of -0.2 on the test set mean?
Answer: The model is worse than always predicting the mean of the test targets. It may overfit, or the test data may differ from the training data. A useful model must be above 0.

Question: When do you prefer MAE to RMSE?
Answer: When each unit of error costs the same and when some extreme values should not dominate the result. MAE is also easy to explain, because it is the average error in the unit of the target. RMSE fits when large errors are especially costly.
