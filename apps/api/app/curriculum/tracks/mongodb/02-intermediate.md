---
title: Going further
level: intermediate
---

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

### Key points

- The number of comments has no limit, so the post document would keep growing, get slower to update and could reach the 16 MB limit.

### Questions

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

### Key points

- Within one equality value, the index is then already ordered by the sort field, so no sort in memory is needed.

### Questions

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

### Key points

- At the start it can use an index, and it reduces how many documents every later stage must process.

### Questions

Question: Why should the $match stage come as early as possible in a pipeline?
Answer: At the start it can use an index, and it reduces how many documents every later stage must process. After a stage such as $group, the original indexes no longer apply.
