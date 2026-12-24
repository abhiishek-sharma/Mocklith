---
title: Indexes built from scratch
level: intermediate
---

## Recall and an IVF index
Exact search reads every vector. For 50 million vectors that is too slow. An **approximate** index, also called ANN for approximate nearest neighbor, reads only a small part and accepts that it sometimes misses a true neighbor. This lesson shows how to measure what is missed, and builds the simplest useful index.

### Recall

**Recall at k** is the share of the true `k` nearest vectors that the index returned. The true ones come from an exact search. If 9 of the 10 true neighbors are found, recall at 10 is 0.9.

Always look at two numbers together: recall and speed. Every index can be made faster by looking at less, and more exact by looking at more. "Our search takes 1 millisecond" says nothing without the recall.

### The idea of IVF

IVF stands for **inverted file**. Divide the vectors into groups of neighbors, called cells. For a query, first find the nearest cells, and then compare only with the vectors in them.

1. **Train**: run **k-means**. It places `k` middle points, assigns each vector to its nearest one, moves each point to the average of its vectors, and repeats.
2. **Fill**: write each vector into the list of its cell.
3. **Search**: compare the query with the middle points, take the nearest few cells (their number is called **probes**), and scan their lists.

```python
import numpy as np

rng = np.random.default_rng(0)
topics = rng.normal(size=(60, 32))
vectors = np.repeat(topics, 300, axis=0) + rng.normal(size=(18_000, 32)) * 0.6
queries = topics[:50] + rng.normal(size=(50, 32)) * 0.6


def squared(a, b):
    return (a**2).sum(1)[:, None] - 2 * a @ b.T + (b**2).sum(1)


def kmeans(data, k, rounds=10):
    middles = data[rng.choice(len(data), k, replace=False)]
    for _ in range(rounds):
        cell = squared(data, middles).argmin(axis=1)
        for i in np.unique(cell):
            middles[i] = data[cell == i].mean(axis=0)
    return middles, squared(data, middles).argmin(axis=1)


middles, cell = kmeans(vectors, k=100)
lists = [np.flatnonzero(cell == i) for i in range(100)]
truth = squared(queries, vectors).argsort(axis=1)[:, :10]

for probes in (1, 3, 10):
    hits = compared = 0
    for query, true in zip(queries, truth):
        near = squared(query[None], middles)[0].argsort()[:probes]
        ids = np.concatenate([lists[i] for i in near])
        scores = squared(query[None], vectors[ids])[0]
        hits += len(set(ids[scores.argsort()[:10]]) & set(true))
        compared += len(ids)
    share = compared / 50 / len(vectors)
    print(f"probes {probes:2}: recall {hits / 500:.2f}, read {share:.1%}")
```

Output:
```text
probes  1: recall 0.84, read 1.3%
probes  3: recall 1.00, read 3.7%
probes 10: recall 1.00, read 12.2%
```

`squared` computes all squared distances between two tables with the formula `|a|² - 2ab + |b|²`, which is much faster than loops. `lists` holds the row numbers for each cell. With few probes, the search reads a small part of the data and still finds most neighbors.

### Why one probe is not enough

A query can lie near the border of its cell. Then some of its true neighbors are in the next cell, and one probe misses them. More probes repair this, at the price of reading more. In many dimensions, almost every point lies near some border, so this happens often.

### Choosing the numbers

- **Number of cells.** Many cells mean short lists but more misses and more middle points to compare. A common start is the square root of the number of vectors, or a few times that for large collections.
- **Probes.** Start with about 1 to 5 percent of the cells and measure. It can be changed for each query, without a new build.
- **Training data.** K-means does not need all vectors. A sample of some dozen up to a few hundred per cell is enough. The sample must look like the real data.

### When IVF gets worse

The middle points are fixed after training. New vectors go into the nearest cell. If the data changes, for example because a new product line arrives, many new vectors fall into a few cells. Their lists grow, and searches there become slow. Watch the length of the longest lists, and train again when they are far above the average.

Never build an IVF index on an empty or tiny table. The middle points would be learned from almost nothing, and the recall stays bad after the real data arrives.

### Strengths and weaknesses

