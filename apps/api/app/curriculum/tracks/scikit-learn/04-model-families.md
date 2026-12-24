---
title: The main models in daily use
level: intermediate
---

## Linear models and their penalties
A linear model gives each column a weight, adds everything up and adds a constant. It is fast, needs little data and can be explained. For wide tables, such as text, it is often hard to beat. scikit-learn has many linear models, and they differ in two things: what they predict and how they keep the weights small.

### For numbers

`LinearRegression` finds the weights with the smallest squared error. It has no setting to limit the weights. If columns are nearly copies of each other, the weights become huge with opposite signs, and small changes in the data change them completely. A **penalty** on large weights fixes that.

- `Ridge` adds `alpha` times the sum of squared weights. It shrinks all weights and shares the effect among similar columns.
- `Lasso` adds `alpha` times the sum of absolute weights. It sets many weights to exactly 0, so it also selects columns.
- `ElasticNet` mixes both with `l1_ratio`.

```python
import numpy as np
from sklearn.linear_model import Lasso, LinearRegression, Ridge

rng = np.random.default_rng(0)
a = rng.normal(size=60)
X = np.column_stack([a, a + rng.normal(0, 0.01, 60), rng.normal(size=60)])
y = 3 * a + rng.normal(0, 0.5, 60)          # third column has no effect
for model in (LinearRegression(), Ridge(alpha=1.0), Lasso(alpha=0.1)):
    model.fit(X, y)
    print(f"{type(model).__name__:17}", model.coef_.round(2))
```

Output:
```text
LinearRegression  [ 7.02 -3.92  0.04]
Ridge             [1.56 1.52 0.04]
Lasso             [2.98 0.   0.  ]
```

The first two columns are nearly equal, and the true total effect is 3. Without a penalty the weights are absurd. Ridge splits the effect. Lasso keeps one of the two and removes the useless third column.

`RidgeCV` and `LassoCV` find `alpha` with built-in cross-validation, which is faster than a grid search. Scale the columns first, because the penalty compares the sizes of weights.

### For classes

`LogisticRegression` turns the weighted sum into a probability. For more than two classes it uses softmax. It has a penalty by default, which surprises people from statistics: weights are smaller than in a textbook formula.

How you write the strength of the penalty depends on the version:

| Version | Strength | L1 penalty | No penalty |
|---|---|---|---|
| 1.10 and later | `alpha`, larger is stronger | `l1_ratio=1` | `alpha=0` |
| before 1.10 | `C`, **smaller** is stronger | `penalty="l1"` with `solver="saga"`; since 1.8 also `l1_ratio=1` | `C=np.inf` |

`alpha` equals `1 / C`. In 1.10 the old `C` still works and gives a warning. Support vector machines still use `C`. In interviews you will be asked about `C`, so remember: a small `C` means strong regularization.

```python
import numpy as np
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_breast_cancer(return_X_y=True)
for alpha, l1 in ((1, 0), (100, 0), (10, 1)):
    model = make_pipeline(
        StandardScaler(), LogisticRegression(alpha=alpha, l1_ratio=l1)
    )
    score = cross_val_score(model, X, y, cv=5).mean()
    used = np.count_nonzero(model.fit(X, y)[-1].coef_)
    print(f"alpha {alpha:3} l1 {l1}: accuracy {score:.3f}, {used} of 30 used")
```

Output:
```text
alpha   1 l1 0: accuracy 0.981, 30 of 30 used
alpha 100 l1 0: accuracy 0.949, 30 of 30 used
alpha  10 l1 1: accuracy 0.968, 8 of 30 used
```

The last model needs only a few columns and is almost as good.

The message "lbfgs failed to converge" means that the search for the best weights stopped too early. Scale the columns first, and raise `max_iter` second.

### Other members of the family

- `SGDClassifier` and `SGDRegressor` learn row by row. They handle millions of rows and data that arrives in parts, but need scaling and more tuning.
- `HuberRegressor` pays less attention to outliers in the target.
- `QuantileRegressor` predicts a quantile, for example the value that is not passed in 90 percent of cases.
- `PoissonRegressor` fits counts, such as calls per hour, and never predicts below zero.

