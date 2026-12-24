---
title: Running it in production
level: advanced
---

## Plan the memory and tune the index
Before you buy machines or change settings, do two things: compute the memory on paper, and measure recall and speed with your own data. Both take an afternoon and prevent most later trouble.

### Memory on paper

For a graph index, count three parts: the vectors, the links, and the other fields that stay in memory.

```python
def plan(count, dims, bytes_per_number=4, m=16, copies=1, spare=1.3):
    vectors = count * dims * bytes_per_number
    links = count * m * 2 * 4 * 1.1
    total = (vectors + links) * copies * spare
    return [round(x / 1e9, 1) for x in (vectors, links, total)]


print("GB: vectors, links, total")
print("float32         ", plan(20_000_000, 768))
print("one byte        ", plan(20_000_000, 768, bytes_per_number=1))
print("one byte, 2x    ", plan(20_000_000, 768, bytes_per_number=1, copies=2))
print("one byte, 256 d ", plan(20_000_000, 256, bytes_per_number=1))
```

Output:
```text
GB: vectors, links, total
float32          [61.4, 2.8, 83.5]
one byte         [15.4, 2.8, 23.6]
one byte, 2x     [15.4, 2.8, 47.3]
one byte, 256 d  [5.1, 2.8, 10.3]
```

The bottom layer has up to `2 * m` links with 4 bytes each, and the factor 1.1 covers the upper layers and other overhead. The factor `spare` leaves room for growth, rebuilding and the system. With compressed vectors, the links become a large part, so compressing further saves less and less.

If the index does not fit in memory, each step of the walk may read from disk, and a search of 5 milliseconds takes hundreds. This cliff is sudden: everything is fine until the day the collection outgrows the memory. So set an alarm on this ratio.

### Measure with your own data

Public comparisons of products use other vectors, other filters and other machines. Build your own test:

1. Take the real collection, or a sample with real structure. Random vectors mislead.
2. Take some hundred to a thousand real queries that are **not** among the stored vectors.
3. Compute the true neighbors with an exact search, with your filters.
4. For each setting, record recall, the median time, the time of the slowest one percent (p99), and queries per second with several clients at once.
5. Draw recall against queries per second. Each setting is a point, and the points form a curve.

Compare settings and products only **at the same recall**. "Twice as fast" with recall 0.85 against 0.97 is not faster but worse.

### Choose the setting

```python
RESULTS = [
    # m, ef_search, recall, p99 in ms, GB
    (16, 40, 0.89, 4, 24),
    (16, 100, 0.95, 8, 24),
    (16, 200, 0.98, 15, 24),
    (32, 40, 0.94, 6, 27),
    (32, 100, 0.98, 11, 27),
    (32, 200, 0.99, 21, 27),
]


def best(minimum_recall, maximum_ms):
    fits = [r for r in RESULTS if r[2] >= minimum_recall and r[3] <= maximum_ms]
    return min(fits, key=lambda r: (r[4], r[3])) if fits else "nothing fits"


print(best(0.95, 20))
print(best(0.98, 12))
print(best(0.99, 10))
```

Output:
```text
(16, 100, 0.95, 8, 24)
(32, 100, 0.98, 11, 27)
nothing fits
```

The function takes the smallest memory that meets both goals. When nothing fits, the goals or the design must change: more machines, compression with rescoring, or a lower recall.

### How much recall do you need?

More is not always useful. If a reranker sorts 100 candidates and shows 5, a miss at place 87 does not matter. For search in a shop, 0.95 is often enough. For finding duplicates or for legal documents, a miss is expensive, so aim higher or scan exactly. Try 0.90, 0.95 and 0.99 and look at the quality of the final result. Often it stops rising early.

### Tune in this order

1. Is the index used at all, and is it in memory?
2. Raise `ef_search` or the probes until the recall is right.
3. If that is too slow, build with larger `M` and `ef_construction`.
4. If memory is the problem, use one byte per number with rescoring.
5. If traffic is the problem, add copies.

