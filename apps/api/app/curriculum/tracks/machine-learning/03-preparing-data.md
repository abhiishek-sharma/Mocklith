---
title: Preparing data honestly
level: basic
---

## Look at the data: gaps, outliers and wrong values
A model accepts any table of numbers, also a wrong one. It will not tell you that ages of 999 mean "unknown" or that half of the rows appear twice. So before you train, you look. This step is often called **exploratory data analysis**.

### The first ten minutes

Ask these questions of every new table:

1. What is one row, and is any row there twice?
2. What type does each column have, and does it fit the meaning?
3. How many values are missing, and in which columns?
4. What are the smallest and largest values, and can they be true?
5. How is the label spread? Is one class rare?
6. How does each feature relate to the label?

```python
import numpy as np
import pandas as pd

flats = pd.DataFrame({
    "size": [52, 75, 75, 40, 64, 900, 58, 81],
    "rooms": [2, 3, 3, 1, np.nan, 3, 2, np.nan],
    "year": [1990, 2005, 2005, 0, 1978, 2011, 0, 1999],
    "price": [110, 160, 160, 82, 130, 175, 119, 171],
})
print("repeated rows:", flats.duplicated().sum())
print(flats.isna().sum().to_dict())
print(flats.describe().loc[["min", "50%", "max"]])
```

Output:
```text
repeated rows: 1
{'size': 0, 'rooms': 2, 'year': 0, 'price': 0}
      size  rooms    year  price
min   40.0    1.0     0.0   82.0
50%   69.5    2.5  1994.5  145.0
max  900.0    3.0  2011.0  175.0
```

Three problems are visible. One row is repeated. A size of 900 for a price of 175 is most likely 90.0 with a lost point. And a building year of 0 is a hidden gap: somebody typed 0 for "not known". Hidden gaps are worse than real ones, because every calculation uses them. Typical disguises are 0, -1, 999, "n/a", an empty text and the first of January 1970.

### Why values are missing

The reason decides what you may do.

| Reason | Example | What it means |
|---|---|---|
| Completely at random | a sensor lost a packet | the other rows are still a fair sample |
| Depends on known columns | older users skip the phone field | fill with the help of those columns |
| Depends on the missing value itself | people with high income do not state it | the gap is information, and no fill removes the bias |

### What to do with gaps

- **Drop rows** when few are affected and the reason is random.
- **Drop the column** when nearly everything is missing.
- **Fill with the median** for numbers or with the most common value for categories. This is **imputation**. It is simple and works well surprisingly often.
- **Add a flag column** such as `year_missing`, so that the model can use the fact that there was a gap.
- **Use a model that accepts gaps.** Many tree boosting libraries do.

```python
import numpy as np
import pandas as pd

flats = pd.DataFrame({"year": [1990, 2005, 0, 1978], "rooms": [2, np.nan, 1, 3]})
flats["year"] = flats["year"].replace(0, np.nan)
flats["year_missing"] = flats["year"].isna().astype(int)
flats["year"] = flats["year"].fillna(flats["year"].median())
flats["rooms"] = flats["rooms"].fillna(flats["rooms"].median())
print(flats)
```

Output:
```text
     year  rooms  year_missing
0  1990.0    2.0             0
1  2005.0    2.0             0
2  1990.0    1.0             1
3  1978.0    3.0             0
```

Filling with the median makes the column look more regular than it is, so its spread becomes too small. That is acceptable for prediction. It is not acceptable if you want to draw conclusions about the column itself.

### Outliers

An **outlier** is a value far from the others. Two simple rules find candidates: more than 3 standard deviations from the mean, or more than 1.5 times the interquartile range outside the middle half. The second is safer, because a huge value also inflates the mean and the standard deviation that the first rule relies on.

A rule only finds candidates. Then you decide:

- It is an **error**: correct it if you know the truth, or treat it as missing.
- It is **real but rare**, such as a very rich customer: keep it. Reduce its pull with a logarithm, by cutting the column at a limit, or with a model that is less sensitive, such as a tree.
- It is **the thing you look for**, such as a fraud: then deleting outliers deletes the task.

> Never delete rows from the test part only because the model does badly on them. The test must look like real life, with its dirt.