### When a linear model is not enough

It cannot find curves or combined effects unless you give it columns for them, such as squares, products, bins or splines. If a tree-based model is much better on the same data, such effects exist. Then add features or change the model.

### Exercise

A logistic regression on 30 customers and 200 columns has a training accuracy of 1.0 and a test accuracy of 0.6. In which direction do you change `alpha`, or `C` in older versions, and what else can you try?

### Solution

There are more columns than rows, so the model can fit anything. Use a stronger penalty: a larger `alpha`, which is a smaller `C`. Try `l1_ratio=1` to keep only a few columns, and choose the strength with cross-validation. With only 30 customers all scores will vary a lot, so more data matters most.

### Key points

- Ridge shrinks weights, Lasso sets many to zero, ElasticNet does both.
- Similar columns without a penalty give huge unstable weights.
- `LogisticRegression` has a penalty by default: larger `alpha` or smaller `C` is stronger.
- Scale before a linear model with a penalty.
- A convergence warning usually means unscaled columns.

### Questions

Question: What is the difference between ridge and lasso?
Answer: Ridge penalizes squared weights, so all of them shrink and similar columns share the effect. Lasso penalizes absolute weights, so many become exactly zero and columns are selected. Among similar columns lasso keeps one more or less by chance, so its choice can change with the data.

Question: What does the parameter C mean in logistic regression, and what replaced it?
Answer: `C` is the inverse of the strength of the penalty: a small value means strong regularization. Since version 1.10 there is `alpha`, which is `1 / C`, so larger means stronger, as in ridge.

Question: You get a warning that lbfgs did not converge. What do you do?
Answer: First I scale the features, because very different sizes make the problem hard to solve. If the warning stays, I raise `max_iter` or use a stronger penalty. Ignoring it means using weights that are not final.

Question: Can you read the weights of a linear model as importance?
Answer: Only if the columns have the same scale, and even then with care. Correlated columns share or trade weights, so a single weight may be small although the information matters. A weight describes the model, not a cause.

## Trees and random forests
A decision tree asks a series of questions about single columns, such as "visits above 3?", and gives an answer at the end of each path. Trees find combined effects by themselves, need no scaling and handle mixed columns. A single tree is unstable, though. Many trees together are one of the most reliable models for tables.

### Control a single tree

Without limits a tree grows until each end, called a **leaf**, is pure, and it learns the noise too. The important limits are:

| Setting | Effect |
|---|---|
| `max_depth` | the number of questions on a path |
| `min_samples_leaf` | each leaf needs at least this many rows; a good general brake |
| `max_leaf_nodes` | grows the most useful splits first, up to this number |
| `ccp_alpha` | cuts back branches that gain too little |

```python
from sklearn.datasets import load_iris
from sklearn.tree import DecisionTreeClassifier, export_text

iris = load_iris(as_frame=True)
X = iris.data[["petal length (cm)", "petal width (cm)"]]
tree = DecisionTreeClassifier(max_depth=2, random_state=0).fit(X, iris.target)
print(export_text(tree, feature_names=["length", "width"], decimals=2))
score = round(tree.score(X, iris.target), 3)
print("leaves:", tree.get_n_leaves(), "score:", score)
```

Output:
```text
|--- width <= 0.80
|   |--- class: 0
|--- width >  0.80
|   |--- width <= 1.75
|   |   |--- class: 1
|   |--- width >  1.75
|   |   |--- class: 2

leaves: 3 score: 0.96
```

You can show these rules to anyone. That is the strength of a small tree.

A regression tree predicts the mean of the training rows in a leaf. So its curve has steps, and it can never predict beyond the range of the training targets. The same is true for forests and boosted trees. If prices rise each year, a tree model stays at the old maximum.

### Many trees

A **random forest** trains each tree on a random draw of the rows with repetition, called a **bootstrap** sample, and lets it look at only a random part of the columns at each split. The trees make different mistakes, and the mean of their answers is much steadier.

