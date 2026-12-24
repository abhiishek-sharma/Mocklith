---
title: Judging a model
level: intermediate
---

## Measures for regression
A model predicts delivery times. Is it good? "It is off by 6 minutes on average" is one answer. "Its worst misses are an hour" is another. A **metric** condenses thousands of errors into one number, and each metric hides something different.

### The common measures

| Measure | Formula | Unit | Character |
|---|---|---|---|
| MAE, mean absolute error | mean of `abs(y - guess)` | same as the label | easy to explain, calm with outliers |
| MSE, mean squared error | mean of `(y - guess)**2` | label squared | punishes large misses |
| RMSE | square root of the MSE | same as the label | like MSE, but readable |
| MAPE | mean of `abs(y - guess) / abs(y)` | percent | compares different sizes, fails near zero |
| R squared | `1 - MSE / variance of y` | none | share of the variance explained |

```python
import numpy as np

truth = np.array([30, 45, 25, 60, 40], dtype=float)
steady = np.array([36, 39, 31, 54, 46], dtype=float)
risky = np.array([31, 44, 26, 59, 62], dtype=float)


def report(name, guess):
    miss = truth - guess
    mae = np.abs(miss).mean()
    rmse = np.sqrt((miss**2).mean())
    r2 = 1 - (miss**2).sum() / ((truth - truth.mean()) ** 2).sum()
    print(f"{name}: MAE {mae:.1f}  RMSE {rmse:.1f}  R2 {r2:.2f}")


report("steady", steady)
report("risky ", risky)
```

Output:
```text
steady: MAE 6.0  RMSE 6.0  R2 0.76
risky : MAE 5.2  RMSE 9.9  R2 0.35
```

The steady model misses by 6 each time. The risky one misses by 1 four times and by 22 once. The MAE prefers the risky model, and the RMSE prefers the steady one. Neither measure is wrong. If one hour of delay loses a customer, use the RMSE. If each minute costs the same, use the MAE.

A quick fact: the RMSE is never smaller than the MAE. A large gap between them tells you that there are some very large misses.

### R squared

R squared compares your model with the simplest baseline, which always predicts the mean of the labels. 1 means perfect, 0 means no better than the mean, and it can be **negative** when the model is worse than the mean. That happens on test data more often than people expect. R squared has no unit, so it does not tell you whether a miss of 6 minutes is acceptable. Report it together with an error in the unit of the label.

On training rows, R squared of plain linear regression never falls when you add a feature, even a random one. So never use it on training rows to choose features.

### Errors in percent

For sales of 10 pieces and of 10,000 pieces, an error of 5 means different things. The MAPE looks at relative errors, but it has two problems. It explodes when the truth is close to zero. And it is not fair: a guess that is too low can be wrong by at most 100 percent, but one that is too high has no limit. So a model tuned on MAPE tends to guess too low. The sum of absolute errors divided by the sum of the truth, often called **WAPE**, avoids most of this.

### What a metric pulls toward

The value that minimizes the MSE is the **mean** of the possible outcomes. The value that minimizes the MAE is the **median**. For a skewed label, such as waiting times, these differ a lot.

```python
import numpy as np

waits = np.array([2, 3, 3, 4, 5, 6, 40], dtype=float)
grid = np.arange(0, 41, 0.5)
by_mae = grid[np.argmin([np.abs(waits - g).mean() for g in grid])]
by_mse = grid[np.argmin([((waits - g) ** 2).mean() for g in grid])]
print("best single guess by MAE:", by_mae, "median:", np.median(waits))
print("best single guess by MSE:", by_mse, "mean:", waits.mean())
```

Output:
```text
best single guess by MAE: 4.0 median: 4.0
best single guess by MSE: 9.0 mean: 9.0
```

This helps you choose. If you add up predictions, such as total demand, you want the mean, so use the squared error. If you tell one customer a typical time, the median is more honest.

### Quantiles when one side costs more

