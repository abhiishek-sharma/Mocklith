---
title: Linear models from scratch
level: intermediate
---

## Linear regression and least squares
Linear regression is the first model to try when the label is a number. It is fast, it is easy to explain, and it is the building block of logistic regression and of neural networks. If you understand it fully, the rest becomes easier.

### The model

The prediction is a weighted sum of the features plus a constant:

```text
guess = w1 * x1 + w2 * x2 + ... + b
```

Each weight says how much the guess changes when that feature grows by one and the others stay the same. `b` is the **intercept**, the guess when all features are zero.

### The loss: squared errors

Which weights are best? For each row, the **residual** is the true label minus the guess. We want small residuals. The usual choice is to make the mean of the squared residuals as small as possible. This measure is the **mean squared error**, and the method is called **least squares**.

Why squares? They ignore the sign, they punish large misses much more than small ones, and they are smooth, so the best weights can be calculated directly. The weak side is the same property: one wild outlier can pull the whole line.

### The direct solution

At the best weights, the gradient of the loss is zero. For a table `X` that has an extra column of ones for the intercept, this leads to the **normal equation**:

```text
(X.T @ X) @ w = X.T @ y
```

It is a set of ordinary equations with as many unknowns as weights. We solve it and compare with scikit-learn.

```python
import numpy as np
from sklearn.linear_model import LinearRegression

rng = np.random.default_rng(4)
size = rng.uniform(30, 120, 200)
age = rng.uniform(0, 50, 200)
price = 2.5 * size - 1.2 * age + 40 + rng.normal(0, 10, 200)

X = np.column_stack([np.ones(200), size, age])
w = np.linalg.solve(X.T @ X, X.T @ price)
print("own :", w.round(2))

model = LinearRegression().fit(X[:, 1:], price)
print("lib :", round(float(model.intercept_), 2), model.coef_.round(2))
residual = price - X @ w
print("mean residual:", round(abs(residual.mean()), 6))
print("std of residuals:", round(residual.std(), 1))
```

Output:
```text
own : [41.    2.48 -1.2 ]
lib : 41.0 [ 2.48 -1.2 ]
mean residual: 0.0
std of residuals: 9.8
```

The weights are close to the true 40, 2.5 and -1.2. They are not exact, because the data contains noise with a standard deviation of 10, and that noise is what is left in the residuals.

Libraries do not solve the normal equation in this form. They use a more stable method, because `X.T @ X` makes rounding errors larger when columns are similar. The result is the same line.

### Lines that bend

"Linear" means linear in the weights. The features may be anything you calculate. Add a column `x**2`, and the model draws a curve. Add `size * is_center`, and the price per square meter can differ between the center and the rest. Such a product is an **interaction**.

```python
import numpy as np
from sklearn.linear_model import LinearRegression

hours = np.arange(1, 9, dtype=float)
load = np.array([12, 19, 24, 27, 28, 27, 24, 19], dtype=float)

line = hours.reshape(-1, 1)
curve = np.column_stack([hours, hours**2])
for name, X in (("line", line), ("curve", curve)):
    model = LinearRegression().fit(X, load)
    miss = np.abs(model.predict(X) - load).max()
    print(name, "coef", model.coef_.round(2), "largest miss", round(float(miss), 2))
```

Output:
```text
line coef [1.] largest miss 7.0
curve coef [10. -1.] largest miss 0.0
```

The straight line misses by up to 7 units, and the curve fits exactly, because these numbers follow a parabola.

### What the model assumes

- The relation is roughly linear in the features you give it.
- The rows are independent.
- The noise has the same spread everywhere.
- No feature is a combination of the others.

For good predictions, the first one matters most. For confidence intervals and tests on the weights, you need all of them, and in small samples also roughly normal noise. The best check is a plot of the residuals against the guesses. It should look like a shapeless cloud. A curve in it means that a term is missing. A funnel means that the noise grows with the size of the guess, and then predicting the logarithm of the label often helps.

### Reading the weights with care

A weight of 2.5 for size says: among flats of the same age, one more square meter goes with 2.5 more in price. It does not say that adding a square meter **causes** the price to rise. And weights can only be compared with each other when the features have the same scale. When two features carry nearly the same information (**multicollinearity**), the model can split the effect between them in many ways, so single weights become unstable while the predictions stay good.

