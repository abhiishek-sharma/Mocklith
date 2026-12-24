---
title: Watching models in production
level: advanced
---

## What to watch, from servers to decisions
A web service that breaks sends errors. A model that breaks sends numbers between 0 and 1, as always. So monitoring for models has more layers than for other services. The upper layers are the most important ones, and they are also the hardest to see.

### Four layers

| Layer | Examples | You see it |
|---|---|---|
| 1. Service | errors, p99, traffic, memory, fallbacks | at once |
| 2. Inputs | missing values, ranges, new categories, age of features | at once |
| 3. Predictions | mean score, share of positive decisions, spread | at once |
| 4. Quality | precision, recall, error in money, per group | when labels arrive |

Layer 4 is what counts, but it can take weeks. Layers 2 and 3 are the early warning.

### Compute numbers from the prediction records

If the service writes a record for each prediction, all layers can be computed from these records.

```python
from collections import defaultdict

RECORDS = [
    {"day": 1, "version": 14, "weight": 2.0, "flag": 0, "source": "model"},
    {"day": 1, "version": 14, "weight": 1.5, "flag": 1, "source": "model"},
    {"day": 1, "version": 14, "weight": 3.0, "flag": 0, "source": "model"},
    {"day": 1, "version": 14, "weight": 2.2, "flag": 0, "source": "model"},
    {"day": 2, "version": 14, "weight": None, "flag": 1, "source": "model"},
    {"day": 2, "version": 14, "weight": None, "flag": 1, "source": "model"},
    {"day": 2, "version": 14, "weight": 2.4, "flag": 0, "source": "rule"},
    {"day": 2, "version": 14, "weight": None, "flag": 1, "source": "model"},
]


def summary(records):
    days = defaultdict(list)
    for record in records:
        days[record["day"], record["version"]].append(record)
    for (day, version), rows in sorted(days.items()):
        def share(test):
            return sum(map(test, rows)) / len(rows)

        yield (f"day {day} v{version}: missing weight "
               f"{share(lambda r: r['weight'] is None):.0%}, flagged "
               f"{share(lambda r: r['flag']):.0%}, fallback "
               f"{share(lambda r: r['source'] == 'rule'):.0%}")


print(*summary(RECORDS), sep="\n")
```

Output:
```text
day 1 v14: missing weight 0%, flagged 25%, fallback 0%
day 2 v14: missing weight 75%, flagged 75%, fallback 25%
```

The share of flagged orders tripled on day 2. The cause stands right next to it: the weight is missing. Whoever sees both numbers together finds the error in one minute. Always group by the model version, so that you do not blame the world for the effect of a release.

### Join the labels when they come

```python
predictions = {"a": 1, "b": 0, "c": 1, "d": 0, "e": 1}
labels = {"a": 1, "b": 0, "c": 0, "d": 1}

known = [(predictions[i], labels[i]) for i in predictions if i in labels]
hits = sum(p and y for p, y in known)
print("labels for", len(known), "of", len(predictions))
print("precision", hits / sum(p for p, _ in known),
      "recall", hits / sum(y for _, y in known))
```

Output:
```text
labels for 4 of 5
precision 0.5 recall 0.5
```

Always show how many predictions have a label. Early labels are often not typical: reported fraud arrives quickly, and silent fraud late. So the quality of last week looks different in a month. Compare each week at the same age, for example 30 days after it.

If real labels need months, use a substitute: a sample that people review each week, or an early sign that goes along with the final label, such as a late first payment for a failed loan. Check from time to time that the substitute still agrees with the truth.

### Groups

A good total can hide a bad part. Compute layers 2 to 4 for the groups that matter: country, new and old customers, device, and, where law and care demand it, groups of people. A model that fails completely for a group with 3 percent of the traffic loses only a little in the total.

### Goals and alarms

Set a few **service level objectives**, for example "99.5 percent of the requests get an answer from the model within 100 ms" and "features are never older than 26 hours". An alarm should wake a person only if somebody must act now. For the rest, a daily report is enough. Good rules:

- Compare with the same weekday, since Monday is not Sunday.
- Demand that a value stays outside for some time or for enough rows. With 40 rows, a share jumps by chance.
- Write for each alarm what it means and what to do first. This text is called a **runbook**.
- Remove alarms that nobody acts on. People who get 30 alarms a day read none.

Also watch that there **is** data. If the records stop, all curves are calm.

### Tools

For layer 1, use what the company already has, such as Prometheus with Grafana. For layers 2 to 4, a daily query over the prediction records and a dashboard go a long way. Special products and libraries, for example Evidently, add ready tests and reports. They need the same thing as your own query: complete records.

### Exercise

You may have only five curves on the screen for a fraud model. Which do you choose?

