---
title: Prepare columns and join the steps
level: basic
---

## Scale and reshape number columns
A table holds age in years (18 to 90) and income (0 to 200,000). For a method that measures distances, a difference of 1,000 in income then counts far more than 40 years of age, just because the numbers are larger. **Scaling** brings columns to a similar size, so that the unit no longer decides.

### Who needs it

| Needs scaling | Does not care |
|---|---|
| nearest neighbors, SVM, k-means, PCA | decision trees |
| linear models with a penalty, neural networks | random forests, gradient boosting |

Distances and penalties compare columns with each other. Trees ask one column at a time "above or below?", and the order of the values does not change by scaling.

### The scalers

- `StandardScaler` subtracts the mean and divides by the spread. It is the usual choice.
- `MinMaxScaler` maps the smallest training value to 0 and the largest to 1.
- `RobustScaler` uses the median and the range of the middle half of the data, so a few extreme values do not disturb it.
- `MaxAbsScaler` only divides by the largest absolute value. Zeros stay zero, which keeps sparse tables small.

```python
import numpy as np
from sklearn.preprocessing import MinMaxScaler, RobustScaler, StandardScaler

income = np.array([[20.0], [22.0], [25.0], [27.0], [30.0], [900.0]])
for scaler in (StandardScaler(), MinMaxScaler(), RobustScaler()):
    values = scaler.fit_transform(income).ravel().round(2)
    print(f"{type(scaler).__name__:15}", values)
```

Output:
```text
StandardScaler  [-0.46 -0.46 -0.45 -0.44 -0.43  2.24]
MinMaxScaler    [0.   0.   0.01 0.01 0.01 1.  ]
RobustScaler    [ -0.92  -0.62  -0.15   0.15   0.62 134.46]
```

One extreme income presses all others together in the first two rows. `RobustScaler` keeps them apart. The extreme value stays extreme, which is honest.

Do not mix up `StandardScaler` with `Normalizer`. A scaler works on columns. `Normalizer` works on each **row** and gives it the length 1. That fits text vectors and is wrong for most tables.

### Change the shape of a column

Prices, incomes and counts often have many small values and a long tail of large ones. A linear model does better if you take the logarithm first.

```python
import numpy as np
from sklearn.preprocessing import FunctionTransformer, KBinsDiscretizer
from sklearn.preprocessing import PolynomialFeatures

price = np.array([[1.0], [10.0], [100.0], [1000.0]])
log = FunctionTransformer(np.log1p, inverse_func=np.expm1)
print("log:", log.fit_transform(price).ravel().round(2))

bins = KBinsDiscretizer(n_bins=2, encode="ordinal", strategy="uniform")
print("bins:", bins.fit_transform(price).ravel())

both = np.array([[2.0, 3.0]])
poly = PolynomialFeatures(degree=2, include_bias=False).fit(both)
print(poly.get_feature_names_out(["a", "b"]).tolist())
print(poly.transform(both)[0].tolist())
```

Output:
```text
log: [0.69 2.4  4.62 6.91]
bins: [0. 0. 0. 1.]
['a', 'b', 'a^2', 'a b', 'b^2']
[2.0, 3.0, 4.0, 6.0, 9.0]
```

- `np.log1p` is `log(1 + x)`, which also works for 0.
- `PowerTransformer` finds a similar curve by itself and `QuantileTransformer` forces the values into an even or normal spread.
- `KBinsDiscretizer` turns a number into steps. With `strategy="quantile"` each step has about the same number of rows, which is usually better than equal widths. Here equal widths put three of four prices into one step.
- `PolynomialFeatures` adds squares and products, so a linear model can fit curves and combined effects. The number of columns explodes: 100 columns with degree 2 give 5,150. `SplineTransformer` gives smooth curves with fewer problems at the edges.

### Scale the target

Sometimes the target needs the logarithm, for example house prices. `TransformedTargetRegressor` applies a function to `y` before `fit` and the inverse to the predictions, so you still read real prices:

