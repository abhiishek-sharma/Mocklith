---
title: Project, forecast bike rentals
level: advanced
---

## Project: data, windows and a baseline to beat
A city wants to know how many bikes will be rented at a station in the next hour, so that a van can bring more in time. You have two years of hourly counts. In this lesson you prepare the data and set a baseline. In the next one you build, test and export the network.

### The data

The counts depend on the hour, the weekday, the temperature and chance. Save the function as `data.py`.

```python
import numpy as np


def make_series(days=730, seed=0):
    rng = np.random.default_rng(seed)
    hour = np.tile(np.arange(24), days)
    day = np.repeat(np.arange(days), 24)
    weekend = (day % 7) >= 5
    season = np.sin(2 * np.pi * (day - 100) / 365)
    drift = np.repeat(rng.normal(0, 3, days), 24)
    temperature = 12 + 9 * season + drift + 3 * np.sin(2 * np.pi * (hour - 9) / 24)
    commute = np.exp(-((hour - 8) ** 2) / 3) + np.exp(-((hour - 17) ** 2) / 5)
    leisure = np.exp(-((hour - 14) ** 2) / 18)
    demand = np.where(weekend, 45 * leisure, 70 * commute + 15 * leisure)
    demand = demand * np.clip(0.3 + temperature / 20, 0.1, 1.6) + 2
    count = rng.poisson(demand)
    return count.astype("float32"), temperature.astype("float32"), hour, day % 7


count, temperature, hour, weekday = make_series()
print(len(count), "hours, mean", round(float(count.mean()), 1))
for h in (3, 8, 14, 17):
    work = count[(hour == h) & (weekday < 5)].mean()
    free = count[(hour == h) & (weekday >= 5)].mean()
    print(f"hour {h:2}: workday {work:5.1f}  weekend {free:5.1f}")
```

Output:
```text
17520 hours, mean 23.2
hour  3: workday   2.0  weekend   2.1
hour  8: workday  63.6  weekend   7.0
hour 14: workday  29.8  weekend  49.0
hour 17: workday  82.6  weekend  29.6
```

Workdays have two peaks, weekends one broad hill. A model must combine hour and weekday to get this right.

### Baselines

Before any network, ask how good simple rules are. Test them on the last fifth of the time, since the model will predict the future.

```python
from data import make_series
import numpy as np

count, temperature, hour, weekday = make_series()
start = int(len(count) * 0.8)
now = np.arange(start, len(count))
rules = {
    "last hour": count[now - 1],
    "same hour yesterday": count[now - 24],
    "same hour a week ago": count[now - 168],
}
for name, guess in rules.items():
    print(name, np.abs(count[now] - guess).mean().round(2))
```

The mean absolute error is:

| Rule | Error in bikes per hour |
|---|---|
| last hour | 9.55 |
| same hour yesterday | 9.32 |
| same hour a week ago | 6.31 |

The week matters, as expected. A network with an error of 8 would look fine without this table and would be useless. As a stronger opponent, a gradient boosting model from scikit-learn with five columns (last hour, same hour yesterday, hour, weekday, temperature) reaches 3.56. Even a perfect model cannot reach 0, because the counts contain chance: here a model that knew the true demand would still be wrong by about 3.2 bikes.

### Windows

The network gets, for each hour to predict, the counts and temperatures of the last 48 hours, and what is known about the target hour: hour, weekday and the forecast of the temperature. For a sample at position `t`, the past is `t - 48` to `t - 1`.

```python
import numpy as np


def windows(series, length):
    view = np.lib.stride_tricks.sliding_window_view(series, length)
    return view[:-1], series[length:]           # past, next value


series = np.arange(10.0)
past, target = windows(series, 4)
print(past.shape, target.shape)
print(past[0], "->", target[0])
print(past[-1], "->", target[-1])
```

Output:
```text
(6, 4) (6,)
[0. 1. 2. 3.] -> 4.0
[5. 6. 7. 8.] -> 9.0
```

The last window has no next value, so it is cut off with `[:-1]`. Always print the first and last pair. A shift by one position would put the answer into the input, and the model would look perfect.

### Split