### Labels can be wrong too

People who label data disagree and get tired. Take 100 rows and check the labels by hand. If two careful people agree on only 90 percent of the rows, no model can honestly reach 99 percent on them.

### Exercise

For `values = [12, 14, 15, 15, 16, 18, 95]`, find the outliers with the rule of 1.5 times the interquartile range, and also compute how many standard deviations 95 lies from the mean.

### Solution

```python
import numpy as np

values = np.array([12, 14, 15, 15, 16, 18, 95])
low, high = np.percentile(values, [25, 75])
reach = 1.5 * (high - low)
print(values[(values < low - reach) | (values > high + reach)])
print("deviations:", round((95 - values.mean()) / values.std(), 2))
```

Output:
```text
[95]
deviations: 2.45
```

The first rule finds 95. With the rule of 3 standard deviations it would stay hidden, because the outlier itself makes the standard deviation large.

### Key points

- Check repeats, types, gaps, ranges and the label before training.
- Look for hidden gaps such as 0, -1 or 999.
- The reason for a gap decides whether dropping, filling or a flag is right.
- An outlier is a question, not an error. Decide by its cause.

### Questions

Question: A column has 20 percent missing values. What do you do?
Answer: First I ask why they are missing. If it is random, I fill with the median or most common value, computed on the training rows only, and add a flag column. If the gap itself has a meaning, the flag is the important part. I compare the options by validation score, and I drop the column only if it adds nothing.

Question: How do you treat outliers?
Answer: I find candidates with the interquartile range or a plot and then look at the cause. Errors are corrected or set to missing. Real extreme values stay, and I reduce their pull with a log transform, clipping or a model that is less sensitive.

Question: Why is a building year of 0 more dangerous than an empty cell?
Answer: An empty cell is visible in a count of gaps, and many tools refuse it. The 0 is used as a real number, so averages, scaling and model weights are silently wrong.

## Scaling numbers and encoding categories
A model works with numbers, and many models react to the size of these numbers. So two jobs remain after cleaning: bring the numeric columns to a similar scale, and turn categories into numbers without inventing an order.

### Why scale

Take two customers: ages 25 and 60, incomes 50,000 and 50,100. The Euclidean distance is about 106, and most of it comes from the income, although the ages differ a lot. The unit decides, not the meaning. Scaling removes the units.

| Method | Formula | Good for |
|---|---|---|
| Standardizing | `(x - mean) / std` | the default choice |
| Min-max | `(x - min) / (max - min)` | values that need fixed limits, such as pixels |
| Robust | `(x - median) / interquartile range` | columns with outliers |
| Logarithm | `log(1 + x)` | long tails, such as income or counts |

The logarithm changes the shape of the column. The other three only move and stretch it.

```python
import numpy as np
from sklearn.preprocessing import MinMaxScaler, RobustScaler, StandardScaler

income = np.array([[20], [25], [30], [35], [400]], dtype=float)
for scaler in (StandardScaler(), MinMaxScaler(), RobustScaler()):
    values = scaler.fit_transform(income).ravel()
    print(type(scaler).__name__.ljust(15), values.round(2))
print("log1p".ljust(15), np.log1p(income).ravel().round(2))
```

Output:
```text
StandardScaler  [-0.55 -0.52 -0.48 -0.45  2.  ]
MinMaxScaler    [0.   0.01 0.03 0.04 1.  ]
RobustScaler    [-1.  -0.5  0.   0.5 37. ]
log1p           [3.04 3.26 3.43 3.58 5.99]
```

One outlier squeezes the first four values together with the first two methods. The robust version keeps them apart.

### Which models need it

| Needs scaling | Does not need it |
|---|---|
| k-nearest neighbors, k-means, SVM, PCA | decision trees |
| linear and logistic regression with a penalty | random forests |
| anything trained with gradient descent, such as neural networks | gradient boosted trees |

A tree asks questions such as "income above 30?". The answer stays the same after any scaling that keeps the order, so trees do not care.

### Categories without an order

The column `city` has the values Pune, Oslo and Lima. If you write 0, 1 and 2, a linear model believes that Lima is twice Oslo. That is wrong. **One-hot encoding** makes one column of zeros and ones for each value.