```python
import numpy as np
from sklearn.compose import TransformedTargetRegressor
from sklearn.linear_model import LinearRegression

size = np.array([[1], [2], [3], [4]])
price = np.array([10.0, 100.0, 1000.0, 10000.0])
model = TransformedTargetRegressor(
    LinearRegression(), func=np.log, inverse_func=np.exp
)
print(model.fit(size, price).predict([[2.5]]).round(1))
```

Output:
```text
[316.2]
```

### New values outside the known range

A `MinMaxScaler` gives 1.4 for a value above the training maximum. This is correct and usually no problem. With `clip=True` it is cut to 1. A scaler does not warn you about values it has never seen, so check ranges where the data enters.

### Exercise

A column has the training values 10, 20 and 30. Compute by hand what `StandardScaler` gives for the new value 40. The spread uses division by the number of rows.

### Solution

The mean is 20. The squared distances are 100, 0 and 100, and their mean is 66.67, so the spread is about 8.165. The result is `(40 - 20) / 8.165`, about 2.45. Note that pandas `std()` divides by the number of rows minus 1 and would give 10. This difference is the reason why hand checks with pandas do not match exactly.

### Key points

- Scale for distances, penalties and networks; trees do not need it.
- `StandardScaler` is the default choice, `RobustScaler` helps with extreme values.
- `Normalizer` works on rows and is not a scaler for columns.
- Use a logarithm for long tails, and `TransformedTargetRegressor` for the target.

### Questions

Question: Why does k-nearest neighbors need scaled features and a decision tree not?
Answer: Neighbors are found by distance, and a column with large numbers dominates the distance. A tree splits one column at a time by a threshold. Scaling moves the threshold but not the order of the values, so the tree stays the same.

Question: What is the difference between StandardScaler and Normalizer?
Answer: StandardScaler treats each column and gives it mean 0 and spread 1, with values learned in `fit`. Normalizer treats each row and scales it to length 1, and it learns nothing. The first is for tables, the second mostly for text vectors.

Question: A column has a few huge outliers. Which scaler do you take, and why?
Answer: RobustScaler, because the median and the middle range hardly change with a few extreme values. With StandardScaler or MinMaxScaler the normal values would be pressed into a tiny range. A logarithm is another option for positive values.

Question: What does TransformedTargetRegressor do?
Answer: It transforms the target before training, for example with a logarithm, and applies the inverse to the predictions. The model learns on a friendlier scale, and users and metrics still see the original unit.

## Encode categories as numbers
Most models calculate, so a column with "red", "blue" and "green" must become numbers. How you do it changes what the model can learn, and a wrong choice tells the model something that is not true.

### One column per value

`OneHotEncoder` makes a column of 0 and 1 for each value. This says only "is it red?", with no order.

```python
import pandas as pd
from sklearn.preprocessing import OneHotEncoder

train = pd.DataFrame({"city": ["Oslo", "Lima", "Oslo", "Cairo"]})
new = pd.DataFrame({"city": ["Lima", "Quito"]})

encoder = OneHotEncoder(handle_unknown="ignore", sparse_output=False)
encoder.set_output(transform="pandas")
print(encoder.fit_transform(train))
print(encoder.transform(new).to_numpy())
```

Output:
```text
   city_Cairo  city_Lima  city_Oslo
0         0.0        0.0        1.0
1         0.0        1.0        0.0
2         0.0        0.0        1.0
3         1.0        0.0        0.0
[[0. 1. 0.]
 [0. 0. 0.]]
```

"Quito" was not in the training data. With `handle_unknown="ignore"` it becomes a row of zeros. Without it, the encoder raises an error, usually at night in production. The default result is a **sparse** matrix, which stores only the ones. For columns with many values this saves a lot of memory. Set `sparse_output=False` to see a normal table.

Useful options:

