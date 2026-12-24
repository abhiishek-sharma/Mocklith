---
title: Trees, forests and boosting
level: intermediate
---

## How a decision tree chooses its splits
A linear model adds up effects. Many real rules do not add up: "if the contract is monthly **and** there were two complaints, the customer leaves". A **decision tree** learns such rules as a chain of questions. It needs little preparation, and it is the building block of the strongest models for tables.

### The structure

Each inner **node** asks one question about one feature, such as "complaints <= 2?". Rows go left or right by the answer. A **leaf** at the end gives the prediction: the most common class of its training rows, or the mean of their labels for regression.

### Finding the best question

Training tries every feature and every cut between two neighboring values, and keeps the one that makes the two groups as pure as possible. Two measures of impurity are common, where `p` is the share of each class in the group:

- **Gini**: `1 - sum of p**2`. It is 0 for a pure group and 0.5 for an even mix of two classes.
- **Entropy**: `-sum of p * log2(p)`. It is 0 for a pure group and 1 for an even mix of two classes. It counts how many yes or no questions you need on average to learn the class.

The quality of a cut is the impurity before minus the weighted mean of the impurities after. With entropy this is called **information gain**.

```python
def gini(labels):
    if not labels:
        return 0.0
    return 1 - sum((labels.count(c) / len(labels)) ** 2 for c in set(labels))


def best_split(values, labels):
    best = (0.0, None)
    ordered = sorted(set(values))
    for low, high in zip(ordered, ordered[1:]):
        cut = (low + high) / 2
        left = [y for x, y in zip(values, labels) if x <= cut]
        right = [y for x, y in zip(values, labels) if x > cut]
        after = (len(left) * gini(left) + len(right) * gini(right)) / len(labels)
        gain = gini(labels) - after
        if gain > best[0]:
            best = (gain, cut)
    return round(best[0], 3), best[1]


complaints = [0, 0, 1, 1, 2, 3, 3, 4]
age = [31, 58, 25, 44, 39, 52, 28, 47]
leaves = [0, 0, 0, 0, 1, 1, 1, 1]
print("before:", gini(leaves))
print("complaints:", best_split(complaints, leaves))
print("age:", best_split(age, leaves))
```

Output:
```text
before: 0.5
complaints: (0.5, 1.5)
age: (0.071, 26.5)
```

Complaints split the group perfectly at 1.5, so the tree asks this first. Then it repeats the search in each half until a stopping rule applies. The search is **greedy**: it takes the best question now and does not look ahead, so the whole tree is not always the best possible one.

For regression, the measure is the variance: a good cut makes the labels in each group similar.

### Why trees overfit

Without a limit, a tree grows until each leaf is pure, in the worst case one row for each leaf. It has then memorized the training data. These settings hold it back:

| Setting in scikit-learn | Meaning |
|---|---|
| `max_depth` | longest chain of questions |
| `min_samples_leaf` | least number of rows in a leaf |
| `max_leaf_nodes` | total number of leaves |
| `ccp_alpha` | cut back branches that gain too little (**pruning**) |

```python
import numpy as np
from sklearn.tree import DecisionTreeClassifier, export_text

rng = np.random.default_rng(2)
X = np.column_stack([rng.integers(0, 6, 3000), rng.uniform(18, 80, 3000)])
real = (X[:, 0] > 2) & (X[:, 1] < 50)
y = np.where(rng.uniform(size=3000) < 0.1, ~real, real).astype(int)

for depth in (2, None):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0)
    tree.fit(X[:2000], y[:2000])
    print("depth", tree.get_depth(), "leaves", tree.get_n_leaves(),
          "train", round(tree.score(X[:2000], y[:2000]), 2),
          "test", round(tree.score(X[2000:], y[2000:]), 2))

small = DecisionTreeClassifier(max_depth=2, random_state=0).fit(X[:2000], y[:2000])
print(export_text(small, feature_names=["complaints", "age"]))
```

