---
title: Compare, tune and decide
level: intermediate
---

## Cross-validation tools in practice
One split gives one number, and with a few hundred rows this number depends on luck. **Cross-validation** cuts the training data into parts, called **folds**. Each fold is the test part once, while the model learns from the others. You get several scores and can see how much they vary.

### One line for a first look

```python
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

X, y = load_breast_cancer(return_X_y=True)
models = {
    "tree": DecisionTreeClassifier(random_state=0),
    "linear": make_pipeline(StandardScaler(), LogisticRegression()),
}
for name, model in models.items():
    scores = cross_val_score(model, X, y, cv=5, scoring="roc_auc")
    print(f"{name:7}", scores.round(3), f"mean {scores.mean():.3f}")
```

Output:
```text
tree    [0.909 0.914 0.906 0.943 0.908] mean 0.916
linear  [0.995 0.997 0.997 0.988 1.   ] mean 0.995
```

`cross_val_score` clones the pipeline for each fold and fits it anew. Your own `model` object stays unfitted. If you want to predict afterwards, call `fit` on all training rows.

`scoring` names the measure. Names follow one rule: larger is always better. So errors appear as negative numbers, such as `"neg_mean_absolute_error"`. Without `scoring`, you get accuracy or R squared.

### More than a score

`cross_validate` returns a dictionary and accepts several measures. With `return_train_score=True` you see overfitting directly.

```python
from sklearn.datasets import load_breast_cancer
from sklearn.model_selection import StratifiedKFold, cross_validate
from sklearn.tree import DecisionTreeClassifier

X, y = load_breast_cancer(return_X_y=True)
folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
for depth in (1, 3, None):
    result = cross_validate(
        DecisionTreeClassifier(max_depth=depth, random_state=0),
        X, y, cv=folds,
        scoring=["accuracy", "recall"],
        return_train_score=True,
    )
    train = result["train_accuracy"].mean()
    test = result["test_accuracy"].mean()
    print(f"depth {depth}: train {train:.3f} test {test:.3f}")
```

Output:
```text
depth 1: train 0.927 test 0.896
depth 3: train 0.975 test 0.930
depth None: train 1.000 test 0.926
```

The full tree reaches 1.0 on the training rows and is no better on new ones.

### Which folds do you get?

If you pass a number such as `cv=5`, a classifier gets `StratifiedKFold` and a regressor gets `KFold`, both **without shuffling**. If the rows are sorted, for example by price, the folds of a regressor are very different from each other, and the scores are poor for no good reason. Pass a splitter with `shuffle=True` when rows are independent.

| Splitter | Use |
|---|---|
| `KFold`, `StratifiedKFold` | independent rows |
| `GroupKFold`, `StratifiedGroupKFold` | several rows per person; needs `groups=` |
| `TimeSeriesSplit` | ordered by time |
| `RepeatedStratifiedKFold` | small data; repeats with other shuffles |
| `LeaveOneOut` | only for tiny data; one fit per row |

Five or ten folds are common. More folds give each model more training rows and cost more time.

### Predictions for every row

`cross_val_predict` returns one prediction per row, made by the model that did not learn from this row. You use it for a confusion matrix over all data or to look at the worst errors. Do not compute a final score from it in place of `cross_val_score`, because the values come from different models.

### Is one model really better?

Compare both on the **same** folds and look at the differences per fold. If the difference is positive in all folds, it is probably real. If it changes sign from fold to fold, it may be chance. The scores of the folds are not independent, since their training rows overlap, so do not trust a simple test with them too much. And if two models are about equal, take the simpler or faster one.

### Do more data or more depth help?

`learning_curve` trains with growing parts of the data. If the validation score still rises at the end, more data will help. If the training and validation scores are both low and close together, the model is too simple, and more data will not help. `validation_curve` does the same for one setting.

### Exercise

You have 400 rows of 80 customers and a target with 10 percent positive rows. Which splitter do you take, and how do you call `cross_val_score`?