A shop loses more from missing stock than from too much. Then predict a high **quantile**, for example a value that demand exceeds only 1 time in 10. The **pinball loss** does this: it weighs misses on one side more than on the other. In scikit-learn, `GradientBoostingRegressor(loss="quantile", alpha=0.9)` trains such a model. Two quantiles, such as 10 and 90 percent, give you a range and not only a point.

> The metric is not the business goal. Agree on it with the people who use the result, and check now and then that a better metric really leads to better decisions.

### Exercise

The truth is `[100, 200, 0.5]` and the guess is `[110, 190, 2.5]`. Compute the MAPE and the WAPE, and explain the difference.

### Solution

```python
import numpy as np

truth = np.array([100, 200, 0.5])
guess = np.array([110, 190, 2.5])
miss = np.abs(truth - guess)
print("MAPE", round(float((miss / truth).mean() * 100), 1), "percent")
print("WAPE", round(float(miss.sum() / truth.sum() * 100), 1), "percent")
```

Output:
```text
MAPE 138.3 percent
WAPE 7.3 percent
```

The last row misses by only 2, but that is 400 percent of a tiny truth, and it takes over the MAPE. The WAPE compares totals, so the small row has little weight.

### Key points

- MAE is easy to read and calm with outliers, RMSE punishes large misses.
- R squared compares with predicting the mean and can be negative on new data.
- MAPE breaks near zero and favors low guesses.
- Squared error leads to the mean, absolute error to the median.
- Choose the metric by what a miss costs.

### Questions

Question: When do you choose RMSE over MAE?
Answer: When large errors are much worse than small ones, because squaring gives them more weight. If each unit of error costs the same, or the data has outliers that I do not want to chase, I choose the MAE.

Question: Can R squared be negative, and what does it mean?
Answer: Yes, on test data or for a badly fitted model. It means that the model has a larger squared error than always predicting the mean of the labels. Then the baseline is better than the model.

Question: Why is MAPE risky for sales forecasts?
Answer: It divides by the truth, so days with zero or tiny sales make it infinite or huge. It also punishes high guesses more than low ones, so a model chosen by MAPE tends to forecast too little. I use WAPE or the MAE and compare with a baseline.

Question: MAE is 5 and RMSE is 30. What does that say about the errors?
Answer: Most errors are small and a few are very large, because squaring lets the large ones dominate the RMSE. I look at these rows first, since they may share a cause such as wrong data.

## Confusion matrix, precision, recall and F1
One in 100 payments is a fraud. A model that always says "fine" is right 99 percent of the time and stops nothing. Accuracy treats all rows as equal and hides what happens to the rare class. So we count the kinds of right and wrong answers separately.

### Four counts

For a binary task, call the class you look for **positive**.

| Truth | Predicted positive | Predicted negative |
|---|---|---|
| Really positive | true positive (TP) | false negative (FN), a miss |
| Really negative | false positive (FP), a false alarm | true negative (TN) |

This table is the **confusion matrix**. From it come the measures that you use every day:

- **Precision** = TP / (TP + FP). Of the cases we flagged, how many were right?
- **Recall** = TP / (TP + FN). Of the real cases, how many did we find? Doctors call it sensitivity.
- **Specificity** = TN / (TN + FP). Of the negatives, how many did we leave alone?
- **F1**: `2 * precision * recall / (precision + recall)`. One number for both.

```python
from sklearn.metrics import confusion_matrix, f1_score
from sklearn.metrics import precision_score, recall_score

truth = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0]
guess = [1, 1, 0, 0, 1, 0, 0, 0, 0, 0]

tp = sum(t == 1 and g == 1 for t, g in zip(truth, guess))
fp = sum(t == 0 and g == 1 for t, g in zip(truth, guess))
fn = sum(t == 1 and g == 0 for t, g in zip(truth, guess))
print("TP", tp, "FP", fp, "FN", fn)
print("precision", round(tp / (tp + fp), 2), "recall", tp / (tp + fn))
print("library  ", round(precision_score(truth, guess), 2),
      recall_score(truth, guess), "F1", round(f1_score(truth, guess), 2))
print(confusion_matrix(truth, guess))
```

Output:
```text
TP 2 FP 1 FN 2
precision 0.67 recall 0.5
library   0.67 0.5 F1 0.57
[[5 1]
 [2 2]]
```