### Exercise

Fit a line to `x = [1, 2, 3, 4]`, `y = [2, 4, 6, 8]`. Then change the last label to 30 and fit again. Print both slopes with `np.polyfit(x, y, 1)`.

### Solution

```python
import numpy as np

x = np.array([1, 2, 3, 4])
for last in (8, 30):
    slope, base = np.polyfit(x, np.array([2, 4, 6, last]), 1)
    print("last label", last, "slope", round(float(slope), 1))
```

Output:
```text
last label 8 slope 2.0
last label 30 slope 8.6
```

One wrong label changes the slope from 2 to more than 8, because its large residual counts squared. Check such points, or use a loss that is less sensitive, such as the absolute error or the Huber loss.

### Key points

- The model is a weighted sum plus an intercept, and least squares makes the mean squared residual minimal.
- The normal equation gives the weights directly.
- Linear means linear in the weights, so squares and products of features are allowed.
- A weight holds for "all other features stay the same" and does not prove a cause.
- Squared errors react strongly to outliers.

### Questions

Question: Why does linear regression use squared errors?
Answer: Squares remove the sign, punish large errors more and give a smooth convex loss with a direct solution. They are also the maximum likelihood choice when the noise is normal. The cost is that outliers have a strong pull.

Question: How do you interpret a coefficient of 2.5 for the feature size?
Answer: When size grows by one unit and all other features stay the same, the predicted price grows by 2.5. It describes an association in this data, not a cause, and it can only be compared with other coefficients if the features are on the same scale.

Question: What is multicollinearity, and does it matter?
Answer: Two or more features carry nearly the same information. The predictions are hardly affected, but the single weights become unstable and hard to interpret. I remove or combine features, or use ridge regression.

Question: The residuals form a curve when plotted against the predictions. What does this tell you?
Answer: The model misses a nonlinear part. I add a term, such as a square or an interaction, transform a feature, or choose a model that can bend.

## Gradient descent step by step
The normal equation works for linear regression. Most models have no such direct solution, and with millions of rows even that one becomes heavy. **Gradient descent** works for nearly every model: start somewhere, look which way is down, take a step, and repeat.

### The loop

1. Start with some weights, for example zeros.
2. Compute the guesses and the loss.
3. Compute the gradient of the loss for each weight.
4. Subtract the gradient times a small number, the **learning rate**.
5. Go back to step 2 until the loss stops falling.

For the mean squared error of a linear model, the chain rule gives a short formula: `gradient = 2 / n * X.T @ (guess - y)`. Read it as an average: each row votes with its miss, times its feature value.

```python
import numpy as np

rng = np.random.default_rng(4)
size = rng.uniform(30, 120, 200)
price = 2.5 * size + 40 + rng.normal(0, 10, 200)

scaled = (size - size.mean()) / size.std()
X = np.column_stack([np.ones(200), scaled])
w = np.zeros(2)
for step in range(1, 101):
    guess = X @ w
    gradient = 2 / len(X) * X.T @ (guess - price)
    w -= 0.1 * gradient
    if step in (1, 5, 20, 100):
        print(step, "loss", round(float(((X @ w - price) ** 2).mean()), 1))
print("slope in original units:", round(float(w[1] / size.std()), 2))
```

Output:
```text
1 loss 39082.5
5 loss 6644.1
20 loss 112.8
100 loss 104.7
slope in original units: 2.56
```

The loss falls quickly at first and then settles near 100. That is the variance of the noise, which no model can remove. The weight belongs to the scaled feature, so we divide by the standard deviation to read it in the original unit.

### The learning rate

It is the most important setting. Watch what three values do to the simple loss `(w - 3)**2`.

```python
def train(rate, steps=20):
    w = 0.0
    for _ in range(steps):
        w -= rate * 2 * (w - 3)
    return round(w, 2)


for rate in (0.01, 0.3, 1.1):
    print("rate", rate, "gives", train(rate))
```

Output:
```text
rate 0.01 gives 1.0
rate 0.3 gives 3.0
rate 1.1 gives -112.01
```

