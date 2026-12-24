---
title: Searches in real applications
level: intermediate
---

## Filtering by metadata
Real searches have conditions: only this customer, only in German, only published this year. A filter sounds like the easy part. In fact it is the place where many vector searches fail, because an index built for all vectors does not know the condition.

### Filter after the search

**Post-filtering** takes the nearest `k` results and then removes those that do not fit. If the filter is strict, little or nothing is left.

```python
import numpy as np

rng = np.random.default_rng(0)
vectors = rng.normal(size=(10_000, 16))
query = rng.normal(size=16)
distance = ((vectors - query) ** 2).sum(axis=1)
ranked = distance.argsort()

for share in (0.5, 0.05, 0.005):
    allowed = rng.random(10_000) < share
    after = [i for i in ranked[:20] if allowed[i]]
    before = [i for i in ranked if allowed[i]][:10]
    print(f"{share:6.1%} allowed: after {len(after[:10]):2} of 10, "
          f"before {len(before)} of 10")
```

Output:
```text
 50.0% allowed: after  9 of 10, before 10 of 10
  5.0% allowed: after  2 of 10, before 10 of 10
  0.5% allowed: after  0 of 10, before 10 of 10
```

Even with 20 candidates for 10 places, a filter that lets 5 percent pass leaves one or two results. You could fetch more candidates, but for a filter with 0.5 percent you would need thousands.

The typical complaint sounds like this: "Large customers get good results, small ones get none." The nearest items belong mostly to the large customers, and the filter removes them.

### Filter before the search

**Pre-filtering** first finds the allowed rows and then searches only among them. The result is exact. If few rows are allowed, comparing with all of them is quick. If many are allowed, it is as slow as a full scan, because the index cannot be used in the simple form.

### Filter during the search

Good engines check the condition **while** they walk through the index:

- In an IVF index, each list is scanned anyway, so rows that do not fit are skipped. If too few remain, more cells are read.
- In an HNSW graph, the walk may pass through forbidden points but returns only allowed ones. If nearly all points are forbidden, the walk wanders for a long time. If it may not pass through them at all, the graph falls into pieces.
- Some engines add extra links for values that are often filtered, so that each value has its own connected graph.
- A planner decides: with few allowed rows, scan them exactly. With many, use the index with a check.

```python
def choose(rows, allowed_share, scan_limit=20_000):
    allowed = rows * allowed_share
    if allowed <= scan_limit:
        return f"scan {allowed:,.0f} rows exactly"
    if allowed_share > 0.2:
        return "index, check while walking"
    return "index with extra links, or a separate partition"


for share in (0.0001, 0.05, 0.6):
    print(f"{share:.2%}: {choose(10_000_000, share)}")
```

Output:
```text
0.01%: scan 1,000 rows exactly
5.00%: index with extra links, or a separate partition
60.00%: index, check while walking
```

The numbers in this function are examples. The hard case is in the middle: too many rows to scan, too few for the common graph.

### Separate instead of filter

If each search has the same condition, such as the customer, store the data apart. A **partition** or collection for each customer gives small indexes, exact limits, simple deletion, and no way to see foreign data after a forgotten filter. But thousands of tiny collections cost memory and administration. A common mix is: large customers get their own partition, small ones share one with a filter.

### Index the fields too

For a fast filter, the fields need an index of their own, as in any database. Decide which fields you filter by, and declare them when you create the collection. Keep the types right: a date as a number or date and not as text, and a list of tags as a list.

### Test with the strictest filter

Speed and recall change with the filter. A test without any filter says nothing about the search of a small customer. So measure for several shares: no filter, 10 percent, 1 percent, and the smallest real case. For each, compute the true neighbors **among the allowed rows**, and compare.

> A filter for access rights must be added by your server from the signed-in user. If the browser or a language model can choose the filter, it is not a protection.

### Exercise

A shop has 2 million products in 40 languages. Every search filters by language, and most users search in 5 of them. What layout do you suggest?

### Solution