Check also the time around the search. The call to the embedding model often takes 20 to 100 milliseconds, more than the search itself. Store the vectors of frequent queries in a cache.

### Exercise

Two products are compared: A has 900 queries per second at recall 0.99, and B has 2,400 at recall 0.90. Which one is faster? What do you ask for?

### Solution

You cannot tell. B may drop below 900 when it is set to a recall of 0.99, or it may still be ahead. I ask for the full curve of both, so several settings each, on the same data, machine, filter and number of clients, and compare them at the recall that my application needs. I also ask for p99 and for memory, because averages hide slow queries.

### Key points

- Memory is vectors plus links plus reserve, times the number of copies.
- An index that no longer fits in memory gets slow suddenly.
- Benchmark with real vectors, real queries and real filters, and compare only at equal recall.
- Raise the search setting first, and rebuild with other settings only if needed.
- The embedding call is often slower than the search.

### Questions

Question: How do you estimate the memory of an HNSW index?
Answer: Number of vectors times dimensions times bytes per number, plus the links: about two times M times 4 bytes per vector and a little for the upper layers. Then I multiply by the number of copies and add a reserve of about 30 percent. For 20 million vectors with 768 dimensions in float32 that is more than 80 GB.

Question: A vendor claims to be five times faster than the database you use. What do you check?
Answer: The recall at which both were measured, the data, dimensions, filters, machine and number of parallel clients, and whether p99 or an average is shown. Then I run both on my own vectors and queries and compare them at the same recall.

Question: Search times jumped from 5 to 300 milliseconds within a week. What do you suspect?
Answer: The index has probably outgrown the memory, so steps of the walk read from disk. I compare index size and memory, and look at disk reads. Compression, more memory or splitting the data helps. Other causes are a lost index, many deleted points or a new strict filter.

Question: How do you choose a target for recall?
Answer: By the effect on the final result. I raise recall step by step and watch the relevance of what users see. When it stops rising, more recall only costs time. If a miss is expensive, as in finding duplicates in legal texts, I aim near 1 or use an exact search.

## Scaling, writes and keeping customers apart
One machine is enough for longer than most people think. When it is not, there are two different problems: the data does not fit, or the queries are too many. They have different solutions.

### Shards and replicas

A **shard** is a part of the data. If the collection does not fit on one machine, split it by the hash of the id. A query goes to **all** shards at the same time. Each returns its best `k`, and a coordinator merges them.

A **replica** is a full copy. It takes over when a machine fails, and it shares the queries. More replicas mean more queries per second, but not faster single queries.

```python
from heapq import merge
from itertools import islice

SHARDS = [
    [(0.11, "a7"), (0.25, "a2"), (0.40, "a9")],
    [(0.09, "b4"), (0.31, "b1"), (0.33, "b8")],
    [(0.22, "c5"), (0.23, "c3"), (0.60, "c6")],
]


def gather(k):
    return [name for _, name in islice(merge(*SHARDS), k)]


print(gather(3))
times = [6, 7, 41]
print("answer after", max(times), "ms, although the median is", sorted(times)[1])
```

Output:
```text
['b4', 'a7', 'c5']
answer after 41 ms, although the median is 7
```

Each shard must return `k` results and not `k` divided by the number of shards, because all the best ones may be on one shard. And the slowest shard decides the time. If each of 50 shards is slow in 1 of 100 cases, about 40 percent of all queries meet a slow one. So use as few shards as the memory allows.

If each query has a customer, split by customer instead of by hash. Then a query needs only one shard. The danger is one huge customer that fills a shard alone, so give such a customer several.

### How writes work inside

A graph index is slow to change. Many systems therefore write in **segments**:

1. A new vector goes into a log on disk, so that it survives a crash, and into a small open segment in memory.
2. The open segment has no index yet, so it is scanned exactly. That is quick because it is small.
3. When it is full, it is closed and gets its own index.
4. A background job merges small segments into larger ones and drops deleted rows.