With 0.01 the weight crawls and is still far from 3. With 0.3 it arrives. With 1.1 each step jumps over the bottom and lands further away on the other side: the training **diverges**. In practice you see a loss that grows or becomes `nan`. Try values that differ by a factor of about 3 to 10, such as 0.001, 0.01 and 0.1, and plot the loss for each.

### Why scaling matters here

If one feature runs from 0 to 1 and another from 0 to 100,000, the loss is a long narrow valley. A rate that is safe in the steep direction is far too small in the flat one, so training needs thousands of steps. Scaled features make the valley round, and one rate suits all weights. This is why every recipe for gradient methods starts with scaling.

### Batches

| Variant | Rows per step | Character |
|---|---|---|
| Batch | all | smooth, expensive per step |
| Stochastic | 1 | cheap, very noisy |
| Mini-batch | 16 to a few thousand | the usual choice |

With a **mini-batch** you estimate the gradient from a small random sample. The estimate is noisy but good enough, and you make many steps for the price of one full step. One pass over all rows is an **epoch**. Shuffle the rows before each epoch, or the order of the file, for example all the spam first, pushes the weights back and forth.

```python
import numpy as np

rng = np.random.default_rng(4)
x = rng.normal(size=10_000)
y = 4 * x + 7 + rng.normal(0, 1, 10_000)
X = np.column_stack([np.ones(10_000), x])

w = np.zeros(2)
for epoch in range(3):
    order = rng.permutation(len(X))
    for start in range(0, len(X), 100):
        rows = order[start:start + 100]
        miss = X[rows] @ w - y[rows]
        w -= 0.05 * 2 / len(rows) * X[rows].T @ miss
    print("epoch", epoch + 1, w.round(1))
```

Output:
```text
epoch 1 [7. 4.]
epoch 2 [7. 4.]
epoch 3 [7. 4.]
```

One epoch is 100 steps here, and the weights are already right after the first.

### Where can it get stuck?

For linear and logistic regression, the loss is convex, so with a sensible rate you reach the lowest loss from any start. A neural network has many flat areas and saddle points. The noise of mini-batches and **momentum**, which carries speed over from earlier steps, help to pass them. The chapter on neural networks continues there.

When do you stop? When the loss on validation rows no longer improves for some epochs. This is **early stopping**, and it also protects against overfitting.

### Exercise

The loss of a training run is 3.1, 2.9, 5.6, 40.2, 912.0 for the first five steps. Say what is wrong and name two things you check. Then find in code the largest rate from `[0.1, 0.5, 0.9, 1.0]` for which `train` above ends within 0.1 of 3.

### Solution

The loss explodes, so the steps are too large. I lower the learning rate by a factor of 10 and check that the features are scaled.

```python
def train(rate, steps=20):
    w = 0.0
    for _ in range(steps):
        w -= rate * 2 * (w - 3)
    return w


good = [rate for rate in (0.1, 0.5, 0.9, 1.0) if abs(train(rate) - 3) < 0.1]
print(good)
```

Output:
```text
[0.1, 0.5, 0.9]
```

With 0.9 the weight jumps from side to side and gets closer each time, reaching 3 only within about 0.03. With 1.0 it jumps between 0 and 6 for ever.

### Key points

- Gradient descent repeats: guess, loss, gradient, step against the gradient.
- A rate that is too small is slow, and one that is too large makes the loss grow.
- Scale the features, or one rate cannot suit all weights.
- Mini-batches give many cheap, slightly noisy steps. Shuffle before each epoch.
- For a convex loss you reach the lowest level. For neural networks there is no such promise.

### Questions

Question: The training loss goes up after every step. What do you suspect first?
Answer: A learning rate that is too large. Each step jumps past the minimum and lands further away. I lower the rate and check that the features are scaled. After that I test the gradient code for a wrong sign.

Question: What is the difference between batch, stochastic and mini-batch gradient descent?
Answer: Batch uses all rows for each step, stochastic uses one row, and mini-batch uses a small random group. Mini-batch is the usual compromise: the gradient is good enough, the hardware is used well, and there are many steps per epoch.

