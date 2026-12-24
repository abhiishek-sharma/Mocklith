---
title: Neighbors, naive Bayes and margins
level: intermediate
---

## K-nearest neighbors and high dimensions
The simplest idea in machine learning needs no training at all: to judge a new case, look at the most similar known cases and do what they did. **K-nearest neighbors**, short KNN, does exactly this. It is a good baseline, and it is the idea behind search by similarity.

### The method

1. Store all training rows.
2. For a new row, compute the distance to every stored row.
3. Take the `k` closest.
4. For classification take their most common label, for regression the mean of their labels.

```python
import numpy as np
from collections import Counter


def predict(X, y, new, k):
    distance = np.sqrt(((X - new) ** 2).sum(axis=1))
    nearest = np.argsort(distance)[:k]
    votes = Counter(y[nearest].tolist())
    return votes.most_common(1)[0][0], nearest.tolist()


X = np.array([[1, 1], [2, 1], [1, 2], [6, 5], [7, 6], [6, 7], [2, 2]], dtype=float)
y = np.array(["calm", "calm", "calm", "busy", "busy", "busy", "busy"])
new = np.array([1.8, 1.9])
for k in (1, 5):
    print("k =", k, *predict(X, y, new, k))
```

Output:
```text
k = 1 busy [6]
k = 5 calm [6, 2, 1, 0, 3]
```

The closest point is a "busy" row that sits among calm ones. It may be a wrong label. With `k = 1`, this single row decides. With `k = 5`, its neighbors outvote it.

### Choosing k

A small `k` follows every detail: low bias, high variance. A large `k` smooths: high bias, low variance. If `k` equals the number of rows, every answer is the most common class. Choose `k` by cross-validation. For two classes, an odd number avoids ties. You can also let closer neighbors count more, with `weights="distance"`.

### Three conditions

- **Scale the features.** The distance adds up all of them, so the one with the largest numbers decides.
- **Choose a fitting distance.** Euclidean for numbers, cosine for texts and embeddings.
- **Drop useless features.** KNN has no weights, so a random column counts as much as a good one.

```python
import numpy as np
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

rng = np.random.default_rng(7)
age = rng.uniform(20, 70, 2000)
income = rng.uniform(20_000, 90_000, 2000)
y = (age > 45).astype(int)
X = np.column_stack([age, income])

raw = KNeighborsClassifier(15)
scaled = make_pipeline(StandardScaler(), KNeighborsClassifier(15))
for name, model in (("raw", raw), ("scaled", scaled)):
    model.fit(X[:1500], y[:1500])
    print(name, round(model.score(X[1500:], y[1500:]), 2))
```

Output:
```text
raw 0.48
scaled 0.98
```

Only the age matters here. Without scaling, the income drowns it completely.

### The curse of dimensionality

With many features, distances lose their meaning. In a space with hundreds of dimensions, the nearest and the farthest point are almost equally far away.

```python
import numpy as np

rng = np.random.default_rng(0)
for dims in (2, 10, 100, 1000):
    points = rng.uniform(size=(1000, dims))
    distance = np.linalg.norm(points[1:] - points[0], axis=1)
    print(dims, "nearest / farthest:", round(distance.min() / distance.max(), 2))
```

Output:
```text
2 nearest / farthest: 0.01
10 nearest / farthest: 0.29
100 nearest / farthest: 0.7
1000 nearest / farthest: 0.9
```

There is a second side to it. To keep the same density of points, the number of rows must grow exponentially with the number of dimensions. So in high dimensions no neighbor is really near. This is called the **curse of dimensionality**. It hits all methods that rely on distance. Real data is often saved by the fact that its features depend on each other, so the points fill only a small part of the space. That is why KNN works on good embeddings with several hundred dimensions, but not on hundreds of random columns.

### Cost at prediction time

KNN is a **lazy** learner: training only stores the rows, and each prediction does all the work. With `n` rows and `d` features, one prediction costs about `n * d` steps. Tree structures such as the KD-tree speed this up for few dimensions. For millions of embeddings, people use **approximate** nearest neighbor search, which finds most of the true neighbors much faster. Vector databases are built on it.

### Exercise

You use KNN with `k = 3` for regression. The three nearest rows have the labels 10, 12 and 20, at the distances 1, 2 and 4. Compute the plain mean and the mean weighted by 1 divided by the distance.

### Solution

```python
labels, distances = [10, 12, 20], [1, 2, 4]
weights = [1 / d for d in distances]
print("plain", sum(labels) / 3)
weighted = sum(w * y for w, y in zip(weights, labels)) / sum(weights)
print("weighted", round(weighted, 1))
```

