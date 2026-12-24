---
title: Vectors and similarity
level: basic
---

## What a vector database does
A normal database answers exact questions: which order has the number 17, which customers live in Oslo? It cannot answer "which article is about the same thing as this sentence?" A **vector database** can. It stores lists of numbers that stand for meaning, and it finds the stored lists that lie closest to a given one.

### From things to vectors

A **vector** is a list of numbers of fixed length, such as `[0.9, 0.1, 0.0]`. An **embedding model** is a neural network that turns a text, a picture or a sound into a vector, called an **embedding**. It was trained so that things with similar meaning get similar vectors. The single numbers have no name that you could read. Only the comparison between vectors counts.

You can picture a vector with two numbers as a point on a map. Real embeddings have hundreds or thousands of numbers, called **dimensions**. The arithmetic stays the same, only the picture is lost.

```python
from math import dist

catalog = {
    "red mug": (0.90, 0.10),
    "blue cup": (0.80, 0.20),
    "garden hose": (0.10, 0.90),
    "watering can": (0.20, 0.75),
}


def nearest(query, k):
    ranked = sorted(catalog, key=lambda name: dist(query, catalog[name]))
    return [(name, round(dist(query, catalog[name]), 2)) for name in ranked[:k]]


print("something to drink from:", nearest((0.85, 0.12), 2))
print("a train ticket:", nearest((-0.90, -0.80), 2))
```

Output:
```text
something to drink from: [('red mug', 0.05), ('blue cup', 0.09)]
a train ticket: [('watering can', 1.9), ('blue cup', 1.97)]
```

`dist` is the straight distance between two points. The vectors were chosen by hand here. In a real system, the catalog entries and the query both pass through the same embedding model.

Look at the second search. The shop sells no train tickets, but the search still returns two products. A **nearest neighbor search** always returns the closest items, however far away they are. This is a first big difference from a normal query, which can return nothing. If you need "nothing found", you set a limit for the distance, chosen by looking at good and bad matches in your own data.

### What people build with it

- **Search by meaning** in help pages, contracts or products.
- **Retrieval for language models**: find passages that are put into the prompt, so that the answer rests on your documents.
- **Recommendations**: items close to what somebody liked.
- **Duplicates**: the same bug reported in other words, or the same photo in another size.
- **Grouping and outliers**: what belongs together, and what fits nowhere.

### The parts of a vector database

1. **Storage** for records: an id, the vector, and other fields such as title, language or owner.
2. An **index**, which finds near vectors without looking at all of them.
3. **Filters**, such as "only published, only in German".
4. The usual duties of a database: updates, deletes, backups, users, copies on several machines.

The index makes it special, but the fourth point often decides which product you should use.

### Do you need a special product?

| Situation | Good first choice |
|---|---|
| Up to some ten thousand vectors | an array in memory, or a simple scan |
| You already run a relational database | its vector extension or type |
| You already run a search engine | its vector fields |
| Very many vectors, heavy traffic | a dedicated vector database |
| Research, one process, no server | an index library |

There are three families of tools. **Libraries**, such as FAISS, only give you the index, and you take care of storage and updates. **Extensions**, such as pgvector for PostgreSQL, add vectors to a database that you know, so one transaction covers your data and its vector. **Dedicated databases**, such as Qdrant, Weaviate, Milvus or Pinecone, are built for this task and offer more ways to filter, compress and spread the data.

Start with the simplest one that fits. A move later is not hard, because the vectors can always be computed again from the source texts. Keep these texts.

### What it does not do

A vector database does not understand anything itself. If the embedding model puts two things in the wrong place, no index can repair it. It is also weak at exact strings such as part numbers, at numbers and dates, and at counting. For "all orders above 100 in May" use an ordinary query. Many real systems use both kinds together, as later lessons show.

### Exercise

A colleague wants to store 5,000 product descriptions and let customers search by meaning. The shop runs on PostgreSQL. Which tool do you suggest, and what question do you ask about searches that match nothing?

### Solution

The vector extension of the PostgreSQL that is already there. 5,000 vectors are few, so even a full comparison is fast, and descriptions, stock and vectors stay in one system with one backup. My question: what should the customer see when nothing fits? The search always returns the nearest products, so we need a distance limit that we choose from real searches, and a page for "nothing found".

### Key points

- An embedding is a list of numbers for meaning, and similar things get close vectors.
- A vector database stores vectors with ids and fields and finds the closest ones to a query.
- The search always returns something, so "no match" needs a distance limit.
- For small data, a scan or an extension of your existing database is enough.

### Questions