In scikit-learn, rows are the truth and columns are the guesses, and class 0 comes first. So the matrix reads `[[TN, FP], [FN, TP]]`. Other tools turn it around, so always check.

### Precision against recall

If you flag more cases, you find more real ones, but you also raise more false alarms. In general recall rises and precision falls. Which one matters more depends on the cost.

| Task | Worse mistake | So favor |
|---|---|---|
| Screening for a serious disease | missing a sick person | recall |
| Moving mail to the spam folder | losing a real mail | precision |
| Suggesting films | a bad suggestion among ten | precision at the top |
| Finding fraud for a team of 5 people | the team can check only 100 cases a day | precision in the top 100 |

The last row shows a common case: the people behind the model have limited time. Then use **precision at k**: rank by score, take the first `k`, and count how many are right.

### Why F1 uses the harmonic mean

Take precision 1.0 and recall 0.02. The ordinary mean is 0.51, which sounds acceptable for a useless model. The harmonic mean is 0.04. It is close to the smaller of the two, so both must be good. F1 values precision and recall equally. If you do not, use **F-beta**: with beta 2, recall counts more, and with beta 0.5, precision counts more. Better still, use the real costs.

F1 ignores the true negatives. It also depends on which class you call positive, so say which one it is.

### More than two classes

You get one precision and one recall for each class. To combine them:

- **Macro** average: the plain mean over the classes. A rare class counts as much as a common one.
- **Weighted** average: the mean weighted by how many rows each class has.
- **Micro** average: count all TP, FP and FN together first. When each row has exactly one class, this equals the accuracy.

```python
from sklearn.metrics import classification_report

truth = ["cat"] * 8 + ["dog"] * 8 + ["owl"] * 2
guess = ["cat"] * 7 + ["dog"] * 1 + ["dog"] * 7 + ["cat"] * 1 + ["cat", "owl"]
print(classification_report(truth, guess, digits=2))
```

Output:
```text
              precision    recall  f1-score   support

         cat       0.78      0.88      0.82         8
         dog       0.88      0.88      0.88         8
         owl       1.00      0.50      0.67         2

    accuracy                           0.83        18
   macro avg       0.88      0.75      0.79        18
weighted avg       0.85      0.83      0.83        18
```

The accuracy looks good because cats and dogs dominate. The recall for owls is only half. The macro average shows a part of this, and the line for the class shows all of it. So read the lines first and the averages later.

### Exercise

Of 1000 parcels, 50 are damaged. A model flags 60 parcels, and 40 of them are really damaged. Fill in the four counts, and compute the accuracy, the precision and the recall.

### Solution

```python
flagged, damaged, both, total = 60, 50, 40, 1000
tp, fp, fn = both, flagged - both, damaged - both
tn = total - tp - fp - fn
print("TP", tp, "FP", fp, "FN", fn, "TN", tn)
print("accuracy", (tp + tn) / total)
print("precision", round(tp / (tp + fp), 2), "recall", tp / (tp + fn))
```

Output:
```text
TP 40 FP 20 FN 10 TN 930
accuracy 0.97
precision 0.67 recall 0.8
```

The accuracy is 97 percent, but a model that flags nothing already has 95 percent. Precision and recall show the real picture: one in three alarms is false, and one in five damaged parcels is missed.

### Key points

- Accuracy hides the rare class. Compare it with always predicting the common one.
- Precision asks how many alarms are right, recall asks how many real cases were found.
- Which one matters depends on the cost of a miss and of a false alarm.
- F1 is high only when both are high.
- With several classes, read the numbers for each class before any average.

### Questions

Question: Explain precision and recall with an example.
Answer: For a fraud model, precision is the share of flagged payments that are really fraud. Recall is the share of all frauds that were flagged. High precision means few false alarms, and high recall means few misses.

Question: For a test that screens for a serious disease, which matters more?
Answer: Usually recall, because a missed case can cost a life while a false alarm mostly leads to a second test. Precision still matters, since too many false alarms cause worry and cost. Often a sensitive first test is followed by a more exact second one.

