---
title: The basics
level: basic
---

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

### Key points

- Look at the label.

### Questions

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

### Key points

- Choosing models and settings uses up the data you choose with, because you pick whatever fits it best.

### Questions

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

### Key points

- It is overfitting: it learned details of the training data that do not carry over.

### Questions

Question: A model scores 99 percent on training data and 74 percent on validation data. What does that tell you, and what could you try?
Answer: It is overfitting: it learned details of the training data that do not carry over. Try more data, a simpler model, regularization or stopping the training earlier.
