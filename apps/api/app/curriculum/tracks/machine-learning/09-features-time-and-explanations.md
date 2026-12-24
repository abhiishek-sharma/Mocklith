---
title: Features, time and explanations
level: advanced
---

## Feature engineering and feature selection
Two teams use the same model on the same tables, and one is far better. The difference is usually the **features**. A model can only use what a row tells it. If the pattern is "customers leave when they visit less than they used to", then a column with the number of visits this month does not show it. The ratio of this month to the usual month does.

### Where good features come from

Talk to people who know the subject and ask what they look at. Then translate:

- **Ratios and differences**: debt divided by income, price compared with the mean of the category.
- **Aggregates over a history**: number, sum, mean, largest and last value over 7, 30 and 90 days.
- **Recency and frequency**: days since the last order, orders per month.
- **Trends**: the last 30 days divided by the 30 days before.
- **Parts of dates**: day of the week, holiday, days until the end of the month.
- **Interactions**: product of two columns, or a joined category such as country and device.
- **Text and pictures**: length, single flags, or an embedding from a ready model.

Trees find cut points and interactions on their own, but they are bad at ratios and differences, because they look at one column at a time. Linear models need help with every curve and interaction.

### History features without leakage

A feature for a moment may only use events **before** that moment. This is called **point-in-time** correctness. With pandas, sort by time, shift by one event, and then aggregate.

```python
import pandas as pd

orders = pd.DataFrame({
    "customer": ["a", "a", "a", "b", "b"],
    "day": pd.to_datetime(
        ["2026-01-02", "2026-01-10", "2026-02-01", "2026-01-05", "2026-01-06"]
    ),
    "amount": [20, 40, 90, 10, 30],
}).sort_values(["customer", "day"])

by = orders.groupby("customer")
orders["orders_before"] = by.cumcount()
orders["mean_before"] = by["amount"].transform(
    lambda s: s.shift(1).expanding().mean()
)
orders["days_since_last"] = by["day"].diff().dt.days
print(orders.drop(columns="day").to_string(index=False))
```

Output:
```text
customer  amount  orders_before  mean_before  days_since_last
       a      20              0          NaN              NaN
       a      40              1         20.0              8.0
       a      90              2         30.0             22.0
       b      10              0          NaN              NaN
       b      30              1         10.0              1.0
```

`shift(1)` moves the values down by one row, so each order sees only the earlier ones. Without it, the amount of the order itself would be in its own mean. The first order of each customer has no history, and the gap says so honestly.

### Fewer features can be better

Every column costs money: it must be computed, stored, monitored and explained, and it can break. Useless columns also add noise. Three ways to select:

- **Filter**: score each feature alone, for example by correlation or mutual information. Fast, but it misses features that only work together.
- **Wrapper**: train the model with different sets. Forward selection adds the best feature one by one, and backward selection removes the least useful one. Precise but slow.
- **Embedded**: the model selects during training, as lasso does.

A practical trick: add a column of random numbers. Features that are less important than the random one are candidates for removal.

```python
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression

rng = np.random.default_rng(4)
n = 1300
income, debt = rng.uniform(20, 100, n), rng.uniform(0, 60, n)
shoe, noise = rng.uniform(36, 47, n), rng.uniform(0, 1, n)
risk = 10 * debt / income + rng.normal(0, 0.5, n)

raw = np.column_stack([income, debt, shoe, noise])
more = np.column_stack([raw, debt / income])
for model in (LinearRegression(), RandomForestRegressor(min_samples_leaf=3,
                                                        random_state=0)):
    for label, X in (("raw", raw), ("with ratio", more)):
        model.fit(X[:300], risk[:300])
        score = model.score(X[300:], risk[300:])
        print(type(model).__name__, label, "R2", round(score, 2))
found = permutation_importance(model, more[300:], risk[300:], random_state=0)
for name, value in zip(("income", "debt", "shoe", "noise", "debt/income"),
                       found.importances_mean):
    print(f"  {name:12} {abs(value):.2f}")
```

Output:
```text
LinearRegression raw R2 0.79
LinearRegression with ratio R2 0.99
RandomForestRegressor raw R2 0.96
RandomForestRegressor with ratio R2 0.98
  income       0.00
  debt         0.00
  shoe         0.00
  noise        0.00
  debt/income  1.90
```

For the linear model, the ratio changes everything. Even the forest gains a little, although it can imitate a ratio with many cuts. Then permutation importance, which you will meet two lessons from now, asks what the forest uses. Once the ratio is there, all the other columns are near zero and can go.

### Work in a loop

