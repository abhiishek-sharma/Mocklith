---
title: The math you need, from zero
level: basic
---

## Vectors, dot products and distance
A model cannot read a flat, a customer or a word. It reads lists of numbers. So the first piece of math you need is the list of numbers and the few things you can do with it. School algebra is enough to follow.

### A row is a vector

A **vector** is an ordered list of numbers. A flat with 60 square meters, 2 rooms and floor 3 is the vector `[60, 2, 3]`. The number of entries is its **dimension**, here 3. You can draw a vector with two entries as a point on paper. With 300 entries you cannot draw it, but all the rules below stay the same.

You add two vectors entry by entry, and you multiply a vector by a plain number, called a **scalar**, by multiplying each entry.

### The dot product

The **dot product** multiplies matching entries and adds the results. It turns two vectors into one number.

```python
import numpy as np

flat = np.array([60, 2, 3])
weights = np.array([2.0, 10.0, -1.0])

by_hand = 60 * 2.0 + 2 * 10.0 + 3 * -1.0
print(by_hand, flat @ weights)
print(flat + flat, 0.5 * flat)
```

Output:
```text
137.0 137.0
[120   4   6] [30.   1.   1.5]
```

`@` is the operator for the dot product. Read the example as a price model: each square meter adds 2, each room adds 10 and each floor costs 1. The numbers in `weights` say how much each feature counts. That is all a **linear model** does: a dot product of features and weights, plus a constant. A neural network does the same thing many times. So this one operation is the heart of the field.

### Length and distance

The length of a vector, its **norm**, comes from the rule of Pythagoras: square each entry, add, take the square root. The distance between two vectors is the length of their difference.

| Name | Rule | Used for |
|---|---|---|
| Euclidean distance (L2) | root of the sum of squared differences | the default in most methods |
| Manhattan distance (L1) | sum of absolute differences | less pulled by one large difference |
| Cosine similarity | dot product divided by both lengths | texts and embeddings, where direction matters |

The L1 and L2 names come back later as two ways to keep weights small.

```python
import numpy as np

a = np.array([1.0, 2.0])
b = np.array([4.0, 6.0])
c = 10 * a


def cosine(u, v):
    return (u @ v) / (np.linalg.norm(u) * np.linalg.norm(v))


print("L2:", np.linalg.norm(a - b))
print("L1:", np.abs(a - b).sum())
print("L2 from a to c:", round(np.linalg.norm(a - c), 2))
print("cosine of a and c:", round(cosine(a, c), 2))
print("cosine at a right angle:", cosine(np.array([1, 0]), np.array([0, 3])))
```

Output:
```text
L2: 5.0
L1: 7.0
L2 from a to c: 20.12
cosine of a and c: 1.0
cosine at a right angle: 0.0
```

`c` points in the same direction as `a` but is ten times longer. The distance is large, and yet the **cosine** is 1, because it compares only directions. This is what you want when you compare two texts by their word counts: a long text about cooking and a short one about cooking should count as similar. Cosine 0 means a right angle, so nothing in common, and -1 means opposite directions.

### What the dot product tells you

The dot product is large and positive when two vectors point the same way, zero at a right angle, and negative when they point in opposite ways. So it measures agreement. A recommendation system can describe a person and a film by vectors and take the dot product as the predicted interest. Attention in a transformer compares words in the same way.

> Distances depend on units. If one feature is income in rupees and another is age in years, income decides the distance alone. Scaling the features, which comes in the next chapter, repairs this.

### Exercise

A film has the vector `[0.9, 0.1, 0.0]` for action, romance and history. Ana likes `[1.0, 0.0, 0.2]` and Ben likes `[0.1, 0.9, 0.5]`. Compute the dot product for both and say who should see the film.

### Solution

```python
import numpy as np

film = np.array([0.9, 0.1, 0.0])
tastes = {"Ana": np.array([1.0, 0.0, 0.2]), "Ben": np.array([0.1, 0.9, 0.5])}
for name, taste in tastes.items():
    print(name, round(float(film @ taste), 2))
```