A query searches all segments and merges. This explains things you will see in operation: queries get slower during a large import, because there are many small segments, and faster after the merge. The merge itself uses much processor time and needs free disk space for the new copy.

For a large first load, switch index building off if the system allows it, insert everything, and build the index once at the end. That is much faster than millions of single inserts.

### How fresh are the results?

With replicas, a write may be visible on one copy and not yet on another. Many systems let you choose for each request: wait until most copies have the write, or go on after the first. For a help page, a delay of a second is harmless. If users should see their own upload at once, wait for the write to be complete, or read from the copy that took it.

### Many customers in one system

| Way | Separation | Good for |
|---|---|---|
| A collection for each customer | strong | some dozens of large customers |
| A partition in a shared collection | good | thousands of customers |
| A field with a filter | depends on correct code | many tiny customers |

Too many collections cost memory and slow the start of a server, since each has its own structures. Test with the number that you expect in two years. Also set limits, so that the import of one customer does not slow all others.

### Backups and disaster

You could compute all vectors again from the source, but for 100 million chunks that takes days and costs money. So keep both: snapshots of the collection, and the source texts. A replica is no backup, because a wrong delete is copied to all replicas at once. Practice the restore, and write down how long it takes.

### What to watch

- time for queries: median and p99, for each kind of filter,
- memory against index size, disk space, disk reads,
- number of segments, share of deleted rows, length of the waiting list for indexing,
- age of the newest visible document,
- recall on a fixed set of queries, computed once a day against an exact search.

The last one is rare in practice and very useful. Falling recall produces no error and no log line.

### Exercise

A collection of 200 GB runs on 4 machines, each query goes to all of them, and the load has doubled. A colleague suggests 8 shards on 8 machines. What do you say?

### Solution

More shards make each one smaller, so a single query needs a little less work, but each query then uses 8 machines instead of 4, and the slowest of 8 decides. The data fits already, so the problem is the number of queries. I would add a second replica of the 4 shards. That is also 8 machines, but each query uses only 4 of them, so about twice as many fit, and one machine may fail without an outage.

### Key points

- Shards solve too much data, and replicas solve too many queries and failures.
- Each shard returns `k` results, and the slowest shard decides the time.
- New data sits in small segments that are merged in the background, so imports slow queries down.
- A replica is no backup. Keep snapshots and the source texts.
- Watch recall, memory and the age of the newest document.

### Questions

Question: What is the difference between a shard and a replica?
Answer: A shard holds a part of the data, so more shards allow larger collections. A replica is a copy of the same data, so more replicas allow more queries and survive failures. Large systems use both.

Question: Why does a search over 20 shards have a worse p99 than a search over 2?
Answer: The query waits for all shards, so the slowest one decides. The more shards take part, the more likely it is that one is slow at that moment. I use fewer and larger shards, route by customer where possible, or ask a second replica when one is late.

Question: Queries become slow during large imports. Why, and what can you do?
Answer: New vectors sit in many small segments without a full index, and building and merging takes processor time and disk bandwidth. I import at quiet times or with a limited rate, build the index after the load, or import into a new collection and switch over.

Question: Do you need backups if every vector can be computed again?
Answer: Usually yes. Computing again needs the source texts, the same model, time and money, and the search is down meanwhile. A snapshot restores service in minutes or hours. Replicas do not help against wrong deletes, because these are copied too.

## Judge relevance and change the embedding model
Recall compares the index with an exact search. But exact search only finds what the embedding model thinks is close. Whether the results help people is another question, with another measurement. This lesson covers both this measurement and the largest change you will ever make to a vector system: a new model.

### Two different questions

- **Index quality**: does the index find what an exact search would find? Measured by recall against the exact search. No people needed.
- **Relevance**: are the found items useful for the query? Measured with judgments by people, or with clicks.

If index recall is 0.99 and users still complain, tuning the index is useless. The cause is the model, the chunks, the query or missing content.

### A test set for relevance

