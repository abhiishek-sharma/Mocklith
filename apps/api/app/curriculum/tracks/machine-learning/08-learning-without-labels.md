---
title: Learning without labels
level: intermediate
---

## K-means clustering from scratch
You have 10,000 customers and no labels. Are there groups that behave alike? **Clustering** puts similar rows together. **K-means** is the most used method, because it is simple and fast.

### The algorithm

1. Choose the number of clusters `k` and `k` starting centers.
2. Give each row to its closest center.
3. Move each center to the mean of its rows.
4. Repeat steps 2 and 3 until nothing changes.

```python
import numpy as np


def k_means(X, k, seed, steps=100):
    rng = np.random.default_rng(seed)
    centers = X[rng.choice(len(X), k, replace=False)]
    for step in range(steps):
        distance = ((X[:, None, :] - centers[None, :, :]) ** 2).sum(axis=2)
        group = distance.argmin(axis=1)
        moved = np.array([X[group == j].mean(axis=0) for j in range(k)])
        if np.allclose(moved, centers):
            break
        centers = moved
    return centers, group, distance.min(axis=1).sum()


rng = np.random.default_rng(1)
X = np.vstack([rng.normal(c, 0.5, (100, 2)) for c in ((0, 0), (5, 0), (2, 4))])
centers, group, inertia = k_means(X, 3, seed=2)
print(centers[np.argsort(centers[:, 0])].round(1) + 0)
print("sizes", np.bincount(group), "inertia", round(float(inertia), 1))
```

Output:
```text
[[0.  0. ]
 [2.  4. ]
 [4.9 0. ]]
sizes [100 100 100] inertia 134.0
```

`X[:, None, :] - centers[None, :, :]` computes the difference of every row to every center in one step. The **inertia** is the sum of the squared distances to the closest center. Both steps can only lower it, so the method always stops.

### Starting points matter

It stops at a local best, not always at the best of all. Two centers may start in the same true group and never leave it. Two cures are standard: run it several times and keep the lowest inertia, and choose starting centers that are far apart. The second is called **k-means++** and is the default in scikit-learn.

### How many clusters?

Inertia always falls when `k` grows, down to zero with one cluster for each row, so you cannot simply minimize it. Two helpers:

- The **elbow**: plot the inertia against `k`, and look for the point after which it falls only slowly.
- The **silhouette score**: for each row, `a` is the mean distance to its own cluster and `b` the mean distance to the nearest other one. The score is `(b - a) / max(a, b)`. Near 1 is a clear group, near 0 is a border case, and below 0 is probably the wrong group.

```python
import numpy as np
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score

rng = np.random.default_rng(1)
X = np.vstack([rng.normal(c, 0.5, (100, 2)) for c in ((0, 0), (5, 0), (2, 4))])
for k in (2, 3, 4, 5):
    model = KMeans(k, n_init=10, random_state=0).fit(X)
    score = silhouette_score(X, model.labels_)
    print(k, "inertia", round(model.inertia_), "silhouette", round(float(score), 2))
```

Output:
```text
2 inertia 1169 silhouette 0.58
3 inertia 134 silhouette 0.82
4 inertia 116 silhouette 0.65
5 inertia 102 silhouette 0.48
```

The inertia falls sharply until 3 and slowly after that. The silhouette is highest at 3. Real data is rarely so clear. Then the best `k` is the one that people can use: five customer groups that a team can name are worth more than eleven that nobody understands.

### What k-means assumes

- Clusters are round and of similar width, because only the distance to the mean counts. Long or ring-shaped groups are cut into pieces.
- Features are scaled.
- There are no strong outliers, because the mean follows them.
- Features are numeric. The mean of cities makes no sense. For categories there are variants such as k-modes.

K-means also finds clusters in data that has none. It always returns `k` groups. So test the result: do the groups stay the same with another seed or another half of the data? Do they differ in a column that you did not use?

### Using clusters

Describe each cluster by the mean of its features, compared with the mean of all rows. That gives a name such as "new customers with many small orders". You can also use the cluster number, or the distances to the centers, as features for a supervised model.

A softer relative is the **Gaussian mixture model**. It gives each row a probability for each cluster and allows stretched shapes.

### Exercise

