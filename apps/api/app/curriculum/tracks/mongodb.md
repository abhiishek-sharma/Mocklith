---
title: MongoDB
group: data
summary: Model documents, index queries and run replica sets and shards with care.
aliases: Mongo, MongoDB Atlas
---

# Basic

## Documents and collections
MongoDB stores records as documents, which look like JSON and can hold nested objects and arrays. Documents live in collections. Each document has a unique `_id`, and MongoDB creates one if you leave it out. Data that you read together can sit in one document, so one read may replace a join. Documents in a collection may have different fields, which makes change easy but also lets mistakes in. You can attach validation rules to a collection so that bad documents are refused. One document can be at most 16 MB.

```javascript
db.orders.insertOne({
  customer: { name: "Mina", city: "Pune" },
  items: [
    { sku: "pen", qty: 2 },
    { sku: "book", qty: 1 }
  ],
  status: "paid"
});
db.orders.find({ "customer.city": "Pune" });
```

Question: MongoDB does not force every document to have the same fields. What does that make easier, and what is the risk?
Answer: It is easy to add fields or store records with different shapes without a migration. The risk is that typos and wrong types slip in, so use validation rules on the collection for the fields that matter.

## Querying arrays with elemMatch
A query is itself a document. Fields listed together must all match, and operators such as `$gt` and `$in` express other tests. Arrays need care. When you put two conditions on an array of objects with dotted names, different elements may satisfy them. Use `$elemMatch` when a single element must meet every condition. The second argument of `find` is a projection, which returns only the fields you need and saves network traffic.

```javascript
// May match when one item is a pen and another item has qty 5
db.orders.find({ "items.sku": "pen", "items.qty": { $gte: 5 } });

// One item must be a pen with qty 5 or more
db.orders.find(
  { items: { $elemMatch: { sku: "pen", qty: { $gte: 5 } } } },
  { status: 1 }
);
```

Question: Why can the first query return an order that has only one pen?
Answer: The two conditions are checked against the array as a whole, so one element can match the sku and a different element can match the quantity. With $elemMatch, the same element must meet both.

## Updating with operators
Update operators change part of a document on the server. `$set` writes fields, `$inc` adds to a number, `$push` appends to an array and `$unset` removes a field. Changing a value this way is safer than reading the document, editing it in your app and replacing the whole thing, because two such writers can erase each other's work. A change to one document is atomic, even when it touches several fields. With `upsert: true`, MongoDB creates the document if nothing matched. Two upserts can race, so put a unique index on the field you match by.

```javascript
db.products.updateOne(
  { sku: "pen" },
  {
    $inc: { stock: -1 },
    $set: { lastSoldAt: new Date() }
  },
  { upsert: false }
);
```

Question: Two servers sell the last few items at the same time. Why use $inc rather than reading the stock and writing back a new number?
Answer: $inc is applied to the current value on the server as one atomic step, so both sales are counted. With read and write back, both servers can start from the same number and one sale is lost.

# Intermediate

## Embed or reference
The main design choice is whether related data sits inside the document or in its own collection. Embed when the data belongs to the parent, is read with it and stays small, like the lines of an order. Reference by id when the data is shared by many parents, changes on its own or can grow without limit. An array that only grows, such as every event of a device, makes documents larger and slower to update until they reach the 16 MB limit. Copying a few fields for speed is fine, but then you must decide who updates the copies.

```javascript
db.posts.insertOne({
  _id: 1,
  title: "Water saving tips",
  author: { id: 9, name: "Mina" }
});
db.comments.insertOne({ postId: 1, text: "Very useful" });
db.comments.createIndex({ postId: 1 });
```

Question: Why are comments on a popular post usually kept in their own collection and not inside the post?
Answer: The number of comments has no limit, so the post document would keep growing, get slower to update and could reach the 16 MB limit. In their own collection they can be indexed and read one page at a time.

## Compound indexes and field order
Without a suitable index, MongoDB scans the whole collection. For an index on several fields, a good starting rule is equality, sort, range. First put the fields you match exactly, then the fields you sort by, then the fields you test with a range. This order lets MongoDB read the results already sorted, so it does not need to sort them in memory. Check with `explain("executionStats")`: `COLLSCAN` means a full scan, and examining far more documents than you return means the index is a poor fit.