Question: What is a vector database, and how does it differ from a relational one?
Answer: It stores vectors, usually embeddings, and finds those closest to a query vector. A relational database finds rows that match a condition exactly. The vector search ranks by similarity, is often approximate, and always returns the nearest items even when none fits well.

Question: A user searches for something you do not sell, and the search still shows five products. Why?
Answer: A nearest neighbor search returns the closest vectors, however far away they are. I set a limit on the distance or score, chosen from real good and bad examples, and show "nothing found" beyond it.

Question: When would you not add a dedicated vector database?
Answer: When there are only some thousand vectors, or when an existing database or search engine has vector support that meets the needs. One system less means one backup, one set of rights and no copying between systems.

Question: What are the main parts of a vector database besides the index?
Answer: Storage of ids, vectors and other fields, filters on these fields, updates and deletes, and the duties of any database such as backups, access rights and replication. In practice these often matter more than the index.

## Cosine, dot product and distance
"Close" needs a definition. Three measures are common, and they can disagree about which vector is nearest. If you choose the wrong one, results get worse, and no error message tells you.

### The three measures

**Euclidean distance** (L2) is the straight line between two points. Small means similar.

**Dot product** (inner product) multiplies the vectors number by number and adds up. Large means similar. It grows when the directions agree **and** when the vectors are long.

**Cosine similarity** is the dot product divided by both lengths. It looks only at the direction: 1 is the same direction, 0 is a right angle, and -1 is the opposite. Many databases return the **cosine distance**, which is 1 minus the similarity, so that small means near.

```python
import numpy as np

query = np.array([1.0, 1.0])
items = {
    "same direction": np.array([0.5, 0.5]),
    "long, other direction": np.array([6.0, 2.0]),
    "very close point": np.array([1.2, 0.9]),
}


def cosine(a, b):
    return a @ b / (np.linalg.norm(a) * np.linalg.norm(b))


print(f"{'':22} L2    dot   cosine")
for name, v in items.items():
    print(f"{name:22} {np.linalg.norm(query - v):.2f}"
          f"  {query @ v:.2f}  {cosine(query, v):.3f}")
```

Output:
```text
                       L2    dot   cosine
same direction         0.71  1.00  1.000
long, other direction  5.10  8.00  0.894
very close point       0.22  2.10  0.990
```

`@` computes the dot product, and `np.linalg.norm` the length. Each measure has another winner: L2 prefers the close point, the dot product prefers the long vector, and cosine prefers the same direction.

### Length one makes them agree

If you divide a vector by its length, it keeps its direction and gets the length 1. This is called **normalization**. For vectors of length 1, the dot product **is** the cosine similarity, and the squared distance is `2 - 2 * cosine`. So all three give the same order.

```python
import numpy as np

rng = np.random.default_rng(0)
vectors = rng.normal(size=(1000, 64))
vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
query = vectors[0]

by_dot = np.argsort(-(vectors @ query))[:5]
by_l2 = np.argsort(((vectors - query) ** 2).sum(axis=1))[:5]
print("dot:", by_dot)
print("L2: ", by_l2)
```

Output:
```text
dot: [  0 466 474 844 919]
L2:  [  0 466 474 844 919]
```

Because the dot product is the cheapest to compute, a common design is: normalize when you store, normalize the query, and use the dot product. Many embedding models already return vectors of length 1. Check it once with a test vector instead of assuming it.

### Which one to choose

| Case | Measure |
|---|---|
| The model's description names one | that one |
| Text embeddings, nothing named | cosine, or normalize and dot product |
| Recommender where length carries popularity | dot product |
| Positions, sensor values, picture features trained with L2 | Euclidean |

The rule behind the table: use the measure with which the model was trained. The model placed the vectors so that this measure works.

### Traps

- **Signs.** Some systems return a similarity (large is good), others a distance (small is good). pgvector's operator for the inner product returns the **negative** value, so that sorting upward works. A wrong sort order returns the worst matches first, and you notice at once. A wrong comparison in a limit is harder to see.
- **The index is bound to its measure.** An index built for L2 cannot serve a cosine query. The database then refuses, or silently scans the whole table.
- **A vector of zeros** has no direction, so cosine divides by zero. Such vectors come from empty texts. Do not store them.
- **Dimensions must match.** The query and the stored vectors must have the same number of values and come from the same model. Two models with 768 dimensions still give vectors that cannot be compared.
- **Limits do not travel.** A similarity of 0.8 may be excellent for one model and ordinary for another. Some models give values between 0.6 and 0.9 for almost everything. Find the limit with your own examples.

### Many dimensions behave oddly