```python
from sklearn.datasets import make_classification
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.model_selection import cross_val_score
from sklearn.tree import DecisionTreeClassifier

X, y = make_classification(
    n_samples=1500, n_features=20, n_informative=8, flip_y=0.05, random_state=0
)
for model in (
    DecisionTreeClassifier(random_state=0),
    RandomForestClassifier(n_estimators=200, random_state=0),
    ExtraTreesClassifier(n_estimators=200, random_state=0),
):
    score = cross_val_score(model, X, y, cv=5).mean()
    print(f"{type(model).__name__:23} {score:.3f}")
```

Output:
```text
DecisionTreeClassifier  0.836
RandomForestClassifier  0.913
ExtraTreesClassifier    0.920
```

`ExtraTreesClassifier` also draws the cut points at random, which makes the trees even more different and the training faster.

### Settings of a forest

- `n_estimators`: more trees never overfit more. They only cost time and memory. A few hundred are enough.
- `max_features`: how many columns each split may look at. Smaller values make the trees more different. The defaults are the square root of the number of columns for classes and all columns for numbers, so try 0.3 to 0.5 for regression.
- `min_samples_leaf`: 1 by default. Values of 3 to 20 make the model smaller and often a bit better on noisy data.
- `n_jobs=-1`: trees are independent, so all cores can work.

Each tree leaves out about a third of the rows. They can serve as test rows for this tree. With `oob_score=True` you get this **out-of-bag** score in `oob_score_`, a cheap check without cross-validation. It is not honest if rows belong to groups.

### Probabilities and size

The probability of a forest is the mean over the trees, so it seldom reaches 0 or 1. Calibrate it if you need exact values. Fully grown trees on large data can make a saved model of several gigabytes. `min_samples_leaf` and `max_depth` shrink it a lot.

### Exercise

A forest for house prices predicts well for normal houses but always too low for the most expensive ones. Explain why, and give two ideas.

### Solution

Each prediction is a mean of training targets in a leaf, and leaves at the upper end mix expensive with less expensive houses. So extremes are pulled toward the middle, and values above the training maximum are impossible. Ideas: train on the logarithm of the price or on the price per square meter and multiply afterwards, and add more examples of expensive houses. A linear model on top of the same features can also go beyond the known range.

### Key points

- Limit single trees, with `min_samples_leaf` or `max_depth`, or they learn noise.
- A forest averages many different trees and works well with default settings.
- More trees cost time but do not cause overfitting.
- Tree models cannot predict outside the range of the training targets.
- The out-of-bag score is a cheap check for independent rows.

### Questions

Question: Why is a random forest better than a single tree?
Answer: A deep tree changes a lot when the data changes a little. A forest trains many trees on different rows and columns, so their errors differ, and averaging cancels much of them. The bias stays about the same and the variance falls.

Question: Does a random forest overfit if you add more trees?
Answer: No, the average only becomes more stable. It can still overfit through trees that are too deep for noisy data. The brake for that is a larger `min_samples_leaf` or a limited depth.

Question: What is the out-of-bag score?
Answer: Each tree is trained on a random draw that leaves out about 37 percent of the rows. For each row, the trees that have not seen it vote, and this gives a test score without a separate split. It is misleading when rows are not independent.

Question: Do trees need scaled features?
Answer: No. A split asks whether a value is above a cut, and scaling does not change the order of the values. That is one reason why tree models need little preparation.

## Gradient boosting with HistGradientBoosting
On most tables with some thousand rows or more, **gradient boosting** gives the best results of all classic models. It builds small trees one after another. Each new tree learns the errors that are left, and its answer is added with a small factor. scikit-learn has a fast version that sorts each column into at most 255 bins first: `HistGradientBoostingClassifier` and `HistGradientBoostingRegressor`.

### Why it is convenient

It takes tables nearly as they are: no scaling, missing values are allowed, and category columns are used directly.

