---
title: Text, fewer columns and hidden groups
level: intermediate
---

## Turn text into features
Models calculate with numbers, and a support message is a string. The classic way counts words: each word of the collection becomes a column, and each text a row. The order of the words is lost, which is why this is called a **bag of words**. It still works very well for sorting messages, finding spam or recognizing topics, and it is fast and easy to explain.

### Counts and weights

```python
from sklearn.feature_extraction.text import CountVectorizer, TfidfVectorizer

texts = [
    "The parcel is late",
    "Parcel late again, late!",
    "The invoice is wrong",
]
count = CountVectorizer().fit(texts)
print(count.get_feature_names_out().tolist())
print(count.transform(texts).toarray())
print(count.transform(["a new parcel"]).toarray())

tfidf = TfidfVectorizer().fit(texts)
row = tfidf.transform([texts[2]]).toarray()[0]
for word, value in zip(tfidf.get_feature_names_out(), row):
    if value:
        print(word, round(value, 2))
```

Output:
```text
['again', 'invoice', 'is', 'late', 'parcel', 'the', 'wrong']
[[0 0 1 1 1 1 0]
 [1 0 0 2 1 0 0]
 [0 1 1 0 0 1 1]]
[[0 0 0 0 1 0 0]]
invoice 0.56
is 0.43
the 0.43
wrong 0.56
```

`CountVectorizer` lowers the case, cuts the text into words of two or more letters and learns the **vocabulary** in `fit`. Words that are new in `transform` are ignored, like "new" above. "a" is too short.

`TfidfVectorizer` weights the counts. **TF** is how often a word appears in this text, and **IDF** is a factor that is high for words that appear in few texts. So "the" and "is" get less weight than "invoice" and "wrong". Then each row is scaled to length 1, so long and short texts can be compared. The input is a list of strings, one per text, and not a table.

The result is a sparse matrix. A collection has perhaps 50,000 different words, and each text uses 100 of them. Only these are stored. Do not call `toarray()` on a large one.

### Settings that matter

| Setting | Use |
|---|---|
| `ngram_range=(1, 2)` | also pairs of words: "not good" becomes a column of its own |
| `min_df=5` | drop words that appear in fewer than 5 texts, often typing errors |
| `max_df=0.9` | drop words that appear in more than 90 percent of texts |
| `max_features=20000` | keep only the most frequent |
| `sublinear_tf=True` | use `1 + log(count)`, so ten times is not ten times as important |
| `stop_words="english"` | drop common words; careful, the list includes "not" |
| `analyzer="char_wb"` | pieces of letters inside words, good for typing errors and languages with long words |

### A text classifier

```python
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

texts = [
    "my parcel is late", "where is my order", "delivery never arrived",
    "the order came late", "wrong amount on the invoice",
    "please refund the payment", "I was charged twice", "invoice has an error",
]
topics = ["delivery"] * 4 + ["billing"] * 4
model = make_pipeline(
    TfidfVectorizer(ngram_range=(1, 2)), LogisticRegression()
).fit(texts, topics)
print(model.predict(["my order is not here", "the payment was charged"]))

names = model[0].get_feature_names_out()
weights = model[1].coef_[0]
order = weights.argsort()
print(model.classes_[0], [str(names[i]) for i in order[:3]])
print(model.classes_[1], [str(names[i]) for i in order[-3:][::-1]])
```

Output:
```text
['delivery' 'billing']
billing ['invoice', 'charged', 'charged twice']
delivery ['order', 'late', 'my']
```

With two classes there is one row of weights. Positive weights speak for `classes_[1]`, negative ones for `classes_[0]`. Reading the strongest words is the best check of a text model. If the name of an employee or a date is among them, the model has learned something that will not last.

The vectorizer belongs inside the pipeline. If its vocabulary and IDF values come from all texts, test texts have influenced the training.

### Text next to other columns

In a `ColumnTransformer`, give a text column as a plain string and not in a list: `("text", TfidfVectorizer(), "message")`. The vectorizer needs a one-dimensional column. With `["message"]` it receives a table and treats the column name as the only text, which gives an error about the number of rows or nonsense.

### Very large collections

`HashingVectorizer` computes the column of a word with a hash function, so it needs no vocabulary, no memory for it and no `fit`. It suits text that arrives in a stream. The price: you cannot get back the words, and two words can share a column.

### When it is not enough

Bags of words do not know that "refund" and "money back" are close, and they lose order: "dog bites man" equals "man bites dog". Vectors from a pretrained text model solve this. You compute them with another library and use them here as normal numeric columns, with a linear model on top. Try the simple version first, because it is often close and costs almost nothing.

### Exercise