In high dimensions, random points are nearly all at the same distance from each other. This is part of the **curse of dimensionality**, and it is why simple tree indexes, which work well for maps, fail here. Real embeddings are not random. They lie in groups, and good indexes use that. It also means that you should not test an index with random numbers, since the result will look worse than with your real data.

### Exercise

Two vectors have length 1 and a cosine similarity of 0.92. What are their dot product, cosine distance and Euclidean distance?

### Solution

```python
from math import sqrt

similarity = 0.92
print("dot product", similarity)
print("cosine distance", round(1 - similarity, 2))
print("Euclidean distance", round(sqrt(2 - 2 * similarity), 2))
```

Output:
```text
dot product 0.92
cosine distance 0.08
Euclidean distance 0.4
```

For length 1 the dot product equals the cosine similarity. The Euclidean distance follows from the formula for the squared distance. All three describe the same closeness on different scales, which is why a limit from one cannot be used for another.

### Key points

- Euclidean measures the straight line, cosine only the direction, and the dot product direction and length.
- For vectors of length 1, all three give the same order.
- Use the measure for which the embedding model was trained.
- An index is built for one measure, and similarity and distance sort in opposite directions.

### Questions

Question: What is the difference between cosine similarity and dot product?
Answer: Cosine divides the dot product by the lengths of both vectors, so it depends only on the direction. The dot product also grows with length, so long vectors can win. For vectors of length 1 they are the same.

Question: Why do many systems normalize vectors before they store them?
Answer: Then the dot product equals the cosine similarity and is cheaper to compute, because no lengths are needed at query time. Also L2, dot product and cosine give the same order, so the choice of index matters less.

Question: A query that should use the vector index scans the whole table. What do you check about the measure?
Answer: I check that the operator in the query fits the one the index was built for. An index for Euclidean distance cannot serve a cosine query, so the database falls back to a scan. The sort direction and a missing limit can have the same effect.

Question: Which measure would you use for a new text embedding model?
Answer: The one its documentation names, since the model was trained with it. If nothing is said, cosine is the usual choice for text. I also test on some known pairs that similar texts get better scores than unrelated ones.

## Exact search in NumPy
Before you use an index, build the search without one. An **exact** or **flat** search compares the query with every vector. It is simple, always right, and faster than most people expect. You also need it later, as the measure for every faster method.

### One query

```python
import numpy as np

rng = np.random.default_rng(1)
vectors = rng.normal(size=(20_000, 128)).astype(np.float32)
vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)


def search(query, k):
    scores = vectors @ query
    top = np.argpartition(-scores, k)[:k]
    top = top[np.argsort(-scores[top])]
    return top, scores[top]


query = vectors[42] + 0.05 * rng.normal(size=128).astype(np.float32)
query /= np.linalg.norm(query)
ids, scores = search(query, 3)
print("ids", ids)
print("scores", scores.round(2))
print("memory", vectors.nbytes / 1e6, "MB")
```

Output:
```text
ids [  42 7934 6317]
scores [0.87 0.36 0.35]
memory 10.24 MB
```

Line by line: `vectors @ query` multiplies the table by the query and gives one score for each row. `argpartition` puts the `k` best positions in front without sorting the rest. A full sort of a million scores to get ten of them would be a waste. Then only these `k` are sorted. The query was made by adding noise to vector 42, and the search finds it with a clear gap to the next one.

`float32` uses 4 bytes per number. That is exact enough for embeddings and half the size of Python's usual 8 bytes.

### Many queries at once

If you have 100 queries, compute them as one matrix product. The processor uses its caches and wide instructions much better, and the total time falls several times.

```python
import numpy as np

rng = np.random.default_rng(1)
vectors = rng.normal(size=(5000, 32))
queries = rng.normal(size=(100, 32))

scores = queries @ vectors.T
top = np.argpartition(-scores, 3, axis=1)[:, :3]
rows = np.arange(len(queries))[:, None]
order = np.argsort(-scores[rows, top], axis=1)
top = top[rows, order]
print(scores.shape, top.shape)

alone = np.argsort(-(vectors @ queries[7]))[:3]
print("same result:", np.array_equal(top[7], alone))
```

Output:
```text
(100, 5000) (100, 3)
same result: True
```

`rows` is a column of row numbers, so `scores[rows, top]` picks for each query its own three scores. If the score table would be too large for memory, split the vectors into blocks, keep the best `k` of each block, and merge them at the end. This works because the best of all must be among the best of its block. The same idea is used later to search on many machines.

### How long does it take?