```python
import pandas as pd
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder

train = pd.DataFrame({"city": ["Pune", "Oslo", "Lima", "Oslo"]})
new = pd.DataFrame({"city": ["Lima", "Rome"]})
encoder = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
encoder.fit(train)
print(encoder.get_feature_names_out().tolist())
print(encoder.transform(new))

sizes = pd.DataFrame({"shirt": ["S", "L", "M"]})
order = OrdinalEncoder(categories=[["S", "M", "L"]])
print(order.fit_transform(sizes).ravel())
```

Output:
```text
['city_Lima', 'city_Oslo', 'city_Pune']
[[1. 0. 0.]
 [0. 0. 0.]]
[0. 2. 1.]
```

Rome was not in the training rows. With `handle_unknown="ignore"` it becomes a row of zeros. Without it, the program would stop with an error on the first new city in production.

For categories **with** an order, such as S, M and L, whole numbers are right. This is **ordinal encoding**. Give the order yourself, because the default is alphabetical.

For a linear model without a penalty, drop one of the one-hot columns with `drop="first"`. The columns always sum to 1, so one of them can be built from the others, and that is the dependency problem from the lesson about matrices.

### Many different values

A column with 10,000 postal codes would make 10,000 columns. Options:

- **Group rare values** into "other". `OneHotEncoder` can do it with `min_frequency`.
- **Frequency encoding**: replace the value by how often it occurs.
- **Target encoding**: replace the value by the average label of its rows. This is strong and dangerous: the label of a row flows into its own feature. Compute the averages on other rows than the one you fill, and pull the averages of small groups toward the global mean. `TargetEncoder` in scikit-learn does both.
- **Embeddings**: a neural network learns a short vector for each value.

### Dates and circles

A date is not useful as one number. Take it apart: day of the week, month, days since the last order. Hours have a special problem: 23 and 0 are neighbors, but as numbers they are far apart. Put the hour on a circle with `sin(2 * pi * hour / 24)` and `cos(2 * pi * hour / 24)`. Then the two are close again.

> Learn the mean, the median and the list of categories from the training rows only, and use them for all other rows. The lesson about leakage shows why.

### Exercise

Show that the circle works: compute the distance between hour 23 and hour 0, and between hour 23 and hour 12, once with the plain numbers and once with the sine and cosine pair.

### Solution

```python
import numpy as np


def on_circle(hour):
    angle = 2 * np.pi * hour / 24
    return np.array([np.sin(angle), np.cos(angle)])


for other in (0, 12):
    far = np.linalg.norm(on_circle(23) - on_circle(other))
    print(f"23 and {other}: plain {abs(23 - other)}, circle {far:.2f}")
```

Output:
```text
23 and 0: plain 23, circle 0.26
23 and 12: plain 11, circle 1.98
```

With plain numbers, hour 0 looks further away than noon. On the circle it is the closest neighbor.

### Key points

- Scale features for models based on distance, a penalty or gradient descent. Trees do not need it.
- Use one-hot encoding for categories without an order and whole numbers only for a real order.
- Plan for unknown categories, because they will come.
- Target encoding needs averages from other rows, or the label leaks into the feature.

### Questions

Question: Why does scaling not matter for a decision tree but matter for k-nearest neighbors?
Answer: A tree compares one feature with a threshold, and scaling moves the threshold along with the values, so the splits stay the same. Nearest neighbors adds up differences over all features, so the feature with the largest numbers dominates unless they are scaled.

Question: Why not encode cities as 1, 2, 3?
Answer: The numbers claim an order and equal steps that do not exist. A linear model or a distance would use them. One-hot encoding gives each city its own column, so no false order appears.

Question: A category has 50,000 different values. How do you encode it?
Answer: One-hot would create far too many columns. I group rare values, or use frequency encoding, or target encoding computed out of fold and smoothed toward the global mean. In a neural network I would learn an embedding.

Question: When do you prefer min-max scaling to standardizing?
Answer: When the values must stay inside fixed limits, for example pixels from 0 to 1. With outliers it is a poor choice, because one extreme value squeezes all others into a small range.