Take 100 to 300 real queries from the log, frequent and rare ones. For each, let people mark results, for example 0 for useless, 1 for partly useful, 2 for exactly right. Judge the results of **several** systems, or a new system will be punished for finding good items that nobody has judged yet.

Two measures are common. The **reciprocal rank** is 1 divided by the place of the first good result. **nDCG** uses the degrees and the places: each result gives its points divided by a factor that grows with the place, and the sum is divided by the best possible sum.

```python
from math import log2


def dcg(points):
    return sum((2**p - 1) / log2(place + 1)
               for place, p in enumerate(points, start=1))


def ndcg(ranked, judged, k=5):
    points = [judged.get(item, 0) for item in ranked[:k]]
    ideal = sorted(judged.values(), reverse=True)[:k]
    return dcg(points) / dcg(ideal)


judged = {"a": 2, "b": 1, "c": 1}
print(round(ndcg(["a", "b", "c", "x", "y"], judged), 2))
print(round(ndcg(["x", "b", "c", "a", "y"], judged), 2))
print(round(ndcg(["x", "y", "b", "z", "w"], judged), 2))
```

Output:
```text
1.0
0.59
0.12
```

1 is the perfect order. In the second case everything is found, but the best item stands at place 4, and the value shows it. Compute the mean over all queries, and look at the worst twenty by hand. They teach more than the mean.

After the release, watch what users do: clicks on the first results, searches that are repeated with other words, and searches without any click. An A/B test shows whether a change helps.

### Changing the model

A better model appears, or the old one is retired. Vectors of two models lie in different spaces, so you cannot mix them, even with the same number of dimensions. All stored vectors must be computed again, and queries must switch at the same moment. Done carelessly, this is an outage. Done in steps, nobody notices:

1. **Try** the new model on your relevance set with a sample. If it is not clearly better, stop here.
2. **Create** a second collection or column for the new vectors.
3. **Write to both** from now on.
4. **Fill in** the old rows in the background, in batches that can be repeated, with a limit on the speed.
5. **Compare** counts, and compare the results of both on real queries, without showing the new ones.
6. **Switch** the reading, first for a small share of users. Query model and collection switch together.
7. **Keep** the old one for some days, then delete it.

```python
OLD = {1: "v1", 2: "v1", 3: "v1", 4: "v1", 5: "v1"}
NEW = {}


def write(doc):
    OLD[doc], NEW[doc] = "v1", "v2"


def fill(batch=2):
    missing = sorted(OLD.keys() - NEW.keys())[:batch]
    NEW.update({doc: "v2" for doc in missing})
    return missing


write(6)
write(2)
while done := fill():
    print("filled", done)
print("ready to switch:", OLD.keys() == NEW.keys())
```

Output:
```text
filled [1, 3]
filled [4, 5]
ready to switch: True
```

The filling asks only for what is missing. So it can stop and start again, and documents that were written meanwhile are not done twice. In a real system you must also handle a document that changes or is deleted while its old version is being computed. Write only if the hash of the text is still the same, and check for deleted ids at the end.

Limits for scores must be chosen again too, since the new model has another range. This is easy to forget, and then the search suddenly finds nothing, or everything.

### Exercise

After a model change, users report nonsense results, but only for some queries. The new collection holds all documents. Name two likely mistakes.

### Solution

First: part of the servers still embeds queries with the old model, or a cache of query vectors still holds old ones. Those queries compare vectors from two spaces, which gives random-looking results, and only for some users or for cached frequent queries. Second: the new model needs a prefix or a setting that separates queries from passages, and it was forgotten on one side. I would log the model name with each query vector, and make the collection refuse vectors of another model.

### Key points

- Index recall and relevance are different, and tuning the index cannot repair a poor model.
- Judge relevance with real queries and graded results, using nDCG or the reciprocal rank.
- A new model means computing all vectors again. Never mix two models in one search.
- Migrate with two collections, double writes, a repeatable fill, a comparison and a quick way back.
- Choose score limits again after a change.

### Questions