The work is the number of vectors times the number of dimensions. For a million vectors with 768 dimensions, that is 768 million multiplications and about 3 GB that must be read from memory. Memory speed is the limit: at 20 GB per second for one core, it takes about 150 milliseconds. With several cores or a graphics card it takes much less.

| Vectors (768 dimensions) | Memory | Rough time, one core |
|---|---|---|
| 10,000 | 31 MB | 2 ms |
| 100,000 | 307 MB | 15 ms |
| 1,000,000 | 3 GB | 150 ms |
| 100,000,000 | 307 GB | far too slow |

These are estimates for planning. Measure on your machine.

### When exact search is the right choice

- There are at most some hundred thousand vectors, or few queries.
- A filter leaves only a small part. "Documents of this customer" may be 2,000 of 50 million, and a scan of 2,000 is instant.
- You need the true result, for example to test an index.
- Data changes all the time, and an index would always be under construction.

An index brings approximate results, more memory, build time and settings. Do not accept this price before you need the speed.

### Common mistakes

- **`k` larger than the number of rows.** `argpartition` fails, also when `k` equals the number of rows. In these cases, simply sort all scores.
- **A Python loop over the rows.** It is many times slower than one matrix product.
- **Mixed types.** A `float64` query makes NumPy convert, which costs time and memory. Convert the query to `float32`.
- **Forgetting to normalize the query** when the stored vectors have length 1. For one query the order stays right, but the scores are no cosines, and a limit gives wrong results.

### Exercise

Write `search_limit(vectors, query, k, minimum)`. It returns the ids of at most `k` rows whose score is at least `minimum`, best first. It must work when `k` is larger than the number of rows.

### Solution

```python
import numpy as np


def search_limit(vectors, query, k, minimum):
    scores = vectors @ query
    order = np.argsort(-scores)[:k]
    return [int(i) for i in order if scores[i] >= minimum]


vectors = np.array([[1.0, 0.0], [0.8, 0.6], [0.0, 1.0]])
print(search_limit(vectors, np.array([1.0, 0.0]), k=10, minimum=0.5))
print(search_limit(vectors, np.array([-1.0, 0.0]), k=10, minimum=0.5))
```

Output:
```text
[0, 1]
[]
```

For a small table, a full sort is fine and has no problem with a large `k`. The second query returns an empty list, which is the honest answer when nothing is close.

### Key points

- Exact search is one matrix product and a partial sort.
- It is always right, and it is the measure for every approximate index.
- Memory speed decides the time: vectors times dimensions times 4 bytes must be read.
- Up to some hundred thousand vectors, or after a strong filter, you need no index.

### Questions

Question: How would you find the ten nearest of 50,000 vectors in Python without a database?
Answer: I keep the normalized vectors in one float32 matrix, multiply it by the query, take the ten best with argpartition and sort only these. It takes a few milliseconds. A Python loop over the rows would be many times slower.

Question: Why use argpartition instead of argsort?
Answer: A full sort orders all scores although only the best few are needed. argpartition moves the best k to the front in linear time, and then I sort only these. For large tables this saves much time.

Question: Why is exact search still important when you use an approximate index?
Answer: It gives the true neighbors, so I can measure which share of them the index finds. It is also the better choice when a filter leaves few rows or when the collection is small.

Question: What limits the speed of a brute force search over millions of vectors?
Answer: Mostly the reading of the vectors from memory, since the arithmetic itself is simple. So smaller numbers, fewer dimensions, more cores or a graphics card help, and so does an index that reads only a part.

## Records, chunks and keeping the index up to date
Tutorials insert vectors once and search. In real life, documents change, get deleted and belong to different users. This lesson shows what to store next to a vector and how to keep the collection in step with its source.

### What belongs in a record

| Field | Why |
|---|---|
| id | to update and delete, made from the source and not random |
| vector | for the search |
| source id and position | which document, which part |
| text or a link to it | to show the result, and to embed again later |
| hash of the text | to see whether it changed |
| model name and version | vectors of different models must not be mixed |
| fields for filters | owner, language, type, date |

The other fields next to the vector are called **metadata** or **payload**. Store as fields what you filter or show. Large files belong in a file store, with only a link in the record.

### Ids that can be computed

If each insert makes a new random id, running the import twice stores everything twice, and duplicates fill the search results. So compute the id from the source: `handbook.md#3` for the third part of the handbook. Then use **upsert**: insert if the id is new, replace if it exists. The import can now run again at any time without harm. Such an operation is called **idempotent**.

### Updating a document

A long text is stored in several parts, called **chunks**, each with its own vector. When the document changes, some parts change, some stay, and some disappear. Embedding costs time and money, so compute new vectors only for changed parts.