```javascript
db.orders.createIndex({ status: 1, createdAt: -1, total: 1 });

db.orders
  .find({ status: "paid", total: { $gt: 100 } })
  .sort({ createdAt: -1 })
  .explain("executionStats");
```

Question: Why does the sort field usually go before the range field in a compound index?
Answer: Within one equality value, the index is then already ordered by the sort field, so no sort in memory is needed. If the range field came first, the matching entries would not be in sort order.

## The aggregation pipeline
An aggregation passes documents through a list of stages, and each stage works on the output of the one before. `$match` filters, `$group` combines, `$project` reshapes, `$sort` orders and `$lookup` joins another collection. Put `$match` first when you can, since a filter at the start can use an index and leaves less work for the rest. Once documents have been grouped, no index can help. `$lookup` needs an index on the joined field, and if nearly every query needs one, your data model may be fighting your queries.

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $unwind: "$items" },
  { $group: { _id: "$items.sku", sold: { $sum: "$items.qty" } } },
  { $sort: { sold: -1 } },
  { $limit: 5 }
]);
```

Question: Why should the $match stage come as early as possible in a pipeline?
Answer: At the start it can use an index, and it reduces how many documents every later stage must process. After a stage such as $group, the original indexes no longer apply.

# Advanced

## Write concern and read concern
A replica set has one primary that takes writes and secondaries that copy them. If the primary fails, the others elect a new one. Write concern says how many members must confirm a write. With `w: 1`, only the primary has it, so a failover can roll it back. With `w: "majority"`, an acknowledged write survives a normal failover. Read concern `"majority"` returns only data that will not be rolled back. Reading from secondaries can return old data because copying takes time. It is not a free way to scale: every secondary applies all the writes too.

```javascript
db.payments.insertOne(
  { orderId: 77, amount: 40 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
);

db.payments.find({ orderId: 77 }).readConcern("majority");
```

Question: A write with w: 1 was acknowledged and then disappeared after a failover. How did that happen?
Answer: Only the primary had the write when it confirmed it. The primary failed before any other member copied it, so the new primary never had it and the old one rolled it back. Majority write concern prevents this.

## Choosing a shard key
Sharding splits a collection across servers by the value of the shard key. A good key has many distinct values, spreads writes evenly and appears in most queries. A key that always rises, such as a timestamp, sends all new writes to one shard. A hashed key spreads them, but range queries on that field then go to every shard. A key with few values, such as country, creates chunks that cannot be split further. Queries that leave out the shard key are sent to all shards, and the slowest one sets the time. Changing the key later is possible but copies the data, so choose from your real queries.

```javascript
sh.shardCollection("shop.orders", { customerId: 1, orderId: 1 });

// Can go to the shard or shards that hold this customer
db.orders.find({ customerId: 42 });

// Must ask every shard
db.orders.find({ status: "late" });
```

Question: Why is a creation date alone a poor shard key for a collection with many inserts?
Answer: New dates are always the highest values, so all inserts land on the same shard while the others stay idle. A key that starts with something well spread, such as a customer id, shares the load.

## When to use transactions
Changes to one document are always atomic, so a good model often needs no transaction at all. When a business step must change several documents together, MongoDB supports transactions across documents, collections and shards. They are not free. They hold resources, can fail because another write touched the same document, and are ended by the server if they run too long, by default after 60 seconds. Drivers offer a `withTransaction` helper that retries temporary errors, so the code inside may run more than once and must not send emails or call other services.

```javascript
const session = client.startSession();
try {
  await session.withTransaction(async () => {
    await accounts.updateOne({ _id: 1 }, { $inc: { balance: -50 } }, { session });
    await accounts.updateOne({ _id: 2 }, { $inc: { balance: 50 } }, { session });
  });
} finally {
  await session.endSession();
}
```

Question: Why should you not send a confirmation email inside the function you pass to withTransaction?
Answer: The driver can run the function again after a temporary error, and the transaction can still fail at the end. The email could go out twice, or go out for a change that never happened, so send it after the commit.
