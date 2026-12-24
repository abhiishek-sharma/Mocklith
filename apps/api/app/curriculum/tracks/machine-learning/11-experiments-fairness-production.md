---
title: Experiments, fairness and production
level: advanced
---

## Hypothesis tests and A/B tests
The new model has a better offline score. Will it help real users? The only sure way is an experiment: show the old version to one half of the users and the new one to the other half, chosen by chance, and compare. This is an **A/B test**. Statistics tells you whether the difference is more than luck.

### Why chance decides who sees what

If you give the new version to everybody in June and compare with May, a holiday or a campaign can explain the difference. If users choose their version, the curious ones choose the new one. With a **random** split, the groups are equal in everything except the version, apart from chance. So a real difference must come from the version.

### The logic of a test

1. The **null hypothesis** says: there is no difference.
2. Compute how likely a difference at least as large as yours would be if that were true. This is the **p-value**.
3. If it is below a limit chosen beforehand, usually 0.05, you reject the null hypothesis. The difference is called **significant**.

The easiest test to understand is the **permutation test**. If the version does not matter, the labels A and B are arbitrary. So shuffle them many times and see how often chance alone gives a difference as large as the real one.

```python
import numpy as np

rng = np.random.default_rng(0)
a = np.array([1] * 200 + [0] * 3800)
b = np.array([1] * 248 + [0] * 3752)
real = b.mean() - a.mean()

both = np.concatenate([a, b])
count = 0
for _ in range(4000):
    rng.shuffle(both)
    count += abs(both[4000:].mean() - both[:4000].mean()) >= real
print("rates", a.mean(), b.mean(), "difference", round(real, 3))
print("p by shuffling:", round(count / 4000, 2))

pooled = both.mean()
error = np.sqrt(pooled * (1 - pooled) * (1 / 4000 + 1 / 4000))
print("z:", round(real / error, 2))
spread = np.sqrt(a.var() / 4000 + b.var() / 4000)
low, high = real - 1.96 * spread, real + 1.96 * spread
print("95% interval:", round(low, 4), "to", round(high, 4))
```

Output:
```text
rates 0.05 0.062 difference 0.012
p by shuffling: 0.02
z: 2.33
95% interval: 0.0019 to 0.0221
```

The formula gives the same answer without shuffling: the difference divided by its standard error is `z`, and values beyond 1.96 have a p-value below 0.05. The **confidence interval** is more useful than the p-value, because it shows how large the effect may be. Here it could be almost nothing or more than two points.

### Two kinds of mistakes

| Result | No real effect | Real effect |
|---|---|---|
| Test says effect | false alarm (type 1), rate alpha, usually 5 percent | right |
| Test says nothing | right | miss (type 2), rate beta |

The **power** is `1 - beta`: the chance to find an effect that is really there. People usually aim at 80 percent.

### How many users

Decide the size **before** you start. You need the base rate, the smallest effect that would matter to you, alpha and the power. For two rates, a good rule is:

```python
from math import ceil


def users_per_group(base, change):
    p = base + change / 2
    return ceil(2 * (1.96 + 0.84) ** 2 * p * (1 - p) / change**2)


for change in (0.02, 0.01, 0.005):
    print("5% base, change", change, "->", users_per_group(0.05, change))
```

Output:
```text
5% base, change 0.02 -> 2211
5% base, change 0.01 -> 8150
5% base, change 0.005 -> 31200
```

1.96 belongs to alpha 5 percent on both sides, and 0.84 to a power of 80 percent. Half the effect needs about four times as many users. If you do not have them, test something with a larger effect or a measure that reacts more.

### How experiments go wrong

- **Peeking.** You look every day and stop as soon as p is below 0.05. With many looks, the chance of a false alarm grows far above 5 percent. Fix the length, or use a method made for repeated looks (sequential testing).
- **Many measures.** With 20 measures and no effect, one is significant by chance on average. Name one main measure before the start. For the rest, use a stricter limit, for example alpha divided by the number of tests (Bonferroni).
- **Wrong unit.** If one user appears in both groups, or the split is by page view but you count users, the calculation is wrong. Split by user and analyze by user.
- **Uneven groups.** You planned 50 to 50 and got 52 to 48 with 100,000 users. That is not chance but a bug. Check it first (**sample ratio mismatch**).
- **Novelty.** People click on anything new. Run for full weeks, usually at least two.
- **Influence between groups.** In a marketplace, buyers in group B take the goods away from group A. Then split by city or by time.

Also define **guardrail** measures that must not get worse, such as speed, errors and cancellations.

### What a p-value is not