Question: Why use gradient descent for linear regression if there is a direct solution?
Answer: The direct solution must build and solve a system as large as the number of features squared, and in its simple form it needs all data at hand. With very many features or rows that arrive in a stream, gradient descent is cheaper. For ordinary tables the direct solution is better.

Question: What is an epoch?
Answer: One pass over all training rows. With 10,000 rows and batches of 100, an epoch has 100 steps.

## Regularization with ridge and lasso
Give a linear model many features and few rows, and it finds a way to fit the noise. The sign is large weights with opposite signs that cancel each other on the training rows and not on new ones. **Regularization** adds a price for large weights to the loss. The model then uses a weight only if it reduces the error by more than it costs.

### Two prices

```text
ridge (L2):  mean squared error + strength * sum of w**2
lasso (L1):  mean squared error + strength * sum of |w|
```

The intercept is not punished, because it only sets the level.

- **Ridge** makes all weights smaller but almost never exactly zero. When two features are similar, it shares the weight between them. It is the calm default choice.
- **Lasso** pushes many weights to exactly zero. So it also selects features. When two features are similar, it tends to keep one and drop the other, and which one can depend on small changes in the data.
- **Elastic net** uses both prices at once. It selects features and is steadier with groups of similar ones.

### Why lasso reaches zero

Look at one weight. The price of L2 is `w**2`, and its slope `2 * w` fades as the weight gets small. So near zero there is almost no push left, and the weight stops short. The price of L1 is `|w|`, and its slope is always 1, no matter how small the weight is. It keeps pushing until the weight is exactly zero. The next program shows this for weights that would be 3.0, 0.4 and -1.2 without a price.

```python
def l1(w, strength):
    if abs(w) <= strength:
        return 0.0
    return round(w - strength if w > 0 else w + strength, 2)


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

L1 subtracts a fixed amount, so the small weight disappears. L2 shrinks each by the same share.

### On real shapes of data

Here only 3 of 60 features matter, and there are only 80 rows.

```python
import numpy as np
from sklearn.linear_model import Lasso, LinearRegression, Ridge

rng = np.random.default_rng(8)
X = rng.normal(size=(1080, 60))
y = 4 * X[:, 0] - 3 * X[:, 1] + 2 * X[:, 2] + rng.normal(0, 3, 1080)
X_train, y_train, X_test, y_test = X[:80], y[:80], X[80:], y[80:]

for model in (LinearRegression(), Ridge(alpha=20), Lasso(alpha=0.5)):
    model.fit(X_train, y_train)
    train_error = ((model.predict(X_train) - y_train) ** 2).mean()
    test_error = ((model.predict(X_test) - y_test) ** 2).mean()
    zeros = int((model.coef_ == 0).sum())
    print(f"{type(model).__name__:17}", f"train {train_error:5.1f}",
          f"test {test_error:5.1f}", f"zero weights {zeros}")
```

Output:
```text
LinearRegression  train   0.9 test  31.3 zero weights 0
Ridge             train   3.1 test  18.3 zero weights 0
Lasso             train   7.1 test  10.8 zero weights 51
```

The noise alone has a variance of 9, so no model can be below 9 on new rows. Plain regression looks brilliant on the training rows and is the worst on new ones. Lasso wins here, because the truth really has few active features. If many features each had a small effect, ridge would win.

### Choosing the strength

The strength, called `alpha` in scikit-learn, is a hyperparameter. At 0 you have plain regression. At a very large value all weights are zero, and the model predicts the mean. In between lies the best value, and you find it by cross-validation over a grid that grows by factors, such as 0.01, 0.1, 1, 10. `RidgeCV` and `LassoCV` do that for you.

> Scale the features before you use a penalty. A size in meters needs a weight 1000 times larger than the same size in millimeters, so the price would hit it for no good reason.

Logistic regression and support vector machines in scikit-learn have long used a setting named `C`, and it works the other way round: a **small** `C` means a strong penalty. This difference is a common trap. Since version 1.10, `LogisticRegression` takes `alpha` too, which equals `1 / C`, and its `C` is on the way out. Also note that logistic regression in scikit-learn uses an L2 penalty by default, so it needs scaled features.

### Regularization in general

Anything that holds a model back from fitting noise is regularization: a penalty on weights, a limit on the depth of a tree, stopping early, dropout in a neural network, and more data made by small changes. The idea stays the same: give up a little fit on the training rows to gain more on new rows.

### Exercise

Use `LassoCV` with `cv=5` on the 80 training rows above and print how many weights are not zero and whether the first three are among them.

### Solution

```python
import numpy as np
from sklearn.linear_model import LassoCV