Output:
```text
Ana 0.9
Ben 0.18
```

Ana gets the higher score, because her vector and the film agree on action, the largest entry in both.

### Key points

- A row of features is a vector, and a linear model is a dot product of that row with weights.
- The dot product measures agreement: positive, zero at a right angle, or negative.
- Euclidean distance looks at the difference in values, and cosine looks only at the direction.
- Distances mix units, so scale features before you use a method based on distance.

### Questions

Question: What does the dot product of two vectors tell you?
Answer: It is the sum of the products of matching entries, and it measures how much the vectors agree. It is positive when they point in a similar direction, zero at a right angle and negative when they are opposed. It also grows with their lengths.

Question: When would you use cosine similarity and not Euclidean distance?
Answer: When direction matters and size does not, such as texts of different lengths or embeddings. A long and a short document on the same topic point in the same direction, so their cosine is high although their distance is large.

Question: Why is a linear model described as a dot product?
Answer: Its prediction multiplies each feature by a weight and adds the results, plus a constant. That is exactly the dot product of the feature row and the weight vector.

## Matrices and what multiplying them does
A data set has many rows, and you want predictions for all of them. You could loop and take one dot product at a time. A **matrix** lets you write this as one step, and lets the computer do it fast.

### A table of numbers

A matrix is a table of numbers with a **shape**: rows by columns. In this course, a data matrix `X` with shape `(n, d)` holds `n` examples, one in each row, and `d` features, one in each column.

### Multiplying a matrix by a vector

`X @ w` takes the dot product of every row of `X` with `w`. The result has one number for each row. This is the prediction step of a linear model for the whole table.

```python
import numpy as np

X = np.array([[60, 2], [80, 3], [45, 1]])
w = np.array([2.0, 10.0])

print(X.shape, w.shape, (X @ w).shape)
print(X @ w)
print([float(row @ w) for row in X])
```

Output:
```text
(3, 2) (2,) (3,)
[140. 190. 100.]
[140.0, 190.0, 100.0]
```

The loop and the matrix form give the same numbers. The matrix form runs in compiled code and can use several cores.

### Multiplying two matrices

`A @ B` takes the dot product of each **row** of `A` with each **column** of `B`. For this to work, a row of `A` must be as long as a column of `B`. The rule for shapes is worth learning by heart:

```text
(n, k) @ (k, m)  ->  (n, m)
     the inner sizes must be equal, and they disappear
```

With 100 rows of 5 features, `(100, 5) @ (5, 3)` gives `(100, 3)`: three different weighted sums for each row. That is exactly one layer of a neural network with three outputs.

The order matters. `A @ B` and `B @ A` are in general different, and often only one of the two is possible.

### The transpose

The **transpose** `X.T` turns rows into columns, so the shape `(n, d)` becomes `(d, n)`. You need it to make shapes fit. `X.T @ X` has the shape `(d, d)`. Entry `(i, j)` is the dot product of feature `i` with feature `j`, so this small table tells how the features move together. It appears in linear regression and in the search for main directions of the data.

```python
import numpy as np

X = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])
G = X.T @ X
print(X.shape, X.T.shape, G.shape)
print(G)
print("by hand:", 1 * 2 + 3 * 4 + 5 * 6)
```

Output:
```text
(3, 2) (2, 3) (2, 2)
[[35. 44.]
 [44. 56.]]
by hand: 44
```

### Identity, inverse and solving equations

The **identity matrix** `I` has ones on the diagonal and zeros elsewhere. Multiplying by it changes nothing. The **inverse** of a square matrix `A` is the matrix that undoes it: `A^-1 @ A = I`. With it you could solve `A @ x = b`. In code, do not compute the inverse for this. `np.linalg.solve(A, b)` is faster and loses less precision.