1. Read the largest errors of the current model.
2. Ask what a person would need to know to get them right.
3. Build that feature, with point-in-time care.
4. Keep it only if the cross-validated score improves by more than the spread.

Store the code for each feature in one place that both training and production use. Large teams have a **feature store** for this: it keeps the definition, the history for training and the latest value for serving.

### Exercise

From the columns `signup_date`, `last_login`, `logins_30d` and `logins_90d`, name three features for predicting on a given day whether a user will leave. Say which mistake you must avoid.

### Solution

Days since the last login, the age of the account in days, and the trend `logins_30d / (logins_90d / 3)`, which is below 1 when the person comes less often than usual. The mistake to avoid: computing them from today's table for an old training date. Then `last_login` contains visits that happened after the moment of prediction. All values must be rebuilt as they were on that day.

### Key points

- Good features express what an expert looks at: ratios, trends, recency and comparisons.
- A history feature may only use events before the moment of prediction.
- Select features by filter, wrapper or embedded methods, always inside the training folds.
- Each feature has a cost, so keep only what clearly improves the validated score.

### Questions

Question: Which features would you build from a table of customer orders?
Answer: Count, sum and mean of orders over several windows, days since the last order, the usual time between orders, and the trend of the last window against the one before. I add the variety of products and the share of returns. Everything is computed only from orders before the prediction date.

Question: Trees find interactions on their own. Why add a ratio feature?
Answer: A tree cuts one feature at a time, so it needs many steps to imitate a ratio, and it needs many rows for that. Giving the ratio directly makes the pattern a single cut and usually improves the result.

Question: What is the difference between filter, wrapper and embedded feature selection?
Answer: A filter scores each feature on its own before modeling. A wrapper trains the model on different subsets and compares them. An embedded method selects during training, such as lasso. Filters are fast, wrappers are precise and slow, and embedded methods lie in between.

Question: What does point-in-time correct mean?
Answer: Each training row contains the feature values exactly as they were known at its prediction moment. If a table was updated later, I need its history. Otherwise the model trains on information from the future.

## Forecasting time series
You want to know how many calls come in tomorrow. The rows have an order, and neighbors are related: today looks like yesterday, and Monday looks like last Monday. This changes how you build features, how you validate, and what a good baseline is.

### The parts of a series

- **Trend**: the slow movement up or down.
- **Seasonality**: a pattern with a fixed period, such as a day, a week or a year.
- **Events**: holidays, campaigns, outages.
- **Rest**: what remains, partly chance.

A series is **stationary** if its mean, spread and relations between neighbors do not change over time. Many classic methods need this. **Differencing**, which means predicting the change from the last value, removes a trend. Subtracting the value from one season ago removes a seasonal pattern.

### Baselines first

The **seasonal naive** forecast says: like the same day last week. It is hard to beat for many business series. A complex model that loses against it should not be deployed, and this happens often.

### Turning a forecast into a table

You can use any regression model if you build rows from the past. The features are **lags** (the value 1, 7 and 14 days ago), **rolling statistics** (the mean of the last 7 days), and facts about the target day that you know in advance (day of the week, holiday).

```python
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

rng = np.random.default_rng(2)
days = pd.date_range("2024-01-01", periods=900, freq="D")
week = np.array([0, 5, 8, 6, 10, 25, 20])[days.day_of_week]
calls = 100 + 0.05 * np.arange(900) + week + rng.normal(0, 4, 900)
data = pd.DataFrame({"calls": calls, "weekday": days.day_of_week}, index=days)
for lag in (1, 7, 14):
    data[f"lag_{lag}"] = data["calls"].shift(lag)
data["mean_28"] = data["calls"].shift(1).rolling(28).mean()
data = data.dropna()
train, test = data.iloc[:-90], data.iloc[-90:]


def mae(guess):
    return round(float((test["calls"] - guess).abs().mean()), 1)


print("yesterday      ", mae(test["lag_1"]))
print("same day before", mae(test["lag_7"]))
model = HistGradientBoostingRegressor(
    learning_rate=0.05, max_iter=80, min_samples_leaf=30, random_state=0
)
X, X_new = train.drop(columns="calls"), test.drop(columns="calls")
model.fit(X, train["calls"])
print("model, level   ", mae(model.predict(X_new)))
model.fit(X, train["calls"] - train["mean_28"])
print("model, change  ", mae(model.predict(X_new) + test["mean_28"]))
```

Output:
```text
yesterday       9.1
same day before 4.4
model, level    4.2
model, change   3.1
```