Output:
```text
depth 2 leaves 4 train 0.91 test 0.88
depth 27 leaves 353 train 1.0 test 0.82
|--- complaints <= 2.50
|   |--- age <= 24.17
|   |   |--- class: 0
|   |--- age >  24.17
|   |   |--- class: 0
|--- complaints >  2.50
|   |--- age <= 50.11
|   |   |--- class: 1
|   |--- age >  50.11
|   |   |--- class: 0
```

Ten percent of the labels are wrong on purpose, so 0.90 is the best that is possible on new rows. The small tree finds the true rule. The free tree fits the wrong labels too, which helps on training rows and hurts on new ones. In the drawing, two leaves next to each other can have the same class. The tree made that split because one side is a little purer, although the prediction does not change.

### Good and bad sides

Trees need no scaling, they find interactions on their own, and a small one can be read by anybody. But they are unstable: a few changed rows can lead to a different first question and so to a different tree. Their predictions are steps, so a smooth line needs many splits. And a regression tree cannot predict outside the range that it saw, because a leaf only returns a mean of training labels.

### Exercise

A node has 6 rows of class A and 2 rows of class B. Compute its Gini impurity and its entropy.

### Solution

```python
from math import log2

shares = [6 / 8, 2 / 8]
print("gini", round(1 - sum(p**2 for p in shares), 3))
print("entropy", round(-sum(p * log2(p) for p in shares), 3))
```

Output:
```text
gini 0.375
entropy 0.811
```

Both lie between 0 and their maximum for an even mix. In practice the two measures lead to nearly the same trees.

### Key points

- A tree asks one question about one feature at each node and predicts from the training rows in the leaf.
- The best question lowers the weighted impurity the most.
- The search is greedy, and without limits the tree memorizes the training rows.
- Trees need no scaling and find interactions, but they are unstable and cannot extrapolate.

### Questions

Question: How does a decision tree decide where to split?
Answer: For every feature and every possible cut it computes how much the weighted impurity of the two groups falls, with Gini or entropy for classes and variance for numbers. It takes the cut with the largest gain and repeats this in each part.

Question: How do you stop a tree from overfitting?
Answer: I limit the depth or the number of leaves, demand a minimum number of rows in each leaf, or prune branches that gain too little. I choose the values by cross-validation. Averaging many trees in a forest is usually even better.

Question: Can a regression tree predict a price higher than any in the training data?
Answer: No. A leaf returns the mean of the training labels that fell into it, so the prediction stays inside the known range. For a trend that keeps rising, I use a linear model, or predict the change and not the level.

Question: What is the difference between Gini and entropy?
Answer: Both are zero for a pure group and largest for an even mix. Entropy comes from information theory and uses a logarithm, and Gini is a bit cheaper to compute. The resulting trees are nearly the same.

## Bagging and random forests
One deep tree has low bias and high variance: it fits the pattern, but also the chance details of its sample. If you could train many trees on different samples and average them, the chance details would cancel. This is the idea of the **random forest**, one of the most reliable models for tables.

### Bagging

You have only one sample, so you make new ones by the **bootstrap**: draw `n` rows from your `n` rows with replacement. Some rows appear twice or more, and some do not appear at all. Train one deep tree on each sample. For regression take the mean of the predictions, for classification take the mean of the probabilities or the vote. This is **bagging**, short for bootstrap aggregating.

```python
import numpy as np

rng = np.random.default_rng(0)
n = 10_000
sample = rng.integers(0, n, n)
print("share of rows in the sample:", round(len(set(sample.tolist())) / n, 3))
print("theory:", round(1 - (1 - 1 / n) ** n, 3))
```

Output:
```text
share of rows in the sample: 0.635
theory: 0.632
```

Each sample contains about 63 percent of the rows. The other 37 percent are **out of bag** for that tree.

### Why averaging works, and what limits it

If you average `B` predictions that are independent and each has the variance `v`, the variance of the mean is `v / B`. But trees trained on similar samples are similar. If the correlation between two trees is `r`, the variance of the mean is

```text
r * v + (1 - r) * v / B
```

With many trees the second part disappears, and the first stays. So to improve further, the trees must become less alike.

### The second trick: random features