Output:
```text
plain 14.0
weighted 12.0
```

The far neighbor with 20 loses influence, so the result moves toward the close ones.

### Key points

- KNN stores the data and decides by the labels of the closest rows.
- Small k means high variance, large k means high bias.
- Scaling and useful features decide whether it works.
- In high dimensions all points are about equally far apart.
- Training is free, but prediction is slow and needs all rows in memory.

### Questions

Question: How does the choice of k affect bias and variance?
Answer: With k equal to 1 the model follows every single point, so the bias is low and the variance is high. With a large k it averages over many points, so the variance falls and the bias grows. I choose k by cross-validation.

Question: Why must you scale features for KNN?
Answer: The distance is a sum over all features. A feature with large numbers, such as income, dominates it, and the others have no effect. After scaling, each feature can contribute equally.

Question: What is the curse of dimensionality?
Answer: As the number of features grows, the space becomes so large that the data is sparse everywhere, and the distances to the nearest and the farthest point become similar. Methods based on distance then lose their meaning, and far more data would be needed.

Question: KNN is called a lazy learner. What does that mean for production?
Answer: There is no real training, so all the work happens at prediction time, and all rows must be kept in memory. Prediction gets slower as the data grows. I would use an index for nearest neighbors, an approximate search or another model.

## Naive Bayes and text as numbers
You want to sort messages into spam and normal ones. You have a few hundred examples, thousands of different words, and no time. **Naive Bayes** is made for this. It counts words, applies the rule of Bayes, and is trained in one pass over the data.

### From text to numbers

A model needs a table. The simplest way is the **bag of words**: one column for each word of the vocabulary, and the count of that word in each text. The order of the words is lost, but for topics and spam the counts carry most of the information.

**TF-IDF** refines the counts. A word gets a high value if it is frequent in this text (term frequency) and rare in the others (inverse document frequency). So "the" gets little weight, and "refund" gets much. The table is mostly zeros, so libraries store it in a **sparse** format that keeps only the other values.

### The rule of Bayes with a naive assumption

We want `P(spam | words)`. By the rule of Bayes it is proportional to `P(spam) * P(words | spam)`. The second factor is impossible to count, because nearly every text is unique. So we pretend that the words are **independent** given the class. Then the probability of the text is the product of the probabilities of its words:

```text
score(spam) = P(spam) * P(word1 | spam) * P(word2 | spam) * ...
```

The assumption is wrong. "New" and "York" do not appear independently. That is why the method is called naive. But for choosing the class, only the order of the scores matters, and that is often right even when the numbers are not.

### Unknown words

If "invoice" never appeared in spam, its probability is 0, and the whole product becomes 0, whatever the other words say. The cure is **smoothing**: add 1 to each count, as if every word had been seen once more in each class.

```python
from collections import Counter
from math import log

spam = ["win money now", "win a prize now", "cheap money"]
normal = ["meeting moved to monday", "money for the meeting", "see you monday"]


def train(texts, vocabulary):
    counts = Counter(word for text in texts for word in text.split())
    total = sum(counts.values()) + len(vocabulary)
    return {word: log((counts[word] + 1) / total) for word in vocabulary}


vocabulary = {word for text in spam + normal for word in text.split()}
model = {"spam": train(spam, vocabulary), "normal": train(normal, vocabulary)}


def scores(text):
    words = [word for word in text.split() if word in vocabulary]
    prior = log(0.5)
    return {c: round(prior + sum(m[w] for w in words), 2) for c, m in model.items()}


for text in ("win money", "money for monday"):
    result = scores(text)
    print(text, result, "->", max(result, key=result.get))
```

Output:
```text
win money {'spam': -4.77, 'normal': -6.44} -> spam
money for monday {'spam': -9.0, 'normal': -7.86} -> normal
```

The program adds logarithms, as you learned in the lesson about probability. Both classes have the same prior here, because there are three texts of each. In general the prior is the share of the class in the training rows.

### Three versions

| Version | Features | Use |
|---|---|---|
| Multinomial | counts or TF-IDF | topics, spam, longer texts |
| Bernoulli | word present or not | short texts |
| Gaussian | numbers, normal within each class | small numeric tables |

### With the library

