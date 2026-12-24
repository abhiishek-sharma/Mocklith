---
title: Interview preparation
level: advanced
---

## Design a similarity search system
Interviewers like this topic because it joins algorithms, systems and product sense. You may be asked to design image search, article recommendations or the search behind an assistant. This lesson gives you an order for the conversation and one case worked out with numbers.

### The order

1. **Clarify**: what is searched with what, how many items, how many queries per second, how fast, how fresh, which filters, what does a miss cost?
2. **Estimate** memory and load.
3. **Pipeline for data**: source, chunks or pictures, embedding, upsert, delete.
4. **Pipeline for queries**: embed, filter, search, rerank, show.
5. **Choose the index** and give a reason from the numbers.
6. **Scale and fail**: shards, copies, what happens when a part is down.
7. **Measure**: recall, relevance, business goal. Then the change of the model.

### Case: "similar products" for a large shop

**Task**: On each product page, show 12 similar products. There are 40 million products, 3,000 page views per second at the peak, and a limit of 50 milliseconds. Only products in stock and in the visitor's country may appear.

**First idea: avoid the search.** The query is a product, not free text, so there are only 40 million possible queries. Similar products can be computed once a day and stored as a list of, say, 100 ids for each product. A page view then reads one row, removes what is out of stock or not sold in the country, and shows the first 12. This is fast, cheap and easy to repair. Many candidates miss it, because they start with the index.

**Where a live search is still needed**: new products without a list, search by an uploaded photo, and free text. For these, 100 queries per second may be enough.

```python
products, dims = 40_000_000, 512
print("vectors, float32:", products * dims * 4 / 1e9, "GB")
print("vectors, 1 byte: ", products * dims / 1e9, "GB")
print("links, m = 16:   ", round(products * 16 * 2 * 4 * 1.1 / 1e9, 1), "GB")
print("id lists:        ", products * 100 * 4 / 1e9, "GB")
seconds = products / 2000
print("daily job at 2,000 searches per second:", round(seconds / 3600, 1), "hours")
```

Output:
```text
vectors, float32: 81.92 GB
vectors, 1 byte:  20.48 GB
links, m = 16:    5.6 GB
id lists:         16.0 GB
daily job at 2,000 searches per second: 5.6 hours
```

**Design**: The daily job uses an HNSW index with one byte per number and rescoring, about 26 GB plus reserve, on one or a few machines. Only products whose vector or neighbors changed need new lists. The lists go to a key-value store with copies. Stock and country are checked at view time, because they change every minute. A list of 100 leaves enough after the filter. If fewer than 12 remain, bestsellers of the category fill the gap.

**Embedding**: a model for pictures and text, trained or tuned on pairs of products that customers viewed in one session. Exclude the same product in another color, or the list shows twelve times the same shirt. For more variety, limit the number per brand.

**Failures**: if the store of lists is down, show bestsellers of the category. If the daily job fails, yesterday's lists are still good.

**Measure**: offline, do products that were viewed together appear in the list? Online, an A/B test on clicks and on orders. Watch that the module does not only lead customers away from a product they wanted to buy.

### What a strong answer contains

- It questions whether a vector search at request time is needed.
- It separates what changes slowly (similarity) from what changes fast (stock).
- It gives numbers with units, and a reason for each choice.
- It has an answer for a new item, an empty result and a failed part.
- It says how the result is measured.

### Other cases to practice

| Case | The special point |
|---|---|
| Find near copies of photos | high recall, exact distance limit, compare in pairs offline |
| Search over documents with rights | filter by groups, partitions, changes of rights |
| Match faces at an entrance | small collection, exact scan, privacy and law first |
| Similar support tickets | very fresh data, hybrid search for error codes |
| Search through a billion vectors | IVF with product quantization, disk, shards |

### Exercise

An assistant searches 3 million document chunks for 200 companies. The largest has 1 million chunks, and most have under 5,000. Rights differ per user. The load is 20 queries per second. Sketch the storage and the search in five sentences.

### Solution

3 million vectors with 768 numbers need about 9 GB in `float32`, so one machine with a copy is enough, and an extension of the existing relational database is a good start. I partition by company, so a query never touches foreign data. Small partitions are scanned exactly, and the few large ones get an HNSW index. Each chunk carries the groups that may read it, and the server adds the filter from the signed-in user, checked during the search or before it. I add keyword search for codes and names, join by rank fusion, and measure recall separately for the largest and for typical companies.

### Key points

- Clarify and estimate before you name an index.
- Ask whether results can be computed in advance.
- Keep fast changing facts, such as stock and rights, out of the similarity step.
- Plan for new items, empty results and failed parts.
- End with the measurement: recall, relevance and the business goal.

### Questions

Question: Design "similar products" for a shop with millions of items. What is your main idea?
Answer: The queries are the products themselves, so I compute the lists of neighbors in a daily job and store them by product id. Page views read a list and filter it by stock and country. A live vector search serves only new products, photos and free text.

Question: How do you handle new items between two daily runs?
Answer: A new item gets its vector at once and one live search, whose result is stored as its list. It appears in the lists of others after the next run, or I update the lists of its nearest neighbors directly. Until then, it can be shown by category rules.