Your spam filter works on the training mails, but spammers now write "fr3e" and "w1nner". What setting do you try, and why does it help?

### Solution

Use `TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))`. The columns are now pieces of 3 to 5 letters. "w1nner" still shares pieces such as "nner" with "winner", while as whole words they have nothing in common. The number of columns grows a lot, so set `min_df` and use a linear model. New spellings will come, so plan to train again often.

### Key points

- A vectorizer learns a vocabulary in `fit` and ignores new words later.
- TF-IDF lowers words that appear everywhere and scales rows to length 1.
- Keep the vectorizer in the pipeline and the matrix sparse.
- Linear models and naive Bayes are strong with word columns.
- Read the words with the largest weights to check the model.

### Questions

Question: What does TF-IDF do, and why is it better than plain counts?
Answer: It multiplies how often a word appears in a text by a factor that is high for words found in few texts. Common words such as "the" lose influence, and typical words gain it. Rows are scaled to the same length, so long texts do not dominate.

Question: Your vectorizer was fitted on all texts before the split. Is that a problem?
Answer: Yes, a small one that is easy to avoid. The vocabulary and the weights then contain information from the test texts. In use there will be new words, and the test would not show their effect. In a pipeline it is fitted on the training part only.

Question: Why is the output of TfidfVectorizer sparse?
Answer: There are tens of thousands of columns, and each text uses only a small number of words. Storing only the values that are not zero saves most of the memory, and linear models work directly with this form.

Question: What is lost in a bag of words, and how do you get part of it back?
Answer: The order of the words is lost, so "not good" is just "not" and "good". Pairs of words with `ngram_range=(1, 2)` bring back local order. The meaning of similar words is also missing, which needs vectors from a pretrained model.

## Fewer columns: selection and PCA
Wide tables bring trouble: slow training, noise that looks like a pattern, and distances that mean little. There are two ways to fewer columns. **Selection** keeps some of the original columns. **Projection** builds a few new columns from all of them.

### Select columns

| Tool | How it decides |
|---|---|
| `VarianceThreshold` | drops columns that hardly change |
| `SelectKBest(f_classif, k=20)` | a quick test of each column against the target, alone |
| `SelectKBest(mutual_info_classif)` | the same, also for relations that are not straight |
| `SelectFromModel(model)` | keeps columns with large weights or importances |
| `RFECV(model)` | removes the weakest columns step by step, with cross-validation |
| `SequentialFeatureSelector(model)` | adds or removes the column that helps the score most; slow |

Tests on single columns are fast but blind to combinations. Two columns that are useless alone can be perfect together.

Selection uses the target, so it belongs in the pipeline. Here is what happens otherwise. The table is pure noise, and the true accuracy is 0.5:

```python
import numpy as np
from sklearn.feature_selection import SelectKBest
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

rng = np.random.default_rng(0)
X, y = rng.normal(size=(100, 5000)), rng.integers(0, 2, 100)

best = SelectKBest(k=20).fit_transform(X, y)
wrong = cross_val_score(LogisticRegression(), best, y, cv=5).mean()
pipe = make_pipeline(SelectKBest(k=20), LogisticRegression())
right = cross_val_score(pipe, X, y, cv=5).mean()
print("selected before:", round(wrong, 2), "in the pipeline:", round(right, 2))
```

Output:
```text
selected before: 0.85 in the pipeline: 0.48
```

Among 5,000 random columns, some fit the target of 100 rows by chance, test rows included. This is one of the most common mistakes in published studies, and a popular interview question.

### Project with PCA

**Principal component analysis** finds the direction in which the rows differ most, then the next one at a right angle, and so on. The first few directions often hold most of the differences. Scale the columns first, or the one with the largest numbers becomes the first direction.

```python
from sklearn.datasets import load_digits
from sklearn.decomposition import PCA
from sklearn.model_selection import cross_val_score
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline

X, y = load_digits(return_X_y=True)     # pictures with 8 x 8 pixels
pca = PCA(n_components=0.9).fit(X)
print("columns:", X.shape[1], "to", pca.n_components_)
print("first three:", pca.explained_variance_ratio_[:3].round(3))
for size in (2, 10, 21):
    model = make_pipeline(PCA(size, random_state=0), KNeighborsClassifier())
    print(size, round(cross_val_score(model, X, y, cv=5).mean(), 3))
print("all", round(cross_val_score(KNeighborsClassifier(), X, y, cv=5).mean(), 3))
```

Output:
```text
columns: 64 to 21
first three: [0.149 0.136 0.118]
2 0.595
10 0.94
21 0.959
all 0.963
```