### Solution

`StratifiedGroupKFold(n_splits=5)`, because rows of one customer must stay together and the rare class should be in each fold. The call is `cross_val_score(model, X, y, groups=customer, cv=StratifiedGroupKFold(5), scoring="average_precision")`. If you forget `groups`, this splitter raises an error. With a plain `cv=5` there would be no error and the scores would be too good.

### Key points

- `cross_val_score` gives quick scores; `cross_validate` gives several measures, times and training scores.
- An integer `cv` does not shuffle; pass a splitter to control this.
- Error measures are negative in `scoring`, so larger is always better.
- Compare models on the same folds and look at the spread, not only the mean.
- Cross-validation measures a recipe; fit it on all training rows for use.

### Questions

Question: What do you do after cross-validation to get the model for production?
Answer: The five models of the folds were only for measuring. I fit the chosen pipeline with its settings on all training rows, check it once on the held-back test part, and save it.

Question: Why does scikit-learn have a scorer called neg_mean_squared_error?
Answer: All tools that compare models pick the highest score. An error should be small, so its sign is turned around. A value of -4 is better than -9.

Question: cross_val_score with cv=5 gives a regressor very bad scores, while a random split looks good. What could be the reason?
Answer: The rows are probably sorted, and an integer cv uses KFold without shuffling. Each fold then has a range that the model has not seen. If rows are independent, I shuffle. If the order is time, the bad score may be the honest one.

Question: What does a learning curve tell you?
Answer: It shows training and validation scores for growing amounts of data. A large gap that is closing says that more data will help. Two low curves close together say that the model or the features are too simple.

## Tune settings with grid and random search
A model has settings that `fit` does not learn: the depth of a tree, the number of neighbors, the strength of a penalty. Trying them by hand is slow, and it is easy to peek at the test data. The search tools of scikit-learn try combinations with cross-validation and keep the best.

### A grid

```python
from sklearn.datasets import load_wine
from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MinMaxScaler, StandardScaler

X, y = load_wine(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, stratify=y, random_state=0
)
model = Pipeline([("scale", StandardScaler()), ("knn", KNeighborsClassifier())])
grid = {
    "scale": [StandardScaler(), MinMaxScaler(), "passthrough"],
    "knn__n_neighbors": [1, 5, 15],
}
search = GridSearchCV(model, grid, cv=5).fit(X_train, y_train)
print("fits:", len(search.cv_results_["params"]) * 5 + 1)
print(search.best_params_["knn__n_neighbors"], search.best_params_["scale"])
print("cross-validation", round(search.best_score_, 3))
print("test            ", round(search.score(X_test, y_test), 3))
```

Output:
```text
fits: 46
15 MinMaxScaler()
cross-validation 0.955
test             0.956
```

The names in the grid are the step, two underscores and the setting. A whole step can be a setting too, as shown with `scale`. There are 9 combinations with 5 folds each. The one extra fit is the **refit**: the best settings are trained again on all training rows. After that, `search` itself is a model: `predict` and `score` use `best_estimator_`.

For grids that do not fit together, pass a list of dictionaries, for example one for each kind of model.

### Random search

A grid with 5 settings and 5 values each has 3,125 combinations. Often only one or two of the settings matter. `RandomizedSearchCV` draws a fixed number of combinations at random, so with 40 tries it tests 40 different values of the setting that matters, where a grid of the same cost tests only a few.

```python
from scipy.stats import loguniform, randint
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import RandomizedSearchCV

X, y = load_breast_cancer(return_X_y=True)
search = RandomizedSearchCV(
    RandomForestClassifier(n_estimators=50, random_state=0),
    {
        "min_samples_leaf": randint(1, 20),
        "max_features": loguniform(0.05, 1.0),
    },
    n_iter=8, cv=3, scoring="roc_auc", random_state=0,
).fit(X, y)
order = search.cv_results_["rank_test_score"].argsort()
for i in order[:3]:
    p = search.cv_results_["params"][i]
    mean = search.cv_results_["mean_test_score"][i]
    print(p["min_samples_leaf"], round(p["max_features"], 2), f"{mean:.3f}")
```