Cut by time: 70 percent for training, 10 percent for validation, 20 percent for the test. The first windows of the validation part reach 48 hours back into the training part. That is allowed, since these hours are known at that time. What must not happen is a training **target** that lies later than a validation target.

Is the temperature of the target hour allowed? In use you only have a forecast, which has errors. If you train with the measured value, the test is too optimistic. Store the forecasts as they were made, or at least add noise of a typical size to see how much the error grows.

### Exercise

You decide to predict not the next hour but the hour 6 hours ahead. What changes in the windows and in the baselines?

### Solution

The past still ends at `t - 1`, but the target is at `t + 5`. In code: `view[:-6]` and `series[length + 5:]`. The rule "last hour" becomes "last known hour", which is now 6 hours old and much worse. The rules "yesterday" and "a week ago" stay valid, because 24 and 168 hours are longer than 6. The error of the network will be a little higher, since recent changes help less.

### Key points

- Look at the data by hour and weekday before you model it.
- Simple rules such as "a week ago" are strong for data with a rhythm.
- Print the first and last window to catch a shift by one.
- Split by time, and use only what is known at the moment of the forecast.

### Questions

Question: Why do you need a baseline for a forecast?
Answer: An error alone does not say whether it is good. Rules such as "same hour a week ago" cost nothing and are often hard to beat. If the network is not clearly better, it is not worth its upkeep.

Question: What is the most common mistake when you build windows from a time series?
Answer: The target or something after it slips into the input, often through a shift by one or through scaling with values from the whole series. The results are then far too good. I print single windows with their positions and test with a series such as 0, 1, 2, 3.

Question: Why may validation windows contain hours from the training period as input?
Answer: At the time of the prediction, these hours are in the past and known. The rule is about targets: the model must not learn from targets that lie after the ones it is tested on.

## Project: train, test and export the forecaster
The table is ready, and the number to beat is known. Now you build a small network with two inputs, train it with care, and pack it so that a server can use it.

### The model

The files are `data.py` from the last lesson and `forecast.py` with the code below. The first part turns the series into arrays.

```python
import keras
import numpy as np
from keras import layers

from data import make_series

PAST = 48


def make_arrays():
    count, temperature, hour, weekday = make_series()
    view = np.lib.stride_tricks.sliding_window_view
    history = np.stack([count, temperature], axis=1)
    past = view(history, PAST, axis=0)[:-1].transpose(0, 2, 1)
    return (
        {
            "past": past.astype("float32"),
            "week_hour": (weekday * 24 + hour)[PAST:].astype("int32"),
            "forecast": temperature[PAST:, None],
        },
        count[PAST:, None],
    )
```

`past` has the shape `(N, 48, 2)`: samples, hours, features. `week_hour` is a number from 0 to 167, one for each hour of the week. As an embedding it lets the network learn a value for "Monday, 8" directly.

```python
def build(past_train, forecast_train):
    scale_past = layers.Normalization(axis=-1)
    scale_past.adapt(past_train)
    scale_forecast = layers.Normalization(axis=-1)
    scale_forecast.adapt(forecast_train)

    past = keras.Input((PAST, 2), name="past")
    week_hour = keras.Input((), dtype="int32", name="week_hour")
    forecast = keras.Input((1,), name="forecast")

    p = layers.GRU(32)(scale_past(past))
    w = layers.Embedding(168, 8)(week_hour)
    x = layers.Concatenate()([p, w, scale_forecast(forecast)])
    x = layers.Dense(64, activation="relu")(x)
    x = layers.Dropout(0.1)(x)
    out = layers.Dense(1, activation="softplus")(x)
    return keras.Model(
        {"past": past, "week_hour": week_hour, "forecast": forecast}, out
    )
```

`softplus` is a smooth curve that is always positive, so the model never predicts fewer than 0 bikes. All scaling is inside the model.

### Train

