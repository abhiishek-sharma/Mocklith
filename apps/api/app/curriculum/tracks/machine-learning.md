---
title: Machine learning basics
group: data
summary: Train, test and judge models, and avoid leaks and misleading scores.
aliases: ML, supervised learning, statistical learning
---

# Basic

## Learning from examples
In ordinary code, you write the rules. In machine learning, you show examples and a training procedure finds a rule. Each example has features, which are the inputs, such as size and age. In supervised learning it also has a label, which is the answer you want to predict. If the label is a number, the task is regression. If it is a category, the task is classification. Unsupervised learning has no labels and looks for structure, such as groups of similar customers. Always compare with a simple baseline, for example always predicting the mean. If you cannot beat it, the model is not useful.

```python
sizes = [40, 60, 80, 100]
prices = [90, 130, 170, 210]

mean_x = sum(sizes) / 4
mean_y = sum(prices) / 4
slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(sizes, prices)) / sum(
    (x - mean_x) ** 2 for x in sizes
)
intercept = mean_y - slope * mean_x
print("learned:", slope, intercept)
print("price for 70:", slope * 70 + intercept)
```

Output:
```text
learned: 2.0 10.0
price for 70: 150.0
```

Question: How do you decide whether a problem is regression or classification?
Answer: Look at the label. If you predict a number on a scale, such as a price, it is regression. If you predict one of a set of categories, such as spam or not spam, it is classification.

## Training, validation and test data
A model can score well on data it has already seen simply by remembering it. So you split the data. The training set fits the model. The validation set helps you choose between models and settings. The test set is used once, at the end, to estimate how the model will do on new data. If you keep adjusting after looking at the test score, you are choosing what suits that set, and the score becomes too optimistic. A random split is also wrong for some data. For events over time, train on the past and test on the future.

```python
rows = list(range(1, 11))  # ten days of data, oldest first

train = rows[:6]
validation = rows[6:8]
test = rows[8:]
print("train", train)
print("validation", validation)
print("test", test)
```

Output:
```text
train [1, 2, 3, 4, 5, 6]
validation [7, 8]
test [9, 10]
```

Question: Why do you need a validation set if you already have a test set?
Answer: Choosing models and settings uses up the data you choose with, because you pick whatever fits it best. The validation set takes that role, so the test set stays unseen and gives an honest final estimate.

## Overfitting and underfitting
A model underfits when it is too simple to catch the pattern: its score is poor even on training data. It overfits when it learns noise and details that belong only to the training data: the training score is high and the validation score is clearly lower. So look at both scores, not one. For underfitting, use better features or a more flexible model. For overfitting, get more data, simplify the model, add regularization or stop training earlier. More training data rarely cures underfitting, which is why you should find out which problem you have first.

```python
# The limits are examples: a good score depends on the problem.
def diagnose(train_score, validation_score):
    if train_score < 0.7:
        return "underfitting"
    if train_score - validation_score > 0.1:
        return "overfitting"
    return "reasonable"


print(diagnose(0.62, 0.60))
print(diagnose(0.99, 0.74))
print(diagnose(0.88, 0.86))
```

Output:
```text
underfitting
overfitting
reasonable
```

Question: A model scores 99 percent on training data and 74 percent on validation data. What does that tell you, and what could you try?
Answer: It is overfitting: it learned details of the training data that do not carry over. Try more data, a simpler model, regularization or stopping the training earlier.

# Intermediate

## Precision and recall
Accuracy misleads when one class is rare. If 1 in 100 payments is fraud, a model that always says "fine" is 99 percent accurate and useless. Precision asks: of the cases we flagged, how many were right? Recall asks: of the real cases, how many did we flag? Raising one usually lowers the other. Which matters more depends on the cost of each mistake. Missing a disease is worse than an extra test, so recall leads there. Blocking good customers is costly, so precision may lead for account bans. F1 combines both, but only when you value them equally.