Partition by language, because the condition is always present and each product belongs to exactly one. The large languages get their own index with some hundred thousand rows. The small ones have few rows, so an exact scan inside their partition is enough. A search opens one partition only, so there is no filter problem at all. Other conditions, such as price and stock, are checked while the index is read.

### Key points

- Filtering after the search can leave few or no results.
- Filtering before is exact and good when few rows are allowed.
- Good engines check the filter while they walk and scan exactly when few rows remain.
- Use partitions for a condition that is always there, such as the customer or the language.
- Measure speed and recall with the strictest real filter.

### Questions

Question: What is the difference between pre-filtering and post-filtering in vector search?
Answer: Post-filtering searches first and then removes rows that do not fit, so too few results may remain. Pre-filtering finds the allowed rows first and searches only among them, which is exact but slow if many rows are allowed. Modern engines check the filter during the index search.

Question: Users with few documents often get empty results, while large customers are fine. What is the likely cause?
Answer: The filter by customer runs after the nearest items were chosen, and these belong mostly to large customers. The filter must run during or before the search, or small customers get their own partition, where an exact scan is fast.

Question: Why is a strict filter hard for an HNSW index?
Answer: The graph links near vectors regardless of the filter. If most neighbors are forbidden, the walk visits many points without finding allowed ones, or the allowed points are not connected with each other. Below a certain share, an exact scan of the allowed rows is better.

Question: How would you isolate the data of different customers?
Answer: For strict separation I use a collection or partition per customer, so a forgotten filter cannot leak data, and deletion is simple. For very many small customers I share a collection, with a customer field that the server always sets from the session.

## Hybrid search with sparse vectors
Embeddings find meaning but blur exact words. A search for the part number `KX-1180` may return `KX-1108`. Keyword search finds exactly this string but does not know that "laptop" and "notebook" can be the same. **Hybrid search** runs both and joins the results. Most vector databases support it, through sparse vectors or a text index.

### Dense and sparse

An embedding is a **dense** vector: some hundred numbers, nearly all not zero. A keyword representation is a **sparse** vector: one dimension for each word of the vocabulary, perhaps 100,000, and nearly all are zero. Only the words that occur have a weight, so you store pairs of word and weight.

The score is again a dot product: add up the products for the words that both sides share. To compute it fast, keep an **inverted index**: for each word, the list of documents that contain it with their weights. A query touches only the lists of its own words. This is exact, and it needs no approximate index.

```python
from collections import Counter, defaultdict
from math import log

DOCS = {
    "p1": "notebook stand kx-1180 aluminium",
    "p2": "notebook stand kx-1108 steel",
    "p3": "laptop sleeve grey felt",
    "p4": "steel shelf for books steel",
}
AVERAGE = sum(len(t.split()) for t in DOCS.values()) / len(DOCS)
index = defaultdict(dict)
for name, text in DOCS.items():
    words = text.split()
    for word, n in Counter(words).items():
        index[word][name] = n * 2.2 / (n + 0.3 + 0.9 * len(words) / AVERAGE)


def sparse_search(query):
    scores = Counter()
    for word in query.split():
        found = index.get(word, {})
        rarity = log(1 + (len(DOCS) - len(found) + 0.5) / (len(found) + 0.5))
        for name, weight in found.items():
            scores[name] += rarity * weight
    return [(name, round(s, 2)) for name, s in scores.most_common()]


print(sparse_search("stand kx-1180"))
print(sparse_search("steel"))
print(sparse_search("computer bag"))
```

Output:
```text
[('p1', 1.94), ('p2', 0.71)]
[('p4', 0.91), ('p2', 0.71)]
[]
```

The weights follow the formula **BM25** with its usual settings: a word counts more if it is rare, repeated words add less and less, and long texts are held back a little. The last query finds nothing, although the sleeve would fit. That is the gap that the dense search fills.

There are also **learned sparse** models. A neural network gives weights to words and adds related ones, so the sparse vector for "sleeve" may also contain "bag" and "case". They bridge part of the gap, and their results stay explainable, but they need a model run for each text.