- `min_frequency=20` puts all values with fewer than 20 rows into one column for rare values. With `handle_unknown="infrequent_if_exist"`, unknown values go there too.
- `drop="if_binary"` keeps one column for a feature with two values, since the second says the same.
- `drop="first"` removes one column per feature. Plain linear regression without a penalty needs this, because otherwise the columns always add up to 1 and the weights are not unique. For models with a penalty and for trees it is not needed.

### One number per value

`OrdinalEncoder` replaces each value by a number: 0, 1, 2. For a linear model that is only right if there is a real order, and you must give it:

```python
import pandas as pd
from sklearn.preprocessing import OrdinalEncoder

sizes = pd.DataFrame({"size": ["small", "large", "medium", "giant"]})
encoder = OrdinalEncoder(
    categories=[["small", "medium", "large"]],
    handle_unknown="use_encoded_value",
    unknown_value=-1,
)
encoder.fit(sizes[:3])
print(encoder.transform(sizes).ravel())
print(OrdinalEncoder().fit(sizes[:3]).categories_[0].tolist())
```

Output:
```text
[ 0.  2.  1. -1.]
['large', 'medium', 'small']
```

Without your list, the order is alphabetical: large, medium, small. That order is wrong here. Trees can work with plain numbers even without a meaningful order, because they can cut several times.

`LabelEncoder` looks similar but is meant only for the target `y`. Classifiers accept text labels in `y`, so you rarely need it at all.

### Many different values

A postal code can have thousands of values. One-hot encoding then creates thousands of columns with a few ones each. `TargetEncoder` replaces a value by the mean of the target for it, pulled toward the total mean when there are few rows.

```python
import numpy as np
from sklearn.preprocessing import TargetEncoder

shop = np.array(["a"] * 40 + ["b"] * 40 + ["c"] * 2).reshape(-1, 1)
late = np.array([1] * 8 + [0] * 32 + [1] * 30 + [0] * 10 + [1, 1])
encoder = TargetEncoder(smooth=10).fit(shop, late)
print("mean of all:", round(late.mean(), 3))
print(encoder.transform([["a"], ["b"], ["c"], ["new"]]).ravel().round(3))
```

Output:
```text
mean of all: 0.488
[0.258 0.698 0.573 0.488]
```

Shop "c" has two rows, both late, but gets a value near the total mean and not 1.0, since two rows prove little. An unknown shop gets the total mean.

This encoding uses the target, so it can leak it: the row's own answer is part of its feature. `fit_transform` avoids this. It computes the value for each row from other parts of the data. So `fit(X, y).transform(X)` is not the same as `fit_transform(X, y)` here, and on training data you must use the second. A pipeline does it right without your help.

### Which one?

| Column | Model | Encoding |
|---|---|---|
| few values, no order | any | one-hot |
| real order | any | ordinal with your list |
| many values | linear, neighbors | target encoding, or one-hot with `min_frequency` |
| any | trees and boosting | ordinal, or the built-in support for categories |

`pandas.get_dummies` also creates 0 and 1 columns, but it learns nothing. If a value is missing in new data, the table has fewer columns, and the model fails. Use it for looking at data and an encoder for models.

### Exercise

You trained with the values "card" and "cash". In production "voucher" appears. What do the default `OneHotEncoder`, one with `handle_unknown="ignore"`, and `get_dummies` do?

### Solution

The default encoder raises a `ValueError` that names the unknown value. With `ignore`, the row gets zeros in both columns and the model gives an answer, which is less certain. `get_dummies` on the new data creates a column "voucher" that the model does not know and may miss the others, so the columns no longer match. The second is usually the best for a service, together with a log entry when it happens.

### Key points

- One-hot encoding makes no claim about order; ordinal encoding does.
- Always decide what happens with unknown values: `handle_unknown`.
- Use `min_frequency` or `TargetEncoder` for columns with many values.
- `TargetEncoder` uses the answers, so training rows need `fit_transform` or a pipeline.
- `LabelEncoder` is for `y`, not for features.

### Questions