IVF needs little extra memory, only the middle points and the lists. It is quick to build, and it works well together with compression and with data on disk, since a list can be read in one go. For high recall it must read more vectors than a graph index, which is the subject of the next lesson.

### Exercise

You have one million vectors and 1,000 cells of roughly equal size. How many vectors does a search with 8 probes compare, and by what factor is this less than the exact search? Include the middle points.

### Solution

Each cell holds about 1,000 vectors, so 8 probes read 8,000. Before that, the query is compared with 1,000 middle points. Together this is about 9,000 comparisons, roughly 110 times less than one million. In practice dense cells are longer, and queries fall more often into dense areas, so expect somewhat more.

### Key points

- An approximate index trades some recall for much speed, so always report both.
- Measure recall by comparing with an exact search on real queries.
- IVF groups vectors with k-means and scans only the cells nearest to the query.
- More probes raise recall and cost, and they can be changed at query time.
- Train on real data, and train again when the data moves.

### Questions

Question: What is recall at 10, and how do you measure it?
Answer: It is the share of the ten true nearest neighbors that the index returned. I take a sample of real queries, compute the true neighbors with an exact search, and compare. I report it together with the response time.

Question: How does an IVF index work?
Answer: K-means divides the vectors into cells with a middle point each. A search finds the middle points closest to the query and scans only the vectors in those cells. The number of cells to scan, the probes, balances recall and speed.

Question: Why does IVF miss neighbors, and what can you do?
Answer: If the query lies near a border, some true neighbors are in a cell that is not scanned. More probes include those cells. If that is too slow, I change the number of cells or use another index such as HNSW.

Question: The recall of an IVF index dropped over some months without any change in settings. Why?
Answer: The data has moved. New vectors no longer fit the middle points that were trained on old data, so cells are uneven and neighbors are spread badly. I compare list lengths, retrain on a current sample and rebuild.

## HNSW: a graph that finds neighbors
The most used index today is **HNSW**, which stands for hierarchical navigable small world. It reaches high recall while it looks at a tiny part of the data. The idea is a network of neighbors in which you walk toward the query.

### Walking through a graph

Each vector is a point that has links to some near points. To search, start anywhere, look at the linked points, go to the one that is closest to the query, and repeat until no neighbor is closer. This is a **greedy** walk.

A pure greedy walk can get stuck: all neighbors are worse, but a better point exists elsewhere. So the search keeps not only one point but a list of the best `ef` points found so far, and continues from each of them. A longer list means more recall and more work.

```python
from heapq import heappop, heappush

import numpy as np

rng = np.random.default_rng(3)
vectors = rng.normal(size=(2000, 12))
links = {0: []}


def far(a, b):
    return float(((a - b) ** 2).sum())


def search(query, ef, start=0):
    first = far(vectors[start], query)
    seen, todo, best = {start}, [(first, start)], [(-first, start)]
    while todo:
        distance, node = heappop(todo)
        if len(best) == ef and distance > -best[0][0]:
            break
        for other in set(links[node]) - seen:
            seen.add(other)
            d = far(vectors[other], query)
            if len(best) < ef or d < -best[0][0]:
                heappush(todo, (d, other))
                heappush(best, (-d, other))
                if len(best) > ef:
                    heappop(best)
    return [n for _, n in sorted((-d, n) for d, n in best)], len(seen)


def add(node, m=8):
    links[node] = search(vectors[node], ef=32)[0][:m]
    for other in links[node]:
        near = sorted(links[other] + [node],
                      key=lambda n: far(vectors[n], vectors[other]))
        links[other] = near[: 2 * m]


for node in range(1, 2000):
    add(node)
queries = rng.normal(size=(50, 12))
for ef in (10, 30, 100):
    hits = compared = 0
    for q in queries:
        true = np.argsort(((vectors - q) ** 2).sum(axis=1))[:10].tolist()
        found, looked = search(q, ef)
        hits += len(set(found[:10]) & set(true))
        compared += looked
    print(f"ef {ef:3}: recall {hits / 500:.2f}, compared {compared // 50} of 2000")
```

Output:
```text
ef  10: recall 0.79, compared 134 of 2000
ef  30: recall 0.96, compared 263 of 2000
ef 100: recall 0.99, compared 569 of 2000
```