### Joining the lists

The scores of both searches live on different scales, so you cannot just add them.

**Reciprocal rank fusion**, RRF, uses only the positions. Each list gives `1 / (60 + rank)`. It needs no tuning and is hard to break.

**Weighted scores** first bring both lists to the range from 0 to 1, and then mix them with a weight. This keeps the information about how large the gaps are, but the weight must be tuned on labeled queries.

```python
def scaled(results):
    low, high = min(results.values()), max(results.values())
    return {k: (v - low) / ((high - low) or 1) for k, v in results.items()}


def weighted(dense, sparse, alpha):
    d, s = scaled(dense), scaled(sparse)
    total = {k: alpha * d.get(k, 0) + (1 - alpha) * s.get(k, 0)
             for k in d.keys() | s.keys()}
    return sorted(total, key=lambda k: (-total[k], k))


def rank_fusion(*lists):
    total = {}
    for results in lists:
        for rank, k in enumerate(sorted(results, key=results.get)[::-1], 1):
            total[k] = total.get(k, 0) + 1 / (60 + rank)
    return sorted(total, key=lambda k: (-total[k], k))


dense = {"p2": 0.91, "p1": 0.90, "p3": 0.74}
sparse = {"p1": 1.9, "p2": 0.7}
print("rank fusion:", rank_fusion(dense, sparse))
for alpha in (1.0, 0.5, 0.0):
    print("weight", alpha, weighted(dense, sparse, alpha))
```

Output:
```text
rank fusion: ['p1', 'p2', 'p3']
weight 1.0 ['p2', 'p1', 'p3']
weight 0.5 ['p1', 'p2', 'p3']
weight 0.0 ['p1', 'p2', 'p3']
```

The dense search put the wrong part number first, with a tiny lead. The sparse search was sure about `p1`. With weights, this certainty decides. With ranks, both products have one first and one second place, so they are equal, and only the name breaks the tie. This shows the weakness of rank fusion: it does not see how clear a win was. Start with RRF, and move to weights when you have some hundred labeled queries.

### More exact, more expensive

- A **cross-encoder** reads query and text together and sorts the best 50 or so again. It is the most effective next step.
- **Late interaction** stores one vector for each token of a text and compares every query token with its best match. It is more exact than one vector for the whole text, but it needs many times the memory. Some databases support it as multi-vector fields.

### When hybrid is worth it

It helps most with codes, names, technical words, short queries, and subjects that the embedding model has never seen. It helps little when users write long questions in everyday language. It costs a second index and some more delay, although both searches can run at the same time. As always, decide with your own test queries: dense alone, sparse alone, and both.

### Exercise

Users of a parts shop type either exact numbers or descriptions such as "quiet fan for small case". Suggest a search design, and say what you would do first when a query looks like a part number.

### Solution

First a simple pattern check: if the query looks like a part number, look it up in the relational database, which is exact and instant. If there is one hit, show it at once. For all other queries run sparse and dense search in parallel, take 50 candidates from each, join them with rank fusion, and let a reranker sort the top. I would compare this with dense search alone on real queries from the log, separately for numbers and for descriptions.

### Key points

- Dense vectors carry meaning, and sparse vectors carry exact words.
- Sparse search uses an inverted index and is exact.
- Rank fusion needs no tuning. Weighted scores can be better but need labeled queries.
- A reranker on the joined candidates usually brings the next large gain.

### Questions

Question: What is the difference between dense and sparse vectors?
Answer: A dense vector has some hundred numbers from an embedding model, and no single one has a meaning you can read. A sparse vector has one dimension per word, nearly all zero, so it shows exactly which words count. Dense finds similar meaning, and sparse finds exact terms.

Question: Why can you not add the BM25 score and the cosine similarity?
Answer: They have different ranges, and BM25 has no fixed upper limit, so it would rule the sum. I use ranks with reciprocal rank fusion, or scale both lists and tune a weight on labeled queries.