Question: Recall is 0.99, but users say the results are poor. How is that possible?
Answer: Recall only compares the index with an exact search on the same vectors. If the embeddings, the chunks or the query do not capture what users mean, the exact search is poor as well. I measure relevance with judged queries and work on the model, hybrid search or the content.

Question: Why can you not embed only new documents with a better model and leave the old ones?
Answer: Distances between vectors of different models have no meaning, so a query could not be compared fairly with both groups. All documents and queries of one search must use the same model.

Question: How do you replace the embedding model without downtime?
Answer: I create a second collection, write new data to both, fill in the old documents in repeatable batches, and compare results on test queries. Then I switch reading for a small share of users first, always together with the query model, and keep the old collection as a way back.

Question: What does nDCG measure that recall does not?
Answer: It uses degrees of usefulness and gives more credit to good results at the top. Recall only asks whether the items were found at all. So two rankings with the same items can have the same recall and different nDCG.

## Project: a small vector store in one file
Now you put the parts together: a store with upsert, delete, filters, exact search, an IVF index and a way to save it. It is about 60 lines in two steps. It will not replace a product, but you will understand what each part of a product is for.

### Step 1: storage, filter and exact search

The store keeps the vectors in one matrix and the other fields in a list. A dictionary maps each id to its row. When a record is deleted, its row is only marked as free, and the next new record uses it again. So no large matrix must be copied.

```python
import numpy as np


class Store:
    def __init__(self, dims, capacity=8):
        self.vectors = np.zeros((capacity, dims), dtype=np.float32)
        self.fields = [None] * capacity
        self.row_of, self.free = {}, list(range(capacity))[::-1]

    def upsert(self, id, vector, **fields):
        vector = np.asarray(vector, dtype=np.float32)
        length = np.linalg.norm(vector)
        if vector.shape != self.vectors.shape[1:] or not 0 < length < np.inf:
            raise ValueError("wrong number of dimensions, or no direction")
        row = self.row_of[id] if id in self.row_of else self.free.pop()
        self.row_of[id] = row
        self.vectors[row] = vector / length
        self.fields[row] = {"id": id, **fields}

    def delete(self, id):
        row = self.row_of.pop(id)
        self.fields[row] = None
        self.free.append(row)

    def search(self, query, k=3, where=lambda fields: True):
        rows = [r for r in self.row_of.values() if where(self.fields[r])]
        query = np.asarray(query, dtype=np.float32)
        scores = self.vectors[rows] @ (query / np.linalg.norm(query))
        best = np.argsort(-scores)[:k]
        return [(self.fields[rows[i]]["id"], round(float(scores[i]), 2))
                for i in best]


store = Store(dims=2)
store.upsert("mug", [9, 1], lang="en")
store.upsert("tasse", [8, 2], lang="de")
store.upsert("hose", [1, 9], lang="en")
print(store.search([1, 0], k=2))
print(store.search([1, 0], k=2, where=lambda f: f["lang"] == "en"))
store.upsert("mug", [1, 5], lang="en")
store.delete("tasse")
print(store.search([1, 0]), "free rows:", len(store.free))
```

Output:
```text
[('mug', 0.99), ('tasse', 0.97)]
[('mug', 0.99), ('hose', 0.11)]
[('mug', 0.2), ('hose', 0.11)] free rows: 6
```

Three design choices deserve a look. The vectors are normalized on the way in, so the search is a plain dot product. The check refuses vectors with the wrong size, with only zeros or with values that are not numbers, because one such row can spoil results for a long time. And the filter runs **before** the search, so it never returns too few rows.

When `free` is empty, `pop` fails. A full version would double the matrix at that point, as Python lists do.

### Step 2: add an index with a delta part

An index is built for the rows that exist now. What about a row that comes later? Use the idea of segments: keep a list of changed ids, search the index **and** compare the new rows exactly, and rebuild when the list gets long.