Some matrices have no inverse. This happens when one column can be built from the others, for example when a table holds the size in square meters and the same size in square feet. Such columns are **linearly dependent**. The number of independent columns is the **rank**. In a linear model, dependent columns mean that many different weights give the same predictions, so the weights cannot be interpreted.

```python
import numpy as np

A = np.array([[2.0, 1.0], [1.0, 3.0]])
b = np.array([5.0, 10.0])
print("x:", np.linalg.solve(A, b))

twice = np.array([[1.0, 2.0], [2.0, 4.0], [3.0, 6.0]])
print("columns:", twice.shape[1], "rank:", np.linalg.matrix_rank(twice))
```

Output:
```text
x: [1. 3.]
columns: 2 rank: 1
```

### A matrix as a change of the space

There is a second way to see a matrix: it moves points. Multiplying by `A` can stretch, turn or flatten the space. An **eigenvector** of `A` is a direction that does not turn. It is only stretched, and the factor is its **eigenvalue**. You will use this once in the lesson about principal component analysis, where the eigenvectors are the directions in which the data spreads the most.

### Exercise

A layer has 4 inputs and 3 outputs, and a batch holds 32 rows. Which shapes do the input `X`, the weights `W` and the constants `b` have, so that `X @ W + b` works? Check it in code with zeros.

### Solution

```python
import numpy as np

X = np.zeros((32, 4))
W = np.zeros((4, 3))
b = np.zeros(3)
print((X @ W + b).shape)
```

Output:
```text
(32, 3)
```

The inner sizes 4 and 4 match and disappear. There is one constant for each output, and it is added to every row.

### Key points

- `X` has one example in each row and one feature in each column.
- `(n, k) @ (k, m)` gives `(n, m)`. The inner sizes must match.
- `X @ w` is one dot product for each row, so it predicts for the whole table at once.
- Columns that depend on each other make a matrix without an inverse and weights without a clear meaning.
- Solve equations with `np.linalg.solve`, not with the inverse.

### Questions

Question: What shape does a (64, 10) matrix times a (10, 5) matrix have, and why?
Answer: (64, 5). Each of the 64 rows is combined with each of the 5 columns by a dot product over the 10 inner entries, so the inner size disappears.

Question: What happens in linear regression when two features carry the same information?
Answer: The columns are linearly dependent, so there is no unique best set of weights. The predictions can still be fine, but the single weights can be huge or change sign with small changes in the data. I drop one of the columns or add a penalty on the weights.

Question: Why is matrix code faster than a Python loop over rows?
Answer: The loop runs in compiled code on numbers that lie side by side in memory, and the libraries use several numbers per instruction and several cores. A Python loop pays the cost of the interpreter for each step.

## Derivatives and gradients
Training a model means changing its weights until the error is small. For that you need to know in which direction to change each weight. The derivative answers exactly this question.

### Slope at one point

Take the function `f(w) = (w - 3)**2`. It is smallest at `w = 3`. Stand at `w = 5` and ask: if I move `w` a tiny bit, how much does `f` change? The **derivative** is this ratio: the change of the output divided by the change of the input, for a very small step. It is the slope of the curve at that point.

```python
def f(w):
    return (w - 3) ** 2


def slope(function, w, step=1e-6):
    return (function(w + step) - function(w - step)) / (2 * step)


for w in (5.0, 3.0, 1.0):
    print(w, "slope", round(slope(f, w), 3), "formula", 2 * (w - 3))
```

Output:
```text
5.0 slope 4.0 formula 4.0
3.0 slope 0.0 formula 0.0
1.0 slope -4.0 formula -4.0
```

Read the sign. At 5 the slope is positive, so a larger `w` gives a larger error, and we should make `w` smaller. At 1 the slope is negative, so we should make `w` larger. At 3 it is zero: the bottom. So the rule is: **go against the slope**.

The function `slope` measures the derivative with two tiny steps. This is a **numerical derivative**. It is slow but hard to get wrong, so people use it to check formulas.