Do one round of k-means by hand for the numbers 1, 2, 9, 10, 14 with the centers 2 and 9. Which numbers belong to which center, and where do the centers move?

### Solution

```python
values, centers = [1, 2, 9, 10, 14], [2, 9]
groups = {c: [] for c in centers}
for value in values:
    groups[min(centers, key=lambda c: abs(value - c))].append(value)
print(groups)
print([sum(g) / len(g) for g in groups.values()])
```

Output:
```text
{2: [1, 2], 9: [9, 10, 14]}
[1.5, 11.0]
```

In the next round, no number changes its group, so the method stops.

### Key points

- K-means repeats two steps: assign rows to the closest center, move centers to the mean.
- It reaches a local best, so use several starts and k-means++.
- Inertia always falls with k. Use the elbow, the silhouette and common sense to choose.
- It expects round clusters of similar size on scaled numeric features, and it always finds k groups.

### Questions

Question: Explain k-means and why it stops.
Answer: It assigns each row to the nearest center and then moves each center to the mean of its rows, again and again. Each step lowers the sum of squared distances or leaves it unchanged, and there are only finitely many ways to group the rows, so it must stop. It may stop at a local best.

Question: How do you choose the number of clusters?
Answer: I look at the elbow of the inertia and at the silhouette score, and I check whether the clusters stay stable on another sample. The final choice also depends on use: the groups must be different enough to act on and few enough to understand.

Question: When does k-means fail?
Answer: When clusters are long, ring-shaped or very different in size or density, when features are not scaled, and when there are strong outliers. Then I try DBSCAN, a Gaussian mixture or hierarchical clustering.

Question: How do you judge a clustering without labels?
Answer: With internal measures such as the silhouette, with stability across seeds and samples, and most of all with usefulness: do the clusters differ in columns that were not used, and does a decision based on them work better?

## Density, hierarchy and finding anomalies
K-means asks you for the number of groups and forces every row into one. Often you do not know the number, the groups have strange shapes, or some rows belong nowhere. This lesson covers methods that look at density and similarity, and then turns the last case around: finding the rows that belong nowhere.

### DBSCAN: groups are dense places

**DBSCAN** has two settings: a radius `eps` and a number `min_samples`. A point with at least `min_samples` points within the radius, itself included, is a **core point**. Core points that are close to each other form a cluster. A point near a core point joins it. All others are **noise** and get the label -1.

```python
import numpy as np
from sklearn.cluster import DBSCAN, KMeans
from sklearn.datasets import make_moons
from sklearn.metrics import adjusted_rand_score

X, truth = make_moons(n_samples=400, noise=0.05, random_state=0)
X = np.vstack([X, [[3.0, 2.0], [-2.0, -1.5]]])

by_mean = KMeans(2, n_init=10, random_state=0).fit_predict(X)
by_density = DBSCAN(eps=0.2, min_samples=5).fit_predict(X)
print("k-means agreement:", round(adjusted_rand_score(truth, by_mean[:400]), 2))
print("DBSCAN agreement:", round(adjusted_rand_score(truth, by_density[:400]), 2))
print("labels:", sorted(set(by_density.tolist())), "last two:", by_density[-2:])
```

Output:
```text
k-means agreement: 0.26
DBSCAN agreement: 1.0
labels: [-1, 0, 1] last two: [-1 -1]
```

The data are two half circles that reach into each other, plus two lonely points. K-means cuts straight through them. DBSCAN follows the shapes and marks the lonely points as noise. The **adjusted Rand index** compares two groupings: 1 is the same grouping, and about 0 is what chance gives.

To choose `eps`, compute the distance of each point to its fifth neighbor or so, sort these distances and look for the bend. DBSCAN has trouble when clusters have very different densities, because one radius cannot suit all. **HDBSCAN** solves much of this by trying all radii.

### Hierarchical clustering

The **agglomerative** method starts with each row as its own cluster and joins the two closest clusters again and again, until one is left. The result is a tree, the **dendrogram**. Cut it at any height and you get a grouping, so you choose the number afterwards. "Closest" can mean the smallest, the largest or the average distance between members, or the smallest rise in variance (Ward). It shows structure well, but memory grows with the square of the number of rows, so it suits up to some tens of thousands.