Question: Customers search by article number, and the vector search returns similar but wrong numbers. How do you fix it?
Answer: I detect the pattern and look the number up exactly in the database. For mixed queries I add a sparse search, which rewards the exact string, and join both lists. A better embedding model would not solve it.

Question: What is the weakness of reciprocal rank fusion?
Answer: It sees only positions, not how large the lead was. A clear win counts the same as a tiny one. With enough labeled queries, weighted scores or a reranker use this information.

## Vectors in PostgreSQL with pgvector
If your data already lives in PostgreSQL, the extension **pgvector** adds a vector type, distance operators and two kinds of indexes. You keep transactions, joins, backups and rights. For many applications up to some millions of vectors, this is all you need.

### Set up a table

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE chunks (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id bigint NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
    position    int    NOT NULL,
    customer_id bigint NOT NULL,
    content     text   NOT NULL,
    model       text   NOT NULL,
    embedding   vector(768) NOT NULL,
    UNIQUE (document_id, position)
);
```

`vector(768)` fixes the number of dimensions, so a vector of the wrong model is refused, unless it happens to have the same length. `ON DELETE CASCADE` removes the chunks when the document goes. This is a real advantage over a second system.

### Search

| Operator | Measure | Index class |
|---|---|---|
| `<->` | Euclidean distance | `vector_l2_ops` |
| `<=>` | cosine distance | `vector_cosine_ops` |
| `<#>` | negative inner product | `vector_ip_ops` |

All three return small values for near vectors, so you always sort upward.

```sql
SELECT id, content, 1 - (embedding <=> $1) AS similarity
FROM chunks
WHERE customer_id = $2
ORDER BY embedding <=> $1
LIMIT 10;
```

`$1` is the query vector, passed as a parameter. From a driver without special support you can send it as text, such as `'[0.1,0.7,0.2]'`.

### Build an index

```sql
SET maintenance_work_mem = '4GB';
SET max_parallel_maintenance_workers = 4;

CREATE INDEX CONCURRENTLY chunks_embedding
ON chunks USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

SET hnsw.ef_search = 100;
```

The values for `m` and `ef_construction` shown here are the defaults. `ef_search` has a default of 40, which also limits the number of rows an ordinary index search can return. The build is fast only while the graph fits in `maintenance_work_mem`. `CONCURRENTLY` lets others write during the build.

The second kind is `ivfflat` with the setting `lists`, and `ivfflat.probes` at query time. Create it only after the table has data, because it learns its cells from the rows that exist.

### When the index is not used

The planner uses a vector index only if the query has `ORDER BY` with **the distance operator itself**, going upward, and a `LIMIT`. These do not use it:

```sql
-- sorted by a calculated value, downward: full scan
SELECT id FROM chunks ORDER BY 1 - (embedding <=> $1) DESC LIMIT 10;

-- a condition on the distance alone: full scan
SELECT id FROM chunks WHERE embedding <=> $1 < 0.3;
```

For a distance limit, take the nearest rows with the index first, and filter them outside:

```sql
SELECT * FROM (
    SELECT id, embedding <=> $1 AS distance
    FROM chunks ORDER BY embedding <=> $1 LIMIT 10
) AS nearest
WHERE distance < 0.3;
```

Check with `EXPLAIN (ANALYZE, BUFFERS)`. For a small table a sequential scan is right, and it gives exact results.

### Filters

With an HNSW index, the condition in `WHERE` is applied **after** the index returns its candidates. With a strict condition, you may get fewer than 10 rows. Your choices:

- A normal B-tree index on `customer_id`. If few rows match, the planner uses it and sorts these exactly.
- **Iterative scans**, from version 0.8 of pgvector: `SET hnsw.iterative_scan = strict_order;` lets the index deliver more candidates until enough rows pass or a limit is reached.
- A **partial index** for a frequent value: `... WHERE language = 'de'`.
- **Partitioning** the table by customer or language.

### Save memory