Question: Why is F1 the harmonic mean?
Answer: The harmonic mean stays close to the smaller value. So a model cannot hide a recall near zero behind a perfect precision, which the ordinary mean would allow.

Question: What is the difference between macro and micro averaging?
Answer: Macro computes the measure for each class and takes the plain mean, so rare classes count equally. Micro adds up all counts first, so common classes dominate. For a task with one class per row, micro F1 equals the accuracy.

## Thresholds, ROC and precision-recall curves
Most classifiers give a score, not a decision. You make the decision by choosing a **threshold**: everything above it is positive. The usual 0.5 is only a default. This lesson shows how to judge the scores themselves and how to choose the threshold.

### One model, many decisions

```python
import numpy as np

truth = np.array([1, 1, 0, 1, 0, 1, 0, 0, 0, 0])
score = np.array([0.95, 0.85, 0.8, 0.6, 0.55, 0.4, 0.3, 0.2, 0.15, 0.05])

print("cut   precision  recall  false positive rate")
for cut in (0.9, 0.7, 0.5, 0.35):
    flag = score >= cut
    tp = (flag & (truth == 1)).sum()
    fp = (flag & (truth == 0)).sum()
    print(f"{cut:4}  {tp / (tp + fp):9.2f}  {tp / 4:6.2f}  {fp / 6:6.2f}")
```

Output:
```text
cut   precision  recall  false positive rate
 0.9       1.00    0.25    0.00
 0.7       0.67    0.50    0.17
 0.5       0.60    0.75    0.33
0.35       0.67    1.00    0.33
```

Moving the threshold down finds more real cases and raises more false alarms. Recall can only rise on the way down. Precision usually falls, but it can also go up for a moment, as in the last line, when the next rows happen to be real cases. A curve shows all thresholds at once.

### The ROC curve and its area

The **ROC curve** draws recall (also called the true positive rate) against the **false positive rate**, FP / (FP + TN), for every threshold. A perfect model goes straight up to the corner at the top left. Random scores give the diagonal.

The **area under the curve**, ROC AUC, has a clear meaning: take a random positive and a random negative row; the AUC is the probability that the positive one has the higher score. 1.0 is a perfect order, and 0.5 is random. Below 0.5, the order is upside down.

```python
import numpy as np
from sklearn.metrics import average_precision_score, roc_auc_score

truth = np.array([1, 1, 0, 1, 0, 1, 0, 0, 0, 0])
score = np.array([0.95, 0.85, 0.8, 0.6, 0.55, 0.4, 0.3, 0.2, 0.15, 0.05])

positive, negative = score[truth == 1], score[truth == 0]
wins = sum(p > n for p in positive for n in negative)
print("pairs won:", wins, "of", len(positive) * len(negative))
print("by pairs:", wins / 24, "library:", roc_auc_score(truth, score))
print("average precision:", round(average_precision_score(truth, score), 3))
```

Output:
```text
pairs won: 21 of 24
by pairs: 0.875 library: 0.875
average precision: 0.854
```

The AUC uses only the **order** of the scores. If you square all scores, it stays the same. So it does not tell you whether a score of 0.8 really means 80 percent.

### When the ROC curve is too kind

With a rare class, the false positive rate looks harmless because the negatives are so many. Suppose there are 100 frauds in 100,000 payments. A false positive rate of 1 percent sounds small, but it is 999 false alarms. With 90 frauds found, the precision is only 8 percent. The ROC curve does not show this.

The **precision-recall curve** does. It draws precision against recall. Its area, usually computed as **average precision**, has a baseline equal to the share of positives: 0.001 in this example, not 0.5. For rare classes, look at this curve first.

| Property | ROC AUC | Average precision |
|---|---|---|
| Random model | 0.5 | share of positives |
| Reacts to the class balance | no | yes |
| Use it when | both classes matter | the rare positives matter |

### Choosing the threshold by cost

Give each kind of mistake a price, and pick the threshold with the lowest total on **validation** rows.