Output:
```text
1 0.26 0.990
7 0.16 0.989
13 0.06 0.988
```

Give a distribution where you can. `loguniform(0.001, 100)` is right for settings whose effect goes by factors, such as penalties and learning rates, because it tries as many values between 0.001 and 0.01 as between 10 and 100.

`HalvingRandomSearchCV` starts many combinations with little data and gives more data only to the better part in each round. It is experimental and needs `from sklearn.experimental import enable_halving_search_cv`. For long searches, outside tools choose the next try from the results so far.

### The best score is too good

`best_score_` is the highest of many tries, and part of that is luck on these folds. With many tries and little data the effect is large. So the search is one thing and the final measurement another: keep a test part that the search never sees, as in the first example.

If you have too little data for a test part, use **nested cross-validation**: put the search object into `cross_val_score`. The outer folds measure, the inner folds choose. The result judges the whole recipe, "search and then fit", and not one set of values.

### Useful habits

- Tune the pipeline and not the bare model, or preparation leaks into the folds.
- Look at all results: `pd.DataFrame(search.cv_results_)`. If the best value lies at the edge of your range, widen the range.
- Many settings give nearly equal scores. Prefer the simpler of them, for example a smaller depth.
- `n_jobs=-1` uses all processor cores. Set it either on the search or on the model, not on both.
- Pass `refit="roc_auc"` when you ask for several measures, so the tool knows which one picks the winner.

### Exercise

You search 200 combinations on 300 rows, and `best_score_` is 0.91. On the test part you get 0.84. Your colleague says that the test part must be unlucky, and wants to search again with another seed until the test score is better. What do you answer?

### Solution

The drop is expected. The best of 200 tries on few rows is partly luck, so 0.91 was too high. Repeating the search until the test score looks good makes the test part one more validation set, and its number becomes too high as well. The honest report is 0.84, with its uncertainty. To improve, collect more rows, try fewer and more sensible values, or build better features.

### Key points

- Grid search tries all combinations, random search a fixed number of draws.
- Name settings with step and two underscores, and tune the whole pipeline.
- After `fit`, the search object is the best model, trained again on all training rows.
- `best_score_` is too optimistic; measure on data that the search did not see.
- Use a log scale for penalties and learning rates.

### Questions

Question: Why is random search often better than grid search?
Answer: Usually only a few settings matter, and you do not know which. A grid spends most tries on repeated values of those. Random draws test a new value of each setting every time, so the important ones are covered better at the same cost, and you choose the number of tries.

Question: How many models does a GridSearchCV train with 4 values of one setting, 3 of another and cv=5?
Answer: 4 * 3 * 5 = 60, and one more for the refit on all training rows, so 61.

Question: Why should preparation steps be inside the object that you tune?
Answer: The search uses cross-validation. If scaling or feature selection were done before, each fold would contain information from its own test rows. Inside the pipeline they are learned again for each fold, and their settings can be tuned too.

Question: What is nested cross-validation?
Answer: An outer cross-validation measures quality while an inner one, inside each outer training part, chooses the settings. The outer test rows never influence the choice, so the score is honest. It is expensive, so it is used mainly for small data.

## Scorers, thresholds and trustworthy probabilities
A classifier gives a probability, and somebody must decide what to do with it. `predict` cuts at 0.5. That is only right if both kinds of mistakes cost the same, which is rare. This lesson covers choosing the measure, choosing the cut, and checking whether a probability means what it says.

### Your own scorer

`make_scorer` turns a function of truth and prediction into something that `scoring=` accepts.