| Need | Method |
|---|---|
| fast, round groups, large data | k-means |
| strange shapes, noise, unknown number | DBSCAN or HDBSCAN |
| nested groups, small data | hierarchical |
| probability of membership | Gaussian mixture |

### Anomaly detection

An **anomaly** is a row that does not look like the others: a broken sensor, a stolen account, a wrong booking. You often have no labels for them, or only a handful, and tomorrow's kind may be new. So you learn what is normal and measure the distance from it.

- **Simple rules first**: for one column, the interquartile rule or a z-score. A robust z-score uses the median and the median absolute deviation, so the anomalies do not hide themselves.
- **Isolation forest**: build trees with random cuts. A strange row is separated from the rest after few cuts, a normal one after many. A short path means an anomaly. It is fast and works with many columns.
- **Local outlier factor**: compare the density around a row with the density around its neighbors.
- **Reconstruction**: train a model, such as PCA or an autoencoder, to compress and restore normal rows. Rows that it restores badly are unusual.

```python
import numpy as np
from sklearn.ensemble import IsolationForest

rng = np.random.default_rng(3)
amount = rng.normal(50, 10, 1000)
hour = rng.normal(14, 2, 1000)
normal = np.column_stack([amount, hour])
strange = np.array([[52, 3], [300, 14], [49, 13.5]])

model = IsolationForest(random_state=0).fit(normal)
for row, score in zip(strange, model.score_samples(strange)):
    print(row, "score", round(float(score), 2))
limit = np.quantile(model.score_samples(normal), 0.02)
print("flagged:", (model.score_samples(strange) < limit).tolist())
```

Output:
```text
[52.  3.] score -0.64
[300.  14.] score -0.65
[49.  13.5] score -0.4
flagged: [True, True, False]
```

Lower scores are stranger. The first row has a normal amount at a strange hour, the second a huge amount, and the third is ordinary. We set the limit so that 2 percent of the known normal rows would be flagged.

### Judging an anomaly detector

You cannot measure recall without known cases. Collect the few you have, or inject artificial ones, and check whether they reach the top of the list. Then let a person check the top 50 and measure the precision there. As soon as these checks give you some hundreds of labels, train a supervised model for the known kinds, and keep the detector for the new kinds.

> Rare does not mean bad. The largest customer is an outlier too.

### Exercise

Compute robust z-scores for `[10, 11, 9, 10, 12, 60]`. The formula is `0.6745 * (x - median) / MAD`, where MAD is the median of the absolute differences from the median. Flag values above 3.5.

### Solution

```python
import numpy as np

x = np.array([10, 11, 9, 10, 12, 60])
middle = np.median(x)
mad = np.median(np.abs(x - middle))
robust = 0.6745 * (x - middle) / mad
print("robust:", robust.round(1), "flag", x[np.abs(robust) > 3.5])
print("ordinary:", ((x - x.mean()) / x.std()).round(1))
```

Output:
```text
robust: [-0.3  0.3 -1.  -0.3  1.  33.4] flag [60]
ordinary: [-0.5 -0.4 -0.5 -0.5 -0.4  2.2]
```

With the ordinary z-score, 60 reaches only about 2.2, because it inflates the standard deviation itself. The robust version finds it easily.

### Key points

- DBSCAN finds dense regions of any shape, needs no number of clusters and marks noise.
- Hierarchical clustering builds a tree that you can cut at any level.
- Anomaly detection learns what is normal and flags what is far from it.
- An isolation forest separates strange rows with few random cuts.
- Judge a detector by the precision of its top list and by known or injected cases.

### Questions

Question: What are the advantages and limits of DBSCAN compared with k-means?
Answer: DBSCAN finds clusters of any shape, does not need their number and marks outliers as noise. But it needs a good radius, struggles with clusters of different density and becomes weak in many dimensions. K-means is faster and simpler but expects round groups and forces each row into one.

Question: How does an isolation forest find anomalies?
Answer: It builds trees with random features and random cuts. Unusual rows lie alone, so they are separated after few cuts, while normal rows need many. The average path length over all trees becomes the score.