```python
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split

rng = np.random.default_rng(0)
n = 4000
table = pd.DataFrame(
    {
        "km": rng.uniform(1, 20, n),
        "hour": rng.integers(8, 22, n),
        "city": pd.Categorical(rng.choice(["Lima", "Oslo", "Pune"], n)),
    }
)
rush = table["hour"].between(17, 19) & (table["city"] == "Pune")
minutes = 8 + 2 * table["km"] + 15 * rush + rng.normal(0, 3, n)
table.loc[rng.random(n) < 0.1, "km"] = np.nan

X_train, X_test, y_train, y_test = train_test_split(table, minutes, random_state=0)
model = HistGradientBoostingRegressor(random_state=0).fit(X_train, y_train)
print("used as category:", model.is_categorical_.tolist())
known = X_test["km"].notna()
for name, rows in (("km known", known), ("km missing", ~known)):
    error = mean_absolute_error(y_test[rows], model.predict(X_test[rows]))
    print(f"{name:11} error {error:.1f} minutes")
```

Output:
```text
used as category: [False, False, True]
km known    error 2.6 minutes
km missing  error 9.9 minutes
```

The rule "slow only in Pune from 17 to 19" combines two columns, and the trees found it. Where the distance is known, the error is close to 2.4, the part that is pure noise. By default, columns with the pandas type `category` are treated as categories. The number of values per column is limited to 255, so group rare ones first.

### The settings that matter

| Setting | Default | Advice |
|---|---|---|
| `learning_rate` | 0.1 | smaller is often better, but needs more trees |
| `max_iter` | 100 | the number of trees; set it high and use early stopping |
| `max_leaf_nodes` | 31 | size of each tree; smaller for little data |
| `min_samples_leaf` | 20 | larger for noisy data |
| `l2_regularization` | 0 | try 0.1 to 10 |
| `max_features` | 1.0 | part of the columns at each split; 0.5 can help |

Unlike in a forest, too many trees **do** overfit, because each one keeps correcting the training errors, noise included. **Early stopping** holds back a part of the training rows and stops when the score there no longer improves:

```python
from sklearn.datasets import make_classification
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import log_loss
from sklearn.model_selection import train_test_split

X, y = make_classification(
    n_samples=1500, n_informative=8, flip_y=0.1, random_state=0
)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)
for stop in (False, True):
    model = HistGradientBoostingClassifier(
        max_iter=200, learning_rate=0.2, max_leaf_nodes=15,
        early_stopping=stop, random_state=0,
    ).fit(X_train, y_train)
    loss = log_loss(y_test, model.predict_proba(X_test))
    print("early stopping", stop, "trees", model.n_iter_, "loss", round(loss, 3))
```

Output:
```text
early stopping False trees 200 loss 0.669
early stopping True trees 39 loss 0.356
```

The second model stopped after a fraction of the trees and has about half the loss. The default `"auto"` turns early stopping on only above 10,000 rows. The held-back part is chosen at random, so with groups or time do it yourself: `fit` accepts `X_val` and `y_val` since version 1.7.

### Other losses and constraints

- `loss="poisson"` for counts, `loss="absolute_error"` if outliers should count less.
- `loss="quantile", quantile=0.9` predicts a value that is not passed in 90 percent of cases. Two models, for 0.1 and 0.9, give a range.
- `monotonic_cst={"km": 1}` forces the prediction to rise with the distance and never fall. This protects against strange results in thin data and makes the model easier to defend.

### The older class and other libraries

`GradientBoostingClassifier` is the exact version without bins. It is fine for small data and slow above some ten thousand rows. Outside of scikit-learn, XGBoost, LightGBM and CatBoost use the same idea. They have classes with `fit` and `predict`, so they work in pipelines and searches. They add training on a graphics card and more options. The quality is usually close, so start with what you have installed.

### Exercise

Your boosted model has a training loss of 0.02 and a test loss of 0.55. Which three changes do you try first, and what do you expect?

### Solution

The model overfits strongly. First, turn on early stopping with a high `max_iter`, so that the number of trees fits the data. Second, make the trees weaker: `max_leaf_nodes=15` or `min_samples_leaf=50`. Third, lower the learning rate to 0.05, together with early stopping, so that it can take more and finer steps. The training loss will rise, and the test loss should fall. If it does not, check whether the test rows differ from the training rows.

### Key points

- Boosting adds small trees that correct the remaining error; it is the strongest default for tables.
- The histogram version accepts missing values and categories without preparation.
- Too many trees overfit, so use early stopping.
- Tune the learning rate together with the number of trees, then the size of the trees.
- Quantile loss gives ranges, and monotonic constraints keep predictions sensible.

