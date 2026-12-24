---
title: The basics
level: basic
---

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

### Key points

- It is easy to add fields or store records with different shapes without a migration.

### Questions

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

### Key points

- The two conditions are checked against the array as a whole, so one element can match the sku and a different element can match the quantity.

### Questions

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

### Key points

- $inc is applied to the current value on the server as one atomic step, so both sales are counted.

### Questions

Question: Two servers sell the last few items at the same time. Why use $inc rather than reading the stock and writing back a new number?
Answer: $inc is applied to the current value on the server as one atomic step, so both sales are counted. With read and write back, both servers can start from the same number and one sale is lost.
