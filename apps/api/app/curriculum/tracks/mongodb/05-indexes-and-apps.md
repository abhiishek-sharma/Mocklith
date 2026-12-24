---
title: Indexes, query plans and applications
level: intermediate
---

## How indexes work and the ESR rule
Without an index, MongoDB must look at every document to find the ones you want. With 1,000 documents nobody notices. With 50 million, one such query keeps the disk busy for minutes and pushes useful data out of memory. An index is a sorted list of values with pointers to the documents, stored as a B-tree, so the server finds a value in a few steps.

### Creating and listing

```javascript
db.events.createIndex({ userId: 1 })
db.events.createIndex({ userId: 1, at: -1 }, { name: "user_time" })
db.events.getIndexes()
db.events.dropIndex("userId_1")
```

`1` means ascending and `-1` descending. Every collection has a unique index on `_id`, which you cannot drop. On a running system, an index build lets reads and writes go on, except for a short moment at the start and the end. It still costs work, so build large indexes at quiet times.

### Compound indexes

A **compound index** on `{ userId: 1, at: -1 }` is sorted by user, and for each user by time. It can serve:

- filters on `userId`
- filters on `userId` and `at`
- filters on `userId`, sorted by `at`

It cannot serve a filter on `at` alone, because the times are spread over all users. Only a **prefix** of the fields, beginning at the first, is useful. So an index on `{ userId: 1 }` is superfluous when you have this one.

For a single field, the direction does not matter, since the server can read the index backwards. For a sort on two fields, the directions must be the same as in the index, or all reversed. `{ userId: 1, at: -1 }` serves the sort `{ userId: -1, at: 1 }`, but not `{ userId: 1, at: 1 }`.

### Equality, sort, range

In which order should the fields stand? The rule is **ESR**.

1. **E**quality: fields that are compared with one exact value
2. **S**ort: the fields of the sort
3. **R**ange: fields with `$gt`, `$lt`, `$ne`, or a pattern

Take this query: events of the kind `buy` in a time range, sorted by user.

```javascript
db.events.find({ kind: "buy", at: { $gte: ISODate("2026-02-01") } })
  .sort({ userId: 1 })
```

By the rule, the index is `{ kind: 1, userId: 1, at: 1 }`. Why does the sort come before the range? The following program shows it with sorted lists.

```javascript
const events = [
  { kind: "buy", userId: 3, at: 5 }, { kind: "buy", userId: 1, at: 9 },
  { kind: "buy", userId: 2, at: 7 }, { kind: "buy", userId: 1, at: 2 },
];
const by = (...keys) => (a, b) =>
  keys.map(k => a[k] - b[k]).find(d => d !== 0) ?? 0;

const rangeFirst = [...events].sort(by("at", "userId")).filter(e => e.at >= 5);
const sortFirst = [...events].sort(by("userId", "at")).filter(e => e.at >= 5);
console.log("range first:", rangeFirst.map(e => e.userId).join(" "));
console.log("sort first: ", sortFirst.map(e => e.userId).join(" "));
```

Output:
```text
range first: 3 2 1
sort first:  1 2 3
```

With the range first, the matching entries come out in the order of time, and the server must collect and sort them all. With the sort field first, they come out sorted. The server passes over some entries outside of the range, but it can stop as soon as a `limit` is reached.

The rule is a good start and not a law. If the range is very selective, such as the last five minutes of ten years, and only a few documents remain, sorting them in memory is cheap. Then range before sort can be faster. Measure.

`$in` with a few values behaves like equality. If a sort follows, the server can merge several sorted runs. With hundreds of values it is more like a range.

### Covered queries

If the index contains all fields of the filter and of the projection, the server does not read the documents at all.

```javascript
db.events.find({ userId: 7 }, { _id: 0, at: 1 }).sort({ at: -1 }).limit(10)
```

The index `{ userId: 1, at: -1 }` covers this query. You must exclude `_id`, because it is not in the index. Covered queries are the fastest ones, since the index is small and usually in memory. An index over a list cannot cover a query that returns the list.

### Selectivity

An index helps when it cuts the candidates down strongly. An index on `status`, where 95 percent of documents have `done`, does little for `status: "done"`. For the 5 percent that are still open, a partial index is ideal, as the next lesson shows.