### Questions

Question: What is the difference between a random forest and gradient boosting?
Answer: A forest trains deep trees independently and averages them, which lowers variance. Boosting trains small trees one after another, each on the remaining error, which lowers bias. Boosting is often more accurate, needs more tuning, and can overfit with too many trees.

Question: Why is the histogram version so much faster?
Answer: It first sorts the values of each column into at most 255 bins. To find a split, it only has to compare the bin borders and not every distinct value. The loss in accuracy is usually tiny.

Question: How do you choose the number of trees in boosting?
Answer: I set a high maximum and use early stopping on validation rows. A smaller learning rate needs more trees, so I fix the rate first. For time series I choose the validation rows by date and not at random.

Question: How would you predict a range and not a single number with scikit-learn?
Answer: I train two boosted models with quantile loss, for example for 0.1 and 0.9. About 80 percent of the true values should lie between the two predictions. I check this share on test data, because it is often a bit too small.

## Neighbors, support vectors and naive Bayes
Three older families are still worth knowing. Each is strong in a certain corner, and interviewers like them, because they show whether you understand distance, margins and probability.

### Nearest neighbors

`KNeighborsClassifier` stores the training rows. For a new row it finds the `n_neighbors` closest ones and lets them vote. There is almost no training, and all work happens in `predict`.

- A small number of neighbors follows every detail, a large one smooths.
- `weights="distance"` lets closer rows count more.
- Scaling is required, and useless columns hurt, because they add noise to each distance. With hundreds of columns all distances become similar.
- Prediction gets slower with more rows. For large vector collections, special search libraries are the better tool.

`NearestNeighbors` finds the neighbors without a target, which is useful for "show me similar products".

### Support vector machines

An **SVM** looks for the border with the widest empty strip between the classes, the **margin**. Only the rows at the strip matter; they are the **support vectors**. With a **kernel**, the border can be curved: the model measures similarity to its support vectors in place of using the columns directly.

```python
from sklearn.datasets import make_moons
from sklearn.model_selection import cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC, LinearSVC

X, y = make_moons(n_samples=600, noise=0.25, random_state=0)
models = {
    "linear border": LinearSVC(),
    "svm rbf": SVC(C=1.0, gamma="scale"),
    "svm rbf, gamma 200": SVC(C=1.0, gamma=200),
    "15 neighbors": KNeighborsClassifier(15),
}
for name, model in models.items():
    score = cross_val_score(make_pipeline(StandardScaler(), model), X, y, cv=5)
    print(f"{name:19} {score.mean():.3f}")
```

Output:
```text
linear border       0.882
svm rbf             0.927
svm rbf, gamma 200  0.875
15 neighbors        0.938
```

Two settings decide everything for the `rbf` kernel. `C` says how much a wrong row costs: large values bend the border around single rows. `gamma` says how far the influence of a support vector reaches: a large value makes tiny islands around each one, which is overfitting. Tune both together on a log scale, for example from 0.01 to 100.

`SVC` compares pairs of rows, so time grows at least with the square of their number. Above some ten thousand rows use `LinearSVC` or `SGDClassifier`, or add `Nystroem`, which creates columns that imitate a kernel. `SVC` has no natural probabilities. The option `probability=True` is deprecated since version 1.9. Wrap the model in `CalibratedClassifierCV`, or use `decision_function` when you need only an order.

### Naive Bayes

Naive Bayes counts how often each value appears in each class and multiplies the chances, as if all columns were independent. This assumption is almost never true, and the ranking is still often good. It trains in one pass and works with few examples.

| Class | Data |
|---|---|
| `MultinomialNB`, `ComplementNB` | word counts; the second is better for uneven classes |
| `BernoulliNB` | 0 and 1 columns |
| `GaussianNB` | numbers with roughly normal spread |
| `CategoricalNB` | categories coded as whole numbers |

```python
import numpy as np
from sklearn.naive_bayes import MultinomialNB

words = ["free", "winner", "meeting", "report"]
counts = np.array([[3, 1, 0, 0], [2, 2, 0, 1], [0, 0, 2, 1], [0, 0, 1, 3]])
label = ["spam", "spam", "work", "work"]
model = MultinomialNB(alpha=1.0).fit(counts, label)
print(np.exp(model.feature_log_prob_).round(2))
print(model.predict([[1, 0, 1, 0]]), model.predict_proba([[1, 0, 1, 0]]).round(2))
```