The first model hardly beats the seasonal baseline. The calls rise slowly, and a tree cannot predict above the values that it saw in training. The second model predicts the **difference from the recent mean**, which has no trend, and adds the mean back. It is clearly better. The mean absolute size of the noise alone is about 3.2, so there is nothing left to win.

> `shift(1)` before `rolling(28)` is essential. Without it, the mean contains the value that you want to predict.

### Validation in time order

Never shuffle. Use **backtesting**: train on the data up to a date, forecast the following weeks, move the date forward, and repeat. Average the errors over all rounds. This copies real use, and it shows whether the quality changes over the year.

### Several steps ahead

For a forecast of 14 days, the value of yesterday is unknown for day 14. Two ways:

- **Recursive**: predict one day, use the result as input for the next. One model, but errors add up.
- **Direct**: one model for each distance, using only values that are known when the forecast is made. More work, but no growing chain of errors.

Many people forget this and evaluate with `lag_1` for day 14. That is leakage, and the result in production is much worse.

### Classic methods worth knowing

| Method | Idea |
|---|---|
| Exponential smoothing | weighted mean of the past, newer values count more; versions with trend and season |
| ARIMA | regression on past values and past errors after differencing |
| Regression with calendar features | simple to explain, good with known events |
| Boosting on lags | strong with many related series and extra columns |
| Neural forecasting models | for thousands of series with much history |

For a few short series, exponential smoothing is a very good choice. With thousands of shops and products, one **global** model trained on all series together usually wins, because the series learn from each other.

### Give a range

A single number hides the uncertainty. Whoever plans staff needs "between 110 and 135". Use quantile models, or take the errors of the backtest for each distance and add their percentiles to the forecast. The further ahead, the wider the range.

### Exercise

Compute simple exponential smoothing with `alpha = 0.5` for `[10, 12, 20, 14]`, starting with the first value. Each step is `level = alpha * value + (1 - alpha) * level`. The last level is the forecast.

### Solution

```python
level = 10.0
for value in [12, 20, 14]:
    level = 0.5 * value + 0.5 * level
    print(value, "level", level)
print("forecast", level)
```

Output:
```text
12 level 11.0
20 level 15.5
14 level 14.75
forecast 14.75
```

The jump to 20 moves the level only half way. A larger `alpha` reacts faster, and a smaller one is calmer.

### Key points

- Split by time, compare with a seasonal naive baseline, and backtest over several dates.
- Lags, rolling means and calendar facts turn a forecast into ordinary regression.
- Use only values that are known when the forecast is made, also for the distant days.
- Trees cannot follow a trend beyond the seen range, so model the change.
- Give a range and not only one number.

### Questions

Question: Why can you not use random cross-validation for time series?
Answer: The model would train on days after the ones it predicts, and neighboring days are similar, so the score would be much too good. I use rolling splits, where the training data always ends before the validation period.

Question: What is stationarity, and why does it matter?
Answer: A stationary series keeps the same mean, variance and relation between neighbors over time. Classic models such as ARMA assume it, since they learn relations that must still hold later. Differencing and seasonal differencing often make a series close to stationary.

Question: How do you forecast 30 days ahead with a model that uses lags?
Answer: Either recursively, feeding predictions back as inputs, or with direct models that only use lags of at least the forecast distance. I backtest exactly the way it runs in production, because a lag of 1 is not available for day 30.

Question: Your complex model has a MAPE of 12 percent. Is that good?
Answer: I cannot say without a baseline. If the same day of last week gives 11 percent, the model is worthless. I compare on the same backtest and look at the errors for each distance and for special days.

## Explaining what a model does
A bank refuses a loan, and the customer asks why. A doctor wants to know what the prediction is based on. And you want to know whether your model uses the right things or a leak. This lesson covers the methods that answer these questions, and what they do **not** say.

### Two kinds of questions

- **Global**: which features matter for the model as a whole?
- **Local**: why did this one row get this prediction?

Some models explain themselves: linear models by their weights, small trees by their questions. If such a model is nearly as good as a complex one, prefer it for decisions with serious consequences.

### Permutation importance

Shuffle one column in the validation data, so that it loses its connection with the label. Predict again. The fall of the score is the importance of that column.