A number between 0 and 1 for `n_components` asks for as many directions as are needed to keep this share of the variance. With 21 in place of 64 columns, the result is nearly as good as before. The pixels all have the same unit, so they are not scaled here.

`inverse_transform` goes back to the original columns, with a small loss. The rebuilding error of a row can also show that the row is unusual.

What PCA costs: the new columns are mixtures of all old ones, so you cannot explain the model with them easily. PCA does not know the target. A direction with little variance may be just the one that separates the classes. Trees rarely gain from it.

### Relatives

- `TruncatedSVD` works on sparse matrices without making them dense. On TF-IDF tables this is called latent semantic analysis.
- `NMF` gives parts that only add up, never subtract. It fits word counts and gives readable topics.
- `LatentDirichletAllocation` finds topics in plain word counts.
- `TSNE` in `sklearn.manifold` draws many columns as a two-dimensional map in which neighbors stay neighbors. Use it for pictures only: distances between groups and their sizes mean little, and it has no `transform` for new rows.

### Exercise

You have 500 rows and 3,000 columns from a lab machine and want to classify samples. Describe a pipeline with selection and one with PCA, and say how you choose the number of columns.

### Solution

`make_pipeline(StandardScaler(), SelectKBest(f_classif), LogisticRegression())` and `make_pipeline(StandardScaler(), PCA(), LogisticRegression())`. Put both in a `GridSearchCV`, with `selectkbest__k` in 10, 30, 100, 300 and `pca__n_components` in 5, 20, 50. All steps learn again in each fold, so the scores stay honest. A third candidate is a logistic regression with an L1 penalty, which selects columns by itself. If the lab wants to know which substances matter, prefer selection.

### Key points

- Selection keeps original columns and stays explainable; PCA builds mixtures.
- Selection uses the target, so doing it before the split makes noise look good.
- Scale before PCA unless all columns share a unit.
- PCA keeps variance, not usefulness for the target.
- t-SNE is for pictures, not for features of a model.

### Questions

Question: You select the 20 best of 5,000 features and then do cross-validation with great scores. What is wrong?
Answer: The selection has seen all rows, including those later used for testing. Among so many columns some match the target by chance. The selection must run inside the pipeline, new in each fold, and then the score may drop to chance.

Question: What does PCA do, in simple words?
Answer: It turns the axes so that the first new axis has the largest spread of the data, the second the next largest at a right angle, and so on. If you keep only the first few, you lose the directions with little spread. The new columns are uncorrelated.

Question: When would PCA hurt a classifier?
Answer: When the information about the class lies in a direction with little variance, since PCA drops it without knowing the target. It can also hurt trees, which work well with original columns. I treat the number of components as a setting and test it.

Question: What is the difference between PCA and TruncatedSVD in scikit-learn?
Answer: PCA subtracts the mean of each column first. For sparse matrices that would normally destroy the zeros. TruncatedSVD skips this, so it works directly on large sparse text matrices.

## Clusters and unusual rows
Sometimes there is no target at all. You want to know whether customers fall into groups, or which of a million log entries look strange. This is **unsupervised learning**. There is no correct answer to compare with, so judging the result needs more care.

### K-means and choosing k

`KMeans` puts `n_clusters` centers into the data, assigns each row to its nearest center, moves the centers to the mean of their rows and repeats. You must give the number of clusters.

```python
from sklearn.cluster import KMeans
from sklearn.datasets import make_blobs
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

X, truth = make_blobs(n_samples=600, centers=4, cluster_std=1.1, random_state=3)
X = StandardScaler().fit_transform(X)
for k in range(2, 7):
    model = KMeans(n_clusters=k, n_init=10, random_state=0).fit(X)
    score = silhouette_score(X, model.labels_)
    print(k, f"inertia {model.inertia_:7.1f}  silhouette {score:.3f}")
```

Output:
```text
2 inertia   305.7  silhouette 0.626
3 inertia   145.6  silhouette 0.596
4 inertia    47.2  silhouette 0.698
5 inertia    42.1  silhouette 0.604
6 inertia    37.7  silhouette 0.513
```

**Inertia** is the sum of squared distances to the centers. It always falls with more clusters, so look for the point after which it falls only slowly. The **silhouette** compares, for each row, the distance to its own group with the distance to the next one. It lies between -1 and 1, and the highest value suggests the number of groups. Here both point to 4.

`n_init=10` starts ten times from different centers and keeps the best, because a bad start can give a bad result. `predict` assigns new rows to the learned centers.

K-means expects round groups of similar size and spread. Scale first. For large data use `MiniBatchKMeans`.

### Other shapes