`halfvec(768)` stores 2 bytes per number, with nearly the same results. You can keep the full column and index the smaller form:

```sql
CREATE INDEX ON chunks
USING hnsw ((embedding::halfvec(768)) halfvec_cosine_ops);

SELECT id FROM chunks
ORDER BY embedding::halfvec(768) <=> $1::halfvec(768)
LIMIT 10;
```

The query must use the same expression as the index. This also helps with long vectors: an HNSW index on `vector` allows up to 2,000 dimensions, and on `halfvec` up to 4,000. For one bit per number there are `binary_quantize` and an index on `bit`, combined with sorting the best rows again.

### Hybrid search in one query

PostgreSQL also has full text search. Two sub-queries, each with its own rank, can be joined by rank fusion:

```sql
WITH dense AS (
    SELECT id, row_number() OVER (ORDER BY embedding <=> $1) AS r
    FROM chunks ORDER BY embedding <=> $1 LIMIT 50
), words AS (
    SELECT id, row_number() OVER (ORDER BY ts_rank_cd(t, q) DESC) AS r
    FROM (SELECT id, to_tsvector('english', content) AS t FROM chunks) c,
         websearch_to_tsquery('english', $2) AS q
    WHERE t @@ q ORDER BY r LIMIT 50
)
SELECT id, coalesce(1.0 / (60 + dense.r), 0)
         + coalesce(1.0 / (60 + words.r), 0) AS score
FROM dense FULL JOIN words USING (id)
ORDER BY score DESC LIMIT 10;
```

In production, store the `tsvector` in a generated column with a GIN index, so that it is not computed for each row in each search.

### Limits

Vector searches use much memory and processor time on the same server as your orders. Watch whether the index fits in memory, and move searches to a read replica if they disturb the rest. Beyond some tens of millions of vectors, or with very high traffic, compare with a dedicated database.

### Exercise

This query is slow on a table with two million rows, although an HNSW index with `vector_l2_ops` exists: `SELECT id FROM chunks ORDER BY embedding <=> $1 LIMIT 5`. Find the reason and give two repairs.

### Solution

The index was built for the Euclidean distance, but `<=>` is the cosine distance, so the index cannot serve the query. Repair one: create an index with `vector_cosine_ops`. Repair two: if all vectors have length 1, use `<->` in the query, because the order is then the same as with cosine, and the present index fits.

### Key points

- pgvector adds a type, operators and HNSW and IVFFlat indexes to PostgreSQL, with transactions and joins.
- The operator in `ORDER BY` must match the class of the index, and a `LIMIT` is needed.
- Conditions are applied after the index search, so use iterative scans, partial indexes or partitions for strict filters.
- `halfvec` halves the memory with almost no loss.
- Build the index with enough `maintenance_work_mem`, and check plans with `EXPLAIN`.

### Questions

Question: Why might you choose pgvector instead of a dedicated vector database?
Answer: The vectors stay next to the data, so transactions, joins, rights and backups cover both, and there is no second system to keep in step. It is enough for many applications with some millions of vectors. For much larger or very busy searches, a dedicated system can be the better choice.

Question: A pgvector query with LIMIT 10 and a filter returns only three rows. Why?
Answer: The HNSW index returns a limited number of candidates, and the filter is applied afterwards. If few candidates pass, fewer than ten rows remain. I raise ef_search, use iterative scans, a partial index or partitions, or let a B-tree index select the few matching rows for an exact sort.

Question: Which conditions must hold so that PostgreSQL uses the vector index?
Answer: The query sorts upward by the distance operator itself, the operator matches the class of the index, and there is a LIMIT. Sorting by a calculated similarity or filtering only by distance leads to a full scan. For small tables, a scan can also be the cheaper plan.

Question: What is the difference between HNSW and IVFFlat in pgvector?
Answer: HNSW gives better recall for the same speed and can be created on an empty table, but it builds slowly and needs more memory. IVFFlat builds quickly and is smaller, but it learns its lists from existing rows, so it must be created after loading and rebuilt when the data changes much.