```python
import numpy as np

rng = np.random.default_rng(6)
truth = (rng.uniform(size=5000) < 0.1).astype(int)
score = np.clip(rng.normal(0.25 + 0.35 * truth, 0.15), 0, 1)

MISS, ALARM = 50, 4
cuts = np.arange(0.05, 1.0, 0.05)
costs = []
for cut in cuts:
    flag = score >= cut
    misses = ((truth == 1) & ~flag).sum()
    alarms = ((truth == 0) & flag).sum()
    costs.append(int(misses * MISS + alarms * ALARM))
best = int(np.argmin(costs))
print("cost at 0.5:", costs[9])
print("best cut:", round(cuts[best], 2), "cost:", costs[best])
```

Output:
```text
cost at 0.5: 7584
best cut: 0.4 cost: 5692
```

A miss costs far more than an alarm, so the best threshold is below 0.5. If the scores are true probabilities, there is even a formula: flag when `p > ALARM / (ALARM + MISS)`, here 0.07. The scores in this example are not probabilities, so the formula does not fit and we search instead.

Other rules are common too: "the highest recall with a precision of at least 90 percent", or "the 200 highest scores each day". Fix the threshold on validation rows, then measure once on the test rows.

> A threshold belongs to one version of one model. When you retrain, choose it again.

### Exercise

Model A has scores `[0.9, 0.8, 0.3, 0.2]` and model B `[0.6, 0.55, 0.52, 0.51]` for rows with the labels `[1, 1, 0, 0]`. What are the AUC values? What happens with a threshold of 0.5?

### Solution

```python
from sklearn.metrics import roc_auc_score

truth = [1, 1, 0, 0]
for name, score in (("A", [0.9, 0.8, 0.3, 0.2]), ("B", [0.6, 0.55, 0.52, 0.51])):
    flags = [int(s >= 0.5) for s in score]
    print(name, "AUC", roc_auc_score(truth, score), "flags at 0.5:", flags)
```

Output:
```text
A AUC 1.0 flags at 0.5: [1, 1, 0, 0]
B AUC 1.0 flags at 0.5: [1, 1, 1, 1]
```

Both order the rows perfectly, so both have an AUC of 1. But B flags everything at 0.5. With a threshold of 0.53 it would be perfect. Ranking and deciding are two separate questions.

### Key points

- A threshold turns scores into decisions. 0.5 is a default, not a law.
- ROC AUC is the chance that a random positive scores higher than a random negative.
- For rare positives, use the precision-recall curve. Its baseline is the share of positives.
- Choose the threshold on validation rows by the cost of misses and alarms, or by the capacity to act.

### Questions

Question: What does an AUC of 0.8 mean?
Answer: If I pick one positive and one negative row at random, the model gives the positive one the higher score in 80 percent of the cases. It describes the order of the scores, not a threshold and not whether the scores are real probabilities.

Question: Why can ROC AUC look good while the model is useless for fraud?
Answer: Fraud is rare, so even a small false positive rate means many false alarms compared with the few frauds. The ROC curve divides the alarms by the huge number of negatives and hides them. The precision-recall curve shows that most alarms are wrong.

Question: How do you choose a classification threshold?
Answer: I put a cost on misses and false alarms and choose the threshold with the lowest total cost on validation data. If the team can only handle a fixed number of cases, I take the top k. I confirm the result once on the test set and choose again after each retraining.

Question: You multiply all scores by one half. What happens to the AUC and to the accuracy at 0.5?
Answer: The AUC stays the same, because the order of the rows does not change. The accuracy at 0.5 changes, because now no score is above 0.5 and everything is predicted negative.

## Imbalanced classes and honest probabilities
Fraud, broken machines and rare diseases have one thing in common: the interesting class is tiny. Training then has two problems. The model sees few positive examples, and the loss is dominated by the negatives. This lesson covers what helps, what only seems to help, and how to check that a predicted 0.8 means 80 percent.

### First, do the simple things

1. **Judge correctly.** Use precision, recall and average precision, not accuracy.
2. **Split with stratification**, so that every part has enough positives.
3. **Move the threshold.** Often the scores are fine and only the default 0.5 is wrong.
4. **Get more positives**, for example from a longer period.