If one feature is very strong, every tree asks about it first, and all trees look the same. A random forest lets each split choose only from a **random subset of the features**, for example the square root of their number. Single trees get a bit worse, but they differ more, and the average gets better.

```python
import numpy as np
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier

X, y = make_classification(
    n_samples=4000, n_features=20, n_informative=8, flip_y=0.05, random_state=1
)
X_train, X_test, y_train, y_test = X[:3000], X[3000:], y[:3000], y[3000:]

tree = DecisionTreeClassifier(random_state=0).fit(X_train, y_train)
print("one tree", round(tree.score(X_test, y_test), 2))
for size in (5, 50, 300):
    forest = RandomForestClassifier(size, oob_score=size > 20, random_state=0)
    forest.fit(X_train, y_train)
    line = f"{size} trees {forest.score(X_test, y_test):.2f}"
    if size > 20:
        line += f"  out of bag {forest.oob_score_:.2f}"
    print(line)
```

Output:
```text
one tree 0.84
5 trees 0.88
50 trees 0.90  out of bag 0.90
300 trees 0.91  out of bag 0.91
```

More trees make the result steadier and never make it systematically worse. They only cost time and memory. After some hundreds there is little to gain.

### A free validation score

Each row was not used by about a third of the trees. If you let only those trees predict it, you get an honest guess for every training row. The accuracy of these guesses is the **out-of-bag score**. It comes close to the test score above, without a separate validation set. It is not right for time series or grouped rows, because the bootstrap ignores order and groups.

### Settings that matter

| Setting | Effect | Hint |
|---|---|---|
| `n_estimators` | number of trees | as many as you can afford, often 200 to 500 |
| `max_features` | features per split | smaller means more different trees |
| `min_samples_leaf` | rows in a leaf | larger smooths, good with noisy labels |
| `max_depth` | depth | usually free; limit it to save memory |
| `n_jobs=-1` | use all cores | trees are independent, so they train in parallel |

A variant called **extremely randomized trees** also draws the cut points at random and often uses all rows. It is faster and sometimes just as good.

### What a forest tells you about features

`feature_importances_` adds up how much each feature lowered the impurity. It is quick, but it has a known fault: it favors features with many different values, even random numbers. For a serious answer, use permutation importance on held-out rows, which has its own lesson later.

### When to use it

A forest is a strong first model for a table: little tuning, no scaling, robust against outliers in the features. A well tuned boosting model is often a bit better. For very wide and sparse data, such as word counts, linear models are usually better and much faster. Like a single tree, a forest cannot predict beyond the range of the training labels.

### Exercise

The predictions of single trees have a variance of 4, and the correlation between two trees is 0.3. Compute the variance of the average of 10, 100 and 1000 trees. What is the limit?

### Solution

```python
def variance(trees, v=4.0, r=0.3):
    return r * v + (1 - r) * v / trees


for trees in (10, 100, 1000):
    print(trees, round(variance(trees), 3))
```

Output:
```text
10 1.48
100 1.228
1000 1.203
```

The limit is `0.3 * 4 = 1.2`. After 100 trees only a lower correlation helps, for example with a smaller `max_features`.

### Key points

- Bagging trains deep trees on bootstrap samples and averages them, which lowers the variance.
- Random features at each split make the trees less alike, so the average improves.
- More trees do not cause overfitting, they only stop helping.
- The out-of-bag score is a free estimate for independent rows.

### Questions

Question: What makes a random forest random, and why?
Answer: Each tree gets a bootstrap sample of the rows, and each split sees only a random subset of the features. Both make the trees different from each other. The average of different trees has a lower variance than any single one.

Question: Does a random forest overfit when you add more trees?
Answer: Not because of the number of trees. The average only becomes steadier and reaches a limit. It can still overfit in other ways, for example with very deep trees on noisy labels, and then a larger minimum leaf size helps.

Question: What is the out-of-bag score?
Answer: Each tree leaves out about 37 percent of the rows. Every row is predicted only by the trees that did not see it, and the score of these predictions estimates the result on new data. It needs no extra split, but it is wrong for time series and grouped data.