Question: Why is it wrong to give a linear model the values red = 0, green = 1, blue = 2?
Answer: The model would treat blue as twice green and green as exactly between the others. There is no such order. One-hot columns let the model learn a separate effect for each color.

Question: Why is OneHotEncoder better than pandas get_dummies in a model?
Answer: The encoder remembers the categories of the training data and always creates the same columns, with a rule for unknown values. `get_dummies` looks only at the table it gets, so new data can produce other columns.

Question: How would you encode a column with 5,000 different product codes?
Answer: I would group rare codes with `min_frequency`, or use `TargetEncoder` with smoothing, which gives one number per code. In gradient boosting I can use the built-in category support after grouping. I also ask whether a property of the product, such as its type, says the same with fewer values.

Question: Why can target encoding cause leakage?
Answer: The encoded value of a row contains the answers of rows with the same category, including its own. For rare categories this nearly gives the answer away. The encoder therefore computes training values with a split, so each row is encoded without its own target.

## Fill missing values
Real tables have gaps: a sensor was off, a customer skipped a question. Most estimators refuse them with "Input X contains NaN". Before you fill anything, ask why the value is missing. The reason decides what is right.

### Three reasons

- By pure chance: a cable was loose. Filling does little harm.
- Depending on other columns: older people skip the question about income more often. Filling with the help of these columns works well.
- Depending on the missing value itself: people with very high income do not answer. Any filled value is then biased, and the fact that it is missing is a signal of its own.

Dropping rows with gaps is rarely a good way. You lose data, the rest may not be typical, and in production you must still answer for rows with gaps. Dropping a column is reasonable when nearly all of it is empty.

### Simple filling

```python
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer

table = pd.DataFrame(
    {"age": [25, np.nan, 40, 90], "rooms": [2.0, 3.0, np.nan, 3.0]}
)
imputer = SimpleImputer(strategy="median", add_indicator=True)
imputer.set_output(transform="pandas")
print(imputer.fit_transform(table))
print(imputer.statistics_)

city = pd.DataFrame({"city": ["Oslo", np.nan, "Lima"]})
names = SimpleImputer(strategy="constant", fill_value="unknown")
print(names.fit_transform(city).ravel())
```

Output:
```text
    age  rooms  missingindicator_age  missingindicator_rooms
0  25.0    2.0                   0.0                     0.0
1  40.0    3.0                   1.0                     0.0
2  40.0    3.0                   0.0                     1.0
3  90.0    3.0                   0.0                     0.0
[40.  3.]
['Oslo' 'unknown' 'Lima']
```

- `strategy` may be `"mean"`, `"median"`, `"most_frequent"` or `"constant"`. The median is safer for columns with a long tail. For text, a constant such as "unknown" keeps the information.
- `add_indicator=True` adds a column with 0 and 1 for each feature that had gaps in training. The model can then learn that the gap itself means something.
- The filled numbers are learned from the training data and reused for new rows, as with a scaler.

A training column that is completely empty has no median. It is dropped from the result, unless you set `keep_empty_features=True`. This can surprise you when a column is empty in one fold only.

### Fill with the help of other columns

`KNNImputer` finds the most similar rows and takes the mean of their values. `IterativeImputer` trains a small model that predicts each column from the others.

```python
import numpy as np
from sklearn.impute import IterativeImputer, KNNImputer, SimpleImputer

size = np.arange(20, 120, 10.0)
rows = np.column_stack([size, 3 * size + 5])
rows[7, 1] = np.nan             # the true value is 275
tools = [SimpleImputer(), KNNImputer(n_neighbors=2), IterativeImputer()]
for tool in tools:
    filled = tool.fit_transform(rows)
    print(f"{type(tool).__name__:17} {filled[7, 1]:.1f}")
```

Output:
```text
SimpleImputer     191.7
KNNImputer        275.0
IterativeImputer  275.0
```