### The rules you need

You rarely need more than these:

| Function | Derivative | In words |
|---|---|---|
| constant `c` | 0 | a constant does not change |
| `a * w` | `a` | a line has the same slope everywhere |
| `w**2` | `2 * w` | the power comes down in front |
| `e**w` | `e**w` | its own derivative |
| `log(w)` | `1 / w` | natural logarithm |
| `f + g` | `f' + g'` | add the slopes |
| `f(g(w))` | `f'(g(w)) * g'(w)` | the chain rule |

The **chain rule** deserves attention. If `w` changes `g`, and `g` changes `f`, then the effects multiply. Suppose a small step in `w` changes `g` by 3 times that step, and a small step in `g` changes `f` by 2 times that step. Then `f` changes by 6 times the step in `w`. For `(w - 3)**2`, the outer function is the square with derivative `2 * (w - 3)`, and the inner `w - 3` has derivative 1. Neural networks are long chains of functions, and training them is the chain rule, applied again and again.

### Many weights: the gradient

A model has many weights. The **partial derivative** for one weight is the slope when only this weight moves and all others stay still. Put all partial derivatives into one vector, and you have the **gradient**. It has one entry for each weight, and it points in the direction in which the function grows fastest. So minus the gradient is the direction in which the error falls fastest.

Take a model `guess = w * x + b` with one row `x = 2`, `y = 7`. The error is `(w * x + b - y)**2`. By the chain rule, the slope for `w` is `2 * (guess - y) * x` and the slope for `b` is `2 * (guess - y)`.

```python
def error(w, b, x=2.0, y=7.0):
    return (w * x + b - y) ** 2


def gradient(w, b, x=2.0, y=7.0):
    miss = w * x + b - y
    return 2 * miss * x, 2 * miss


w, b, step = 1.0, 1.0, 1e-6
print("formula:", gradient(w, b))
by_w = (error(w + step, b) - error(w - step, b)) / (2 * step)
by_b = (error(w, b + step) - error(w, b - step)) / (2 * step)
print("measured:", (round(by_w, 3), round(by_b, 3)))

dw, db = gradient(w, b)
print("before", error(w, b), "after", round(error(w - 0.05 * dw, b - 0.05 * db), 2))
```

Output:
```text
formula: (-16.0, -8.0)
measured: (-16.0, -8.0)
before 16.0 after 4.0
```

The formula and the measurement agree. One small step against the gradient cuts the error from 16 to 4. The entry for `w` is twice the entry for `b`, because `x` is 2: a weight on a large input has a large effect.

### Flat places

Where the gradient is zero, the function is flat. That can be a **minimum**, a **maximum**, or a **saddle point**, which goes up in one direction and down in another. A function that is shaped like a bowl is **convex**: it has a single lowest level, so walking downhill in small steps always leads to it. The errors of linear and logistic regression are convex. The error of a neural network is not.

### Exercise

Find the derivative of `h(w) = (2 * w + 1)**2` with the chain rule. Check it at `w = 1` with a numerical derivative.

### Solution

```python
def h(w):
    return (2 * w + 1) ** 2


def by_rule(w):
    return 2 * (2 * w + 1) * 2


step = 1e-6
print(by_rule(1.0), round((h(1 + step) - h(1 - step)) / (2 * step), 3))
```

Output:
```text
12.0 12.0
```

The outer derivative is `2 * (2 * w + 1)` and the inner one is 2. Forgetting the inner factor is the most common mistake.

### Key points

- The derivative is the slope: how much the output changes for a tiny change of the input.
- The gradient holds one slope for each weight and points in the direction of fastest growth.
- To make an error smaller, move against the gradient.
- The chain rule multiplies the slopes of nested functions, and it is the base of training neural networks.
- Check a formula for a gradient with a numerical derivative.

### Questions