rng = np.random.default_rng(8)
X = rng.normal(size=(1080, 60))
y = 4 * X[:, 0] - 3 * X[:, 1] + 2 * X[:, 2] + rng.normal(0, 3, 1080)

model = LassoCV(cv=5, random_state=0).fit(X[:80], y[:80])
kept = np.flatnonzero(model.coef_)
print("kept", len(kept), "first three kept:", {0, 1, 2} <= set(kept.tolist()))
```

Output:
```text
kept 37 first three kept: True
```

It keeps the true features and also some useless ones. The strength that predicts best is usually a bit weaker than the one that selects best, so do not read the kept list as proof.

### Key points

- Regularization adds a price for large weights and so trades a little training fit for better results on new rows.
- L2 shrinks all weights. L1 sets some to exactly zero.
- Scale the features first, and choose the strength by cross-validation.
- A large `alpha` means a strong penalty, but a small `C` means a strong penalty.

### Questions

Question: What is the difference between L1 and L2 regularization?
Answer: L1 adds the sum of the absolute weights, and L2 adds the sum of their squares. L1 can set weights to exactly zero and so selects features. L2 shrinks all of them smoothly and handles groups of similar features better.

Question: Why does L1 give zero weights and L2 does not?
Answer: The push of the L1 penalty has the same size however small the weight is, so it can carry it all the way to zero. The push of L2 is proportional to the weight and fades near zero, so the weight gets small but stays.

Question: You have 500 features and expect that only a few matter. What do you try?
Answer: Lasso or elastic net on scaled features, with the strength chosen by cross-validation. If the features come in similar groups, I prefer elastic net, because lasso picks one of a group almost at random.

Question: What happens if the penalty is far too strong?
Answer: All weights go toward zero, and the model predicts nearly the same value for every row. It underfits: the error is high on the training rows as well as on the validation rows.

## Logistic regression and softmax
You want the probability that a customer cancels. A linear model gives any number, also -3 or 12, and those are not probabilities. **Logistic regression** repairs this with one extra step, and it is still the first classifier to try on a table.

### From score to probability

The **sigmoid** function squeezes any number into the range from 0 to 1:

```text
p = 1 / (1 + e**(-z))        with z = w1 * x1 + w2 * x2 + ... + b
```

For `z = 0` it gives 0.5. Large positive scores come close to 1, large negative ones close to 0. Read it backwards, and `z` is the logarithm of the **odds** `p / (1 - p)`. So the model is linear in the log odds. A weight of 0.7 means that one more unit multiplies the odds by `e**0.7`, about 2.

Although it has "regression" in its name, it is used for classification. The boundary where `p = 0.5` is where `z = 0`, a straight line or a flat plane. So on its own the model cannot separate a ring from its center, unless you add features such as squares.

### The loss

Squared error is a poor fit here. We use the **log loss**, also called binary cross-entropy: for a row with label 1 it is `-log(p)`, and for label 0 it is `-log(1 - p)`. A confident right answer costs almost nothing. A confident wrong answer costs a lot: with `p = 0.01` for a true case, the loss is 4.6. This is maximum likelihood for yes or no labels, and it makes the problem convex.

The gradient turns out to have the same form as for linear regression: `X.T @ (p - y) / n`. So the training loop hardly changes.

```python
import numpy as np
from sklearn.linear_model import LogisticRegression


def sigmoid(z):
    return 1 / (1 + np.exp(-z))


rng = np.random.default_rng(11)
features = rng.normal(size=(1000, 2))
z = 2 * features[:, 0] - 1 * features[:, 1] + 0.5
y = (rng.uniform(size=1000) < sigmoid(z)).astype(int)