Question: How would you search through one billion vectors?
Answer: Float32 vectors with 768 numbers would need 3 TB, so I compress. IVF with product quantization needs some dozen bytes per vector, so it fits in the memory of a few shards. Full vectors stay on disk for rescoring the best candidates. Each query goes to all shards, unless the data can be split by a filter.

## Tricky questions about vector search
These questions sound simple and separate people who used a library from people who understand it. Read the question, answer aloud, and then compare.

### Statements that are nearly right

| Statement | What is missing |
|---|---|
| "Vector search finds the right answer" | it finds the nearest vectors, even if none is good |
| "Recall 0.99 means a good search" | only that the index agrees with the exact search |
| "HNSW is always faster than a scan" | not for small tables or strict filters |
| "Cosine is better than the dot product" | for vectors of length 1 they are the same |
| "More dimensions are better" | they cost memory, and the gain can be small |
| "Embeddings are anonymous" | text can partly be recovered from them |
| "Quantization makes search worse" | with rescoring the loss is often tiny |

### Complexity at a glance

Here `n` is the number of vectors, `d` the dimensions, `c` the cells, and `p` the probes.

| Method | Work per query | Build | Extra memory |
|---|---|---|---|
| Exact scan | n times d | none | none |
| IVF | (c + n * p / c) times d | k-means and assignment | middle points |
| HNSW | grows about with log n, times d | n inserts | links |
| PQ on top | a few table reads per vector | codebooks | codes replace vectors |

For IVF, the best number of cells lies near the root of `n * p`, where both parts of the sum are equal. A quick check:

```python
n, probes = 1_000_000, 10
for cells in (100, 1000, 3162, 10_000, 100_000):
    print(f"{cells:7} cells: {cells + n * probes // cells:7} comparisons")
```

Output:
```text
    100 cells:  100100 comparisons
   1000 cells:   11000 comparisons
   3162 cells:    6324 comparisons
  10000 cells:   11000 comparisons
 100000 cells:  100100 comparisons
```

With a fixed number of probes, more cells also lower the recall, so the real choice needs a measurement.

### Scenarios

**"After the import of new products, the search shows mostly these."** Perhaps the new vectors were not normalized and the measure is the dot product, so long vectors win. Or they were made with another model or prefix. Compare the lengths and the average similarity of old and new vectors.

**"The same query gives different results in two calls."** Two replicas may have different states or different graphs, since the build uses random layers. New data may have arrived. Results with equal scores have no fixed order, so sort by score and then by id.

**"The query with a limit of 10 is fast, with 1,000 it is very slow."** The candidate list must be at least as long as the limit, so the walk visits far more points. Deep pages have the same problem. Offer better filters instead of page 50, or store the list for the user's session.

**"We need all items with a similarity above 0.8."** Approximate indexes are built for the nearest `k`, not for "all above a limit". Take a large `k` and cut, repeat with a larger one if the last item is still above the limit, or scan exactly if completeness is required.

**"Search is good in English and poor in Hindi."** Check whether the model was trained for both, and measure relevance for each language. A model for many languages puts sentences with equal meaning close together across languages. Tokenization for the keyword part must also fit the language.

### Explain one thing deeply

Prepare to go deep into one index, on paper: draw a graph with eight points, walk through it with a list of two, and show where it could get stuck. Say what you built yourself. "I wrote a small IVF in NumPy and saw the recall go from 0.84 to nearly 1 with three probes" shows more than a list of product names.

### Exercise

A colleague tests an index with 100,000 random vectors of 768 dimensions and reports recall 0.35, "so HNSW is bad". What do you answer?

### Solution

Random vectors in many dimensions are the hardest case: nearly all points are equally far from the query, so there are no real neighbors to walk toward, and the difference between rank 10 and rank 200 is tiny. Real embeddings have groups and lie in fewer effective dimensions, so the same index reaches a much higher recall there. I would repeat the test with real vectors and real queries, and with several values of `ef_search`.

### Key points

- Say precisely what is measured: agreement with the exact search, or usefulness for people.
- Know the work per query of a scan, IVF and HNSW, and when a scan wins.
- Strange results often come from mixed models, missing normalization or a wrong prefix.
- An approximate index is made for the nearest `k`, not for everything above a limit.

### Questions

Question: Is a vector index always faster than a full scan?
Answer: No. For some ten thousand vectors, or when a filter leaves few rows, a scan is as fast or faster, exact, and needs no memory for an index. The index pays off with many vectors and frequent queries.

Question: How do you return all vectors above a similarity limit?
Answer: Approximate indexes return the nearest k, so I ask for a large k and cut at the limit, and ask for more if the last result is still above it. If completeness matters, I run an exact scan, perhaps as an offline job.

Question: Why is it bad to test an index with random vectors?
Answer: In many dimensions, random points are almost equally far apart, so near neighbors hardly exist and recall looks poor. Real embeddings have structure that indexes use. Only a test with real vectors and queries predicts production.

Question: Two calls with the same query return a different order. What are possible reasons?
Answer: The calls may reach replicas with different graphs or different data, new rows may have arrived, or scores are equal and have no fixed order. I sort ties by id, and if needed I send one session to one replica or search exactly.

Question: Your search got worse after a new batch of data, without any error. What do you check?
Answer: Whether the new vectors come from the same model with the same prefix and normalization, by comparing lengths and typical similarities. Then whether the text was extracted correctly, and whether the index has many unmerged segments or outdated cells.