`todo` is a heap with the nearest open point on top. `best` holds the distances with a minus sign, so that the worst of the best points is on top and can be dropped. The walk stops when the nearest open point is farther away than the worst point in a full list, because it can no longer help.

`add` inserts a vector by searching for its own neighbors and linking to the best `m`. The links go both ways, and a point with too many links keeps the closest ones.

### The layers

On 2,000 points, walking from any start is quick. On 100 million, the way is long. HNSW therefore adds layers above, like a map with only motorways. All points are in the bottom layer. A small random part is also in layer 1, a part of those in layer 2, and so on. The search starts at the top, takes long jumps with few points, and goes down when it gets no closer. Only the bottom layer uses the long `ef` list. This makes the work grow about with the logarithm of the number of points.

Real versions also choose links with care. A link is dropped if the target can be reached through another, closer neighbor. So the links point in different directions, and groups stay connected with each other.

### The three settings

| Setting | Meaning | Higher value |
|---|---|---|
| `M` | links per point | better recall, more memory, slower build |
| `ef_construction` | list length while building | better graph, slower build, no extra memory |
| `ef_search` | list length per query | better recall, slower query |

Common starts are `M` 16, `ef_construction` 64 to 200, and `ef_search` 40 to 200. `ef_search` must be at least as large as the number of results you want. It can be changed for each query. The other two are fixed in the built graph.

### What it costs

- **Memory.** The walk jumps to random places, so vectors and links should be in main memory. The bottom layer has up to `2 * M` links of 4 bytes, so with `M` 16 about 130 bytes or more for each vector, on top of the vector itself.
- **Build time.** Each insert is a search. Building for many millions of vectors takes hours on one machine.
- **Deletes.** A removed point leaves holes in the network. Most systems only mark it as deleted: it is still used for walking but not returned. With many marked points, searches slow down and recall falls, until a rebuild or a cleanup.

### HNSW or IVF

| Point | HNSW | IVF |
|---|---|---|
| Recall for the same speed | higher | lower |
| Memory | much | little |
| Build | slow | fast |
| New data | inserted one by one, no training | fine until the data moves |
| On disk | poor, random access | good, reads whole lists |

HNSW is the usual first choice if everything fits in memory. IVF is good for very large collections, for quick rebuilds, and together with compression. There are also graph indexes designed for fast disks, which keep compressed vectors in memory and read the full ones from disk.

### Exercise

A search with `ef_search` 40 and a limit of 100 results returns only 40 rows. Explain, and name the change.

### Solution

The search keeps only the best 40 points while it walks, so it cannot return more. `ef_search` must be at least 100 here, and better 150 to 200 for good recall. The query gets slower, but no rebuild is needed. If the application really shows 10 results, asking for 100 is the actual mistake.

### Key points

- HNSW links near vectors in a graph and walks toward the query, from sparse upper layers to the full bottom layer.
- `ef_search` balances recall and speed at query time. `M` and `ef_construction` are fixed at build time.
- It gives high recall quickly but needs memory, a slow build and care with deletes.
- `ef_search` must not be smaller than the number of results.

### Questions

Question: Explain HNSW to a colleague.
Answer: Each vector is linked to some of its near neighbors. A search walks along the links toward the query and keeps a list of the best points so far. Sparse layers on top allow long jumps at the start. So it looks at a tiny part of the data and finds most true neighbors.

Question: What do M, ef_construction and ef_search do?
Answer: M is the number of links per vector and decides memory and recall. ef_construction is the length of the candidate list while building, so it affects build time and graph quality. ef_search is the same list for a query and can be raised at any time for more recall and slower answers.

Question: What do you give up when you move from an exact search to HNSW?
Answer: Some true neighbors may be missed, the index needs extra memory and a long build, and deletes need cleanup. In return, queries look at a tiny part of the vectors, so they stay fast with many millions of rows.

Question: Why does recall in an HNSW index fall after deleting half of the vectors?
Answer: Deleted points are usually only marked. The walk still passes through them, so many places in the candidate list are wasted on points that may not be returned. A cleanup or a rebuild restores the graph, and a higher ef_search helps until then.

## Smaller vectors: scalar and binary quantization
A million vectors with 1,000 dimensions need 4 GB, and a hundred million need 400 GB. Memory is usually the largest cost of a vector search. **Quantization** stores the numbers less exactly and saves most of it. The surprise is how little quality is lost, if you add one step at the end.