### Solution

Share of requests answered by the fallback, because it shows errors and slowness in one number. Share of blocked payments, compared with the same weekday, as the quickest sign for all kinds of problems. The highest share of missing values among the most important features. Precision among the reviewed cases of the last week, because blocked customers are the direct harm. And the amount of fraud that got through, per week and at the same age. All of them per model version.

### Key points

- Watch service, inputs, predictions and quality. Only the last one shows the truth, and it is late.
- Write complete prediction records, and compute everything from them, grouped by version.
- Show how many labels have arrived, and compare periods at the same age.
- Look at groups, because totals hide failures.
- An alarm needs an action, a runbook and enough rows.

### Questions

Question: How does monitoring a model differ from monitoring a normal web service?
Answer: A model can answer quickly and without errors and still be wrong. So besides errors and speed I watch inputs, the distribution of predictions and the quality with real labels, per version and per group.

Question: Labels arrive after two months. How do you notice earlier that the model has a problem?
Answer: I watch missing values, new categories, the age of features and the share of positive decisions, compared with the same weekday. I let people review a weekly sample, and I use an early sign that goes along with the final label.

Question: The share of flagged orders rises from 5 to 12 percent overnight. What do you do first?
Answer: I check whether a new version was released and whether an input changed: missing values, units, new categories. That explains most jumps. If the inputs are fine, I look at a sample of flagged cases, since the change may be real. If the inputs are broken, I use the fallback or the old version.

Question: What makes a good alarm?
Answer: It fires only when a person must act, uses enough data and a fair comparison, and links to a runbook with the first steps. Alarms without an action are removed, because too many of them teach people to ignore all.

## Detect drift
The world changes, and the model stays as it was. **Drift** is the name for such changes. There are several kinds, they have different causes, and only some of them hurt. This lesson shows how to measure drift and, above all, how to react.

### The kinds

- **Data drift**: the inputs change. More customers from a new country, a new phone type.
- **Concept drift**: the relation between inputs and the right answer changes. Fraudsters find a new trick, and the same inputs now mean something else.
- **Label shift**: the share of the classes changes. In December, more orders are late.
- **Broken data**: a field is empty or has another unit. This is no change of the world, but it looks the same in the numbers. It is the most frequent cause, so check it first.

Data drift can be seen without labels. Concept drift can be seen only with labels, or through a reviewed sample.

### Measure a change

You compare a **reference**, usually the training data or a good month, with a recent window. Three common measures:

| Measure | For | How to read it |
|---|---|---|
| PSI, population stability index | numbers in bins, categories | below 0.1 calm, above 0.25 look |
| Kolmogorov-Smirnov statistic | numbers | largest gap between the two cumulative curves, 0 to 1 |
| Chi-square test | categories | p-value for equal shares |

```python
import numpy as np
from scipy.stats import ks_2samp

rng = np.random.default_rng(0)


def psi(before, now, bins=10):
    edges = np.quantile(before, np.linspace(0, 1, bins + 1))[1:-1]
    a = np.bincount(np.searchsorted(edges, before), minlength=bins)
    b = np.bincount(np.searchsorted(edges, now), minlength=bins)
    a = np.clip(a / len(before), 1e-4, None)
    b = np.clip(b / len(now), 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())


for size in (500, 100_000):
    before = rng.normal(50, 10, size)
    print("rows per window:", size)
    for name, mean in (("same", 50), ("tiny shift", 50.5), ("shift", 58)):
        now = rng.normal(mean, 10, size)
        test = ks_2samp(before, now)
        print(f"  {name:10} PSI {psi(before, now):.3f}  "
              f"KS {test.statistic:.3f}  p {test.pvalue:.3f}")
```

Output:
```text
rows per window: 500
  same       PSI 0.027  KS 0.056  p 0.413
  tiny shift PSI 0.041  KS 0.088  p 0.042
  shift      PSI 0.527  KS 0.304  p 0.000
rows per window: 100000
  same       PSI 0.000  KS 0.003  p 0.631
  tiny shift PSI 0.003  KS 0.022  p 0.000
  shift      PSI 0.600  KS 0.308  p 0.000
```

Look at the tiny shift with 100,000 rows. The p-value is practically 0, so the difference is certainly real. But it is a shift of half a point on a scale where values spread by 10. No model cares. With large data, a significance test finds every trifle. So judge the **size** of the change, PSI or the KS statistic, and not the p-value. The first block shows the other side: with only 500 rows, even two equal windows have a PSI of almost 0.03, so small windows are noisy.

The limits 0.1 and 0.25 are habits and no laws. Compute the PSI between ordinary past weeks. This shows the normal movement of your data, and your limit should lie above it.