```python
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import make_pipeline

texts = ["win money now", "win a prize now", "cheap money",
         "meeting moved to monday", "money for the meeting", "see you monday"]
labels = ["spam"] * 3 + ["normal"] * 3

table = CountVectorizer().fit(texts)
print("columns:", len(table.vocabulary_), "stored for 6 texts:",
      table.transform(texts).nnz)

model = make_pipeline(TfidfVectorizer(ngram_range=(1, 2)), MultinomialNB())
model.fit(texts, labels)
print(model.predict(["win a meeting", "prize money", "see the prize"]))
```

Output:
```text
columns: 13 stored for 6 texts: 19
['spam' 'spam' 'normal']
```

`nnz` is the number of values that are not zero. `ngram_range=(1, 2)` adds pairs of neighboring words as columns, so "not good" becomes different from "good". `CountVectorizer` drops words of a single letter, such as "a", so the vocabulary is smaller than ours.

### When to use it

Naive Bayes is fast, works with little data and handles many classes. As a first model for text it is hard to beat for the effort. With more data, logistic regression on TF-IDF is usually better, because it does not count correlated words twice. Its probabilities are poor: since the same evidence is counted several times, they are pushed toward 0 and 1. Use the class, not the number, or calibrate it.

For meaning that goes beyond single words, such as "cheap" and "low price", you need embeddings. They come later with transformers.

### Exercise

In training, "refund" appears 3 times in 60 words of complaints and 0 times in 40 words of praise. The vocabulary has 20 words. Compute both probabilities with smoothing by adding 1.

### Solution

```python
print("complaint", (3 + 1) / (60 + 20))
print("praise", round((0 + 1) / (40 + 20), 4))
```

Output:
```text
complaint 0.05
praise 0.0167
```

The 20 in the bottom is the number of added counts, one for each word of the vocabulary. So the probabilities of all words still sum to 1.

### Key points

- Bag of words counts words, and TF-IDF raises rare, telling words.
- Naive Bayes multiplies word probabilities as if words were independent given the class.
- Smoothing avoids a zero probability for words not seen in a class.
- It is fast and good with little text data, but its probabilities are too extreme.

### Questions

Question: What is naive about naive Bayes, and why does it still work?
Answer: It assumes that the features are independent given the class, which is almost never true for words. Classification only needs the right class to get the highest score, and that often holds even if the probabilities themselves are wrong.

Question: Why do you need Laplace smoothing?
Answer: A word that never appeared with a class would get the probability zero and wipe out all other evidence, because the probabilities are multiplied. Adding a small count to every word keeps all probabilities above zero.

Question: What does TF-IDF do that plain counts do not?
Answer: It lowers the weight of words that appear in many documents and raises words that are frequent here but rare elsewhere. So common words such as "the" stop dominating, and words that describe the topic stand out.

Question: Naive Bayes says 0.9999 for a message. Do you trust the number?
Answer: No. Correlated words are counted as separate evidence, so the probabilities are pushed to the extremes. I trust the ranking more than the value, and I calibrate the model if I need a real probability.

## Support vector machines and kernels
If two classes can be separated by a line, there are usually many such lines. Which one is best on new points? A **support vector machine**, SVM, picks the line with the largest distance to the closest points of both classes. That distance is the **margin**. A wide margin leaves room for new points to vary.

### The margin and its support

The line is `w @ x + b = 0`. The sign of `w @ x + b` gives the class. The SVM scales the weights so that the closest points have the values +1 and -1. Then the width of the empty street between the classes is `2 / length of w`, so a wide margin means small weights. Only the points at the edge of the street or on the wrong side of it matter. They are the **support vectors**. You could delete all other rows and get the same model.

### Soft margin

Real classes overlap. So the SVM allows mistakes and charges for them with the **hinge loss**: `max(0, 1 - y * score)`, where `y` is +1 or -1. A point on the right side and outside of the street costs nothing. The setting `C` is the price of violations.

- Large `C`: few violations, narrow street, risk of overfitting.
- Small `C`: wide street, more violations, smoother model.

```python
import numpy as np


def hinge(y, score):
    return np.maximum(0, 1 - y * score)


y = np.array([1, 1, 1, -1])
score = np.array([2.5, 0.4, -1.0, -0.2])
print("hinge:", hinge(y, score))
print("logistic:", np.log(1 + np.exp(-y * score)).round(2))
```

Output:
```text
hinge: [0.  0.6 2.  0.8]
logistic: [0.08 0.51 1.31 0.6 ]
```

The first point is safe and costs exactly nothing. The second is on the right side but too close. The third is wrong. The logistic loss is similar but never quite zero, so in logistic regression every row has some influence.

### Kernels: straight lines in another space

Points in a ring around other points cannot be separated by a line. Add the feature `x1**2 + x2**2`, the squared distance from the center, and a flat cut is enough. In general, more features make classes separable. But thousands of extra features would be expensive.

