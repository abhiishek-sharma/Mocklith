---
title: Vector databases
group: data
summary: Store embeddings, search by similarity and balance speed, memory and recall.
aliases: vector DB, vector database, pgvector, Pinecone, Qdrant, Weaviate, Milvus, FAISS, ChromaDB
---

# Basic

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

Question: In the example, why does the dot product prefer the long vector while cosine prefers the short one?
Answer: The short vector points in exactly the same direction as the query, which is all that cosine looks at. The dot product also rewards length, so the longer vector gets a higher number.

# Intermediate

## Approximate search with HNSW
Comparing a query with millions of vectors is too slow, so databases use an approximate index. The most common is HNSW, a graph in which each vector is linked to some of its near neighbors, with sparse upper layers for long jumps. A search starts at the top and moves step by step to closer points. It looks at a small part of the data and usually finds most of the true nearest items, but not always all. Three settings matter. More links per point and a larger search list while building give a better graph, but cost memory and build time. A larger search list per query finds more true matches, but takes longer.

```sql
-- pgvector in PostgreSQL
CREATE INDEX ON documents
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

SET hnsw.ef_search = 100;

SELECT id, title
FROM documents
ORDER BY embedding <=> '[0.1, 0.7, 0.2]'
LIMIT 10;
```

Question: What do you give up when you move from an exact search to an HNSW index, and what do you get?
Answer: You accept that some of the true nearest items may be missed, and the index needs memory. In return, each query looks at a small part of the vectors, so it stays fast with millions of rows.

## Filtering by metadata
Real searches have conditions: this customer, this language, only published items. If you first take the 10 nearest and then remove those that fail the filter, you may be left with none. Filtering first gives the right set, but the index was built for all vectors, so following it through a small allowed part can be slow or miss results. Good engines check the filter while they walk the index and switch to a plain scan when few rows pass. Test with your strictest filter, not only without one. Access rules belong in this filter too. For strong separation between customers, use a separate partition or collection for each.

```python
nearest_first = [
    ("doc1", "acme"),
    ("doc2", "acme"),
    ("doc3", "zen"),
    ("doc4", "acme"),
    ("doc5", "zen"),
]

top = nearest_first[:2]
print("filter after:", [d for d, owner in top if owner == "zen"])

allowed = [d for d, owner in nearest_first if owner == "zen"]
print("filter before:", allowed[:2])
```

Output:
```text
filter after: []
filter before: ['doc3', 'doc5']
```

Question: Users with few documents often get empty search results, while large customers are fine. What is the likely cause?
Answer: The filter runs after the nearest items are chosen, and those mostly belong to large customers. Apply the filter during or before the search, or keep each customer in a separate partition.

# Advanced

## Measuring recall and saving memory
Recall is the share of the true nearest items that the index returned. To measure it, run some real queries with an exact search and compare. Do this for each setting, and draw recall against response time, because a speed number alone means little. Memory is usually the main cost: a million vectors with 1,000 dimensions at 4 bytes each need about 4 GB before the index. Quantization stores smaller numbers, for example one byte or even one bit per dimension. That loses detail, so take more candidates than you need and rank them again with the full vectors. High recall only means that you match exact search. Whether the results help users is a separate test.

```python
exact = {
    "q1": ["a", "b", "c", "d"],
    "q2": ["e", "f", "g", "h"],
}
from_index = {
    "q1": ["a", "c", "b", "x"],
    "q2": ["e", "f", "h", "g"],
}

hits = sum(len(set(exact[q]) & set(from_index[q])) for q in exact)
print("recall at 4:", hits / sum(len(v) for v in exact.values()))
print("GB:", 1_000_000 * 1_000 * 4 / 1e9, "->", 1_000_000 * 1_000 * 1 / 1e9)
```

Output:
```text
recall at 4: 0.875
GB: 4.0 -> 1.0
```

Question: Recall is 0.99, but users say the results are poor. How is that possible?
Answer: Recall only compares the index with an exact search on the same vectors. If the embeddings, the way text was split or the query do not capture what users mean, exact search is poor as well. Judge relevance with labeled examples.

## Changing the embedding model safely
Vectors from two models live in different spaces, so you cannot mix them in one search, even when they have the same length. A new model means computing every vector again. Store the original text and the model name with each row, or this will be impossible. Build a second index next to the old one, send new writes to both, fill in the old rows, compare the results on test queries and then switch. Keep the old index until you are sure. Normal life brings smaller problems: when a document changes, its old pieces must be removed as well as the new ones added, and many deletes can weaken an HNSW graph, so plan a rebuild.

```sql
ALTER TABLE documents ADD COLUMN embedding_v2 vector(1024);

-- fill embedding_v2 in batches, then:
CREATE INDEX CONCURRENTLY documents_v2
ON documents USING hnsw (embedding_v2 vector_cosine_ops);
```

Question: Why can you not embed only new documents with a better model and leave the old ones as they are?
Answer: Distances between vectors from different models have no meaning, so a query could not be compared fairly with both groups. All documents and queries in one search must use the same model.