Question: Why can forests train in parallel, and boosting not in the same way?
Answer: The trees of a forest do not depend on each other. In boosting each tree fits the errors of all trees before it, so the trees must be built one after another. Only the work inside one tree can be shared.

## Gradient boosting from scratch
A forest builds many strong trees side by side and averages them. **Boosting** goes another way: it builds small, weak trees one after another, and each new tree repairs what the earlier ones still get wrong. On tables, this is very often the best model you can get.

### The idea in one loop

1. Start with a constant prediction, such as the mean.
2. Compute the residuals: truth minus current prediction.
3. Train a small tree to predict these residuals.
4. Add a fraction of its output, the **learning rate**, to the prediction.
5. Repeat from step 2.

```python
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.tree import DecisionTreeRegressor

rng = np.random.default_rng(1)
X = rng.uniform(0, 10, (500, 1))
y = np.sin(X[:, 0]) * 5 + rng.normal(0, 0.5, 500)

rate, guess, trees = 0.1, np.full(500, y.mean()), []
for step in range(1, 101):
    tree = DecisionTreeRegressor(max_depth=2, random_state=0).fit(X, y - guess)
    guess += rate * tree.predict(X)
    trees.append(tree)
    if step in (1, 10, 100):
        print("trees", step, "error", round(float(((y - guess) ** 2).mean()), 2))

new = np.array([[2.0]])
own = y.mean() + sum(rate * float(tree.predict(new)[0]) for tree in trees)
library = GradientBoostingRegressor(
    n_estimators=100, learning_rate=0.1, max_depth=2, random_state=0
).fit(X, y)
print("own", round(own, 2), "library", round(float(library.predict(new)[0]), 2))
```

Output:
```text
trees 1 error 10.0
trees 10 error 3.84
trees 100 error 0.19
own 4.77 library 4.77
```

Twenty lines give the same answer as the library. A tree of depth 2 can only say four different values, but a sum of 100 of them draws a smooth wave.

### Why "gradient"

For the squared error, the residual is the direction in which the prediction must move, up to a factor: it is minus the gradient of the loss with respect to the prediction. For another loss, you fit each tree to minus the gradient of that loss. So it is gradient descent, but the steps are trees and not changes of weights. For classification, the trees predict scores in log odds, the loss is the log loss, and the "residual" is `label - probability`. For ranking or quantiles, only the loss changes.

### Modern libraries

XGBoost, LightGBM, CatBoost and `HistGradientBoosting` in scikit-learn share these improvements:

- **Histograms**: numeric features are sorted into at most a few hundred bins, so finding a cut is much faster.
- **Second derivatives**: they use the curvature of the loss for better leaf values.
- **Penalties** on leaf values and on the number of leaves.
- **Missing values**: each split learns to which side the gaps go.
- **Categories** can be handled without one-hot encoding.

They grow trees in different ways. XGBoost grows level by level by default, LightGBM splits the leaf with the largest gain, and CatBoost uses the same question across a whole level. The results are often close, so choose by speed, features and what your team knows.

### Too many trees do hurt

In a forest, more trees are harmless. In boosting, each tree fits what is left, and at some point only noise is left. Therefore watch the validation error and stop.

```python
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor

rng = np.random.default_rng(5)
X = rng.uniform(0, 10, (300, 3))
y = np.sin(X[:, 0]) * 3 + rng.normal(0, 1.5, 300)
X_new = rng.uniform(0, 10, (2000, 3))
y_new = np.sin(X_new[:, 0]) * 3 + rng.normal(0, 1.5, 2000)

model = GradientBoostingRegressor(n_estimators=800, max_depth=3, random_state=0)
model.fit(X, y)
errors = [((p - y_new) ** 2).mean() for p in model.staged_predict(X_new)]
print("the best number is below 200:", int(np.argmin(errors)) + 1 < 200)
for count in (10, 50, 800):
    train = ((list(model.staged_predict(X))[count - 1] - y) ** 2).mean()
    print(f"{count} train {train:.2f} new {errors[count - 1]:.2f}")
```