### The price of an index

Each insert must add an entry to every index, and each update of an indexed field must move one. Indexes also compete for memory. If the most used indexes do not fit into memory, each search reads from disk, and everything gets slow. `db.events.stats().indexSizes` shows how large they are. Find useless ones with:

```javascript
db.events.aggregate([{ $indexStats: {} }])
```

It lists how often each index was used since the server started. Ask every member of a replica set, since a secondary may serve other queries. Before you drop one, hide it: `db.events.hideIndex("user_time")`. The planner ignores a hidden index, but the server keeps it up to date, so `unhideIndex` brings it back at once.

### Exercise

These queries run very often on `tickets`:

1. `find({ team: "A", state: "open" }).sort({ priority: -1 })`
2. `find({ team: "A", state: "open", dueOn: { $lt: today } })`
3. `find({ team: "A" }).sort({ createdAt: -1 }).limit(50)`

Propose the indexes.

### Solution

`{ team: 1, state: 1, priority: -1 }` for the first: two equalities, then the sort. `{ team: 1, state: 1, dueOn: 1 }` for the second: two equalities, then the range. `{ team: 1, createdAt: -1 }` for the third. The second query could also use the first index and check `dueOn` on the documents. If a team has only some hundred open tickets, that is good enough, and you save an index.

### Key points

- A compound index works from its first field on, without a hole.
- Order the fields: equality, sort, range.
- A covered query reads only the index, and needs `_id: 0` in most cases.
- Every index makes writes slower and needs memory, so remove unused ones after hiding them.

### Questions

Question: What is the ESR rule?
Answer: A guide for the field order in a compound index: first the fields with an equality condition, then the sort fields, then the fields with a range. So the matching entries come out already sorted, and the server needs no sort in memory and can stop early at a limit.

Question: Can an index on { a: 1, b: 1 } serve a query on b alone?
Answer: Not efficiently. The entries are sorted by a first, so equal values of b are spread over the whole index. The query needs an index that begins with b.

Question: What is a covered query?
Answer: A query whose filter and returned fields are all in one index, so the server never fetches the documents. In explain, totalDocsExamined is 0. The projection usually must exclude _id.

Question: How do you remove an index safely in production?
Answer: Look at $indexStats on all members over a long enough period. Then hide the index and watch the slow queries for some days. If nothing gets worse, drop it. If something does, unhide it, which takes effect immediately.

## Multikey, partial, TTL, text and other indexes
The normal index covers most needs. For lists, for temporary data, for words and for places on a map, MongoDB has special kinds and options.

### Multikey indexes on lists

If you index a field that holds a list, the index gets one entry per element. MongoDB does this by itself and calls it a **multikey index**.

```javascript
db.products.createIndex({ tags: 1 })
db.orders.createIndex({ "items.sku": 1 })
```

Two limits follow. In a compound index, at most one of the fields may be a list in any document, because the number of combinations would explode. And long lists make large indexes: a list with 1,000 elements creates 1,000 entries for one document.

### Unique indexes

```javascript
db.users.createIndex({ email: 1 }, { unique: true })
```

A missing field counts as `null`. So two users without an e-mail address already violate this index. If the field is optional, combine unique with a partial index:

```javascript
db.users.createIndex(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string" } } }
)
```

A unique index checks between documents. It does not prevent the same value twice within the list of one document.

### Partial and sparse indexes

A **partial index** contains only documents that match a condition. It is small, and only writes to those documents pay for it.

```javascript
db.jobs.createIndex(
  { runAfter: 1 },
  { partialFilterExpression: { state: "ready" } }
)
db.jobs.find({ state: "ready", runAfter: { $lte: new Date() } })
```

The planner uses it only if the query surely stays inside the condition. So the query must contain `state: "ready"`. The conditions can use equality, `$exists: true`, `$gt` and its relatives, `$type`, `$and`, `$or` and `$in`, but not negations such as `$ne`. The older option `sparse: true` leaves out documents without the field. Partial indexes can do the same and more.

### TTL: documents that delete themselves

```javascript
db.sessions.createIndex({ lastSeen: 1 }, { expireAfterSeconds: 3600 })
db.codes.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
```

