---
title: In depth
level: advanced
---

## Cross-validation and data leakage
Cross-validation splits the training data into parts, trains on all but one, scores on the one left out, and repeats. The average is steadier than one split, and the spread shows how much luck is involved. It only helps if no information leaks. Leakage means the model sees something in training that it will not have in real use. Common causes are scaling or choosing features on all the data before splitting, a feature that is recorded only after the outcome, and the same person appearing in both parts. Fit every preparation step inside each fold, and split by person or by time when rows are related. A score that looks too good is the usual sign.

```python
def folds(groups, k):
    names = sorted(set(groups))
    for i in range(k):
        held = set(names[i::k])
        yield [n for n, g in enumerate(groups) if g in held]


patients = ["ann", "ann", "bo", "bo", "cy", "di"]
for test_rows in folds(patients, 2):
    print("test rows", test_rows, [patients[n] for n in test_rows])
```

Output:
```text
test rows [0, 1, 4] ['ann', 'ann', 'cy']
test rows [2, 3, 5] ['bo', 'bo', 'di']
```

### Key points

- The mean includes the rows you later test on, so information from the test part reached the training step.

### Questions

Question: You scale all the data with its mean and then run cross-validation. Why is the score slightly dishonest?
Answer: The mean includes the rows you later test on, so information from the test part reached the training step. Compute the scaling inside each fold from the training rows only.

## Bagging and boosting
Both methods combine many decision trees, but they fix different problems. A random forest uses bagging: it trains deep trees separately, each on a random sample of rows and with random features at each split, and averages them. Averaging trees that make different mistakes lowers variance, so forests are hard to overfit by adding more trees. Boosting trains small trees one after another, each correcting the errors left by the ones before. It mainly lowers bias and is often the stronger choice on tables, but it can overfit when there are too many rounds. Control it with a small learning rate, shallow trees and early stopping. Forests train in parallel easily and need less tuning.

### Key points

- Each boosted tree fits the errors that remain, so late trees can start fitting noise.

### Questions

Question: Why can adding more trees hurt a boosted model but rarely hurts a random forest?
Answer: Each boosted tree fits the errors that remain, so late trees can start fitting noise. Forest trees are independent and are averaged, so extra trees only make the average steadier.

## Thresholds, imbalance and calibration
Most classifiers output a score, and a threshold turns it into a decision. The default of 0.5 is rarely the best. Choose the threshold on validation data from the cost of each mistake. With a rare class, judge the model with a precision and recall curve, since ROC AUC can look good while most alerts are false. Oversampling or class weights can help training, but they shift the predicted probabilities, so test on data with the real class mix. If people use the score as a probability, check calibration: among cases scored 0.8, about 80 percent should be positive.

```python
scored = [(0.9, 1), (0.8, 1), (0.6, 0), (0.4, 1), (0.3, 0), (0.1, 0)]
COST_MISS, COST_FALSE_ALARM = 10, 1

for threshold in (0.2, 0.35, 0.5, 0.7):
    misses = sum(1 for s, y in scored if y == 1 and s < threshold)
    alarms = sum(1 for s, y in scored if y == 0 and s >= threshold)
    print(threshold, misses * COST_MISS + alarms * COST_FALSE_ALARM)
```

Output:
```text
0.2 2
0.35 1
0.5 11
0.7 10
```

### Key points

- Because missing a real case can cost far more than a false alarm.

### Questions

Question: Why might you flag a case with a score of only 0.4?
Answer: Because missing a real case can cost far more than a false alarm. The threshold should come from the cost of each mistake, measured on validation data, and not from a default of 0.5.