It is not the probability that the null hypothesis is true. It is not the size of the effect. With millions of users, a useless change of 0.01 points can be significant. And "not significant" does not mean "no effect". It may mean that the test was too small.

### Exercise

A test runs with 500 users in each group and shows no significant difference. The base rate is 5 percent. A manager says: "So the new version does nothing." Use the table above to answer.

### Solution

With 500 users per group the test could hardly see anything. To find a change of 2 points, from 5 to 7 percent, about 2,200 users in each group are needed, and for 1 point about 8,200. So the result says "we do not know". I show the confidence interval, which will include both a loss and a clear gain, and suggest a larger test or a more sensitive measure.

### Key points

- A random split makes the groups comparable, so a difference comes from the change.
- The p-value is the chance of such a difference or a larger one if there were no effect.
- Fix the sample size, the main measure and the length before the start.
- Peeking and many measures create false alarms.
- Report the effect with its interval, not only whether it is significant.

### Questions

Question: What does a p-value of 0.03 mean?
Answer: If there were no real difference, a difference at least this large would appear in about 3 percent of such experiments. It is not the probability that there is no effect, and it does not tell how large the effect is.

Question: You check an A/B test daily and stop when it is significant. What is wrong?
Answer: Each look is another chance for a false alarm, so the real error rate is much higher than 5 percent. I decide the sample size before the start and evaluate once, or use a sequential method that allows repeated looks.

Question: How do you choose the sample size of an experiment?
Answer: From the base rate, the smallest effect worth finding, the significance level and the power, usually 5 and 80 percent. The size grows with the inverse square of the effect, so half the effect needs four times the users.

Question: Offline metrics improve, but the A/B test shows nothing. What could be the reason?
Answer: The offline measure may not match the goal, the test may be too small, or the offline data may be biased by the old system. The new model may also be slower or computed differently in production. I check the confidence interval, the latency and whether offline and online features agree.

## Fairness, privacy and harm
A model that is right on average can still be wrong for a group of people again and again. If it decides about loans, jobs or medical care, that is a real harm and often against the law. Fairness is not a feature that you add at the end. You have to look for problems at each step.

### Where unfairness comes from

- **History in the labels.** If a company hired mostly men in the past, a model trained on "was hired" learns to prefer men.
- **Missing groups.** Few examples of a group mean poor results for it.
- **Labels that stand for something else.** Arrests are not crimes, and costs of care are not illness. If a group had less access to doctors, its costs are lower although its need is not.
- **Feedback.** The model sends more checks to one area, more cases are found there, and the next model is even more certain.

### Removing the column is not enough

"We do not use gender, so we are fair." Other columns know it: first name, hobbies, part-time work. Such a column is called a **proxy**. If you delete the sensitive column, you can no longer even measure the problem. Use it for testing, protected and with a legal basis, even if the model does not see it.

### Measure for each group

```python
import numpy as np

group = np.array(["a"] * 100 + ["b"] * 100)
real = np.array([1] * 50 + [0] * 50 + [1] * 20 + [0] * 80)
said = np.array([1] * 45 + [0] * 5 + [1] * 5 + [0] * 45
                + [1] * 12 + [0] * 8 + [1] * 4 + [0] * 76)

print("group  approved  recall  false alarms  precision")
for name in ("a", "b"):
    t, g = real[group == name], said[group == name]
    print(f"{name:5}  {g.mean():8.2f}  {g[t == 1].mean():6.2f}  "
          f"{g[t == 0].mean():12.2f}  {t[g == 1].mean():9.2f}")
```

Output:
```text
group  approved  recall  false alarms  precision
a          0.50    0.90          0.10       0.90
b          0.16    0.60          0.05       0.75
```

The overall accuracy is 89 percent. But of the people who would have paid back, group A gets the loan in 90 percent of the cases and group B only in 60 percent.

### Definitions that conflict

| Name | Demands equal | Fits when |
|---|---|---|
| Demographic parity | share of positive decisions | the labels themselves cannot be trusted |
| Equal opportunity | recall | missing a deserving person is the harm |
| Equalized odds | recall and false alarm rate | both mistakes matter |
| Calibration within groups | meaning of a score | people act on the number |

You cannot have all of them at once. If the base rates of the groups differ and the model is not perfect, it cannot be calibrated for each group and at the same time have equal recall and equal false alarm rates. This is a mathematical fact, not a weakness of a certain model. So somebody has to decide which kind of equality matters here. That is a decision for people with responsibility, with legal advice, and it must be written down.

### What you can do