```python
import numpy as np
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, make_scorer
from sklearn.model_selection import TunedThresholdClassifierCV
from sklearn.model_selection import train_test_split


def saved_money(y_true, y_pred):
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return float(-(100 * fn + 5 * fp))      # a miss costs 100, an alarm 5


X, y = make_classification(
    n_samples=6000, weights=[0.95], class_sep=0.8, random_state=1
)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, stratify=y, random_state=1
)
plain = LogisticRegression().fit(X_train, y_train)
tuned = TunedThresholdClassifierCV(
    LogisticRegression(), scoring=make_scorer(saved_money), cv=5
).fit(X_train, y_train)
print("cut:", round(tuned.best_threshold_, 3))
print("cost at 0.5:", -saved_money(y_test, plain.predict(X_test)))
print("cost tuned: ", -saved_money(y_test, tuned.predict(X_test)))
```

Output:
```text
cut: 0.131
cost at 0.5: 3605.0
cost tuned:  2285.0
```

`TunedThresholdClassifierCV`, available since version 1.5, tries many cuts with cross-validation and then uses the best one in `predict`. The model itself is the same. Only the decision moved.

Theory gives a check. If the probabilities are right, it pays to act when `p` is larger than `cost of alarm / (cost of alarm + cost of miss)`, here `5 / 105`, about 0.048. The search found 0.131. The two need not agree, since the total cost changes little around its lowest point, and this model is not perfectly calibrated. If you already know the cut, use `FixedThresholdClassifier(model, threshold=0.048)`.

### Measures without a cut

Some measures judge the **order** of the scores over all possible cuts.

- **ROC AUC**: the chance that a random positive case gets a higher score than a random negative one. 0.5 is guessing.
- **Average precision**: the area under the precision and recall curve. Its value for guessing is the share of positive rows. It is the better choice for rare classes, because ROC AUC looks fine even when most alarms are false.

Pass them the probability, never the output of `predict`: `roc_auc_score(y_test, model.predict_proba(X_test)[:, 1])`. With `predict`, all information about the order is lost, and the number describes one cut only. Models without `predict_proba` have `decision_function`, which works too.

`precision_recall_curve` and `roc_curve` return the values for every cut, for a plot or to answer "what precision do we get if we need a recall of 90 percent?".

### Are the probabilities true?

A model is **calibrated** if, among all cases with a predicted chance of 20 percent, about 20 percent really happen. You need this when you multiply probabilities by money or show them to people. Order-based measures do not test it.

```python
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.datasets import make_classification
from sklearn.metrics import brier_score_loss
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB

X, y = make_classification(
    n_samples=8000, n_informative=4, n_redundant=8, random_state=2
)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=2)
raw = GaussianNB()
fixed = CalibratedClassifierCV(GaussianNB(), method="isotonic", cv=5)
for name, model in (("raw", raw), ("calibrated", fixed)):
    p = model.fit(X_train, y_train).predict_proba(X_test)[:, 1]
    true_share, said = calibration_curve(
        y_test, p, n_bins=4, strategy="uniform"
    )
    print(name, "brier", round(brier_score_loss(y_test, p), 3))
    print("  said", said.round(2), "true", true_share.round(2))
```

Output:
```text
raw brier 0.134
  said [0.04 0.38 0.62 0.96] true [0.14 0.4  0.51 0.86]
calibrated brier 0.12
  said [0.09 0.38 0.6  0.92] true [0.1  0.46 0.6  0.93]
```

Compare each pair of "said" and "true". The raw model is too sure at both ends, because naive Bayes counts related columns several times. After calibration the pairs are close. The **Brier score** is the mean squared distance between probability and result, and smaller is better.

`method="sigmoid"` fits a simple S curve and works with few rows. `"isotonic"` fits any rising steps and needs about a thousand rows or more. Calibration must learn on rows that the model did not train on, which `cv=5` takes care of.

### Exercise

A test for a machine fault costs 20 for each check, and an undetected fault costs 380. From which predicted probability should you check? Your model says 4 percent for a machine, and it is well calibrated. What do you do?

### Solution