Question: Would you use anomaly detection or classification for fraud?
Answer: If I have enough labeled frauds, a classifier is much stronger, because it learns what fraud looks like. An anomaly detector only finds unusual rows, and many of them are harmless. I use it where labels are missing and as a second layer for new kinds of fraud.

Question: Why use the median and MAD and not the mean and standard deviation?
Answer: The outliers that I look for pull the mean and inflate the standard deviation, so they can hide themselves. The median and the MAD hardly react to a few extreme values.

## Principal component analysis
A table has 200 columns, and many of them say nearly the same thing. You want fewer columns without losing much, for a picture, for speed or against the curse of dimensionality. **Principal component analysis**, PCA, finds new axes along which the data spreads the most and keeps only the first few.

### The idea

Imagine points on paper that form a long narrow cloud from the bottom left to the top right. If you may keep only one number for each point, the best choice is its position **along the cloud**, because the width across it is small. The direction along the cloud is the **first principal component**. The second is the direction with the most remaining spread at a right angle to the first, and so on.

### How to compute it

1. Subtract the mean from each column, and usually divide by the standard deviation.
2. Compute the **covariance matrix**, which says how each pair of columns varies together.
3. Find its eigenvectors, the directions that the matrix only stretches. They are the components. The eigenvalues are the variances along them.
4. Sort by eigenvalue, keep the first few and project the rows on them with a dot product.

```python
import numpy as np
from sklearn.decomposition import PCA

rng = np.random.default_rng(0)
hidden = rng.normal(size=500)
X = np.column_stack([
    3 * hidden + rng.normal(0, 0.5, 500),
    2 * hidden + rng.normal(0, 0.5, 500),
    rng.normal(0, 1, 500),
])

centered = X - X.mean(axis=0)
covariance = centered.T @ centered / (len(X) - 1)
values, vectors = np.linalg.eigh(covariance)
order = np.argsort(values)[::-1]
print("own share:", (values[order] / values.sum()).round(3))

model = PCA(n_components=2).fit(X)
print("library  :", model.explained_variance_ratio_.round(3))
print("first direction:", np.abs(model.components_[0]).round(2))
```

Output:
```text
own share: [0.912 0.071 0.017]
library  : [0.912 0.071]
first direction: [0.83 0.56 0.  ]
```

The first two columns come from one hidden cause, and PCA finds it: one direction explains most of the variance and mixes these two columns. The third column has almost no part in it. We print absolute values, because the sign of a component is arbitrary: a direction and its opposite are equally good.

Libraries use the **singular value decomposition** of the centered table for this, which is more exact than building the covariance matrix.

### How many components

Look at the **explained variance ratio**. A usual rule is to keep enough components for 90 or 95 percent. `PCA(n_components=0.95)` does that. If PCA is a step before a model, treat the number as a hyperparameter and choose it by cross-validation.

```python
from sklearn.datasets import load_digits
from sklearn.decomposition import PCA

X, _ = load_digits(return_X_y=True)
print("columns:", X.shape[1])
total = PCA().fit(X).explained_variance_ratio_.cumsum()
for keep in (2, 10, 30):
    print(keep, "components keep", round(float(total[keep - 1]) * 100), "percent")
small = PCA(n_components=10).fit(X)
back = small.inverse_transform(small.transform(X))
print("mean error per pixel:", round(float(abs(back - X).mean()), 2), "of 16")
```

Output:
```text
columns: 64
2 components keep 29 percent
10 components keep 74 percent
30 components keep 96 percent
mean error per pixel: 1.47 of 16
```

Each row is a small picture of a digit with 64 pixels and values from 0 to 16. Ten numbers are enough to restore most of it.

### Traps

- **Scale first.** PCA follows variance. A column in millimeters has a million times more variance than the same column in meters and would become the first component by itself. Skip scaling only if all columns have the same unit and their spread has a meaning, as with pixels.
- **Large variance is not the same as useful.** PCA does not know the label. The direction that separates your classes can have little variance and be thrown away.
- **It is linear.** A curved shape cannot be unrolled by PCA.
- **Components are mixtures.** "0.4 times age plus 0.3 times income" is hard to explain to anybody.
- **Fit it on training rows only**, inside the pipeline.

### Other ways to reduce dimensions

