---
title: Going further
level: intermediate
---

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

### Key points

- Usually recall, because a missed case can cost a life while a false alarm mostly costs a second test.

### Questions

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

### Key points

- A learning rate that is too large.

### Questions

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

### Key points

- L1, because it can set weights to exactly zero and so drops features that add little.

### Questions

Question: You have hundreds of features and suspect that only a few matter. Which penalty would you try first, and why?
Answer: L1, because it can set weights to exactly zero and so drops features that add little. L2 makes weights smaller but usually keeps all of them.