X = np.column_stack([np.ones(1000), features])
w = np.zeros(3)
for _ in range(2000):
    p = sigmoid(X @ w)
    w -= 0.5 * X.T @ (p - y) / len(X)
p = sigmoid(X @ w)
loss = -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))
print("own weights:", w.round(2), "loss", round(float(loss), 3))

model = LogisticRegression(alpha=1e-6).fit(features, y)
print("library    :", model.intercept_.round(2), model.coef_[0].round(2))
print("probability:", model.predict_proba([[1.0, 1.0]]).round(2))
```

Output:
```text
own weights: [ 0.45  2.16 -0.9 ] loss 0.413
library    : [0.45] [ 2.16 -0.9 ]
probability: [[0.15 0.85]]
```

`alpha=1e-6` makes the default penalty so weak that both versions solve the same problem. Before scikit-learn 1.10 you write `C=1e6` for this. `predict_proba` gives one column for each class, so the probability of class 1 is the second column. `predict` only returns the class with the higher probability, which for two classes means a threshold of 0.5. You may choose another threshold, and the next chapter shows how.

### More than two classes

With several classes, the model computes one score for each class. **Softmax** turns the scores into probabilities that sum to 1: take `e` to the power of each score, and divide by the total.

```python
import numpy as np


def softmax(scores):
    shifted = scores - scores.max()
    powers = np.exp(shifted)
    return powers / powers.sum()


print(softmax(np.array([2.0, 1.0, 0.1])).round(2))
print(softmax(np.array([1002.0, 1001.0, 1000.1])).round(2))
```

Output:
```text
[0.66 0.24 0.1 ]
[0.66 0.24 0.1 ]
```

Subtracting the largest score changes nothing in the result, but it prevents `e**1002`, which is too large for a computer number. Only differences between scores matter.

The loss is the **cross-entropy**: minus the logarithm of the probability that the model gave to the true class. Softmax with cross-entropy is also the last layer of nearly every neural network that classifies.

Softmax assumes that exactly one class is right. If a row can have several labels at once, use an independent sigmoid for each label.

### Strengths and limits

It trains in moments, the output is usually close to a real probability, and each weight can be explained. It needs scaled features because of its penalty, and it does not find curves or interactions on its own. If classes can be separated perfectly, the weights would grow without end, and the penalty is what stops them.

### Exercise

A model has the weights `b = -2`, `complaints = 0.8`, `logins = -0.1`. Compute the probability of canceling for 4 complaints and 5 logins. By which factor does one more complaint multiply the odds?

### Solution

```python
from math import exp

z = -2 + 0.8 * 4 - 0.1 * 5
print("score", round(z, 2), "probability", round(1 / (1 + exp(-z)), 2))
print("factor for the odds", round(exp(0.8), 2))
```

Output:
```text
score 0.7 probability 0.67
factor for the odds 2.23
```

The factor applies to the odds and not to the probability. Near 0.5 a complaint changes the probability a lot, and near 0 or 1 only a little.

### Key points

- Logistic regression is a linear score passed through the sigmoid, so it gives a probability.
- It is trained with the log loss, which punishes confident wrong answers strongly.
- A weight changes the log odds, so `e**w` is the factor for the odds.
- Softmax generalizes it to several classes that exclude each other.
- The boundary is straight unless you add features.

### Questions

Question: Why is logistic regression called a linear model although the sigmoid is curved?
Answer: The score, which is the log odds, is a weighted sum of the features, and the boundary between the classes is a straight line or plane. The sigmoid only turns the score into a probability.

Question: Why use log loss and not squared error for a classifier?
Answer: With the sigmoid, the squared error is not convex, and its gradient almost vanishes when the model is confidently wrong. The log loss is convex for this model, gives a strong gradient for confident mistakes and is the maximum likelihood loss for yes or no labels.

Question: How do you read a coefficient of 0.7 in logistic regression?
Answer: One more unit of the feature, with the others unchanged, adds 0.7 to the log odds, so it multiplies the odds by about 2. The change in probability depends on where you start.

Question: When do you use softmax and when separate sigmoids?
Answer: Softmax when exactly one class is right, because the probabilities share a total of 1. Separate sigmoids when several labels can be true at once, such as the topics of an article.