## Train, validation and test sets
A model can score well on rows it has seen simply by remembering them. To know how it does on new rows, you must hold some back. How you hold them back decides whether your final number is true.

### Three parts with three jobs

- The **training set** fits the parameters.
- The **validation set** helps you choose: which model, which features, which hyperparameters.
- The **test set** is used once, at the end, to estimate the result on new data.

Why are two parts not enough? Because choosing also uses up data. If you try 200 variants and take the best on some set, the best one is partly good and partly lucky. The next program makes this visible. All 200 "models" guess at random, so their true accuracy is 50 percent.

```python
import numpy as np

rng = np.random.default_rng(0)
truth_validation = rng.integers(0, 2, 100)
truth_test = rng.integers(0, 2, 100)

scores = []
for _ in range(200):
    guess_validation = rng.integers(0, 2, 100)
    guess_test = rng.integers(0, 2, 100)
    scores.append((
        (guess_validation == truth_validation).mean(),
        (guess_test == truth_test).mean(),
    ))
best = max(scores)
print("best on validation:", round(float(best[0]), 2))
print("the same one on test:", round(float(best[1]), 2))
```

Output:
```text
best on validation: 0.62
the same one on test: 0.47
```

The winner of 200 useless models looks like a good one until it meets fresh data. If you had used the test set for choosing, you would now report the first number. So once you change anything after looking at the test score, that set has become a validation set.

### How large

| Rows | A usual split |
|---|---|
| a few hundred | cross-validation, with a small test part |
| ten thousand | 60, 20, 20 percent |
| millions | 98, 1, 1 percent |

The parts must be large enough to see the differences you care about. With 100 test rows, an accuracy of 90 percent has a standard error of 3 points, so you cannot tell 90 from 92. With 10,000 rows the error is 0.3 points.

### Keep the classes in balance

If 2 percent of the rows are positive and you split at random, one part may get twice the share of another. A **stratified** split keeps the share the same in all parts.

```python
import numpy as np
from sklearn.model_selection import train_test_split

y = np.array([1] * 20 + [0] * 980)
X = np.arange(1000).reshape(-1, 1)

rest_X, X_test, rest_y, y_test = train_test_split(
    X, y, test_size=0.2, stratify=y, random_state=1
)
X_train, X_val, y_train, y_val = train_test_split(
    rest_X, rest_y, test_size=0.25, stratify=rest_y, random_state=1
)
for name, part in (("train", y_train), ("validation", y_val), ("test", y_test)):
    print(name, len(part), "positives", int(part.sum()))
```

Output:
```text
train 600 positives 12
validation 200 positives 4
test 200 positives 4
```

The function makes two parts, so you call it twice. A quarter of the remaining 80 percent is 20 percent of the whole.

### When a random split is wrong

A split must copy the way you will use the model.

- **Time.** If you predict the future, train on the past and test on later rows. With a random split, the model sees Tuesday and Thursday and only has to fill in Wednesday.
- **Groups.** If one patient has ten images, all ten must be in the same part. Otherwise the model recognizes the patient and not the disease. The same holds for users, shops and devices.
- **Copies.** Remove repeated rows before the split, or some test rows are also training rows.
- **New places.** If the model will run in a city that is not in the data, hold out whole cities.

### Signs of a bad split

If the validation score is much better than the later score in real use, the split was too easy. If the training score is high and the validation score is low, that is not a problem of the split but **overfitting**, and a later chapter treats it.

### Exercise

Rows are visits, and `user` says who came. Write a split that puts about a third of the **users** in the test part, so that no user is in both. Use `GroupShuffleSplit` from `sklearn.model_selection` and check the result.

### Solution

```python
import numpy as np
from sklearn.model_selection import GroupShuffleSplit

user = np.array(["a", "a", "b", "c", "c", "c", "d", "e", "e", "f"])
X = np.arange(len(user)).reshape(-1, 1)

splitter = GroupShuffleSplit(n_splits=1, test_size=2, random_state=0)
train_rows, test_rows = next(splitter.split(X, groups=user))
train_users, test_users = set(user[train_rows]), set(user[test_rows])
print("train users", len(train_users), "test users", len(test_users))
print("in both:", train_users & test_users)
```

Output:
```text
train users 4 test users 2
in both: set()
```