A check costs 20 in every case, also when the fault is real. So compare 20 with the expected loss without a check, `p * 380`. The cut is `20 / 380`, about 0.053. At 4 percent the expected loss is `0.04 * 380 = 15.2`, less than 20, so you do not check. The formula from the lesson, `5 / 105`, was for an alarm that costs something only when it is false. Write down all four cases before you use a formula. The reasoning also needs calibrated probabilities: if the model says 4 percent and the truth is 10, the decision is wrong.

### Key points

- The cut at 0.5 is a default, not a law; derive it from the costs.
- Choose the cut with cross-validation or validation data, never on the test part.
- Give order-based measures the probabilities and not the predicted classes.
- For rare classes, average precision says more than ROC AUC.
- Check calibration before you use probabilities as numbers.

### Questions

Question: Missing a fraud costs 100 and a false alarm 5. What do you change in the model?
Answer: First the decision, not the model. With calibrated probabilities the best cut is 5 / 105, about 5 percent, so many more cases are flagged. I tune the cut with cross-validation on the total cost and check it on test data.

Question: What is the difference between ROC AUC and average precision?
Answer: Both judge the order of the scores. ROC AUC compares true and false positive rates and does not depend on how rare the class is, so it can look very good while most alarms are false. Average precision is built on precision, so it shows this problem for rare classes.

Question: What does it mean that a classifier is calibrated?
Answer: Its probabilities match real shares: of all cases with a score near 0.3, about 30 percent are positive. A model can rank cases perfectly and still be badly calibrated. CalibratedClassifierCV can correct it on held-out folds.

Question: Someone computes roc_auc_score(y_test, model.predict(X_test)). What is wrong?
Answer: `predict` returns only 0 and 1, so the ranking within each group is lost and the result describes one single cut. The function needs scores: the probability of the positive class or the decision function.

## Work with imbalanced classes
Fraud, defects and rare illnesses have one thing in common: the interesting class may be 1 percent of the rows. Many people react by changing the data until both classes are equal. Often that is not needed, and it can do harm. Work through the steps in this order.

### Step 1: measure the right thing

Accuracy is useless here. Use average precision to compare models, and precision and recall at your chosen cut to report. Use stratified splits, and check how many positive rows each fold has. With 5 positive rows per fold, the scores will jump, whatever you do.

### Step 2: move the cut

A model trained on rare cases gives low probabilities, and that is correct. With the cut at 0.5, it almost never says "yes". Before you change anything else, lower the cut as in the last lesson.

### Step 3: weight the classes

`class_weight="balanced"` makes mistakes on the rare class count more during training. The weight of a class is `rows / (classes * rows of this class)`.

```python
import numpy as np
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_score
from sklearn.metrics import recall_score
from sklearn.model_selection import train_test_split

X, y = make_classification(
    n_samples=10000, weights=[0.97], class_sep=1.0, flip_y=0.005, random_state=5
)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, stratify=y, random_state=5
)
plain = LogisticRegression().fit(X_train, y_train)
heavy = LogisticRegression(class_weight="balanced").fit(X_train, y_train)
cases = [("plain, cut 0.5", plain, 0.5), ("balanced, cut 0.5", heavy, 0.5),
         ("plain, cut 0.04", plain, 0.04)]
for name, model, cut in cases:
    p = model.predict_proba(X_test)[:, 1]
    guess = p >= cut
    print(
        f"{name:18}",
        f"precision {precision_score(y_test, guess):.2f}",
        f"recall {recall_score(y_test, guess):.2f}",
        f"AP {average_precision_score(y_test, p):.2f}",
        f"mean p {p.mean():.2f}",
    )
print("true share", y_test.mean().round(3))
```

Output:
```text
plain, cut 0.5     precision 0.73 recall 0.30 AP 0.56 mean p 0.03
balanced, cut 0.5  precision 0.18 recall 0.86 AP 0.55 mean p 0.22
plain, cut 0.04    precision 0.19 recall 0.84 AP 0.56 mean p 0.03
true share 0.032
```