1. **Data**: collect more examples of the weak group, repair or replace biased labels.
2. **Training**: weights for rows, or a penalty on unequal results.
3. **Decision**: other thresholds, if the law allows it. In some countries and areas, different thresholds for groups are forbidden.
4. **Process**: a person reviews close cases, and those affected can object.
5. **Not building it**: some uses should not be automated at all.

### Privacy

Training data often describes people. Collect only what you need, know the legal basis, and plan how to delete a person's data. Removing names is not enough: a birth date, a postal code and a gender can identify many people together. Models can also leak. A model that has memorized its training rows can reveal whether a person was in them, or even repeat their text. Less overfitting, limited access and **differential privacy**, which adds measured noise in training, reduce this risk.

### Security

Attackers adapt. They change a mail until the spam filter lets it pass, put wrong examples into your training data (**poisoning**), or send files that run code when loaded. Load models only from sources that you trust. A pickle file, the usual format in Python, can run any program when it is opened.

### Write it down

A **model card** is one or two pages: purpose, training data, results for each group, known weak points, uses that are not allowed, and who is responsible. It takes an hour and saves long discussions later.

### Exercise

A model for job applications uses the postal code, and the approval rates for two districts are 40 and 20 percent. Name three questions that you ask before you decide whether this is a problem.

### Solution

First: does the postal code stand for something protected, such as origin or income, and do we need it at all? Second: what is the label? If it is "was hired in the past", it carries old decisions, and equal treatment by the model would still copy them. Third: how do recall and false alarms look for each district, so do suitable people from one district get rejected more often? I also ask who is affected, what the law says, and whether people can object.

### Key points

- Unfair results come from history, missing groups, poor substitutes for the label and feedback loops.
- Deleting the sensitive column does not help, because other columns stand for it, and you lose the ability to measure.
- Compute recall, false alarms and precision for each group.
- Fairness definitions conflict when base rates differ, so people must choose and document one.
- Load models only from trusted sources, and keep personal data small.

### Questions

Question: Is a model fair if it does not use gender or origin as a feature?
Answer: Not necessarily. Other features, such as the postal code or first name, can stand for them, and the labels may contain old discrimination. I measure the results for each group, and I need the sensitive attribute in a protected way to do that.

Question: What is the difference between demographic parity and equal opportunity?
Answer: Demographic parity asks for the same share of positive decisions in each group. Equal opportunity asks that among the people who deserve a positive decision, the same share gets it, so equal recall. The first ignores the labels, and the second trusts them.

Question: Can a model satisfy all fairness criteria at once?
Answer: In general no. When the base rates differ and the predictions are not perfect, calibration within groups and equal error rates exclude each other. So one must choose the criterion that fits the harm at hand and explain the choice.

Question: Why should you not load a pickle file from an unknown source?
Answer: Loading a pickle can run any code that its author put inside. I only load models from sources I control, check their signatures or hashes, or use a format that holds only numbers.

## Models in production: serving and monitoring
A model in a notebook has no value. It must give predictions where decisions are made, fast enough and every day. And unlike ordinary software, it can get worse without any change to its code, because the world changes. This lesson covers how to run a model and how to notice when it fails.

### Three ways to serve

| Way | How it works | Fits |
|---|---|---|
| Batch | score all rows each night, store the results | weekly lists, mails, reports |
| Online | an API answers each request in milliseconds | fraud, search, prices |
| On the device | the model runs in the phone or machine | no network, private data |

Choose batch if you can. It is simpler, cheaper and easier to repair. Online serving is needed when the input is known only at the moment of the request.

### One package for everything

Save the **whole pipeline**, with all preparation, not only the model. Store with it: the version of the code, the version of the data, the library versions, the settings and the test results. Then you can answer the question "which model made this decision in March?". A **model registry** keeps these packages and says which one is live.

```python
import io

import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X = np.array([[1.0, 200], [2.0, 180], [8.0, 20], [9.0, 10]])
y = np.array([0, 0, 1, 1])
model = make_pipeline(StandardScaler(), LogisticRegression()).fit(X, y)

store = io.BytesIO()
joblib.dump({"model": model, "version": "2026-03-01", "features": 2}, store)
store.seek(0)
package = joblib.load(store)


def predict(row):
    if len(row) != package["features"] or not np.isfinite(row).all():
        return {"error": "bad input", "version": package["version"]}
    p = package["model"].predict_proba([row])[0, 1]
    return {"p": round(float(p), 2), "version": package["version"]}


print(predict([8.5, 15]))
print(predict([8.5, float("nan")]))
```

Output:
```text
{'p': 0.81, 'version': '2026-03-01'}
{'error': 'bad input', 'version': '2026-03-01'}
```

In real use you write to a file and not into memory. The function checks its input and returns the version with each answer.