`split` gives positions of rows, and `test_size=2` counts groups, not rows. So the parts differ in the number of rows, which is normal for this kind of split.

### Key points

- Train to fit, validate to choose, test once to report.
- The best of many tries on one set is partly luck, so its score there is too high.
- Stratify when a class is rare.
- Split by time for forecasts and by group when rows belong together.
- The split must copy the way the model will be used.

### Questions

Question: Why do you need a validation set if you already have a test set?
Answer: Choosing between models and settings fits them to the data you choose with, because you take whatever does best there. The validation set takes that role, and the test set stays unseen and gives an honest final estimate.

Question: You have ten X-ray images for each patient. How do you split?
Answer: By patient, so that all images of one person are in the same part. With a random split of images, the model could recognize details of the person or the machine and get a score that does not hold for new patients.

Question: You looked at the test score, changed a feature and tested again. What is the problem?
Answer: The test set now influences my choices, so it works as a validation set and its score is too optimistic. For an honest number I need fresh data that played no part in any decision.

Question: What does stratified splitting do?
Answer: It keeps the share of each class equal in all parts. That matters for rare classes, where a random split could leave a part with very few or no positive rows.

## Data leakage and how pipelines prevent it
Your model reaches 99 percent in the notebook and 70 percent in production. The usual cause is **leakage**: in training, the model saw information that it will not have when it is used. It is the most expensive mistake in applied machine learning, because everything looks fine until the release.

### The kinds of leakage

**A feature from the future.** You predict whether a customer will cancel, and the table has a column `last_call_reason`. It says "wants to cancel" for many of them, because the call took place after the decision. Such a feature is a copy of the label in another form.

**Preparation on all rows.** You compute the mean, fill gaps or select features on the whole table, and split afterwards. Now the training rows contain knowledge about the test rows.

**The same thing on both sides.** Repeated rows, several rows of one person, or neighboring moments in time, as in the last lesson.

**The label inside a feature.** Target encoding with the row's own label.

### How bad can it be?

Here the data is pure noise. There are 100 rows, 5000 random features and a random label. No model can do better than 50 percent. We keep the 20 features that agree best with the label, first in the wrong way and then in the right way.

```python
import numpy as np
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

rng = np.random.default_rng(5)
X = rng.normal(size=(100, 5000))
y = np.array([0, 1] * 50)

chosen = SelectKBest(f_classif, k=20).fit_transform(X, y)
wrong = cross_val_score(LogisticRegression(), chosen, y, cv=5).mean()

pipeline = make_pipeline(SelectKBest(f_classif, k=20), LogisticRegression())
right = cross_val_score(pipeline, X, y, cv=5).mean()
print("selected on all rows:", round(wrong, 2))
print("selected inside the training part:", round(right, 2))
```

Output:
```text
selected on all rows: 0.9
selected inside the training part: 0.46
```

The first way claims a strong model on random numbers. Among 5000 features, some agree with the label by chance, in the test rows too, because the test rows took part in the choice. `cross_val_score` splits the rows five times and averages the score. The next lesson explains it.

### Fit on training rows, transform everywhere

Every step that learns something from data has two actions. `fit` learns, for example a mean. `transform` applies it. The rule is: **fit only on training rows, then transform all parts with the same numbers.**

A **pipeline** makes the rule automatic. It joins the steps and the model into one object. When you call `fit`, each step is fitted on the training rows. When you call `predict`, the steps only transform.

```python
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

train = pd.DataFrame({
    "age": [25, 40, np.nan, 61, 35, 52],
    "plan": ["free", "pro", "free", "pro", "free", "pro"],
})
left = [1, 0, 1, 0, 1, 0]

numbers = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
prepare = ColumnTransformer([
    ("num", numbers, ["age"]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), ["plan"]),
])
model = Pipeline([("prepare", prepare), ("classify", LogisticRegression())])
model.fit(train, left)

new = pd.DataFrame({"age": [30, np.nan], "plan": ["free", "team"]})
print(model.predict(new))
median = model["prepare"].named_transformers_["num"][0].statistics_
print("median from training:", median)
```

Output:
```text
[1 1]
median from training: [40.]
```