| Method | For |
|---|---|
| Dropping features | when you need to explain the model |
| Truncated SVD | sparse tables such as word counts |
| Linear discriminant analysis | when you have labels and want to separate classes |
| t-SNE, UMAP | pictures of high-dimensional data in 2D |
| Autoencoder | nonlinear compression with a neural network |

A warning for t-SNE and UMAP: they keep neighbors together, but the size of the groups and the distance between them in the picture often mean nothing. Use them to look, not to prove. And do not cluster on the picture without checking on the real data.

### Exercise

Two columns have the variances 100 and 1 and are not correlated. Which share of the variance does the first component explain, before and after standardizing?

### Solution

Before standardizing, the first component points along the first column and explains `100 / 101`, about 99 percent. After it, both columns have the variance 1, so each component explains 50 percent. Nothing about the data has changed except the units, and still the result is completely different. That is why you decide about scaling on purpose.

### Key points

- PCA finds directions at right angles that carry the most variance and projects the data on the first few.
- The components are the eigenvectors of the covariance matrix, and the eigenvalues are their variances.
- Standardize first unless the units are the same and meaningful.
- PCA ignores the label, so it can throw away what you need.
- t-SNE and UMAP are for looking, and distances between their groups can mislead.

### Questions

Question: Explain PCA to somebody who knows no linear algebra.
Answer: Many columns move together, so the table has fewer real directions than columns. PCA finds the directions in which the rows differ most and describes each row by its position along the first few of them. We keep most of the differences with far fewer numbers.

Question: Why do you standardize before PCA?
Answer: PCA looks for variance, and variance depends on the unit. Without scaling, the column with the largest numbers becomes the first component, whatever it means.

Question: Will PCA improve my classifier?
Answer: It can, if there are many correlated or noisy columns and the model suffers from them, such as nearest neighbors. But it ignores the label and can remove a direction with little variance that separates the classes. Tree models rarely gain. I test it as a step in the pipeline by cross-validation.

Question: What does an explained variance ratio of 0.8 for the first component mean?
Answer: 80 percent of the total variance of the columns lies along this one direction. If I describe each row only by its position there, I lose the remaining 20 percent of the variance.

## Recommendation systems
A shop has a million products and a page with ten places. Which ten should this visitor see? A **recommendation system** answers this for films, music, jobs and posts. The data are not neat labels but a huge table of who touched what, and more than 99 percent of it is empty.

### Explicit and implicit feedback

**Explicit** feedback is a rating. It is clear but rare. **Implicit** feedback is a click, a purchase or minutes watched. There is much of it, but it needs care: a click does not prove that a person liked the item, and a missing click does not mean dislike. The person may never have seen the item.

### Three families

- **Popularity**: show what most people like. It is a strong baseline and helps with new visitors.
- **Content-based**: find items that look like those the person liked, by category, text or picture. It works for new items, but it seldom surprises.
- **Collaborative filtering**: use only behavior. "People who agree with you also liked this." It needs no description of the items, but it knows nothing about new users and new items. This is the **cold start** problem.

Real systems mix all three.

### Neighbors by behavior

Describe each item by the column of users who bought it. Two items are similar if the same people bought them. Cosine similarity fits well, because it does not reward popularity as such.

```python
import numpy as np

items = ["tent", "stove", "novel", "poems"]
bought = np.array([
    [1, 1, 0, 0],
    [1, 1, 0, 0],
    [1, 0, 0, 0],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 1, 1, 0],
], dtype=float)

length = np.linalg.norm(bought, axis=0)
similar = bought.T @ bought / np.outer(length, length)
np.fill_diagonal(similar, 0)
print(similar.round(2))

person = bought[2]
score = similar @ person
score[person > 0] = -1
print("suggest:", items[int(score.argmax())])
```

Output:
```text
[[0.   0.67 0.   0.  ]
 [0.67 0.   0.33 0.  ]
 [0.   0.33 0.   0.82]
 [0.   0.   0.82 0.  ]]
suggest: stove
```

The third person bought only a tent. The stove is the item that is most often bought by the same people. The line with `-1` removes what the person already has.

### Matrix factorization

Give each user a short vector and each item a short vector, and predict the rating as their dot product, plus an average level for users and items. The numbers in the vectors are learned from the known ratings. You can think of them as hidden tastes, although nobody names them.