Only then change the training.

### Class weights and resampling

- **Class weights** make a mistake on a rare row cost more. In scikit-learn, `class_weight="balanced"` gives each class the same total weight.
- **Undersampling** removes negatives. Training gets faster, but information is lost.
- **Oversampling** repeats positives. A method such as SMOTE creates new ones between neighbors, which can help with small numeric tables and can also create impossible rows.

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, recall_score

rng = np.random.default_rng(9)
X = rng.normal(size=(20_000, 4))
z = 1.5 * X[:, 0] + X[:, 1] - 5
y = (rng.uniform(size=20_000) < 1 / (1 + np.exp(-z))).astype(int)
X_train, X_test, y_train, y_test = X[:10_000], X[10_000:], y[:10_000], y[10_000:]
print("share of positives:", round(float(y_train.mean()), 3))

for weight in (None, "balanced"):
    model = LogisticRegression(class_weight=weight).fit(X_train, y_train)
    p = model.predict_proba(X_test)[:, 1]
    print(f"{weight!s:9}", "recall:", round(recall_score(y_test, p >= 0.5), 2),
          " AP:", round(average_precision_score(y_test, p), 2),
          " mean p:", round(float(p.mean()), 3))
```

Output:
```text
share of positives: 0.029
None      recall: 0.09  AP: 0.32  mean p: 0.03
balanced  recall: 0.82  AP: 0.32  mean p: 0.295
```

Look closely. The weights raise the recall at 0.5 a lot, but the average precision hardly moves. So the **order** of the rows is as good as before. The weights did nearly the same as a lower threshold would have done. And there is a price: the mean predicted probability is now far above the real share of positives. The scores are no longer probabilities.

> Resample only the training rows, after the split. If you oversample first, copies of one row land in both training and test, and the score is a fantasy. The test rows keep the real class balance.

### What calibration means

A model is **calibrated** if, among all rows with a predicted probability of about 0.8, about 80 percent are really positive. You need this whenever the number itself is used: for expected cost, for a price, or when a person reads it.

To check, sort the predictions into bins and compare the mean prediction with the real share. A chart of this is a **reliability curve**.

```python
import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.metrics import brier_score_loss, log_loss

rng = np.random.default_rng(12)
p_true = rng.uniform(0.02, 0.98, 50_000)
y = (rng.uniform(size=50_000) < p_true).astype(int)
odds = (p_true / (1 - p_true)) ** 2.5
too_sure = odds / (1 + odds)

for name, p in (("honest", p_true), ("too sure", too_sure)):
    real, said = calibration_curve(y, p, n_bins=5, strategy="uniform")
    print(name, "said", said.round(2), "real", real.round(2))
    print("   log loss", round(log_loss(y, p), 3),
          "Brier", round(brier_score_loss(y, p), 3))
```

Output:
```text
honest said [0.11 0.3  0.5  0.7  0.89] real [0.11 0.31 0.5  0.71 0.89]
   log loss 0.522 Brier 0.174
too sure said [0.05 0.29 0.5  0.7  0.95] real [0.2  0.42 0.51 0.59 0.81]
   log loss 0.663 Brier 0.194
```

Both models have the same order, so the same AUC. The second says 0.95 where the truth is about 0.8, and 0.05 where it is about 0.2. Two measures notice this: the **log loss** and the **Brier score**, which is the mean squared difference between the probability and the label. Lower is better for both.

### Repairing the probabilities

Calibration fits a small function from the raw score to the real share, on rows that the model did not train on.

- **Platt scaling** fits a sigmoid. It has two parameters and works with little data.
- **Isotonic regression** fits any rising step function. It is more flexible and needs more data, roughly a thousand rows or more.
- **Temperature scaling** divides the scores of a neural network by one number.

In scikit-learn, `CalibratedClassifierCV` does this with cross-validation. Logistic regression is usually close to calibrated by itself. Random forests tend to avoid the extremes, naive Bayes and large neural networks are often too sure, and an SVM has no probabilities at all, only distances.

If you trained on a resampled set, you can correct the probability with a formula. When only a share `s` of the negatives was kept, the right value is `p * s / (p * s + 1 - p)`.

### Exercise

You kept 5 percent of the negatives for training, and the model says 0.60 for a payment. What is the corrected probability?

### Solution

```python
def corrected(p, kept):
    return p * kept / (p * kept + 1 - p)


