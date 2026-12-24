---
title: Going further
level: intermediate
---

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

### Key points

- You accept that some of the true nearest items may be missed, and the index needs memory.

### Questions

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

### Key points

- The filter runs after the nearest items are chosen, and those mostly belong to large customers.

### Questions

Question: Users with few documents often get empty search results, while large customers are fine. What is the likely cause?
Answer: The filter runs after the nearest items are chosen, and those mostly belong to large customers. Apply the filter during or before the search, or keep each customer in a separate partition.