Output:
```text
the best number is below 200: True
10 train 2.27 new 3.06
50 train 1.10 new 2.60
800 train 0.01 new 3.24
```

With 800 trees, the training error is almost zero and the error on new rows is clearly worse than with 50. **Early stopping** automates this: hold back some rows, and stop when their error has not improved for, say, 50 trees.

### Settings that matter

| Setting | Hint |
|---|---|
| learning rate | 0.03 to 0.1; smaller needs more trees |
| number of trees | set it high and let early stopping decide |
| depth or leaves | 3 to 8 levels, or 15 to 127 leaves |
| rows per leaf | raise it for noisy or small data |
| share of rows and columns per tree | 0.6 to 0.9 adds variety and speed |

### Compared with a forest

| Question | Random forest | Boosting |
|---|---|---|
| Trees | deep, independent | small, one after another |
| Mainly lowers | variance | bias |
| More trees | harmless | can overfit |
| Tuning | little | more, and worth it |
| Noisy labels | robust | more sensitive |

### Exercise

The labels are `[10, 20, 30]`, the first guess is the mean, and the learning rate is 0.5. A stump, which is a tree with one question, separates the first row from the other two. Compute the predictions after this one tree.

### Solution

The mean is 20, so the residuals are -10, 0 and 10. The left leaf returns -10, and the right leaf returns the mean of 0 and 10, which is 5. With the rate 0.5, the predictions are `20 - 5 = 15` for the first row and `20 + 2.5 = 22.5` for the other two. The next tree would start from the residuals -5, -2.5 and 7.5.

### Key points

- Boosting adds small trees one by one, and each fits the current errors.
- It is gradient descent on the predictions, so other losses work the same way.
- The learning rate and the number of trees belong together: a small rate needs more trees.
- Too many trees overfit, so use early stopping on held-out rows.

### Questions

Question: How does boosting differ from bagging?
Answer: Bagging trains strong models independently on random samples and averages them, which lowers the variance. Boosting trains weak models one after another, each on the errors of the sum so far, which mainly lowers the bias. So extra trees are harmless in bagging but can overfit in boosting.

Question: What does the word gradient mean in gradient boosting?
Answer: Each new tree is fitted to the negative gradient of the loss with respect to the current predictions. For squared error this is the residual. So adding trees is like taking gradient descent steps in the space of predictions.

Question: You lower the learning rate from 0.1 to 0.02. What else must you change?
Answer: Each tree now contributes less, so I need about five times as many trees. I set a high maximum and let early stopping find the number. Training is slower, and the result is often a little better.

Question: When would you choose a random forest over boosting?
Answer: When I need a good model with little tuning, when the labels are very noisy, or when parallel training matters. If the last bit of quality counts and I have time to tune with a clean validation set, I take boosting.

## Tuning hyperparameters without fooling yourself
Every model has settings that training does not find: the depth of a tree, the learning rate, the strength of a penalty. Good values matter, but tuning has a danger. The more you try, the more you adapt to your validation rows. This lesson shows how to search well and how to report honestly.

### Before you tune

Order matters more than people think. A better feature or cleaner labels usually win more than the perfect depth. So first build a sound pipeline with default settings and a trustworthy validation. Tune at the end.

### Ways to search

- **By hand**: change one setting, look at the training and validation score, and use the ideas of bias and variance. Good for learning what matters.
- **Grid search**: try all combinations of given values. With 5 settings of 4 values each, that is 1024 runs. Fine for one or two settings.
- **Random search**: draw combinations at random. With the same budget it tests more different values of each setting. Since usually only a few settings matter, this is mostly better than a grid.
- **Bayesian optimization**: a small model learns from past trials which region looks promising and suggests the next one. It saves runs when each is expensive. Optuna is a common library for it.
- **Successive halving**: start many settings with little data or few trees, drop the worse half, and give the rest more.

Search on a **logarithmic scale** for settings that act by factors, such as a learning rate or a penalty: 0.001, 0.01 and 0.1 deserve equal attention.

