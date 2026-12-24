---
title: MongoDB interview preparation
level: advanced
---

## Quick review, surprising facts and scenario questions
A MongoDB interview usually has three parts: concepts, a small query or pipeline, and a design question. This lesson collects what you must be able to say without thinking, and then trains the design and trouble questions as exercises. Answer each one aloud before you read the solution.

### How to answer

Give the direct answer, then the reason, then an example or a cost. For "Why embed?": "Because one read brings everything, and one update is atomic. I do it when the list is limited, like the lines of an order. For something unlimited, such as comments, I use an own collection." Then stop.

In a design question, ask first: which operations, how often, how much data, how old may a read be? Say which query drives your model. A candidate who draws documents before asking for the queries has missed the main point of MongoDB.

### The sentences to remember

| Topic | One sentence |
|---|---|
| Model | store together what is used together, and never let a list grow without limit |
| Atomicity | one document is always atomic, several need a transaction |
| Index | equality, sort, range; only a prefix of a compound index is useful |
| explain | compare returned with examined, look for COLLSCAN and SORT |
| Pipeline | filter first, join last, save results with `$merge` |
| Replica set | majority of votes elects the primary, so use three members |
| Write concern | `majority` survives a failover |
| Read concern | says whether data that may be rolled back can be seen |
| Sharding | many values, even spread, part of the main queries |
| Cache | trouble begins when the working set no longer fits |

### Facts that surprise people

**A field that is missing equals null in a filter.** `{ a: null }` finds both.

**`$ne` finds documents without the field.**

**Two conditions on a list can be met by two different elements.** Use `$elemMatch`.

**Inner documents compare with the order of their fields.** `{ a: 1, b: 2 }` is not equal to `{ b: 2, a: 1 }`.

**An insert into a mistyped collection works.** It creates the collection.

**`updateMany` is not atomic as a whole**, only for each document.

**A unique index allows only one document without the field**, unless it is partial.

**TTL deletes late**, up to a minute or more after the time.

**An error of `wtimeout` does not undo the write.**

**`skip` reads everything that it skips.**

**A view is not faster than its pipeline.**

### Compared with a relational database

Do not say that MongoDB is "faster" or "has no schema". Say this.

| Point | MongoDB | Relational |
|---|---|---|
| Unit | document with nested data | rows in several tables |
| Relations | embedded, or a reference without a check | foreign keys, joins |
| Schema | flexible, with optional validation | fixed, changed by migration |
| Transactions | one document always, several possible | the normal way |
| Growth | sharding is built in | mostly replicas and larger machines |
| Free questions | possible, but designed queries are better | very strong |

A good closing sentence: "If the data is read as whole things and the shape varies, I take MongoDB. If many tables are combined in ways I cannot foresee, I take a relational database. Both can do the other's work to a degree."

### What a pipeline task tests

They want to see that you filter early, know when `$unwind` multiplies documents, compute per document before you group, and handle ties and missing values. Say aloud what a document looks like after each stage. If you do not remember the exact name of an operator, say what it does and go on.