The mean ignores that this flat is large. The others use the size. Before version 1.10, `IterativeImputer` was marked as experimental, and you had to unlock it with `from sklearn.experimental import enable_iterative_imputer` first. `KNNImputer` compares distances, so scale the columns first, and it is slow for large tables.

Do not expect too much. For a good boosted model, clever filling often gives no better predictions than the median plus an indicator. Test it with cross-validation like any other step.

### Models that accept gaps

`HistGradientBoostingClassifier` and its regressor take NaN directly. At each split they learn to which side rows with a gap should go. Decision trees and random forests can do this too in newer versions. For tables with many gaps this is often the simplest good solution.

### Traps

- Zeros, -1, 999 or an empty text may stand for "missing". Replace them by NaN first, or the model learns from fake numbers. `SimpleImputer(missing_values=-1)` can also handle one such code.
- Never fill the target. Remove rows without an answer.
- Do not fill before you split. The median must come from training rows only.
- In a time series, do not fill with later values, since they are not known at that time.

### Exercise

The column `last_purchase_days` is empty for customers who never bought anything. A colleague fills it with the median, 34 days. What is the problem, and what is better?

### Solution

The gap has a clear meaning: no purchase. Filled with 34, these customers look like typical active buyers, which is the opposite of the truth. Better is an extra column `has_bought` with 0 or 1, for example through `add_indicator=True`, and for a linear model a neutral value in the original column. Boosting with NaN learns the difference by itself.

### Key points

- Ask why a value is missing before you fill it.
- The median plus an indicator column is a strong simple solution.
- Fill values are learned from the training rows only.
- Histogram-based gradient boosting accepts NaN without any filling.
- Replace codes such as 999 by NaN first.

### Questions

Question: How do you handle missing values in a classification project?
Answer: I look at how much is missing, in which columns, and why. As a baseline I use the median for numbers and "unknown" for text, with an indicator column, inside a pipeline. Then I compare with a model that takes NaN directly. I choose by cross-validation.

Question: When is dropping rows with missing values acceptable?
Answer: When there are few of them, the gaps are random, and rows with gaps cannot appear in use. Otherwise I lose information, may distort the sample, and have no answer for incomplete rows in production.

Question: What does add_indicator do, and why can it help?
Answer: It adds a 0 or 1 column that says whether the value was missing. If the gap depends on something important, for example people who hide their income, the model can use this fact. The filled value alone would hide it.

Question: Why must an imputer be fitted on training data only?
Answer: The fill value is learned from data. If the test rows take part, they influence the training data, and the test score is no longer independent. In use you do not have future rows either.

## Pipelines and column transformers
You now have scalers, encoders and imputers. Done by hand, you must call each one in the right order, once with `fit_transform` and once with `transform`, for each group of columns, and again in production. One slip gives wrong numbers without an error. A **pipeline** joins all steps and the model into a single estimator.

### A chain of steps

```python
from sklearn.datasets import load_wine
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = load_wine(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, stratify=y, random_state=0
)
plain = KNeighborsClassifier().fit(X_train, y_train)
model = make_pipeline(StandardScaler(), KNeighborsClassifier())
model.fit(X_train, y_train)
print("without scaling:", round(plain.score(X_test, y_test), 3))
print("with scaling:   ", round(model.score(X_test, y_test), 3))
print([name for name, step in model.steps])
```

Output:
```text
without scaling: 0.667
with scaling:    0.933
['standardscaler', 'kneighborsclassifier']
```

`model.fit` calls `fit_transform` on each step but the last and `fit` on the last. `model.predict` calls `transform` on each step and `predict` on the last. So training rows teach the scaler, and other rows only pass through it.

`make_pipeline` names the steps after their classes. With `Pipeline([("scale", StandardScaler()), ("knn", KNeighborsClassifier())])` you choose the names. Reach a step with `model["knn"]` or `model[0]`, and a part of the chain with `model[:-1]`, for example to see the prepared data.

### Different steps for different columns

`ColumnTransformer` sends each group of columns through its own steps and puts the results side by side.