```python
import numpy as np
from scipy.stats import loguniform, randint
from sklearn.datasets import make_classification
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import RandomizedSearchCV, train_test_split

X, y = make_classification(
    n_samples=2000, n_features=15, n_informative=6, flip_y=0.1, random_state=3
)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)

search = RandomizedSearchCV(
    HistGradientBoostingClassifier(max_iter=60, random_state=0),
    {
        "learning_rate": loguniform(0.01, 0.5),
        "max_leaf_nodes": randint(4, 40),
        "min_samples_leaf": randint(5, 60),
    },
    n_iter=12, cv=3, scoring="roc_auc", random_state=0,
)
search.fit(X_train, y_train)
scores = search.cv_results_["mean_test_score"]
print("trials:", len(scores))
print("worst", round(scores.min(), 2), "best", round(scores.max(), 2))
print("on test:", round(search.score(X_test, y_test), 2))
```

Output:
```text
trials: 12
worst 0.92 best 0.94
on test: 0.93
```

`loguniform` draws equally from each power of ten. `search` behaves like a model: after the search, it is trained again on all training rows with the best settings, so `search.predict` works directly.

### Tune the whole pipeline

Preparation steps have settings too. Put everything into a pipeline and name a setting as `step__setting`, with two underscores. Then each fold fits its own scaler, and there is no leakage.

```python
from sklearn.datasets import load_breast_cancer
from sklearn.feature_selection import SelectKBest
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
pipe = Pipeline([
    ("scale", StandardScaler()),
    ("select", SelectKBest()),
    ("model", LogisticRegression()),
])
grid = {"select__k": [2, 10, 30], "model__class_weight": [None, "balanced"]}
search = GridSearchCV(pipe, grid, cv=5, scoring="roc_auc").fit(X, y)
table = search.cv_results_
for k in (2, 10, 30):
    best = max(s for s, p in zip(table["mean_test_score"], table["params"])
               if p["select__k"] == k)
    print("k", k, "AUC", round(best, 3))
```

Output:
```text
k 2 AUC 0.983
k 10 AUC 0.987
k 30 AUC 0.995
```

Look at the whole table and not only at the winner. If the scores differ by less than the spread between folds, the setting does not matter, and you take the simpler or faster value. If the best value lies at the edge of your range, widen the range.

### The winner's luck

The best of many trials is partly lucky, so its validation score is too high. The more trials, the larger this effect. Three habits protect you:

1. Keep a test set that no trial ever sees, and use it once.
2. Write down how many trials you ran, and report the test score, not the search score.
3. For small tables, use nested cross-validation.

A last trap: with early stopping, the rows that decide when to stop must come from the training part of the fold. If they are the same rows that you report, the number is again too good.

### Exercise

You have three settings. A grid with 5 values each and 5 folds is planned. How many training runs does it need? One run takes 30 seconds, and you have one hour on one machine. Suggest a better plan.

### Solution

The grid needs `5 * 5 * 5 * 5 = 625` runs, which is more than 5 hours. One hour allows 120 runs. With random search and 3 folds you can test 40 combinations, and each setting gets up to 40 different values and not only 5. Then I take the best region, run 5 folds for the top three settings if there is time, and check the winner once on the test set.

### Key points

- Fix data, features and validation first, and tune last.
- Random search beats a grid when only some settings matter. Use log scales for rates and penalties.
- Tune the whole pipeline, so that preparation is fitted inside each fold.
- The best score of a search is too optimistic. Report a score on untouched rows.

### Questions

Question: Why is random search often better than grid search?
Answer: Usually only a few settings matter. A grid repeats the same few values of the important setting again and again, while random search tries a new value in every run. With the same budget it covers the important direction much better.

Question: Which hyperparameters of a boosting model do you tune first?
Answer: I fix a moderate learning rate, let early stopping choose the number of trees, and tune the depth or number of leaves and the minimum rows in a leaf. Then I try sampling of rows and columns. At the end I lower the learning rate and allow more trees.

Question: Your search tested 500 settings, and the best validation AUC is 0.91. What do you report?
Answer: Not that number, because the best of 500 is partly luck. I train the chosen setting on the training data, score it once on the untouched test set, and report that together with an interval and the number of trials.