| Method | Finds | You choose |
|---|---|---|
| `KMeans` | round groups | number of groups |
| `GaussianMixture` | stretched, overlapping groups, with probabilities | number of groups |
| `DBSCAN` | dense areas of any shape, marks noise | `eps`, `min_samples` |
| `HDBSCAN` | like DBSCAN, with different densities | `min_cluster_size` |
| `AgglomerativeClustering` | a tree of merges | number or distance |

```python
from sklearn.cluster import DBSCAN, KMeans
from sklearn.datasets import make_moons
from sklearn.metrics import adjusted_rand_score

X, truth = make_moons(n_samples=400, noise=0.06, random_state=0)
means = KMeans(2, n_init=10, random_state=0).fit_predict(X)
dense = DBSCAN(eps=0.2, min_samples=5).fit_predict(X)
print("k-means", round(adjusted_rand_score(truth, means), 2))
print("dbscan ", round(adjusted_rand_score(truth, dense), 2), set(dense.tolist()))
```

Output:
```text
k-means 0.27
dbscan  1.0 {0, 1}
```

`adjusted_rand_score` compares two groupings: 1 is equal, about 0 is chance. K-means cuts the two half-moons in the wrong place, DBSCAN follows their shape. DBSCAN gives the label -1 to rows that belong to no group; here there were none. It has no `predict` for new rows. To choose `eps`, look at the distances to the fifth neighbor and pick the value where they rise quickly.

### Are the groups real?

Every clustering method returns groups, even for pure noise. So check:

- Repeat with other seeds and on half of the rows. Do you get the same groups?
- Describe each group by the mean of the **original** columns. Can a person give it a name and use it?
- Does it help with a decision, such as another message for each group? If not, stop.

### Unusual rows

`IsolationForest` cuts the data at random places. An unusual row is alone after a few cuts, a normal one needs many. `LocalOutlierFactor` compares the density around a row with that of its neighbors.

```python
import numpy as np
from sklearn.ensemble import IsolationForest

rng = np.random.default_rng(0)
normal = rng.normal([50, 200], [5, 20], size=(500, 2))
strange = np.array([[80, 200], [50, 20], [70, 300]])
rows = np.vstack([normal, strange])             # strange rows: 500 to 502
model = IsolationForest(contamination=0.01, random_state=0).fit(rows)
flags = model.predict(rows)
print("flagged:", np.flatnonzero(flags == -1).tolist())
order = model.decision_function(rows).argsort()
print("most unusual first:", order[:4].tolist())
```

Output:
```text
flagged: [151, 239, 331, 500, 501, 502]
most unusual first: [502, 501, 500, 151]
```

`predict` gives -1 for unusual and 1 for normal rows. All three strange rows are found, and also some normal ones at the edge, because 1 percent of 503 rows was asked for. `contamination` is the share of rows that you want to flag, so it is a decision about effort and not something the data says. Often it is better to sort by `decision_function` and look at the top cases.

If you have some labels for bad cases, a normal classifier is nearly always better than an outlier method. Unusual is not the same as bad.

### Exercise

You cluster customers by yearly income (10,000 to 200,000) and number of visits (0 to 50) with k-means. The groups differ only in income. Why, and what do you do?

### Solution

The distance is ruled by income, because its numbers are thousands of times larger. Take the logarithm of income, since it has a long tail, and scale both columns with `StandardScaler`. If visits matter more to you, multiply that column by a factor after scaling: in clustering, the scale of a column is your statement about its importance.

### Key points

- K-means needs the number of groups, scaled columns and round shapes.
- Use inertia and silhouette as hints, not as proof.
- DBSCAN and HDBSCAN find any shape and mark noise with -1.
- Every method finds groups in noise, so test stability and usefulness.
- For unusual rows, `contamination` is your choice of how many to flag.

### Questions

Question: How do you choose the number of clusters in k-means?
Answer: I compare several values with inertia, looking for the bend, and the silhouette score. I also check whether the groups are stable with other seeds and rows, and whether people can use them. If the use demands three groups, that can decide it.

Question: When do you prefer DBSCAN to k-means?
Answer: When groups have irregular shapes, when there is noise that belongs to no group, or when I do not know the number of groups. Its weakness is one global density setting. HDBSCAN handles groups with different density better.

Question: How do you judge clusters without labels?
Answer: With inner measures such as silhouette, with stability over seeds and samples, and by describing each group with the original columns. Most important is whether the groups lead to a better decision, which can be tested.

Question: You have 200 confirmed fraud cases among 100,000 payments. Do you use IsolationForest?
Answer: Not as the main tool. With 200 labels a classifier learns what fraud looks like, while an outlier method finds only what is unusual. I might add the outlier score as a feature, because it can point to new kinds of fraud.