### Many features, many false alarms

With 200 features and a daily test, some alarm every day by chance. Reduce the noise:

- Watch the **important** features most closely, those that the model relies on.
- Watch the distribution of the **prediction** itself. It sums up all inputs in the way that matters to the model.
- Compare with the same season. Coats sell in autumn every year.
- Train a small classifier to tell old rows from new ones. If it cannot, with an AUC near 0.5, the data as a whole has not moved, also not in the combination of features. If it can, its most important features show where the change is.

### Does it hurt?

Drift is a reason to look, not always a reason to act.

| Inputs | Quality | Meaning |
|---|---|---|
| stable | stable | all good |
| moved | stable | the model copes. Note it and go on |
| stable | falls | concept drift, or an error in the labels |
| moved | falls | broken data, or the model needs new training |

### What to do, in this order

1. Is it real? Enough rows, right comparison, no gap in the records?
2. Is the data broken? Look at the source, the unit, the last releases.
3. Which cases? Find the group in which the change happens.
4. Does it hurt? Labels, a reviewed sample, the simple baseline as comparison.
5. Act: repair the data, change the threshold, train again, use a rule for the group, or go back to an older version.

Training again on broken data makes things worse, because the error is then inside the model.

### Exercise

The PSI of "age of the customer" jumps from 0.02 to 0.40. The histogram shows a tall bar at 0 that was not there before. What happened, and what do you do?

### Solution

Many customers did not become newborns. A missing age is now filled with 0, probably after a change in the source system. It is broken data. I would alarm the owner, turn the 0 into a missing value at the entrance of the model, as it was in training, and check how many decisions were affected since the change. A data check with the range 18 to 120 would have caught this on the first day, so I add it. I do not train again.

### Key points

- Data drift changes the inputs, and concept drift changes the relation to the answer. The second needs labels to be seen.
- Broken data looks like drift and is the most common cause, so check it first.
- With many rows every difference is significant, so judge the size and not the p-value.
- Watch the prediction and the important features, and find your limits from ordinary weeks.
- Drift is a signal to look. Retrain only when the data is right and the quality falls.

### Questions

Question: What is the difference between data drift and concept drift?
Answer: In data drift, the distribution of the inputs changes, for example younger customers. In concept drift, the relation between inputs and result changes, for example a new kind of fraud. Data drift can be measured without labels, but concept drift shows only in the quality.

Question: An alert says that one input has drifted. Why should you not retrain at once?
Answer: The cause may be a broken data feed, and training on it would build the error into the model. The change may also have no effect on quality. I find the cause, check the quality or a reviewed sample, and then decide.

Question: Your drift test uses p-values and fires every day. What is wrong?
Answer: With very many rows, even meaningless differences are significant, and with many features some fire by chance. I use a measure of size such as PSI, set the limit from normal past weeks, and focus on important features and on the predictions.

Question: The inputs look stable, but quality falls. What could be the reason?
Answer: The relation may have changed, which is concept drift, for example through new behavior of attackers or a new competitor. It can also be a change in how labels are made. I look at the wrong cases, check the labels and then retrain on recent data, perhaps with new features.

## Retrain at the right time
Sooner or later, a model must learn again. How often? On which data? And who decides whether the new one is better? A good answer makes retraining boring: it runs, it is checked, and it only replaces the old model if that is an improvement.

### When

- **On a schedule**: every week or month. Simple and easy to plan. Good when labels arrive steadily.
- **On a signal**: quality below a limit, strong drift, enough new labels. It saves effort, but the signal must be reliable.
- **On an event**: a new product, a new country, a changed law. A person decides.

How quickly does your model get old? You can measure it from history. Train on data up to January, and test on February, March, April and so on.

```python
import numpy as np
from sklearn.linear_model import LogisticRegression

rng = np.random.default_rng(1)


def month(number, rows=4000):
    """The meaning of the second feature slowly turns around."""
    X = rng.normal(size=(rows, 2))
    z = 1.5 * X[:, 0] + (1.5 - 0.35 * number) * X[:, 1]
    return X, (rng.random(rows) < 1 / (1 + np.exp(-z))).astype(int)


months = [month(n) for n in range(9)]
once = LogisticRegression().fit(*months[0])
print("month  trained once  trained each month")
for n in (1, 3, 5, 8):
    fresh = LogisticRegression().fit(*months[n - 1])
    print(f"{n:5} {once.score(*months[n]):12.3f} {fresh.score(*months[n]):12.3f}")
```

Output:
```text
month  trained once  trained each month
    1        0.756        0.756
    3        0.687        0.716
    5        0.623        0.733
    8        0.509        0.759
```