A background task removes documents when the date is older than the given number of seconds. In the second form, each document names its own end. The task runs about once a minute, and under load the deletion can take longer. So a session can still exist a few minutes after its end. If that matters, check the time in the query as well. The field must be a real date. With a text, nothing is ever deleted, and there is no error.

### Case and language: collation

```javascript
db.users.createIndex(
  { name: 1 },
  { collation: { locale: "en", strength: 2 } }
)
db.users.find({ name: "mina" }).collation({ locale: "en", strength: 2 })
```

With strength 2, upper and lower case are equal. The query must name the same collation, otherwise the index is not used. You can also give the whole collection a default collation when you create it.

### Text search

```javascript
db.articles.createIndex({ title: "text", body: "text" }, { weights: { title: 5 } })
db.articles.find(
  { $text: { $search: "garden -winter \"dry soil\"" } },
  { score: { $meta: "textScore" } }
).sort({ score: { $meta: "textScore" } })
```

The text index knows word stems for some languages, so `garden` finds `gardens`. `-winter` excludes a word, and escaped quotes mark a phrase. A collection can have only one text index. It has no tolerance for typing errors and no suggestions while you type. For a real search page, use a search engine, such as the one that is built into Atlas, which is queried with a `$search` stage.

### Places on a map

```javascript
db.shops.createIndex({ place: "2dsphere" })
db.shops.insertOne({
  name: "North store", place: { type: "Point", coordinates: [73.85, 18.52] }
})
db.shops.find({ place: { $near: {
  $geometry: { type: "Point", coordinates: [73.86, 18.53] },
  $maxDistance: 5000
} } })
```

The form is GeoJSON, with the **longitude first**. Mixing up the two numbers is the usual error. `$near` sorts by distance in meters. `$geoWithin` finds everything in an area, and the stage `$geoNear` gives you the distance as a field.

### Hashed and wildcard

`{ userId: "hashed" }` indexes a hash of the value. It serves only equality, and is used mainly for spreading data in a sharded cluster. `{ "details.$**": 1 }` indexes all fields below `details`, for data whose field names you do not know. Each query uses it for one field.

### Overview

| Kind | Use |
|---|---|
| single, compound | nearly everything |
| multikey | fields with lists, automatic |
| unique | no duplicates |
| partial | only a part of the documents matters |
| TTL | delete after a time |
| text, 2dsphere | words, places |
| hashed | sharding |
| wildcard | unknown field names |

### Exercise

Users log in with a code that is sent by e-mail. A code is valid for 10 minutes. A user has at most one active code. Design the collection and its indexes.

### Solution

```javascript
db.loginCodes.createIndex({ userId: 1 }, { unique: true })
db.loginCodes.createIndex({ createdAt: 1 }, { expireAfterSeconds: 600 })

db.loginCodes.updateOne(
  { userId: 7 },
  { $set: { codeHash: "...", createdAt: new Date(), tries: 0 } },
  { upsert: true }
)
```

The unique index makes a new code replace the old one. The TTL index cleans up. Since the deletion may come late, the check must also compare the time: `createdAt: { $gt: new Date(Date.now() - 600000) }`. `tries` limits guessing, and only a hash of the code is stored.

### Key points

- An index on a list has an entry for each element, and a compound index can contain only one list.
- Partial indexes are small, but the query must contain their condition.
- TTL deletion happens about once a minute, so also check the time in the query.
- GeoJSON puts the longitude first.

### Questions

Question: What is a multikey index?
Answer: An index on a field that contains arrays. MongoDB stores one entry for each element, so a query for a single value finds the document quickly. In a compound index only one of the indexed fields may be an array per document, and long arrays make the index large.

Question: Why does a unique index on an optional field cause problems?
Answer: Documents without the field are indexed with null, so only one of them can exist. Use a partial index with a condition such as $type: "string", so that only documents that have the field are checked.

Question: A TTL index does not delete anything. What could be wrong?
Answer: The field may hold a string or a number and not a date. Or the documents are in a list form without a date, the index is a compound one, or the time has not passed yet. The background task also runs only about once a minute.