Here is the kind of remark that helps:

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },             // still one document per order
  { $unwind: "$items" },                     // now one per line
  { $group: { _id: "$items.sku",             // now one per product
              pieces: { $sum: "$items.qty" } } }
])
```

### Exercise

Query task. A collection `reviews` has `{ bookId, stars, text, at }`. Return the three books with the best average, but only books with at least 10 reviews. Show the title from `books`. Which index helps?

### Solution

```javascript
db.reviews.aggregate([
  { $group: { _id: "$bookId", n: { $sum: 1 }, average: { $avg: "$stars" } } },
  { $match: { n: { $gte: 10 } } },
  { $sort: { average: -1, n: -1 } },
  { $limit: 3 },
  { $lookup: { from: "books", localField: "_id",
               foreignField: "_id", as: "book" } },
  { $project: { _id: 0, title: { $first: "$book.title" }, n: 1,
                average: { $round: ["$average", 1] } } }
])
```

The join comes last and runs only three times. The sort uses `n` to break ties, and rounding happens only at the end, so that 4.44 and 4.36 are not treated as equal. All reviews must be read. An index on `{ bookId: 1, stars: 1 }` can cover the group, so that the texts are not loaded. If the page is popular, keep `ratingCount` and `ratingSum` in the book, and no pipeline is needed.

### Exercise

Design task. Model a shopping cart and the order that follows. Carts change often and are forgotten after 14 days. Prices can change while something lies in the cart. Orders must be exact forever.

### Solution

A cart is one document per user with `_id: userId` and a list of `{ sku, qty, addedAt }`. It holds no price, or only one for display, since the current price is read from the products at checkout. A TTL index on `updatedAt` with 14 days removes old carts. Changes use `$inc` with the positional operator.

At checkout, the application reads the products, calculates, and creates an order with copies of name and price for each line, the address and the total as `Decimal128`. The order gets an id that the browser created, so that a double click cannot create two. The stock is lowered with a condition for each product. Because order and stock are different documents, I would use a short transaction, or first insert the order as `pending`, reserve the stock, and then confirm. The cart is deleted afterwards. If that fails, no harm is done.

### Exercise

Trouble task. Since this morning, all pages are slow. The database shows high disk reads, the cache is full, and `currentOp` lists many queries on `messages` with `planSummary: COLLSCAN`. What do you do, in which order?

### Solution

First limit the damage. The full scans push useful data out of the cache, and so slow down everything else. Stop them with `killOp`, and switch off the feature that sends them, if possible. Then find the query shape in the log or profiler. Something changed this morning: a new release with a new filter, or an index that was dropped. If an index is missing, create it. The build itself needs disk reads, so do it after the scans have stopped. Afterwards the cache fills with useful data again by itself. For the future: run `explain` for new queries in the tests, set `maxTimeMS` in the application, and add an alarm on the ratio of examined to returned documents.

### Exercise

Failure task. In a replica set over three zones, the primary is cut off from the network for 40 seconds, but its clients in the same zone can still reach it. What happens to writes in this time with `w: 1`, and with `w: "majority"`?

### Solution

For about 10 seconds the old primary still believes that it is in charge. Then it notices that it cannot reach a majority and steps down. The other two elect a new primary. So there may be a short time with two members that both consider themselves primary. A write with `w: 1` to the old one is confirmed in these seconds, and is rolled back when the member returns. A write with `majority` is not confirmed there, since no second member answers. The client gets an error or a timeout, and the driver repeats it on the new primary. Therefore only `majority` keeps its promise.

### Key points

- Ask for the queries and their frequency before you design documents.
- Know the surprising rules for null, lists and unique indexes.
- In trouble, first stop the damage, then look for what changed.
- Name the cost of every choice, such as old copies or slower writes.

### Questions

Question: When would you not choose MongoDB?
Answer: When the data is strongly connected and is queried in many ways that nobody can foresee, when most operations change many records under strict rules, or when the team depends on SQL tools. Also for heavy analysis over all data, where a column store is better.

Question: How does MongoDB scale, and what does each method give you?
Answer: Replica sets give safety and more copies for reads that may be slightly old. Sharding divides the data and gives more storage and more writes. Before both, better indexes, a better schema and more memory usually bring the most.

Question: What is the first thing you look at when a query is slow?
Answer: explain with executionStats. I compare nReturned with the examined keys and documents and look for COLLSCAN and SORT. Then I check whether an index by the ESR rule exists, whether the query returns more than needed, and whether the data fits in memory.

Question: You inherit a database in which one field has numbers in some documents and texts in others. How do you proceed?
Answer: Count the types with a $group on $type. Find the code that writes the wrong type and correct it first. Then convert the old values in batches, with $convert and a rule for values that cannot be converted. Finally add a validator, so that it cannot happen again.

Question: How do you handle a list inside a document that has begun to grow without limit?
Answer: Move the elements into their own collection with a reference and an index. Keep only the last few and a count in the parent. Migrate in steps: write to both, copy the old elements in batches, switch the reads, and then cut the list with $slice.