`ColumnTransformer` sends each column to its own preparation. The new rows have a gap and an unknown plan, and the pipeline handles both with what it learned in training. You can save this one object and load it in production, so training and serving do exactly the same thing.

### How to find leakage

- The score is too good. In most business problems, 99 percent is a reason to worry.
- One feature is far more important than all others. Ask when its value is written.
- For each column, ask: "At the moment of prediction, do I already have this value, and is it the value of that moment?" Tables are often corrected later, and you train on the corrected version.
- Remove the suspicious feature. If the score falls from excellent to normal, you found it.

### Exercise

You predict on day 1 of a hospital stay whether the patient will stay longer than a week. The columns are: age, number of earlier stays, number of blood tests during this stay, reason for admission, final bill. Which columns leak, and why?

### Solution

The number of blood tests during this stay and the final bill leak. Both are complete only when the stay is over, and both grow with its length. The other three are known at admission. You could use the number of blood tests from the first day, if you store it with a time, so that you can rebuild the state of that morning.

### Key points

- Leakage means that training uses information that is missing at prediction time.
- Fit every preparation step on the training rows only.
- Put preparation and model in one pipeline and cross-validate the pipeline as a whole.
- For each feature, ask when its value becomes known.
- A score that is too good is the first sign.

### Questions

Question: What is data leakage? Give two examples.
Answer: The model uses information in training that it will not have in real use. One example is a column that is filled after the event, such as a cancel reason. Another is scaling or selecting features on all rows before the split, so that test rows influence training.

Question: You scale the whole table and then split it. Why is this wrong, and how do you fix it?
Answer: The mean and the standard deviation include the test rows, so the test part is no longer unseen. I split first, fit the scaler on the training rows and use it to transform both parts. A pipeline does this automatically, also inside cross-validation.

Question: Your model is excellent offline and poor in production. What do you check first?
Answer: Leakage. I look at the most important features and ask when each value is known, check whether rows of one user or time are in both parts, and see whether preparation used all rows. Then I check whether production computes the features in the same way as training.

Question: Why is feature selection before cross-validation a mistake?
Answer: The selection has already used the labels of the rows that later act as validation rows. With many features, some match the label by chance in all rows, so even noise gets a good score. The selection must happen again inside each fold.

## Cross-validation and how to compare models
One split gives one number, and that number depends on which rows landed where. With a small table, another seed can move the score by five points. **Cross-validation** uses the data better: each row serves once for validation, and you see how much the score moves.

### How it works

In **k-fold** cross-validation you cut the training rows into `k` parts, the folds. You train on all but one and measure on the one left out. You repeat until each fold was left out once. The result is `k` scores.

```python
import numpy as np


def folds(n, k, seed=0):
    order = np.random.default_rng(seed).permutation(n)
    parts = np.array_split(order, k)
    for i in range(k):
        train = np.concatenate([parts[j] for j in range(k) if j != i])
        yield train, parts[i]


rng = np.random.default_rng(2)
x = rng.uniform(0, 10, 30)
y = 3 * x + 5 + rng.normal(0, 4, 30)

errors = []
for train, held in folds(30, 5):
    slope, base = np.polyfit(x[train], y[train], deg=1)
    errors.append(float(np.abs(slope * x[held] + base - y[held]).mean()))
print([round(e, 2) for e in errors])
print("mean", round(np.mean(errors), 2), "std", round(np.std(errors), 2))
```

Output:
```text
[4.39, 3.81, 3.59, 3.25, 1.21]
mean 3.25 std 1.09
```

`np.polyfit` with `deg=1` fits a line. Look at the five numbers. If you had made only one split, you could have reported the smallest or the largest of them. The mean is steadier, and the standard deviation shows how much luck is involved.

### How many folds

Five or ten are the usual choices. More folds mean larger training parts, but also more work. The extreme is to leave out one row at a time, which is useful only for very small tables. For large data, one fixed validation set is enough, because it is already precise.

After choosing, train the final model **on all training rows** with the chosen settings. The models from the folds were only for measuring.

### The right splitter