```python
import numpy as np
from sklearn.ensemble import RandomForestClassifier

rng = np.random.default_rng(0)
n = 3000
useful, copy_noise = rng.normal(size=n), rng.normal(0, 0.1, n)
other, junk = rng.normal(size=n), rng.normal(size=n)
y = (useful + 0.5 * other + rng.normal(0, 0.5, n) > 0).astype(int)


def importance(X):
    model = RandomForestClassifier(100, min_samples_leaf=5, random_state=0)
    model.fit(X[:2000], y[:2000])
    base = model.score(X[2000:], y[2000:])
    drops = []
    for column in range(X.shape[1]):
        mixed = X[2000:].copy()
        mixed[:, column] = rng.permutation(mixed[:, column])
        drops.append(round(float(base - model.score(mixed, y[2000:])), 2) + 0)
    return drops


twin = useful + copy_noise
print("useful, other, junk")
print(importance(np.column_stack([useful, other, junk])))
print("useful, other, junk, twin")
print(importance(np.column_stack([useful, other, junk, twin])))
```

Output:
```text
useful, other, junk
[0.32, 0.11, 0.01]
useful, other, junk, twin
[0.18, 0.09, 0.01, 0.09]
```

The junk column has almost no importance. Then we add a near copy of the useful column, and the importance of the original drops, because the model can lean on its twin. So correlated features share or hide their importance. Look at groups of related columns and shuffle them together.

### Partial dependence

How does the prediction change with one feature? Set this feature to a value for all rows, predict, and take the mean. Repeat for a range of values. The resulting curve is the **partial dependence**. It shows the direction and the shape. It has a weak point: it creates impossible rows, such as a person of 18 years with 20 years of work experience.

### Shapley values

SHAP values explain one prediction as a sum: the mean prediction plus a contribution of each feature. The idea comes from game theory. Add the features one after another in every possible order, note how much the prediction changes when a feature joins, and take the mean over all orders.

```python
from itertools import permutations

BASE = {"income": 50, "debt": 10}


def model(income, debt):
    return 2 * income - 3 * debt - (20 if debt > 20 else 0)


def shapley(row):
    total = dict.fromkeys(row, 0.0)
    orders = list(permutations(row))
    for order in orders:
        current = dict(BASE)
        before = model(**current)
        for name in order:
            current[name] = row[name]
            after = model(**current)
            total[name] += (after - before) / len(orders)
            before = after
    return total


row = {"income": 60, "debt": 30}
parts = shapley(row)
print("base", model(**BASE), "prediction", model(**row))
print(parts, "sum", sum(parts.values()))
```

Output:
```text
base 70 prediction 10
{'income': 20.0, 'debt': -80.0} sum -60.0
```

The contributions add up exactly to the difference between the base and the prediction. That property makes them easy to read. This version uses one base row, and real tools use a sample of rows. With many features, trying all orders is impossible, so libraries use samples or fast exact methods for trees.

### What explanations do not tell you

- They explain the **model**, not the world. If the model uses the number of umbrellas to predict rain, the explanation says "umbrellas". Taking umbrellas away does not stop rain.
- Correlated features make the split between them partly arbitrary.
- They depend on the background rows you compare with.
- An explanation that looks reasonable does not prove that the model is right.

For a customer, a **counterfactual** is often most useful: "With a debt below 20, the answer would have been yes." Check that the change is possible for the person. "Be ten years younger" helps nobody.

### Exercise

A price model gives 320 for a flat. The mean prediction is 250. The contributions are size +90, floor -10 and age unknown. How large is the contribution of age, and how do you say this in one sentence to the owner?

### Solution

The contributions must sum to `320 - 250 = 70`. So age contributes `70 - 90 + 10 = -10`. For the owner: "Compared with an average flat, the estimate is higher mainly because of the size, and slightly lower because of the floor and the age of the building."

### Key points

- Permutation importance measures how much the score falls when one column is shuffled on held-out rows.
- Correlated features hide each other's importance.
- Partial dependence shows the shape of an effect, and SHAP splits one prediction into parts that add up.
- Explanations describe the model and prove no cause.
- For serious decisions, first try a model that can be read directly.

### Questions

Question: How do you find out which features matter in a black box model?
Answer: I use permutation importance on validation data: shuffle a feature and see how much the score falls. I treat groups of correlated features together. For the direction and shape I look at partial dependence or SHAP values.

Question: What are SHAP values?
Answer: They split one prediction into a base value plus a contribution for each feature. Each contribution is the average change of the prediction when that feature is added, over all orders of adding the features. They sum exactly to the prediction.

Question: The importance of a feature is near zero. Can you say that it has no relation to the label?
Answer: No. The model may use a correlated feature in its place, so shuffling this one changes little. I retrain without the correlated one or permute the group before I conclude anything.

Question: SHAP says that high advertising spend raises the predicted sales. Should the company spend more?
Answer: That does not follow. The value explains what the model learned from past data, and spending may simply have been high in strong seasons. To know the effect of a change, I need an experiment or a careful causal analysis.