```python
import hashlib


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()[:8]


def plan(source, new_parts, stored):
    """stored: id -> hash, for all records in the collection"""
    wanted = {f"{source}#{n}": digest(t) for n, t in enumerate(new_parts)}
    mine = {i: h for i, h in stored.items() if i.startswith(source + "#")}
    return {
        "embed": sorted(i for i in wanted if mine.get(i) != wanted[i]),
        "keep": sorted(i for i in wanted if mine.get(i) == wanted[i]),
        "delete": sorted(mine.keys() - wanted.keys()),
    }


stored = {
    "handbook#0": digest("Refunds take five days."),
    "handbook#1": digest("Call us from 9 to 17."),
    "handbook#2": digest("Old rule about fax orders."),
    "faq#0": digest("Do you ship abroad? Yes."),
}
new = ["Refunds take three days.", "Call us from 9 to 17."]
for action, ids in plan("handbook", new, stored).items():
    print(action, ids)
```

Output:
```text
embed ['handbook#0']
keep ['handbook#1']
delete ['handbook#2']
```

The `delete` line is the one that people forget. Without it, the old rule about fax orders stays in the collection forever, and one day it is the best match. Note also that `faq#0` is not touched, because the plan looks only at records of this source.

If somebody inserts a paragraph at the top, all positions move, and every hash changes. For such documents, use an id made from the source and the hash of the text itself. Then unchanged paragraphs keep their id wherever they stand.

### Two systems, one truth

Usually the documents live in one database and the vectors in another. Both can get out of step: the document was saved, and then the program stopped before the vector was written. Solutions, from simple to strong:

1. **Nightly comparison.** List ids and hashes on both sides, and repair the difference. Do this in any case, as a safety net.
2. **Outbox.** In the same transaction as the document, write a row "document 17 changed". A worker reads these rows, embeds, writes the vector, and marks the row as done. If it crashes, it tries again, and upsert makes this harmless.
3. **One database.** With a vector column next to the text, one transaction covers both. The embedding itself is still computed outside, so there is a short time with an old vector, but nothing gets lost.

Never treat the vector collection as the only copy. It must be possible to delete it and build it again from the source.

### Deleting for real

When a person asks for deletion, their data must also leave the vectors. An embedding is not anonymous: from a vector, parts of the text can often be guessed. Many indexes only **mark** a record as deleted and remove it in a later cleanup. Know how long that takes in your system, and remember the backups.

### Rights

Put the groups that may see a document on every chunk, and filter by the groups of the signed-in user in each search. If rights change, the fields must be updated too, for all chunks. This is a common hole: the document is closed, but its chunks are still found.

### Batches

Insert in batches of some hundred records and not one by one, because each call has a fixed cost. Embed in batches too. If a batch fails, repeat it, with a pause that grows. Since ids are stable, a repeated batch does no harm.

### Exercise

An import job uses random ids and runs each night over all 10,000 documents. After a month, search results show the same passage many times. Explain it, and give two repairs.

### Solution

Each run inserted new records with new ids, so every passage is stored about 30 times, and the copies have equal vectors and take the first places. First repair: use ids computed from source and position, or from the text, and upsert, so that a second run replaces instead of adds. Second: compare hashes, embed only changed parts and delete the ids that no longer exist. The present collection should be rebuilt once from the source, because the old random ids cannot be matched.

### Key points

- Store id, source, text, hash, model name and filter fields next to the vector.
- Computed ids and upserts make imports safe to repeat.
- An update has three lists: embed, keep and delete.
- The source is the truth, and the vector collection must be rebuildable.
- Rights and deletions must reach every chunk.

### Questions

Question: What do you store next to a vector, and why?
Answer: A stable id, the source and position, the text or a link, a hash, the model name, and fields for filters such as owner and language. With these I can update only changed parts, delete, filter by rights, show results and embed again with a new model.

Question: Why should ids not be random?
Answer: With random ids, a repeated import adds duplicates, and I cannot find the old record to update or delete it. An id computed from the source and position, or from the content, makes the import idempotent.

Question: A deleted document still appears in the search. What are possible causes?
Answer: The delete reached the document store but not the vector collection, or only the first chunk was removed. Perhaps an event was lost. I delete by source id for all chunks, use an outbox for changes, and run a regular comparison that repairs differences.

Question: How do you keep a document database and a vector database consistent?
Answer: I write a change event in the same transaction as the document and let a worker compute and upsert the vectors, with retries. A nightly comparison of ids and hashes finds what was missed. If the relational database supports vectors, one system avoids most of the problem.