print(round(corrected(0.60, 0.05), 3))
```

Output:
```text
0.07
```

In the training set, negatives were 20 times rarer than in real life. So the odds must be divided by 20, and 0.60 becomes about 7 percent.

### Key points

- For rare classes, fix the measure and the threshold before you change the training.
- Class weights and resampling often act like a lower threshold and distort the probabilities.
- Resample only training rows, never validation or test rows.
- Calibrated means that rows with a prediction of 0.8 are positive 80 percent of the time.
- Log loss and the Brier score judge probabilities. AUC judges only the order.

### Questions

Question: How do you handle a data set with 1 percent positives?
Answer: I use a stratified split and average precision or recall at a fixed precision, not accuracy. I train a normal model and choose the threshold by cost. If that is not enough, I try class weights or undersampling on the training rows only, and I correct the probabilities afterwards.

Question: Why is it wrong to oversample before splitting?
Answer: Copies of the same positive row, or points built from it, end up in both training and test. The model has then already seen the test cases, so the score is much too good. The split comes first, and only the training part is resampled.

Question: What is calibration, and when does it matter?
Answer: Predicted probabilities match the real frequencies: of the rows with 0.8, about 80 percent are positive. It matters when the number is used directly, for example in expected cost or prices. If only the ranking is used, it does not matter.

Question: Two models have the same AUC, but one has a much worse log loss. What is going on?
Answer: They order the rows equally well, but the second gives probabilities that are off, for example too extreme. Calibrating it on held-out rows can repair the log loss without changing the order.

## Bias, variance and learning curves
Your model is not good enough. Should you get more data, choose a bigger model or a smaller one? Guessing costs weeks. The two words **bias** and **variance** tell you which of these can help.

### Two ways to be wrong

- **Bias** is the error of a model that is too simple for the pattern. A straight line through a curve is wrong however much data you give it. The model **underfits**.
- **Variance** is the error of a model that reacts too much to the rows it happened to get. Train it on another sample, and you get a very different model. It **overfits**: it learns noise.

The expected squared error on new rows is the sum of three parts: bias squared, variance and **noise** that no model can remove. The first two usually pull against each other. More flexibility lowers the bias and raises the variance.

### Seeing it happen

We fit polynomials of rising degree to 20 noisy points of a sine curve. We repeat it for 300 different samples and split the error into its parts.

```python
import numpy as np

rng = np.random.default_rng(0)
grid = np.linspace(0.05, 0.95, 50)
truth = np.sin(2 * np.pi * grid)

print("degree  bias^2  variance  sum")
for degree in (1, 3, 5, 9):
    curves = []
    for _ in range(300):
        x = np.sort(rng.uniform(0, 1, 20))
        y = np.sin(2 * np.pi * x) + rng.normal(0, 0.3, 20)
        fit = np.polynomial.Polynomial.fit(x, y, degree)
        curves.append(np.clip(fit(grid), -3, 3))
    curves = np.array(curves)
    bias = ((curves.mean(axis=0) - truth) ** 2).mean()
    variance = curves.var(axis=0).mean()
    print(f"{degree:6}  {bias:6.3f}  {variance:8.3f}  {bias + variance:.3f}")
```

Output:
```text
degree  bias^2  variance  sum
     1   0.152     0.032  0.184
     3   0.002     0.022  0.025
     5   0.000     0.090  0.090
     9   0.003     0.459  0.461