Read the lines slowly. Weights and a lower cut lead to nearly the same trade between precision and recall. The average precision hardly changes, so the ranking of the cases did not get better. But the mean probability of the weighted model is far above the true share, so its probabilities no longer mean anything. If you need probabilities, do not weight, or calibrate afterwards.

For trees and boosting, weights change which splits are chosen, and they can help or hurt. Test it.

### Step 4: change the sample, with care

- **Undersampling** drops rows of the common class. With millions of rows this saves time and loses little.
- **Oversampling** repeats rare rows. It has nearly the same effect as weights.
- **Synthetic rows** such as SMOTE, from the separate package `imbalanced-learn`, place new points between rare neighbors. This can help weak models on small data. For strong models such as boosting the gain is often small.

There is one hard rule: resample only the training rows, inside each fold. If you oversample before splitting, copies of the same row land on both sides, and the score is fantasy. The pipeline of scikit-learn cannot change the number of rows, so use the pipeline of `imbalanced-learn`, which applies the step only during `fit`.

```python
import numpy as np
from sklearn.model_selection import cross_val_score
from sklearn.neighbors import KNeighborsClassifier

rng = np.random.default_rng(0)
X, y = rng.normal(size=(300, 5)), np.r_[np.ones(30), np.zeros(270)]
copies = np.r_[np.arange(300), np.repeat(np.arange(30), 8)]
model = KNeighborsClassifier(n_neighbors=1)
honest = cross_val_score(model, X, y, cv=5, scoring="balanced_accuracy")
wrong = cross_val_score(
    model, X[copies], y[copies], cv=5, scoring="balanced_accuracy"
)
print("honest", round(honest.mean(), 2), "copied first", round(wrong.mean(), 2))
```

Output:
```text
honest 0.5 copied first 0.89
```

The features here are pure noise, so 0.5 is the truth. Copying first makes noise look like a great model.

### Step 5: think about the problem

If there are fewer than about a hundred positive rows, collecting more of them helps more than any trick. If there are almost none, treat it as finding outliers, which a later lesson covers. And ask what happens with an alarm. If a team can check 50 cases a day, the measure is "how many of the top 50 are real?", not a cut at all.

### Exercise

A colleague reports a recall of 98 percent after SMOTE. The code calls `fit_resample(X, y)`, then `train_test_split`. What do you say?

### Solution

The synthetic rows were made from all rows, so the test part holds points that lie between training points, or whose neighbors are in training. The test part is also half positive, which is not the real share, so its precision is wrong too. Split first, resample only the training part inside a pipeline, and measure on untouched rows with the real share. Expect a lower number.

### Key points

- Choose the measure and the cut before you touch the data.
- Class weights mostly move the decision and distort the probabilities.
- Resample only training rows, inside each fold, never before the split.
- The test part must keep the real share of the classes.
- With very few positive rows, more labels are worth more than methods.

### Questions

Question: Only 1 percent of your rows are positive. How do you proceed?
Answer: I use stratified splits and average precision, and set a dummy as a baseline. I train a normal model and choose the cut from the costs or the capacity for checks. Then I test class weights or undersampling inside the pipeline and keep them only if they help on untouched data.

Question: What does class_weight="balanced" do to the probabilities?
Answer: The model acts as if both classes were equally common, so its probabilities for the rare class are much too high. The ranking may stay the same. If real probabilities are needed, train without weights or calibrate afterwards.

Question: Why must SMOTE be applied after the split?
Answer: It creates points from neighbors. Before the split, synthetic training points carry information about test rows, and the test part contains synthetic rows. The score then measures how well the model finds its own copies.

Question: Is imbalance always a problem?
Answer: No. If the classes are easy to separate and there are enough positive rows, a normal model works well, and only the cut needs a choice. The real problem is usually the small absolute number of positive rows and a wrong measure.