```python
import numpy as np

rng = np.random.default_rng(0)
base = rng.normal(size=(40, 16))
data = np.repeat(base, 100, axis=0) + rng.normal(size=(4000, 16)) * 0.4


class Index:
    def __init__(self, vectors, cells=40):
        self.middles = vectors[rng.choice(len(vectors), cells, replace=False)]
        for _ in range(8):
            cell = self.nearest(vectors, 1)[:, 0]
            for i in np.unique(cell):
                self.middles[i] = vectors[cell == i].mean(axis=0)
        cell = self.nearest(vectors, 1)[:, 0]
        self.lists = [np.flatnonzero(cell == i) for i in range(cells)]

    def nearest(self, points, n):
        gaps = ((points[:, None] - self.middles) ** 2).sum(axis=2)
        return gaps.argsort(axis=1)[:, :n]

    def candidates(self, query, probes):
        return np.concatenate([self.lists[i]
                               for i in self.nearest(query[None], probes)[0]])


def search(vectors, index, fresh, query, k=5, probes=4):
    rows = np.union1d(index.candidates(query, probes), fresh).astype(int)
    gaps = ((vectors[rows] - query) ** 2).sum(axis=1)
    return rows[gaps.argsort()[:k]].tolist(), len(rows)


index = Index(data)
query = data[7] + 0.05
data = np.vstack([data, query + 0.01])
print("without the new row:", search(data, index, [], query))
print("with the new row:   ", search(data, index, [4000], query))
```

Output:
```text
without the new row: ([7, 74, 54, 73, 87], 400)
with the new row:    ([4000, 7, 74, 54, 73], 401)
```

Row 4000 was added after the index was built. Only the second call finds it, because it compares the fresh rows as well. If a row **changes**, its old place in the lists is wrong, so changed rows go into the fresh list too, and deleted rows are removed from the candidates before the comparison.

### Step 3: save and load

Write vectors with `np.save` and the fields as JSON lines, first to a temporary name and then rename it, so that a crash never leaves half a file. Store the model name and the number of dimensions in a small header, and refuse to load a store that does not fit the application.

### What a product adds

A real database also writes each change to a log before it answers, so that a crash loses nothing. It lets many clients read while others write, keeps compressed copies, plans when to scan and when to use the index, and spreads the data over machines. None of these changes the basic picture that you have built here.

### Test it

Good tests for such a store check rules that must always hold:

- After an upsert, a search with the same vector returns this id first.
- After a delete, the id never appears again.
- The index with all probes returns the same result as the exact search.
- A search after save and load gives the same result as before.

### Exercise

Add a method `grow` to `Store` that doubles the capacity, and say where it is called.

### Solution

```python
import numpy as np


def grow(vectors, fields, free):
    old = len(vectors)
    vectors = np.vstack([vectors, np.zeros_like(vectors)])
    fields.extend([None] * old)
    free.extend(range(2 * old - 1, old - 1, -1))
    return vectors


vectors, fields, free = np.ones((2, 3)), ["a", "b"], []
vectors = grow(vectors, fields, free)
print(vectors.shape, len(fields), free)
```

Output:
```text
(4, 3) 4 [3, 2]
```

It is called in `upsert` when the id is new and `free` is empty. Doubling means that the copying is rare: on average each row is copied only a few times, however large the store gets.

### Key points

- A store is a matrix, a map from ids to rows, the fields and a list of free rows.
- Check and normalize vectors when they are written.
- Rows that are newer than the index are searched exactly until the next rebuild.
- Test with rules that must always hold, above all index against exact search.

### Questions

Question: How can a new vector be found at once if the index is rebuilt only every hour?
Answer: The new rows are kept in a small separate part that every search compares exactly, and its results are merged with those of the index. When this part gets large, it is moved into the index. Many databases work this way with segments.

Question: Which checks do you make when a vector is written?
Answer: The number of dimensions, that all values are finite numbers, that the length is not zero, and that it comes from the right model. One bad vector causes no error at search time but can disturb results for a long time.

Question: How do you test your own vector index?
Answer: I compare it with an exact search. With all cells probed it must return the same results, and with normal settings the recall must stay above a limit. I also test that deleted ids never appear and that new ones appear at once.