```

Degree 1 is nearly the same line for each sample, but it is the wrong shape: high bias. Degree 9 is right on average, but each single curve is wild: high variance. The best sum is in between.

### Diagnosis from two numbers

You cannot measure bias and variance on a real problem, because you do not know the truth. But you can compare the training score, the validation score and the score that is possible at best, for example that of a careful person.

| Training error | Validation error | Diagnosis | What helps |
|---|---|---|---|
| high | about the same | underfitting | better features, larger model, less regularization, longer training |
| low | much higher | overfitting | more data, simpler model, more regularization, fewer features |
| low | low | good | check for leakage, then test |
| high | much higher | both | first make the model able to fit, then restrain it |

More rows do **not** cure underfitting. A line stays a line. That is why the diagnosis comes before the purchase of data.

### Learning curves

A **learning curve** shows the training and validation score for growing amounts of training data. It answers the question "would more data help?"

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import learning_curve
from sklearn.tree import DecisionTreeClassifier

rng = np.random.default_rng(3)
X = rng.normal(size=(6000, 5))
curve = X[:, 0] * X[:, 1] + 0.5 * X[:, 2]
y = (curve + rng.normal(0, 0.3, 6000) > 0).astype(int)

for model in (LogisticRegression(), DecisionTreeClassifier(random_state=0)):
    sizes, train, valid = learning_curve(
        model, X, y, train_sizes=[100, 1000, 4800], cv=5
    )
    print(type(model).__name__)
    for n, a, b in zip(sizes, train.mean(axis=1), valid.mean(axis=1)):
        print(f"  rows {n:4}  train {a:.2f}  validation {b:.2f}")
```

Output:
```text
LogisticRegression
  rows  100  train 0.76  validation 0.66
  rows 1000  train 0.70  validation 0.69
  rows 4800  train 0.70  validation 0.70
DecisionTreeClassifier
  rows  100  train 1.00  validation 0.61
  rows 1000  train 1.00  validation 0.81
  rows 4800  train 1.00  validation 0.83
```

For the linear model, both scores meet at a low level early. It cannot express the product of two features, so more rows are useless. For the tree, the training score is perfect, and the validation score is lower but still climbing. There, more rows help, and so does a limit on the depth or an average of many trees.

A **validation curve** is the same idea with a hyperparameter on the axis. It shows where the model turns from underfitting to overfitting.

### Two refinements

With very large neural networks, the picture changes a little. When a model is far larger than needed to fit the training rows, the test error can fall again. This is called **double descent**. It does not remove the need for validation, but it explains why "smaller is safer" is not always true there.

And the noise part is real. If the labels disagree with each other in 5 percent of the cases, no model gets below that. Then better labels help more than better models.

### Exercise

A model has 12 percent error on training rows and 13 percent on validation rows. People make about 2 percent errors on the same task. A colleague wants to buy twice as much data. What do you say?

### Solution

I advise against it for now. The gap between training and validation is only 1 point, so variance is small. The gap between the training error and what is possible is about 10 points, so the model underfits. More data would hardly change that. I would give the model better features or more capacity, train longer or lower the regularization, and look at the wrong training rows. If the training error falls and a gap to validation opens, more data becomes a good purchase.

### Key points

- Bias is error from a model that is too simple, variance is error from reacting to chance in the sample.
- High error on training and validation means underfitting. A large gap means overfitting.
- More data helps against variance, not against bias.
- A learning curve shows whether more data will pay off.
- Noise in the labels sets a limit that no model can pass.

### Questions

Question: Explain the bias-variance tradeoff.
Answer: A simple model makes systematic errors, which is bias, but changes little between samples. A flexible model can follow the pattern, but it also follows the noise of its sample, which is variance. The error on new data contains both, so the best model lies between the extremes, or we lower the variance by averaging, regularization or more data.

Question: A model scores 99 percent on training data and 74 percent on validation data. What now?
Answer: It overfits. I try more data, a simpler model, stronger regularization, fewer features or early stopping. I also check that the validation rows come from the same source, since a difference between the two sets can look the same.

Question: When does more data not help?
Answer: When the model underfits. Then the training and validation scores are both poor and close together, and the learning curve is flat. The model needs better features or more flexibility.

Question: How does averaging many models affect bias and variance?
Answer: The average keeps about the same bias but lowers the variance, as long as the models do not all make the same errors. This is why a random forest of deep trees works better than one deep tree.