```python
actual = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0]
flagged = [1, 1, 0, 0, 1, 0, 0, 0, 0, 0]

pairs = list(zip(actual, flagged))
tp = pairs.count((1, 1))
fp = pairs.count((0, 1))
fn = pairs.count((1, 0))
accuracy = sum(a == f for a, f in pairs) / len(pairs)
print("accuracy", accuracy)
print("precision", round(tp / (tp + fp), 2))
print("recall", tp / (tp + fn))
```

Output:
```text
accuracy 0.7
precision 0.67
recall 0.5
```

Question: For a test that screens for a serious disease, would you care more about precision or recall, and why?
Answer: Usually recall, because a missed case can cost a life while a false alarm mostly costs a second test. Precision still matters, since too many false alarms cause worry and waste.

## Gradient descent and the learning rate
Many models learn by gradient descent. You measure the error with a loss function, compute the gradient, which tells how the loss changes as each weight changes, and move the weights a small step the other way. Repeat many times. The learning rate sets the size of the step. Too small, and training crawls. Too large, and each step jumps past the minimum and the loss can grow. In practice, each step uses a small random batch of rows, which is much cheaper than the whole data set. Features on very different scales make the path slow, so scale them first.

```python
def train(rate, steps=20):
    w = 0.0
    for _ in range(steps):
        gradient = 2 * (w - 3)  # slope of the loss (w - 3) ** 2
        w -= rate * gradient
    return round(w, 2)


print("rate 0.01:", train(0.01))
print("rate 0.3:", train(0.3))
print("rate 1.1:", train(1.1))
```

Output:
```text
rate 0.01: 1.0
rate 0.3: 3.0
rate 1.1: -112.01
```

Question: The training loss goes up after every step. What is the first thing you would suspect, and why?
Answer: A learning rate that is too large. Each step jumps past the minimum and lands further away on the other side, so the error grows. Lower the rate and check that the features are scaled.

## Regularization with L1 and L2
Regularization adds a penalty for large weights to the loss, so the model must gain enough accuracy to justify each weight. L2, used in ridge regression, penalizes the squares and shrinks all weights smoothly. L1, used in lasso, penalizes the absolute values and can push weights to exactly zero, so it also selects features. A setting controls the strength, and you choose it on validation data: too strong and the model underfits. Scale the features first, because the penalty compares weights directly, and a weight's size depends on the units of its feature.

```python
def l1(w, strength):
    if w > strength:
        return round(w - strength, 2)
    if w < -strength:
        return round(w + strength, 2)
    return 0.0


def l2(w, strength):
    return round(w / (1 + strength), 2)


weights = [3.0, 0.4, -1.2]
print("L1", [l1(w, 0.5) for w in weights])
print("L2", [l2(w, 0.5) for w in weights])
```

Output:
```text
L1 [2.5, 0.0, -0.7]
L2 [2.0, 0.27, -0.8]
```

Question: You have hundreds of features and suspect that only a few matter. Which penalty would you try first, and why?
Answer: L1, because it can set weights to exactly zero and so drops features that add little. L2 makes weights smaller but usually keeps all of them.

# Advanced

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

Question: You scale all the data with its mean and then run cross-validation. Why is the score slightly dishonest?
Answer: The mean includes the rows you later test on, so information from the test part reached the training step. Compute the scaling inside each fold from the training rows only.

## Bagging and boosting
Both methods combine many decision trees, but they fix different problems. A random forest uses bagging: it trains deep trees separately, each on a random sample of rows and with random features at each split, and averages them. Averaging trees that make different mistakes lowers variance, so forests are hard to overfit by adding more trees. Boosting trains small trees one after another, each correcting the errors left by the ones before. It mainly lowers bias and is often the stronger choice on tables, but it can overfit when there are too many rounds. Control it with a small learning rate, shallow trees and early stopping. Forests train in parallel easily and need less tuning.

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

Question: Why might you flag a case with a score of only 0.4?
Answer: Because missing a real case can cost far more than a false alarm. The threshold should come from the cost of each mistake, measured on validation data, and not from a default of 0.5.