### Training-serving skew

Training computes the features in a nightly job with SQL. The API computes them in another language with other rounding and another idea of "last 30 days". The model gets different numbers and quietly gets worse. This is **training-serving skew**. Use the same code for both, or log the features at serving time and train on these logs. A simple test: send 1000 old rows through the API and compare with the offline predictions.

### A safe release

1. **Shadow mode**: the new model gets real requests, its answers are stored but not used.
2. **Canary**: 1 percent of the traffic, then 10, then more, while you watch the numbers.
3. **A/B test** for the effect on the goal.
4. **Rollback**: one switch brings back the old version. Test this switch.

Have a **fallback** for when the model does not answer in time: a rule, the last known value or the old model.

### What to watch

- **Service**: errors, response time, requests, cost.
- **Input**: share of missing values, new categories, ranges, distribution of each feature.
- **Output**: mean score, share of positive decisions.
- **Quality**: precision and recall, as soon as the true labels arrive. For fraud this can take weeks, so the first three are your early warning.

### Drift

**Data drift** means that the inputs change: a new country, a new type of phone. **Concept drift** means that the relation changes: what fraud looks like is different now. The first can be seen without labels, the second only with them.

The **population stability index**, PSI, compares the share of rows in each bin then and now: the sum of `(now - then) * log(now / then)`. A common rule of thumb says that below 0.1 is calm, and above 0.25 needs a look.

```python
import numpy as np


def psi(then, now, bins=10):
    edges = np.quantile(then, np.linspace(0, 1, bins + 1))[1:-1]
    a = np.bincount(np.searchsorted(edges, then), minlength=bins) / len(then)
    b = np.bincount(np.searchsorted(edges, now), minlength=bins) / len(now)
    a, b = np.clip(a, 1e-4, None), np.clip(b, 1e-4, None)
    return float(((b - a) * np.log(b / a)).sum())


rng = np.random.default_rng(0)
march = rng.normal(50, 10, 20_000)
print("same source", round(psi(march, rng.normal(50, 10, 20_000)), 3))
print("moved a bit", round(psi(march, rng.normal(53, 10, 20_000)), 3))
print("moved a lot", round(psi(march, rng.normal(60, 14, 20_000)), 3))
```

Output:
```text
same source 0.002
moved a bit 0.083
moved a lot 0.691
```

A drift alarm is a reason to look, not to retrain blindly. Often the cause is a broken data source: a field that is suddenly empty, or a price in another currency. Retraining on broken data makes it worse.

### Retraining

Retrain on a schedule, or when the quality falls below a limit. Automate it, but with a **gate**: the new model goes live only if it beats the current one on recent data and passes checks for groups and speed. Keep an eye on feedback: if the model blocks all payments that look like fraud, you never learn which of them were fine. Let a small random share pass and record it.

### Exercise

On Monday the share of flagged payments jumps from 1 to 6 percent. The code did not change. List the first four things you check, in order.

### Solution

First, the input: is a feature missing, constant or in another unit since Monday? This is the most common cause and the quickest to check. Second, the traffic: did a campaign or a new country bring other customers? Third, a sample of 30 flagged payments by hand: are they fraud? A real attack is possible. Fourth, the releases of the services that deliver the data. If the input is broken, I switch to the fallback or the old version while it is repaired, and I do not retrain.

### Key points

- Prefer batch predictions unless the decision needs an answer at once.
- Package the whole pipeline with versions, and return the version with each prediction.
- The same code must compute features for training and for serving.
- Release step by step: shadow, canary, experiment, with a tested way back.
- Watch inputs and outputs, because the true labels come late.

### Questions

Question: What is the difference between data drift and concept drift?
Answer: In data drift the distribution of the inputs changes, for example new kinds of customers. In concept drift the relation between inputs and label changes, for example a new kind of fraud. Data drift can be seen without labels, while concept drift shows only when the true results arrive.

Question: What is training-serving skew, and how do you prevent it?
Answer: The features in production are computed differently from those in training, so the model sees other numbers than it learned from. I use one shared implementation or a feature store, log the features at serving time, and compare online with offline predictions on the same rows.

Question: How do you release a new model safely?
Answer: First in shadow mode, where it only records its answers. Then a small share of the traffic with alarms on errors, latency and output. Then an A/B test on the business measure. A tested rollback and a fallback exist from the first day.

Question: Labels arrive after six weeks. How do you monitor quality until then?
Answer: I watch the inputs and the scores: missing values, new categories, distribution shifts and the share of positive decisions. I let people check a sample of cases each week for early labels, and I compare with a simple baseline model on the same traffic.