| Situation | Splitter in scikit-learn |
|---|---|
| Regression, independent rows | `KFold(shuffle=True)` |
| Classification | `StratifiedKFold` |
| Rows belong to groups | `GroupKFold` or `StratifiedGroupKFold` |
| Rows in time order | `TimeSeriesSplit` |

`TimeSeriesSplit` always trains on earlier rows and validates on later ones.

```python
import numpy as np
from sklearn.model_selection import GroupKFold, TimeSeriesSplit

days = np.arange(8).reshape(-1, 1)
for train, held in TimeSeriesSplit(n_splits=3).split(days):
    print("train", train, "validate", held)

shop = np.array(["a", "a", "b", "b", "c", "c", "d", "d"])
for train, held in GroupKFold(n_splits=2).split(days, groups=shop):
    print("shops held out:", sorted(set(shop[held].tolist())))
```

Output:
```text
train [0 1] validate [2 3]
train [0 1 2 3] validate [4 5]
train [0 1 2 3 4 5] validate [6 7]
shops held out: ['b', 'd']
shops held out: ['a', 'c']
```

### Comparing two models

Use the **same folds** for both models. Then compare fold by fold, because a hard fold is hard for both. What counts is the difference in each fold, not the two means.

```python
from sklearn.datasets import load_breast_cancer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

X, y = load_breast_cancer(return_X_y=True)
cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
linear = make_pipeline(StandardScaler(), LogisticRegression())
tree = DecisionTreeClassifier(random_state=0)

a = cross_val_score(linear, X, y, cv=cv)
b = cross_val_score(tree, X, y, cv=cv)
print("linear", a.round(2), "mean", round(a.mean(), 3))
print("tree  ", b.round(2), "mean", round(b.mean(), 3))
print("linear is better in", int((a > b).sum()), "of 5 folds")
```

Output:
```text
linear [0.96 0.97 0.98 1.   0.98] mean 0.979
tree   [0.89 0.94 0.94 0.92 0.95] mean 0.926
linear is better in 5 of 5 folds
```

If one model wins in every fold, the difference is probably real. If it wins three of five by a hair, take the simpler model. The folds share most of their training rows, so the scores are not independent, and a formal test on five numbers promises more than it can keep.

### Nested cross-validation

If you tune settings with cross-validation and report the best score, you have the problem of the 200 random models again. Either keep a separate test set, or put the tuning inside: an outer loop measures, and in each of its rounds an inner loop tunes on the training part only. This is **nested** cross-validation. It is slow, and it is worth it when the table is too small for a separate test set.

> Cross-validation does not repair leakage. If a feature comes from the future, all folds are equally wrong, and the scores agree nicely.

### Exercise

A table has 1000 rows, and one training run takes 2 minutes. You compare 6 settings with 5 folds. How many runs is that, how long does it take one after another, and which model do you deliver at the end?

### Solution

It is `6 * 5 = 30` runs, so 60 minutes. You take the setting with the best mean, prefer the simpler one if two are nearly equal, and then train one more time on all 1000 rows with that setting. That last model is the one you deliver, so there are 31 runs in total.

### Key points

- Each fold is left out once, so every row is used for validation exactly once.
- Report the mean and the spread of the folds.
- Choose the splitter that copies real use: by class, by group or by time.
- Compare models on the same folds, and retrain the chosen one on all training rows.
- The best score of a search is too optimistic. Confirm it on a test set or with nested cross-validation.

### Questions

Question: Why use cross-validation and not one validation split?
Answer: One split depends on which rows are held out, which matters a lot for small tables. With k folds, every row is used once for validation, so the mean is steadier, and the spread shows the uncertainty. The price is k training runs.

Question: Which model do you put into production after 5-fold cross-validation?
Answer: None of the five. They only measured how good the recipe is. I train the recipe again with the chosen settings on all training data and use that model.

Question: When is ordinary k-fold wrong?
Answer: When rows are not independent or the order matters. For forecasts, it would train on the future, so I use a time series split. When several rows belong to one person, I use a group split so that no person is on both sides.

Question: Model A has a mean of 0.842 and model B 0.838 over five folds. Which do you choose?
Answer: I look at the difference in each fold and at the spread. If the difference is small compared with the spread and changes its sign, the two are equal for practical purposes. Then I take the one that is simpler, faster or easier to explain.