Question: What is a gradient, and how is it used in training?
Answer: It is the vector of the partial derivatives of the loss, one for each weight. It points where the loss grows fastest. Training moves the weights a small step in the opposite direction and repeats this.

Question: What does it mean when the gradient is zero?
Answer: The function is flat at that point. It can be a minimum, a maximum or a saddle point. For a convex loss, such as that of linear regression, it is a lowest point.

Question: How can you test your own gradient code?
Answer: I compare it with a numerical derivative: change one weight by a tiny amount in both directions, and divide the change of the loss by the total step. If the two differ by more than rounding, the formula is wrong.

## Probability and the rule of Bayes
Models are rarely certain. A good one says "70 percent chance of rain" and not just "rain". Probability is the language for this. This lesson gives you the four rules that machine learning uses, and the most famous mistake that people make with them.

### The basic rules

A **probability** is a number from 0 to 1. Of 100 mails in a box, 20 are spam, so the probability that a random mail is spam is `P(spam) = 0.2`. The probability of the opposite is `1 - 0.2 = 0.8`.

A **conditional probability** looks only at part of the cases. `P(word | spam)` reads "the probability of the word, given that the mail is spam". You throw away all mails that are not spam and count in the rest.

| Rule | Formula |
|---|---|
| Not A | `1 - P(A)` |
| A and B | `P(A) * P(B given A)` |
| A or B | `P(A) + P(B) - P(A and B)` |
| All ways to B | `P(B given A) * P(A) + P(B given not A) * P(not A)` |

Two events are **independent** when one tells you nothing about the other. Only then may you simply multiply: `P(A and B) = P(A) * P(B)`. Two coin throws are independent. "It rains" and "the street is wet" are not.

### Turning a condition around

`P(word | spam)` and `P(spam | word)` are different things. Almost all people who buy a wedding cake are about to have a party. Very few people who have a party buy a wedding cake. Mixing up the two directions is a very common mistake in reasoning.

The **rule of Bayes** connects them:

```text
P(spam | word) = P(word | spam) * P(spam) / P(word)
```

`P(spam)` is what you believed before you saw the word, the **prior**. `P(spam | word)` is what you believe after it, the **posterior**. Evidence moves the prior to the posterior.

### The rare disease example

A disease affects 1 percent of people. A test finds 90 percent of the sick, and it wrongly reports 5 percent of the healthy. Your test is positive. How likely is it that you are sick? Most people say about 90 percent. Count with 10,000 people.

```python
people = 10_000
sick = people * 0.01
healthy = people - sick

sick_positive = sick * 0.90
healthy_positive = healthy * 0.05
print("sick and positive:", round(sick_positive))
print("healthy and positive:", round(healthy_positive))
share = sick_positive / (sick_positive + healthy_positive)
print("P(sick | positive):", round(share, 3))


def posterior(prior, hit, false_alarm):
    return prior * hit / (prior * hit + (1 - prior) * false_alarm)


for prior in (0.01, 0.1, 0.5):
    print(prior, round(posterior(prior, 0.90, 0.05), 3))
```

Output:
```text
sick and positive: 90
healthy and positive: 495
P(sick | positive): 0.154
0.01 0.154
0.1 0.667
0.5 0.947
```

The answer is about 15 percent. The healthy group is so large that its few errors outnumber the real cases. This is the **base rate** effect. It explains why a fraud model with good numbers on paper can still send mostly false alarms: fraud is rare.

The last three lines show how the same test means different things for different priors. In a clinic where half of the visitors are sick, a positive result is strong evidence.

### Expected value

The **expected value** is the average result if you could repeat something many times: multiply each outcome by its probability and add. It turns probabilities into decisions. Suppose a payment of 200 is a fraud with probability 0.03. Letting it pass costs `0.03 * 200 = 6` on average. Stopping it costs 4 for the phone call. So you stop it, although it is 97 percent likely to be fine. Good systems decide by expected cost and not by "more likely than not".

### Many small probabilities