### Why it works

A search does not need exact scores. It needs the right order of the nearest items. A small error in each of a thousand numbers mostly cancels out in the sum. And if the order among the best 100 is a bit wrong, you can sort these again with the full vectors.

### Scalar quantization: one byte per number

A `float32` has 4 bytes. Find the range of the values, divide it into 256 steps, and store the number of the step. Memory falls to a quarter. Processors can also multiply bytes faster than floating point numbers, because more of them fit into one instruction.

### Binary quantization: one bit per number

The extreme form keeps only the sign: 1 if the number is above zero, otherwise 0. Memory falls to one part in 32. The comparison becomes very fast: count the positions where two rows of bits differ, the **Hamming distance**, with one exclusive-or and a bit count.

```python
import numpy as np

rng = np.random.default_rng(0)
mix = rng.normal(size=(24, 256))


def make(n):
    v = rng.normal(size=(n, 24)) @ mix + 2 * rng.normal(size=(n, 256))
    return v / np.linalg.norm(v, axis=1, keepdims=True)


vectors, queries = make(5000), make(50)
truth = np.argsort(-(queries @ vectors.T), axis=1)[:, :10]


def recall(found):
    return np.mean([len(set(f) & set(t)) / 10 for f, t in zip(found, truth)])


top = np.abs(vectors).max()
small = np.round(vectors / top * 127).astype(np.int8)
order = np.argsort(-(queries @ small.T), axis=1)
print(f"1 byte per number: recall {recall(order[:, :10]):.2f}")

bits, asked = np.packbits(vectors > 0, axis=1), np.packbits(queries > 0, axis=1)
differ = np.bitwise_count(asked[:, None] ^ bits).sum(axis=2)
rough = np.argsort(differ, axis=1)
print(f"1 bit per number: recall {recall(rough[:, :10]):.2f}")
for n in (30, 100):
    again = [c[np.argsort(-(vectors[c] @ q))[:10]]
             for c, q in zip(rough[:, :n], queries)]
    print(f"1 bit, best {n} sorted again: recall {recall(again):.2f}")
print("bytes per vector:", 256 * 4, small[0].nbytes, bits[0].nbytes)
```

Output:
```text
1 byte per number: recall 0.99
1 bit per number: recall 0.48
1 bit, best 30 sorted again: recall 0.79
1 bit, best 100 sorted again: recall 0.97
bytes per vector: 1024 256 32
```

`make` creates vectors with a hidden structure of 24 directions plus noise, which is closer to real embeddings than pure random numbers. `packbits` puts eight yes-or-no values into one byte, `^` marks the bits that differ, and `bitwise_count` (from NumPy 2 on) counts them.

With one bit the plain recall is poor. But the true neighbors are nearly all somewhere in the best 100. Sorting these 100 with the full vectors brings the recall back.

### Take more, then sort again

This second step is called **rescoring** or reranking with full vectors, and taking more candidates than needed is called **oversampling**. The full vectors can stay on a fast disk, because only a hundred of them are read for each query. So you get a small memory and good results together.

| Method | Size against float32 | Typical use |
|---|---|---|
| Half precision (2 bytes) | 1/2 | nearly free, a safe first step |
| Scalar, 1 byte | 1/4 | little loss, often without rescoring |
| Product quantization | 1/8 to 1/64 | large collections, next lesson |
| Binary, 1 bit | 1/32 | many dimensions, with rescoring |

### When binary fails

The sign keeps little information per number, so it needs many of them. With 1,000 dimensions or more it often works well. With 128 it usually does not. The values should also be spread around zero. If a dimension is positive in nearly all vectors, its bit is always 1 and says nothing. Subtracting the average first helps. Some embedding models are trained so that their vectors survive this step. Always test with your own vectors.

### Fewer dimensions

Another way to save is to use fewer numbers. Some models are trained so that the first numbers carry the most information, which is called **Matryoshka** representation. You can cut such a vector from, say, 1,024 to 256 numbers and normalize it again. With an ordinary model you must not simply cut, because the information is spread over all dimensions. There you could use a method such as principal component analysis, fitted on a sample.

### Exercise