```python
def train():
    keras.utils.set_random_seed(0)
    x, y = make_arrays()
    a, b = int(len(y) * 0.7), int(len(y) * 0.8)
    part = lambda lo, hi: ({k: v[lo:hi] for k, v in x.items()}, y[lo:hi])
    x_train, y_train = part(0, a)
    model = build(x_train["past"], x_train["forecast"])
    model.compile(keras.optimizers.Adam(2e-3), loss="poisson", metrics=["mae"])
    model.fit(
        x_train, y_train, validation_data=part(a, b),
        epochs=100, batch_size=128,
        callbacks=[
            keras.callbacks.ReduceLROnPlateau(patience=3, factor=0.3),
            keras.callbacks.EarlyStopping(
                patience=8, restore_best_weights=True
            ),
        ],
    )
    return model, part(b, len(y))
```

The loss `"poisson"` fits counts: an error of 5 matters more when 3 bikes are normal than when 80 are. You read the mean absolute error, because it is easy to explain. `fit` shuffles the training windows, which is fine here, since each window is complete in itself.

### Judge

Run `model.evaluate` on the test part once and compare the mean absolute error with the best rule from the last lesson. The network should be clearly better than "a week ago", because it knows the temperature. The real opponent is the boosted model with 3.56, which trains in seconds. If the network does not beat that, ship the simpler model. If it is even worse than the rule, check in this order: one batch can be overfitted, the windows are not shifted, the scaling was learned on training rows, the learning rate fits.

Then look at the error by hour and by weekday. For the van, the morning peak matters most. If the model is too low exactly there, a good average does not help.

### Tests

```python
import keras
import numpy as np

from forecast import build, make_arrays


def test_window_ends_right_before_the_target():
    x, y = make_arrays()
    assert np.array_equal(x["past"][1:, -1, 0], y[:-1, 0])


def test_output_is_positive_and_survives_saving(tmp_path):
    x, _ = make_arrays()
    few = {name: value[:16] for name, value in x.items()}
    model = build(few["past"], few["forecast"])
    before = model.predict(few, verbose=0)
    assert before.shape == (16, 1) and (before >= 0).all()
    model.save(tmp_path / "m.keras")
    again = keras.models.load_model(tmp_path / "m.keras")
    assert np.allclose(before, again.predict(few, verbose=0), atol=1e-5)
```

The first test protects against the most dangerous mistake. The last count in window number `i + 1` must be the target of window `i`. The second test needs no training, so it takes only seconds.

### Export and run

`model.export("serving/bikes/1")` writes the graph for a server. Forecasts are needed once per hour for each station, so a scheduled job is enough: load the model, build one window for each station, predict all in one call, and write the result to a table. A web service that is always on would add work without use.

Write down for later: the weekly error against the rule "a week ago", the share of hours with missing counts, and the date of the last training. When a new cycle path or a price change alters the pattern, the old rule adapts after a week and the network does not. If the rule wins for two weeks, train again.

### Exercise

The city adds 40 new stations with no history. How do you extend the model, and what do you predict on the first day?

### Solution

Train one model for all stations, with inputs that describe a station, such as the distance to the center, the number of racks and the typical size of its demand. Then a new station can use what others have taught. An embedding by station number alone would not help, because a new number has no learned row. On the first day the past window is empty, so use the average window of similar stations. Mark these forecasts as uncertain, and switch to the real history after one or two weeks.

### Key points

- Combine a layer that reads the past with embeddings for known facts such as the hour of the week.
- Choose the loss and the last activation to fit counts.
- Put all scaling into the model, so that the server sends raw values.
- Test the position of the windows and the saving, without training.
- Compare with the simple rule also after the release.

### Questions

Question: Why does the hour of the week go through an embedding and not in as a number?
Answer: As a number, hour 167 would be far away from hour 0, although one follows the other, and the effect would have to be a smooth line. An embedding gives each of the 168 hours its own learned vector, so sharp peaks on workday mornings are easy to learn.

Question: Why use a Poisson loss for counts?
Answer: The spread of counts grows with their mean. The Poisson loss takes this into account, so the model does not spend all its effort on the busiest hours. It needs a positive output, which softplus ensures.

Question: The network has the same error as "same hour a week ago". What do you do?
Answer: I check the windows, the scaling and whether one batch can be overfitted. Then I test the same features with a boosted tree model. If that is no better either, the features hold no more information, and I look for new ones, such as rain or events, or stay with the simple rule.