Multiplying many probabilities gives tiny numbers, and a computer rounds them to zero in the end. So programs add logarithms, because `log(a * b) = log(a) + log(b)`.

```python
import math

product = 1.0
total = 0.0
for _ in range(400):
    product *= 0.1
    total += math.log(0.1)
print(product, round(total, 1))
```

Output:
```text
0.0 -921.0
```

The product is lost, but the sum of the logs still says exactly how small it was. Since the logarithm grows whenever its input grows, comparing logs gives the same winner as comparing the probabilities.

### Exercise

Among all mails, 30 percent are spam. The word "prize" is in 40 percent of the spam and in 2 percent of the rest. A mail contains "prize". What is the probability that it is spam?

### Solution

```python
spam_and_word = 0.30 * 0.40
fine_and_word = 0.70 * 0.02
print(round(spam_and_word / (spam_and_word + fine_and_word), 3))
```

Output:
```text
0.896
```

The bottom of the fraction is the total share of mails with the word, from both groups. One word already moves the belief from 30 to about 90 percent.

### Key points

- `P(A | B)` and `P(B | A)` are different, and the rule of Bayes turns one into the other.
- When the case is rare, most alarms can be false even for a good test.
- Multiply probabilities only when the events are independent.
- Decide by expected cost, not by which outcome is more likely.
- Add logarithms instead of multiplying many probabilities.

### Questions

Question: A test for a rare disease is positive, and the test is 90 percent sensitive. Why is the patient probably healthy?
Answer: Because the disease is rare, the healthy group is much larger, and even a small false alarm rate produces more positives than there are sick people. The rule of Bayes combines the sensitivity, the false alarm rate and the base rate. With 1 percent sick and 5 percent false alarms, the chance is only about 15 percent.

Question: What are the prior and the posterior?
Answer: The prior is the probability before seeing the evidence, such as the general share of spam. The posterior is the probability after it. The rule of Bayes updates the first to the second by how likely the evidence is in each case.

Question: Why do implementations work with log probabilities?
Answer: A product of hundreds of probabilities becomes too small for a floating point number and turns into zero. The sum of logarithms stays in a normal range, and the order of the candidates does not change.

## Averages, spread and uncertainty
You have a sample, never the whole world. If 40 customers rated a new page 3.9 on average and 40 others rated the old page 3.7, is the new one better, or was it luck? Statistics gives you the tools to describe data and to say how sure you are.

### The middle and the spread

The **mean** is the sum divided by the count. The **median** is the middle value after sorting. One huge value pulls the mean but hardly moves the median, so incomes and waiting times are better described by the median.

The **variance** is the average squared distance from the mean. Its square root, the **standard deviation**, is in the same unit as the data, so it is easier to read: how far a typical value lies from the mean.

A **percentile** says how many percent of the values lie below. The median is the 50th. The distance between the 25th and the 75th percentile, the **interquartile range**, is a measure of spread that ignores the extremes.

```python
import numpy as np

waits = np.array([4, 5, 5, 6, 7, 8, 60])
print("mean", round(waits.mean(), 1), "median", np.median(waits))
print("std", round(waits.std(), 1))
low, high = np.percentile(waits, [25, 75])
print("middle half:", low, "to", high)
```

Output:
```text
mean 13.6 median 6.0
std 19.0
middle half: 5.0 to 7.5
```

### Distributions

A **distribution** says which values occur and how often. Four of them are worth knowing by name:

| Distribution | Describes | Example |
|---|---|---|
| Bernoulli | one yes or no with probability `p` | does a visitor buy? |
| Binomial | number of yes in `n` tries | buyers among 100 visitors |
| Poisson | number of events in a fixed time | calls in an hour |
| Normal | a sum of many small effects | measurement errors |

The **normal distribution** is the bell curve. About 68 percent of the values lie within one standard deviation of the mean, and about 95 percent within two. Many real columns, such as prices and incomes, are not normal. They are **skewed**: a long tail of large values. Taking the logarithm often makes them much more regular.