```python
import numpy as np

nan = np.nan
ratings = np.array([
    [5, 4, 1, nan],
    [4, nan, 1, 1],
    [1, 1, nan, 5],
    [nan, 1, 5, 4],
])
known = ~np.isnan(ratings)
mean = ratings[known].mean()
target = np.where(known, ratings - mean, 0)

rng = np.random.default_rng(0)
users, films = rng.normal(0, 0.1, (4, 2)), rng.normal(0, 0.1, (4, 2))
for _ in range(2000):
    miss = np.where(known, users @ films.T - target, 0)
    step_users = miss @ films + 0.05 * users
    step_films = miss.T @ users + 0.05 * films
    users -= 0.05 * step_users
    films -= 0.05 * step_films
print((users @ films.T + mean).round(1))
```

Output:
```text
[[4.9 4.  1.  2.2]
 [4.  4.1 1.  1. ]
 [1.  1.  5.  5. ]
 [0.4 1.1 5.  4. ]]
```

The gaps are filled with sensible values. The first user likes what the second user likes, so the missing last film gets a low number. The loss counts only known cells. The term with 0.05 is an L2 penalty, which is needed because most users have few ratings.

### Two stages at scale

Scoring a million items for each page view is too slow. So large systems work in two stages:

1. **Candidate generation** picks some hundreds of items cheaply. Often a **two-tower** network turns users and items into vectors, and an approximate nearest neighbor search finds the closest items.
2. **Ranking** scores these hundreds with a strong model that uses many features: time, device, history, price.

A last step applies rules: remove what is sold out, mix categories, and keep some places for new items.

### Measuring

Split by time: train on the past, and test on what people did next. Then use measures for lists:

| Measure | Question |
|---|---|
| Precision at k | how many of the k shown were relevant? |
| Recall at k | how many of the relevant ones were shown? |
| NDCG at k | were the relevant ones near the top? |
| Coverage | how many different items are ever shown? |

Offline numbers have a built-in bias: people could only click what the old system showed them. This is a **feedback loop**. Popular items get shown, so they get clicks, so they are shown more. A small share of random or exploring suggestions breaks the loop, and only an experiment with real users decides whether a change helps.

### Exercise

A list shows `[A, B, C, D, E]`, and the person liked B, E and F. Compute the precision and the recall at 5.

### Solution

```python
shown, liked = list("ABCDE"), {"B", "E", "F"}
hits = [item for item in shown if item in liked]
print("precision at 5:", len(hits) / 5)
print("recall at 5:", round(len(hits) / len(liked), 2))
```

Output:
```text
precision at 5: 0.4
recall at 5: 0.67
```

F was relevant but not shown, so recall suffers and precision does not. To judge the order, you would use NDCG, which gives less credit for lower places.

### Key points

- Collaborative filtering uses only behavior and suffers from the cold start problem. Content-based methods help there.
- Matrix factorization describes users and items by short vectors whose dot product predicts the interest.
- Large systems first pick candidates cheaply and then rank them with a strong model.
- Missing feedback is not negative feedback.
- Judge lists with precision, recall and NDCG at k on later data, and confirm with an experiment.

### Questions

Question: What is the cold start problem, and how do you handle it?
Answer: A new user or item has no history, so collaborative filtering cannot place it. For new users I start with popular items, ask for a few interests and use context such as country or device. For new items I use their content features and reserve some places to collect first feedback.

Question: How does matrix factorization work?
Answer: It learns a short vector for each user and each item so that their dot product matches the known ratings. Users with similar taste end up with similar vectors, so the product also predicts the empty cells. A penalty keeps vectors with little data small.

Question: Why do large recommendation systems have a candidate stage and a ranking stage?
Answer: A strong model is too slow to score millions of items for each request. The first stage finds a few hundred promising items with cheap vectors and nearest neighbor search. The second stage can then use an expensive model and many features on this short list.

Question: Your new recommender has better offline scores, but the experiment shows no gain. Why could that be?
Answer: The offline data only contain reactions to what the old system showed, so items that it never showed cannot count as hits. The offline measure may also not match the goal, for example clicks and not satisfaction. I trust the experiment and add some exploration to collect less biased data.
