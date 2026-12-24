---
title: In depth
level: advanced
---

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

### Key points

- Recall only compares the index with an exact search on the same vectors.

### Questions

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

### Key points

- Distances between vectors from different models have no meaning, so a query could not be compared fairly with both groups.

### Questions

Question: Why can you not embed only new documents with a better model and leave the old ones as they are?
Answer: Distances between vectors from different models have no meaning, so a query could not be compared fairly with both groups. All documents and queries in one search must use the same model.