Question: When do you choose a partial index?
Answer: When queries always look at a small part of the documents, such as open orders or active users. The index is smaller, fits into memory, and most writes do not touch it. The query must include the filter condition, or the planner cannot use it.

## Reading explain and finding slow queries
You have created an index. Is it used? Is it the right one? Do not guess. `explain` shows what the server did, and the profiler shows which queries deserve your attention.

### Running explain

```javascript
db.events.find({ userId: 7, kind: "buy" }).sort({ at: -1 })
  .explain("executionStats")
```

There are three levels. `queryPlanner`, the default, shows the chosen plan without running it. `executionStats` runs the winning plan and counts. `allPlansExecution` also shows the numbers of the plans that lost.

The answer is long. Look at these parts. Without a fitting index, you see something like this:

```javascript
winningPlan: {
  stage: "SORT", sortPattern: { at: -1 },
  inputStage: {
    stage: "COLLSCAN", direction: "forward",
    filter: { $and: [{ kind: { $eq: "buy" } }, { userId: { $eq: 7 } }] }
  }
}
executionStats: { nReturned: 0, executionTimeMillis: 41,
                  totalKeysExamined: 0, totalDocsExamined: 100000 }
```

Read a plan from the inside to the outside. The innermost stage delivers documents to the one above it. Here the server read all 100,000 documents, and none matched.

| Stage | Means |
|---|---|
| COLLSCAN | reads the whole collection |
| IXSCAN | reads a part of an index |
| FETCH | gets the documents for index entries |
| SORT | sorts in memory |
| PROJECTION_COVERED | answers from the index alone |
| COUNT_SCAN | counts in the index |
| LIMIT, SKIP | cuts |

### The three numbers

- `nReturned`: how many documents came out
- `totalKeysExamined`: how many index entries were read
- `totalDocsExamined`: how many documents were read

In the best case, all three are about equal, or the documents are 0 for a covered query. If 20 documents are returned and 80,000 examined, the index is missing or does not fit.

Suppose that you add an index on `{ userId: 1 }`. The plan becomes SORT over FETCH over IXSCAN, and 20 keys and 20 documents are read. That is good already. With `{ userId: 1, kind: 1, at: -1 }`, the SORT disappears too, and the filter on `kind` is part of the index search.

Look at `indexBounds` in the IXSCAN stage:

```javascript
indexBounds: {
  userId: ["[7, 7]"], kind: ["[\"buy\", \"buy\"]"], at: ["[MaxKey, MinKey]"]
}
```

`[7, 7]` is an exact point. `[MaxKey, MinKey]` means that this field did not limit anything. If the first field shows the full range, the index is walked through completely, which is hardly better than a COLLSCAN.

### How the planner decides

For one query, several indexes may be possible. MongoDB lets the candidate plans run side by side for a short trial, and takes the one that delivers results with the least work. It stores the winner in the **plan cache** under the shape of the query. For later queries of the same shape, it uses this plan, and tries again if the plan needs far more work than expected.

This explains a strange effect. A query of the same shape can be fast for one value and slow for another, because the plan was chosen for a different value. `db.events.getPlanCache().clear()` removes the stored plans. `hint({ userId: 1 })` forces an index, which is useful for comparing. In the code, use it only when there is no better way.

### Finding the slow ones

The server logs every operation that takes longer than 100 milliseconds. Such a line contains `"planSummary"`, `"docsExamined"` and `"nreturned"`. The **profiler** stores the same information in a collection.

```javascript
db.setProfilingLevel(1, { slowms: 50 })
db.system.profile.find({ docsExamined: { $gt: 10000 } })
  .sort({ ts: -1 }).limit(5)
db.setProfilingLevel(0)
```

Level 1 records slow operations, level 2 all of them, which costs too much in production. `system.profile` is a **capped collection**: it has a fixed size, and new entries replace the oldest.

For what is happening right now:

```javascript
db.currentOp({ active: true, secs_running: { $gt: 5 } })
db.killOp(123456)
```

Protect your pages with a limit: `find({...}).maxTimeMS(2000)` ends a query after two seconds with an error.

### Frequent causes