Output:
```text
[[0.46 0.31 0.08 0.15]
 [0.09 0.09 0.36 0.45]]
['spam'] [[0.52 0.48]]
```

"winner" never appears in a work mail. Without a correction its chance would be 0, and a single such word would rule out the class completely. `alpha=1.0` adds one imaginary count to each word. This is called **smoothing**.

### Choose between them

- Few rows, clean numeric columns, a curved border: SVM with the `rbf` kernel.
- Text with little data, or a very fast baseline: naive Bayes, or a linear model.
- "Find similar rows", or explanations by example: nearest neighbors.
- A normal business table with mixed columns: none of these first. Start with a linear model and boosting.

### Exercise

You have 200,000 rows with 30 numeric columns. A colleague starts an `SVC` search with 50 combinations, and it does not end. Explain and suggest something better.

### Solution

The time of `SVC` grows at least with the square of the number of rows, and the search multiplies it by 50 combinations and 5 folds. Use `HistGradientBoostingClassifier`, which handles this size in seconds. If the kernel idea is important, build `make_pipeline(StandardScaler(), Nystroem(n_components=300), LinearSVC())`, whose time grows only in proportion to the rows. For a first impression of the settings, search on 5,000 random rows.

### Key points

- Neighbors: no training, slow prediction, needs scaling and few useful columns.
- SVM: tune `C` and `gamma` together; not for very many rows.
- Naive Bayes: fast, good for text, with poor probabilities.
- Smoothing keeps a word that was never seen from ruling out a class.

### Questions

Question: What do C and gamma do in an SVM with rbf kernel?
Answer: `C` is the price for rows on the wrong side: a small value gives a smoother border, a large one follows the training rows. `gamma` sets how local the influence of each support vector is. High values of both lead to overfitting, so I search them together on a log scale.

Question: Why does k-nearest neighbors get worse with many features?
Answer: In many dimensions the distances between rows become similar, so "nearest" means little. Useless columns add noise to the distance as well. Feature selection or a projection to fewer dimensions helps, or another model.

Question: Why is naive Bayes called naive, and why does it still work?
Answer: It assumes that features are independent within a class, which is rarely true. The decision only needs the right order of the classes and not exact probabilities, and this order is often correct. The probabilities themselves are usually too extreme.

Question: What is Laplace smoothing in naive Bayes?
Answer: A small count is added to each value, so nothing has a probability of exactly zero. Otherwise one word that never appeared with a class in training would make the class impossible, whatever the other words say.

## Combine models and handle several outputs
Sometimes one model is not enough: two good models make different mistakes, or a row needs several answers at once. scikit-learn has wrappers for both. They are estimators too, so they work in pipelines and searches.

### Vote and stack

`VotingClassifier` asks several models. With `voting="hard"` each has one vote. With `voting="soft"` the probabilities are averaged, which is usually better if they are reasonable. `VotingRegressor` averages numbers.

`StackingClassifier` goes further. It trains a small final model that learns how much to trust each of the others. The final model learns from cross-validated predictions, so that it sees how the others do on rows they have not learned.

```python
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier, StackingClassifier
from sklearn.ensemble import VotingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

X, y = make_classification(
    n_samples=1000, n_informative=6, flip_y=0.05, random_state=4
)
forest = RandomForestClassifier(n_estimators=50, random_state=0)
svm = make_pipeline(StandardScaler(), SVC())
linear = make_pipeline(StandardScaler(), LogisticRegression())
members = [("forest", forest), ("svm", svm), ("linear", linear)]
models = dict(members)
models["vote"] = VotingClassifier(members)
models["stack"] = StackingClassifier(members, final_estimator=LogisticRegression())
for name, model in models.items():
    print(f"{name:7} {cross_val_score(model, X, y, cv=5).mean():.3f}")
```

Output:
```text
forest  0.808
svm     0.799
linear  0.755
vote    0.793
stack   0.811
```