```python
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

train = pd.DataFrame(
    {
        "age": [22, 35, np.nan, 58, 44, 29],
        "visits": [1, 4, 2, 9, 7, 1],
        "plan": ["free", "pro", "free", "team", "pro", "free"],
        "note": list("abcdef"),
    }
)
stays = [0, 1, 0, 1, 1, 0]

numbers = make_pipeline(SimpleImputer(strategy="median"), StandardScaler())
prepare = ColumnTransformer(
    [
        ("num", numbers, ["age", "visits"]),
        ("cat", OneHotEncoder(handle_unknown="ignore"), ["plan"]),
    ],
    remainder="drop",
)
model = make_pipeline(prepare, LogisticRegression()).fit(train, stays)

new = pd.DataFrame({"plan": ["pro", "other"], "visits": [8, 1], "age": [50, None]})
print(model.predict(new))
print(model[0].get_feature_names_out().tolist())
```

Output:
```text
[1 0]
['num__age', 'num__visits', 'cat__plan_free', 'cat__plan_pro', 'cat__plan_team']
```

- Each entry has a name, a transformer and the columns.
- Columns that are not named are dropped, because `remainder="drop"` is the default. That is why `note` has no effect. With `remainder="passthrough"` they are kept as they are.
- Columns are chosen by name, so their order in `new` does not matter, and a missing column raises an error.
- For many columns, choose by type: `make_column_selector(dtype_include="number")` in place of a list.
- `get_feature_names_out()` gives the names after all steps, which you need to explain a model.

### Why this prevents leakage

When you test a model with several splits, the whole pipeline is trained again for each split, on its training rows only. The mean, the median and the known categories never contain test rows. If you scale the whole table first and split later, this protection is gone. With scaling the damage is small. With steps that use the target, such as choosing columns or target encoding, it can turn noise into a great score.

### One object to save

The pipeline takes the raw table and gives the answer. So the service that uses the model needs no copy of the preparation code. This is the main reason why teams use pipelines even without cross-validation.

You can skip a step by setting it to `"passthrough"`. The settings of inner steps are reached with two underscores: `model.set_params(logisticregression__max_iter=500)`. Searches over settings use this form, as a later lesson shows.

### Exercise

A colleague computes `X_scaled = StandardScaler().fit_transform(X)` for the whole table, splits it, trains and saves only the model with `joblib`. Name two problems, and say how a pipeline solves them.

### Solution

First, the scaler has seen the test rows, so the test score is not fully honest. Second, the scaler is not saved. In production nobody knows the mean and spread, so new rows arrive in the wrong scale or are scaled by their own mean. A pipeline is fitted after the split, learns from the training rows only, and is saved as one object with the scaler inside.

### Key points

- A pipeline is one estimator: `fit` learns all steps, `predict` applies them.
- `ColumnTransformer` gives each group of columns its own preparation, and drops the rest by default.
- Everything that learns from data belongs inside the pipeline, so that tests stay honest.
- Save the pipeline, not only the model.

### Questions

Question: How does a pipeline prevent data leakage?
Answer: All steps are fitted together, only on the training rows of each split. Test rows pass through `transform` and `predict` only. So no mean, no fill value and no chosen column can contain information from the rows used for scoring.

Question: What happens to columns that you do not list in a ColumnTransformer?
Answer: They are dropped by default. `remainder="passthrough"` keeps them unchanged, and `remainder` can also be a transformer. I check the output names, because a forgotten column gives no warning.

Question: How do you set a hyperparameter of a model inside a pipeline?
Answer: With the name of the step, two underscores and the name of the setting, for example `model.set_params(svc__C=10)`. The same form is used in a parameter grid. Nested steps are chained: `columntransformer__num__simpleimputer__strategy`.

Question: Why should you save the whole pipeline and not only the final model?
Answer: The model expects prepared numbers. If the preparation lives in other code, both can drift apart, and wrong inputs give bad answers without an error. The pipeline takes raw rows and always applies the values learned in training.