1. **No index, or the wrong field order.** See ESR.
2. **A function or pattern on the field.** `/shop/i` or `$where` cannot jump into an index. `$where` runs JavaScript for each document, so avoid it.
3. **`$ne` and `$nin`.** They match nearly everything, so an index does not help much.
4. **`$or` with one branch without an index.** Then the whole query is a COLLSCAN. Each branch needs its own index.
5. **Fetching too much.** 5,000 large documents for a list with titles. Use a projection and a limit.
6. **Many small queries.** A loop with 500 queries of 1 ms is half a second. Use `$in`.

### Exercise

`explain` shows: `nReturned: 50`, `totalKeysExamined: 120000`, `totalDocsExamined: 50`, stages LIMIT, FETCH, IXSCAN with the index `{ at: -1, userId: 1 }`. The query is `find({ userId: 7 }).sort({ at: -1 }).limit(50)`. What happens, and how do you improve it?

### Solution

The index is sorted by time, so the server walks through 120,000 entries from the newest backwards and checks `userId` in each until 50 are found. It avoids the sort and reads few documents, but too many keys. For a user without recent events, it would read the complete index. `{ userId: 1, at: -1 }` puts the equality first. Then exactly 50 keys and 50 documents are read.

### Key points

- Use `explain("executionStats")` and compare returned with examined.
- `COLLSCAN` and `SORT` on large data are the first things to remove.
- `indexBounds` shows how well each field of the index was used.
- The profiler and the log find the queries that matter.

### Questions

Question: Which numbers in explain do you look at first?
Answer: nReturned, totalKeysExamined and totalDocsExamined. They should be close to each other. If far more documents are examined than returned, an index is missing or does not fit. Then I look at the stages for COLLSCAN and SORT.

Question: What does a FETCH stage above an IXSCAN mean?
Answer: The server found entries in the index and then read the full documents for them, to check remaining conditions or to return fields that are not in the index. Without it the query is covered.

Question: How does MongoDB choose between several possible indexes?
Answer: It runs the candidate plans for a short trial and takes the one that produces results with the least work. The plan is cached for the query shape and is evaluated again when it performs much worse than before, or when indexes change.

Question: A query with $or is slow although two of its three branches have an index. Why?
Answer: The branch without an index needs a full collection scan, and since that reads everything anyway, the server scans once for the whole query. Every branch of an $or needs an index that fits it.

## MongoDB from an application: drivers and change streams
An application does not use the shell but a **driver**, a library for its language. The driver does more than send queries. It keeps connections, finds the primary, repeats failed operations. This lesson uses Python with PyMongo. The ideas are the same in all languages.

### One client for the whole program

```python
from bson.decimal128 import Decimal128
from pymongo import MongoClient

client = MongoClient(
    get_mongo_url(),
    maxPoolSize=50,
    serverSelectionTimeoutMS=5000,
    timeoutMS=10000,
)
orders = client.shop.orders

result = orders.insert_one({"customer": "Mina", "total": Decimal128("54.00")})
print(result.inserted_id)
for order in orders.find({"customer": "Mina"}, {"total": 1}).limit(20):
    print(order["_id"], order["total"])
```

`get_mongo_url` stands for your way to read the connection string from the environment. Create **one** `MongoClient` when the program starts, and use it everywhere. It is safe for many threads and contains a **connection pool**. The most common mistake is a new client for each request. Each one opens connections again, with encryption and login, and the server soon has thousands of them. In serverless functions, keep the client outside of the function that handles the request, so that it survives between calls.

The pool has at most 100 connections per server by default (`maxPoolSize`). When all are busy, an operation waits. With 40 processes and a pool of 100, the database can see 4,000 connections, so choose the number for the whole system.

### Time limits

`serverSelectionTimeoutMS` is how long the driver searches for a suitable server, 30 seconds by default. During an election there is no primary for some seconds, so do not set it below about 5 seconds. `timeoutMS` limits an operation as a whole, including repeats. Without any limit, a stuck query can block a thread for a very long time.

### Automatic repeats

Drivers use **retryable writes** by default. If the connection breaks during an insert, the driver sends it once more with the same number, and the server recognizes the number and does not execute it twice. This works for operations on single documents and for bulk writes made of them, not for `updateMany` and `deleteMany`. Reads are repeated too. If the second try fails, your code gets the error.

### Errors that you should handle