Voting is even worse than the best single model here, because a weak member pulls the average down. Stacking gains a little, and this is typical. You pay with training time, slower answers, and a model that is harder to explain and to repair. Combining helps most when the members are different in kind and about equally good. In a competition a tenth of a percent matters. In a product it seldom does.

`BaggingClassifier` trains copies of one model on random parts of the data, which helps unstable models. `AdaBoostClassifier` is an early kind of boosting that raises the weight of rows that were wrong. You will meet both more in interviews than in projects.

### More than two classes

Most classifiers handle several classes without any help. For the others there are two schemes:

- **One against the rest**, `OneVsRestClassifier`: one model per class. The highest score wins. Ten classes need 10 models.
- **One against one**, `OneVsOneClassifier`: one model per pair. Ten classes need 45 models, each on little data. `SVC` does this inside.

To sum up precision, recall or F1 over classes, choose an average. `average="macro"` gives each class the same weight, `"weighted"` weights by the number of rows, and `"micro"` counts all rows together. If rare classes matter, report macro and the table for each class.

### Several answers per row

- **Multilabel**: any number of tags is true at once, for example the topics of an article. The target is a table of 0 and 1, which `MultiLabelBinarizer` creates from lists of tags.
- **Multioutput**: several targets, for example height and weight.

```python
from sklearn.multiclass import OneVsRestClassifier
from sklearn.naive_bayes import MultinomialNB
from sklearn.preprocessing import MultiLabelBinarizer

tags = [["food"], ["food", "travel"], ["travel"], ["money"], ["money", "travel"]]
#  words: rice, train, bank
X = [[3, 0, 0], [2, 2, 0], [0, 3, 0], [0, 0, 3], [0, 2, 2]]
binarizer = MultiLabelBinarizer()
Y = binarizer.fit_transform(tags)
print(binarizer.classes_.tolist(), Y.tolist())

model = OneVsRestClassifier(MultinomialNB()).fit(X, Y)
guess = model.predict([[2, 2, 0], [0, 0, 4]])
print(binarizer.inverse_transform(guess))
```

Output:
```text
['food', 'money', 'travel'] [[1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [0, 1, 1]]
[('food', 'travel'), ('money',)]
```

`OneVsRestClassifier` trains one yes or no model per tag. `MultiOutputRegressor` and `MultiOutputClassifier` do the same for several targets. `ClassifierChain` passes the answer for one tag on to the next model, which helps when tags depend on each other. Forests and neighbors accept a target with several columns directly.

In multilabel problems, plain accuracy counts a row as right only if all tags are right. Use F1 per tag, or `hamming_loss`, the share of single wrong decisions.

### Exercise

A model for 20 product categories has a macro F1 of 0.52 and a weighted F1 of 0.88. What does this tell you, and what do you look at next?

### Solution

The large categories work well and the small ones badly. The weighted average is ruled by the large ones, while macro counts each category the same. Look at the row count and F1 of each category in `classification_report`. For the weak ones, look at which others they are confused with. Merge categories that people cannot tell apart, collect more examples for the rare ones, or send these cases to a person.

### Key points

- Soft voting averages probabilities, stacking learns how to combine members.
- Combining helps when models differ, and it costs time and clarity.
- Multiclass means exactly one of many, multilabel means any number at once.
- Macro averages treat all classes the same, weighted averages favor large ones.

### Questions

Question: How does stacking avoid that the final model trusts an overfitted member too much?
Answer: The final model is trained on cross-validated predictions. Each member predicts only rows that it has not seen in this fold. So a member that memorizes its training rows shows its real quality.

Question: What is the difference between multiclass and multilabel?
Answer: In multiclass, each row belongs to exactly one of several classes. In multilabel, each row can have any number of labels, so every label is its own yes or no question. The target is a single column in the first case and a table of 0 and 1 in the second.

Question: When would you not use an ensemble of different models?
Answer: When the gain is within the noise of the evaluation, when answers must be fast, or when decisions must be explained. Maintenance also grows with each member. I would first try better features, which usually bring more.

Question: How many models does one against one train for 6 classes?
Answer: One for each pair: 6 * 5 / 2 = 15. One against the rest would need 6.