You have 20 million vectors with 1,024 dimensions. Compute the memory for `float32`, one byte and one bit. Which design fits a machine with 32 GB?

### Solution

```python
for name, size in (("float32", 4), ("1 byte", 1), ("1 bit", 1 / 8)):
    print(name, round(20e6 * 1024 * size / 1e9, 1), "GB")
```

Output:
```text
float32 81.9 GB
1 byte 20.5 GB
1 bit 2.6 GB
```

One byte per number fits, but it leaves little room for the links of a graph index and for the system. One bit needs under 3 GB, so I would keep the bits and the index in memory, the full vectors on a fast disk, and sort the best 100 to 200 again. Before I decide, I measure recall on real queries.

### Key points

- Memory is the main cost, and quantization cuts it by 4 to 32 times.
- One byte per number costs very little quality.
- One bit per number needs many dimensions and rescoring.
- Take more candidates than needed, and sort them with the full vectors.
- Cut dimensions only with a model that was trained for it.

### Questions

Question: What is quantization in a vector database, and why use it?
Answer: The vectors are stored with fewer bits per number, for example one byte or one bit instead of four bytes. This saves memory, which is the main cost, and makes comparisons faster. It loses some exactness, which rescoring with full vectors can mostly repair.

Question: What is rescoring, and why does it work?
Answer: The fast search over compressed vectors returns more candidates than needed, for example 100 for the best 10. These are sorted again with the full vectors. It works because the compression mostly disturbs the order near the top, while the true neighbors are still among the candidates.

Question: When would binary quantization be a bad choice?
Answer: With few dimensions, with values that are not spread around zero, or when the full vectors are not available for rescoring. Then one bit per number loses too much. I would use one byte per number and measure.

Question: Can you just drop the last half of the dimensions to save memory?
Answer: Only if the model was trained for it, so that the first dimensions carry most of the information. After cutting, the vector must be normalized again. With other models the loss is large, so I would use quantization or a fitted projection.

## Product quantization
One bit per number is a crude form of compression. **Product quantization**, or PQ, is smarter: it cuts the vector into parts and replaces each part by the number of a similar standard part. This often gives better results for the same number of bytes, and it is the classic companion of an IVF index.

### The idea

Imagine that you describe a person with a police sketch: chin number 7, nose number 12, eyes number 3. A catalog holds a few standard shapes for each part, and the description is a short list of numbers. PQ does this with vectors:

1. Cut each vector into equal parts, for example 64 numbers into 8 parts of 8.
2. For each part, run k-means over all vectors and keep, for example, 16 or 256 middle points. This list is the **codebook** of the part.
3. Store for each part only the number of the nearest middle point.

With 256 entries per codebook, a number fits in one byte. So 8 parts need 8 bytes instead of 256.

### Compare without unpacking

To compare a query with a million codes, you do not rebuild the vectors. Cut the query into the same parts, and compute once the distance of each part to all entries of its codebook. This gives a small table. The distance to a stored vector is then the sum of 8 values that are read from this table. This is called **asymmetric distance**, because the query stays exact and only the stored side is compressed.

```python
import numpy as np

rng = np.random.default_rng(0)
mix = rng.normal(size=(12, 64))
data = rng.normal(size=(4020, 12)) @ mix + rng.normal(size=(4020, 64))
vectors, queries = data[:4000], data[4000:]
PARTS, ENTRIES = 8, 16


def squared(a, b):
    return (a**2).sum(1)[:, None] - 2 * a @ b.T + (b**2).sum(1)


def kmeans(points, k):
    middles = points[rng.choice(len(points), k, replace=False)]
    for _ in range(8):
        cell = squared(points, middles).argmin(axis=1)
        middles = np.array([points[cell == i].mean(axis=0) for i in range(k)])
    return middles


blocks = np.split(vectors, PARTS, axis=1)
books = [kmeans(block, ENTRIES) for block in blocks]
codes = np.stack([squared(b, book).argmin(axis=1)
                  for b, book in zip(blocks, books)], axis=1)
print("first vector as code:", codes[0])

hits = {10: 0, 50: 0, 200: 0}
for query in queries:
    pieces = np.split(query, PARTS)
    table = np.stack([squared(p[None], book)[0]
                      for p, book in zip(pieces, books)])
    rough = table[np.arange(PARTS), codes].sum(axis=1).argsort()
    true = set(((vectors - query) ** 2).sum(axis=1).argsort()[:10])
    for n in hits:
        hits[n] += len(true & set(rough[:n]))
for n, count in hits.items():
    print(f"true top 10 inside the best {n}: {count / 200:.0%}")
print("bytes:", 64 * 4, "->", PARTS * 4 // 8)
```

