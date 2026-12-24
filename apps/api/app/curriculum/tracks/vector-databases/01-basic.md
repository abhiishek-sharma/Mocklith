---
title: The basics
level: basic
---

## Finding the nearest vectors
An embedding is a list of numbers that stands for a text, a picture or a product. Things with similar meaning get lists that lie close together. A vector database stores these lists with an id and other fields, and answers one main question: which stored vectors are closest to this one? This supports search by meaning, recommendations and finding near copies. The simple way compares the query with every stored vector. It is exact and works well for some thousands of rows, so you may not need a special database at first. Unlike a normal filter, the search always returns the closest items, even when none of them is a good match.

```python
from math import dist

catalog = {
    "red mug": (0.9, 0.1),
    "blue cup": (0.8, 0.2),
    "garden hose": (0.1, 0.9),
}
query = (0.85, 0.12)

ranked = sorted(catalog, key=lambda name: dist(query, catalog[name]))
print(ranked[:2])
print(ranked[-1])
```

Output:
```text
['red mug', 'blue cup']
garden hose
```

### Key points

- A nearest neighbor search returns the closest vectors, however far away they are.

### Questions

Question: A user searches for something you do not sell, and the search still shows five products. Why?
Answer: A nearest neighbor search returns the closest vectors, however far away they are. Set a limit on the distance, chosen from real examples, to be able to say that nothing was found.

## Cosine, dot product and distance
Closeness needs a measure. Cosine similarity compares only directions and ignores length. The dot product also grows with length, so long vectors can win. Euclidean distance measures the straight line between two points. If all vectors are scaled to length 1, the three give the same order, and the dot product is the cheapest to compute. Use the measure that the embedding model was made for, which its documentation should name. An index is built for one measure, so a query with another one is slow or refused. Vectors must also come from the same model and have the same number of dimensions.

```python
from math import hypot


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cosine(a, b):
    return dot(a, b) / (hypot(*a) * hypot(*b))


query, short, long = (1, 1), (1, 1), (6, 2)
print("cosine", round(cosine(query, short), 2), round(cosine(query, long), 2))
print("dot", dot(query, short), dot(query, long))
```

Output:
```text
cosine 1.0 0.89
dot 2 8
```

### Key points

- The short vector points in exactly the same direction as the query, which is all that cosine looks at.

### Questions

Question: In the example, why does the dot product prefer the long vector while cosine prefers the short one?
Answer: The short vector points in exactly the same direction as the query, which is all that cosine looks at. The dot product also rewards length, so the longer vector gets a higher number.