| Error | Meaning | Reaction |
|---|---|---|
| `DuplicateKeyError` (11000) | a unique index refused the value | tell the user, or read the existing document |
| `ServerSelectionTimeoutError` | no suitable server found | network, address, access list; try later |
| `WriteConcernError` | written, but not confirmed in time | the write may survive, so check before you repeat |
| `ExecutionTimeout` | took longer than allowed | look at the query |

### Injection exists here too

There is no SQL to inject, but there are operators. Suppose that a login reads JSON from the request:

```python
def find_user(users, body):
    return users.find_one({"name": body["name"], "pin": body["pin"]})
```

If someone sends `{"name": "mina", "pin": {"$ne": null}}`, the filter means "any pin". The attacker is logged in. The cure is to check the types before you use the input:

```python
def clean_text(value, limit=100):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError("text expected")
    return value


for value in ("4711", {"$ne": None}):
    try:
        print("ok", clean_text(value))
    except ValueError as error:
        print("refused:", error)
```

Output:
```text
ok 4711
refused: text expected
```

Validate each request with a schema library, and never pass a complete object from the request as a filter. Store only hashes of secrets, too.

### Mapping libraries

Libraries such as Mongoose (Node.js), Beanie (Python) or Spring Data (Java) add classes, defaults and checks. They are convenient. Know what they cost: complete documents are loaded where a projection would do, and a function such as `populate` hides additional queries. In Mongoose, `lean()` returns plain objects and saves much time in lists.

### Change streams

Another part of the system wants to know when an order is paid. It could ask every second. Better: it listens.

```python
def watch_paid_orders(orders, state):
    pipeline = [
        {"$match": {
            "operationType": "update",
            "updateDescription.updatedFields.status": "paid",
        }}
    ]
    options = {"full_document": "updateLookup"}
    if state.token:
        options["resume_after"] = state.token
    with orders.watch(pipeline, **options) as stream:
        for change in stream:
            send_receipt(change["fullDocument"])
            state.save(stream.resume_token)
```

A **change stream** delivers each change in order, after a majority of the servers has it. It needs a replica set. An event contains `operationType`, the key of the document, and the changed fields. With `updateLookup`, you also get the current document, which may already be newer than this change.

Each event has a **resume token**. Save it after your work is done. After a restart, the stream continues behind this token, and nothing is lost. If the program stops between the work and the saving, one event comes twice, so the work must tolerate that. The history is limited by the size of the oplog, which the next chapter explains. If the program was off for too long, the token is no longer valid, and you must start with a full read.

### Exercise

A web service creates a `MongoClient` inside each request handler. Under load, the database reports 12,000 connections, and the requests take 300 ms longer than the query. Explain and fix it.

### Solution

Each request opens new connections, which takes several round trips for the network, the encryption and the login. That is the additional time. The clients are not closed in time, so connections pile up. Create the client once at the start of the process and share it. With 20 processes and `maxPoolSize=50`, there can be at most 1,000 connections per server, and in normal operation there are far fewer.

### Key points

- Create one client per process. It contains the pool.
- Set time limits, but allow some seconds for an election.
- Check the type of every input, because an object in a filter can be an operator.
- Change streams deliver changes in order, and a resume token continues after a restart.

### Questions

Question: Why should an application create only one MongoClient?
Answer: The client contains the connection pool, watches the servers and is safe for threads. A client per request opens new connections each time, which costs round trips and can exhaust the server. One per process reuses the connections.

Question: How can a MongoDB query be injected, and how do you prevent it?
Answer: If user input is used in a filter without checking its type, an attacker can send an object with an operator such as { "$ne": null }, and the condition matches everything. Check that values are strings or numbers, for example with a schema library, and never use a raw request body as a filter.

Question: What are retryable writes?
Answer: If a network error or an election interrupts a single document write, the driver sends it once more with the same transaction number. The server knows whether it has already applied that number, so the write happens only once. It does not cover updateMany and deleteMany.

Question: What is a change stream, and how do you make sure that you miss nothing?
Answer: It is a cursor that delivers the changes of a collection, a database or a cluster in order. Save the resume token after processing each event, and continue from it after a restart. Processing must tolerate a repeated event, and the program must return before the oplog has removed the old entries.