Output:
```text
first vector as code: [13  3  6  1  6  2  7  7]
true top 10 inside the best 10: 32%
true top 10 inside the best 50: 72%
true top 10 inside the best 200: 98%
bytes: 256 -> 4
```

`table[np.arange(PARTS), codes]` reads for each stored vector the 8 values that belong to its code. A code with 16 entries per part needs 4 bits, so a vector shrinks from 256 to 4 bytes. That is 64 times smaller, and the search still puts most true neighbors into the first few hundred. Rescoring with full vectors finds the best of them, as in the last lesson.

### Choosing the numbers

- **More parts** mean more bytes and more exact distances. This is the main setting.
- **Entries per codebook** are usually 256 (one byte) or 16 (4 bits). With 16 entries, the table fits into processor registers, which makes a very fast scan possible.
- **Training** needs a sample of real vectors, at least some dozen for each entry.
- **Balance.** If a few dimensions carry most of the information, some parts are hard and others empty. A rotation of the vectors before the cut spreads the information. This variant is called optimized product quantization, OPQ.

### Together with IVF

In **IVF-PQ**, the vectors are first divided into cells. PQ then encodes not the vector itself but the **difference** to the middle point of its cell. These differences are small and similar, so the same number of bytes describes them more exactly. A search picks a few cells, builds the table, adds up the codes in the lists, and rescores the best. With this design, one machine can search through a billion vectors, because each needs only some dozen bytes.

### Compared with the other methods

| Point | Scalar | Binary | PQ |
|---|---|---|---|
| Size | 1/4 | 1/32 | free choice |
| Training | only the range | none, or the average | k-means on a sample |
| Speed | fast | fastest | fast, table lookups |
| Changing data | fine | fine | retrain when the data moves |
| Use it when | a quarter is small enough | there are many dimensions | the collection is very large |

Newer methods combine a rotation with a few bits per dimension and give good results with less training. You will find them in several databases under different names. The principle stays: compress, take more candidates, rescore.

### Exercise

A collection has 100 million vectors with 768 dimensions. Compute the memory for `float32` and for PQ with 96 parts of one byte. What else must be stored for a search with good quality?

### Solution

`float32` needs 100 million times 3,072 bytes, about 307 GB. PQ needs 96 bytes each, so 9.6 GB, which is 32 times less. In addition you need the codebooks, which are tiny (96 parts with 256 entries of 8 numbers, under 1 MB), an id for each vector, the lists of the IVF index, and the full vectors on disk for rescoring. The full vectors need no main memory, because only the best candidates are read.

### Key points

- PQ cuts a vector into parts and stores for each the number of the nearest entry in a codebook.
- Distances are sums of values from a small table that is computed once per query.
- The number of parts sets the balance between memory and exactness.
- IVF-PQ encodes differences to the cell's middle point and scales to very large collections.
- As with other compression, rescoring with full vectors restores the quality.

### Questions

Question: How does product quantization work?
Answer: Each vector is cut into parts. For each part, k-means gives a codebook with, for example, 256 entries, and the vector stores only the entry numbers. For a query, the distances to all entries are computed once, and the distance to a stored vector is the sum of a few table values.

Question: Why is the distance called asymmetric?
Answer: The query stays exact and only the stored vectors are replaced by codebook entries. This is more exact than compressing both sides and costs nothing extra, because the table is computed once per query.

Question: Why does IVF-PQ encode the difference to the cell's middle point?
Answer: The differences are smaller and more alike than the full vectors, so the same codebooks describe them more exactly. The middle point is known from the cell, so nothing is lost.

Question: When do you prefer product quantization over scalar quantization?
Answer: When memory must shrink by far more than four times, as with hundreds of millions of vectors. Scalar quantization is simpler, needs almost no training and loses little, so I use it when a quarter of the memory is enough.