The model from month 0 loses more and more, and the fresh one stays good. If both columns were equal, monthly training would be a waste. Do this test with your data before you choose the rhythm.

### On which data

- **All history** gives many rows, but old ones may teach outdated habits.
- **A sliding window**, for example the last 12 months, forgets the old. It must be long enough to include every season.
- **Weights** that fall with age are a compromise.

Test these variants in the same way as the rhythm. For rare events, such as fraud, keep old positive cases even if you drop the rest.

Retraining usually means the same recipe with new data. If the settings are searched anew each time, costs rise and errors are harder to trace. A new search from time to time is enough.

### The gate

No new model goes live only because it is new. An automatic check, the **gate**, compares it with the live model (the **champion**) on the **same** recent data that neither has seen.

```python
def gate(champion, challenger, minimum_gain=0.0, group_loss=0.02):
    reasons = []
    if challenger["auc"] < champion["auc"] + minimum_gain:
        reasons.append("not better in total")
    for group, score in champion["groups"].items():
        if challenger["groups"][group] < score - group_loss:
            reasons.append(f"worse for {group}")
    if challenger["p99_ms"] > 100:
        reasons.append("too slow")
    if not 0.5 < challenger["rows"] / champion["rows"] < 2:
        reasons.append("strange number of training rows")
    return ("release", []) if not reasons else ("keep the old one", reasons)


champion = {"auc": 0.812, "groups": {"new": 0.74, "old": 0.83},
            "p99_ms": 60, "rows": 50_000}
better = {**champion, "auc": 0.820, "groups": {"new": 0.75, "old": 0.84}}
uneven = {**champion, "auc": 0.825, "groups": {"new": 0.69, "old": 0.86}}
halved = {**champion, "auc": 0.814, "rows": 21_000}
for name, model in (("better", better), ("uneven", uneven), ("halved", halved)):
    print(name, *gate(champion, model))
```

Output:
```text
better release []
uneven keep the old one ['worse for new']
halved keep the old one ['strange number of training rows']
```

The second one has the best total and would harm new customers. The third looks fine, but more than half of the training data is missing, so something in the pipeline is broken. If the gate says no, the old model stays and a person gets a message.

### How automatic should it be?

Fully automatic release fits when labels come quickly, the gate is tested, a canary follows, and a bad decision is cheap, as with recommendations. If a decision affects people's money, health or rights, a person should approve, with a page that shows the comparison. Automatic training with release by hand is a good middle way for most teams.

### Loops that eat themselves

A model that recommends products creates the clicks that train the next one. Popular items become more popular, and new ones never appear. Keep some chance in the system: show a small share of the traffic another choice, record what was shown and with which probability, and use this in training. Do the same for models that block or reject.

### Learning all the time

**Online learning** updates the model with each event. It reacts within minutes, but it is harder to test, a wave of wrong data spoils it at once, and attackers can influence it. Most teams reach the same goal with daily training and fast **features**, such as counts of the last minutes. The model stays the same, and its inputs carry the news.

### Exercise

Retraining runs each Sunday. For five weeks the gate has said "keep the old one". The quality of the live model is slowly falling. What do you check?

### Solution

First the test data of the gate: is it recent, and do the labels of the last weeks exist? If it still tests on data from last year, the old model wins there forever. Second, the training data: does the window reach the present, or did a source stop five weeks ago? Third, whether a limit in the gate is too strict, for example for a tiny group with a score that jumps by chance. If all is right and the new model is no better, more of the same data does not help, and new features or another approach are needed.

### Key points

- Find the rhythm by testing on past months how quickly the model gets old.
- Use a window that includes all seasons, and keep rare cases longer.
- A gate compares champion and challenger on the same recent data, also per group and for plausibility.
- For decisions with serious effects, a person approves the release.
- Keep some chance in the system so that the model does not only learn from its own choices.

### Questions

Question: How do you decide how often to retrain?
Answer: I replay the past: train up to a month and test on the following ones, and compare with a model that is trained each month. If the old one loses little, a slow rhythm is enough. I also consider when labels arrive and what a training costs.

Question: What does the gate before an automatic release check?
Answer: The new model must not be worse than the live one on the same recent data, in total and for each important group. It must be fast enough, trained on a plausible amount of data, and pass the data checks. Otherwise the old model stays, and a person is informed.

Question: Why can a model trained on its own decisions get worse?
Answer: It sees results only for the cases it selected. A recommender learns that shown items are clicked, and a fraud model never learns whether blocked payments were fine. A small random share and recorded probabilities keep the data usable.

Question: When would you use online learning?
Answer: Rarely: when patterns change within minutes, labels arrive at once and errors are cheap, as with some advertising. It is hard to test and easy to manipulate. Often daily training with features computed in real time gives the same benefit.