### How sure is an average?

Take another sample, and you get another mean. The **standard error** is the typical size of that change. It is the standard deviation divided by the root of the sample size. The root matters: to halve the uncertainty, you need four times as much data.

The **central limit theorem** says that means of large samples follow a normal distribution, even if the single values do not (their variance must be finite). So the mean plus and minus two standard errors is a rough 95 percent **confidence interval**. If you repeated the whole procedure many times, about 95 percent of such intervals would contain the true value.

```python
import numpy as np

rng = np.random.default_rng(3)
hits = 0
for _ in range(2000):
    sample = rng.exponential(scale=10, size=200)  # skewed, true mean 10
    error = sample.std(ddof=1) / np.sqrt(len(sample))
    hits += abs(sample.mean() - 10) < 1.96 * error
print("intervals with the true mean:", round(hits / 2000, 2))
```

Output:
```text
intervals with the true mean: 0.94
```

The single values are far from normal, and the intervals still keep nearly their promise. `ddof=1` divides by `n - 1`, which is the right choice when you estimate the spread from a sample.

If you do not know a formula for your measure, such as a median or an F1 score, use the **bootstrap**. Draw rows from your sample with replacement, compute the measure, and repeat 1000 times. The spread of the results shows the uncertainty.

### Two columns together

The **correlation** says how closely two columns follow a straight line, from -1 to 1. Zero means that there is no straight line, not that there is no relation: a perfect U shape has correlation 0. And correlation is not **causation**. Ice cream sales and sunburn rise together because of the sun. A model may use such a link to predict, but banning ice cream will not prevent sunburn.

### Likelihood

Turn the question around: given the data, which setting of the model explains it best? The **likelihood** is the probability of the observed data for a given setting. If a coin shows 7 heads in 10 throws, `p = 0.7` makes this result more likely than any other `p`. Choosing the setting with the highest likelihood is called **maximum likelihood**. Many loss functions come from here. Least squares is maximum likelihood when the errors are normal with the same spread everywhere, and the log loss of a classifier is maximum likelihood for yes or no labels.

### Exercise

Of 400 visitors, 60 bought something. Give the rate and a rough 95 percent interval. For a rate `p` the standard error is `sqrt(p * (1 - p) / n)`. Does the interval include 12 percent?

### Solution

```python
from math import sqrt

p, n = 60 / 400, 400
error = sqrt(p * (1 - p) / n)
low, high = p - 1.96 * error, p + 1.96 * error
print("rate", p, "from", round(low, 3), "to", round(high, 3))
```

Output:
```text
rate 0.15 from 0.115 to 0.185
```

12 percent lies just inside the interval, so these data do not rule it out.

### Key points

- The median and percentiles resist extreme values, the mean and the standard deviation do not.
- The standard error shrinks with the root of the sample size.
- A mean plus and minus two standard errors is a rough 95 percent interval.
- Correlation measures only a straight line and says nothing about the cause.
- Maximum likelihood picks the parameters under which the observed data are most probable.

### Questions

Question: What is the difference between the standard deviation and the standard error?
Answer: The standard deviation describes how much single values spread. The standard error describes how much the mean of a sample would change from sample to sample. It equals the standard deviation divided by the root of the sample size, so it shrinks with more data.

Question: Explain a 95 percent confidence interval in plain words.
Answer: If we repeated the sampling many times and built an interval each time in the same way, about 95 percent of the intervals would contain the true value. It is a statement about the procedure, not a 95 percent probability for this one interval.

Question: Two features have correlation zero. Are they independent?
Answer: Not necessarily. Correlation sees only straight lines. A curve such as a U shape can have zero correlation although one value determines the other.

Question: What is the bootstrap, and when do you use it?
Answer: I draw many samples of the same size from my data with replacement, compute the measure on each, and look at the spread. It gives an interval for measures without an easy formula, such as a median or the F1 score of a model.