The **kernel trick** avoids the cost. Training and prediction of an SVM use the rows only inside dot products. A **kernel** is a function that gives the dot product of two rows in the larger space, without building that space. The most used one is the **RBF** kernel:

```text
K(a, b) = e**(-gamma * squared distance of a and b)
```

It is 1 for equal points and falls to 0 for distant ones, so it is a measure of similarity. `gamma` says how fast it falls. A large `gamma` means that each point only influences its close surroundings, and the boundary gets wiggly.

```python
import numpy as np
from sklearn.datasets import make_circles
from sklearn.svm import SVC

X, y = make_circles(n_samples=600, noise=0.1, factor=0.5, random_state=0)
X_train, X_test, y_train, y_test = X[:400], X[400:], y[:400], y[400:]

for name, model in (
    ("linear", SVC(kernel="linear")),
    ("rbf", SVC(kernel="rbf")),
    ("rbf, gamma 500", SVC(kernel="rbf", gamma=500)),
):
    model.fit(X_train, y_train)
    print(f"{name:15} train {model.score(X_train, y_train):.2f}",
          f"test {model.score(X_test, y_test):.2f}",
          f"support vectors {len(model.support_)}")
```

Output:
```text
linear          train 0.53 test 0.44 support vectors 377
rbf             train 0.99 test 0.99 support vectors 62
rbf, gamma 500  train 1.00 test 0.96 support vectors 374
```

The linear version is as good as guessing on rings. The RBF kernel solves them. With a huge `gamma`, almost every row becomes a support vector, and the model starts to memorize.

### In practice

- **Scale the features.** The margin and the kernel are both based on distances.
- **Tune `C` and `gamma` together** on a logarithmic grid.
- **Size.** Training a kernel SVM grows with about the square of the number of rows or faster. Above some tens of thousands of rows, use `LinearSVC`, or another model.
- **No probabilities.** The output `decision_function` is a signed score. If you need probabilities, calibrate the model.
- **More than two classes** are handled by several two-class models.

Where does it fit today? For small and medium data with many features, such as gene data or short texts, an SVM is still strong. For ordinary tables, boosting is usually better and easier. For images and long texts, neural networks have taken over, sometimes with a linear SVM on top of their embeddings.

### Comparing the classic models

| Model | Scaling | Nonlinear | Prediction speed | Explains itself |
|---|---|---|---|---|
| Logistic regression | yes | no | very fast | yes |
| Decision tree | no | yes | very fast | if small |
| Random forest | no | yes | medium | partly |
| Boosting | no | yes | fast | partly |
| KNN | yes | yes | slow | by showing neighbors |
| Naive Bayes | no | mostly no | very fast | yes |
| Kernel SVM | yes | yes | depends on support vectors | hardly |

### Exercise

For the RBF kernel with `gamma = 0.5`, compute the similarity of `(0, 0)` with `(1, 0)` and with `(3, 0)`.

### Solution

```python
from math import exp

for distance in (1, 3):
    print(distance, round(exp(-0.5 * distance**2), 3))
```

Output:
```text
1 0.607
3 0.011
```

The distance is squared in the exponent, so the similarity falls quickly. A point three units away has almost no influence.

### Key points

- An SVM chooses the boundary with the widest margin, and only the support vectors define it.
- `C` sets the price of violations: large means strict, small means smooth.
- A kernel computes dot products in a larger space without building it, so curved boundaries become possible.
- `gamma` controls the reach of one point in the RBF kernel.
- Scale the features, and avoid kernel SVMs for very large data.

### Questions

Question: What are support vectors?
Answer: They are the training points that lie on the edge of the margin, inside it or on the wrong side. Only they determine the boundary. Removing any other point and training again gives the same model.

Question: Explain the kernel trick in simple words.
Answer: Some classes can be separated only after adding many new features. The SVM needs only dot products between rows, and a kernel function computes these dot products as if the features had been added, without creating them. So we get curved boundaries at a moderate cost.

Question: Your RBF SVM has 100 percent on training data and is poor on validation data. What do you change?
Answer: It overfits. I lower gamma, so that each point has a wider and smoother influence, and I lower C, so that violations are allowed. I search both on a logarithmic grid with cross-validation and check that the features are scaled.

Question: How do hinge loss and log loss differ?
Answer: The hinge loss is exactly zero for points that are right with enough margin, so only few points shape the model. The log loss is never zero, so all points have some influence, and it leads to probabilities, which the hinge loss does not.
