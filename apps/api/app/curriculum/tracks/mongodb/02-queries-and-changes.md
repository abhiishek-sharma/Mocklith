---
title: Finding and changing documents
level: basic
---

## Filters, projections, sorting and cursors
A query in MongoDB is itself a document. That feels strange for an hour and natural after that. This lesson shows how to express conditions and how to get exactly the fields, the order and the number of results that you need.

### Equality and comparison

```javascript
db.products.find({ stock: 0 })
db.products.find({ price: { $gte: 10, $lte: 40 } })
db.products.find({ sku: { $in: ["pen", "bag"] } })
```

Several conditions in one document must **all** be true. The second query finds the lamp and the pen set.

| Operator | Means |
|---|---|
| `$eq`, `$ne` | equal, not equal |
| `$gt`, `$gte`, `$lt`, `$lte` | greater, greater or equal, less, less or equal |
| `$in`, `$nin` | one of a list, none of a list |
| `$exists` | the field is there, or not |
| `$type` | the field has this BSON type |
| `$regex` | the text matches a pattern |
| `$and`, `$or`, `$nor`, `$not` | combine conditions |
| `$expr` | compare fields of the same document |

### Combining conditions

```javascript
db.orders.find({
  city: "Pune",
  $or: [{ status: "open" }, { day: { $gte: ISODate("2026-04-01") } }]
})
```

This finds the orders 103 and 104. The city must be Pune **and** one of the two conditions in `$or` must be true.

A common trap comes from JavaScript. A document cannot have the same key twice, so in `{ price: { $gt: 5 }, price: { $lt: 20 } }` the second silently replaces the first. Put both into one object, `{ price: { $gt: 5, $lt: 20 } }`, or use `$and` with a list.

To compare two fields, use `$expr`: `{ $expr: { $lt: ["$stock", "$minimum"] } }`. The `$` before a name means "the value of this field".

### Missing fields and null

`{ size: null }` matches documents where `size` is `null` **and** documents that do not have the field at all. If you need only one of them:

```javascript
db.products.find({ size: { $exists: false } })
db.products.find({ size: { $type: "null" } })
```

The first finds the notebook and the pen set. Also note that `{ status: { $ne: "paid" } }` finds documents without a status, because a missing field is not equal to `"paid"`. This is different from SQL, where a comparison with `NULL` is never true.

### Text patterns

`{ name: /^Desk/ }` finds names that begin with `Desk`. A pattern anchored at the start and sensitive to case can use an index well. `/lamp/i` cannot, and reads all index entries or all documents. For a search that ignores case, use an index with a **collation**, or store a lower case copy. Never build a pattern from user input without escaping it.

### Projection

```javascript
db.orders.find({ status: "paid" }, { customer: 1, "items.sku": 1 })
db.orders.find({ status: "paid" }, { items: 0 })
```

Name the fields that you want with `1`, or those that you do not want with `0`, but do not mix the two. The only exception is `_id`, which comes along unless you write `_id: 0`. A projection saves network and memory, and it can let the server answer from an index alone.

### Sorting and limiting

```javascript
db.products.find().sort({ price: -1, _id: 1 }).limit(2)
```

This gives the backpack and the lamp. `1` sorts upward, `-1` downward. Add `_id` at the end when values can be equal. Otherwise the order among equals is not fixed, and a page can repeat or skip documents.

`skip(20).limit(10)` gives the third page. The server still walks through all skipped entries, so page 5000 is slow. For long lists, remember the last value and continue from there:

```javascript
db.events.find({
  $or: [
    { at: { $lt: lastAt } },
    { at: lastAt, _id: { $lt: lastId } }
  ]
}).sort({ at: -1, _id: -1 }).limit(20)
```

`lastAt` and `lastId` come from the last document of the previous page. With an index on `{ at: -1, _id: -1 }`, every page is equally fast.

Without an index for the sort, the server must sort in memory. It allows 100 MB for this and then writes to temporary files.

### How a cursor works

The server sends the first batch, up to 101 documents, and keeps the cursor open. When your program needs more, the driver asks for the next batch of up to 16 MB. An idle cursor is closed by the server after 10 minutes. If you do slow work for each document, use small batches with `batchSize`, or collect ids first.

A cursor is not a snapshot. If others change documents while you read, you may miss a document or see one twice, when a change moves it in the index. If you need a stable picture, read with the read concern `snapshot`, which a later chapter explains.

### Counting and distinct values

`countDocuments(filter)` really counts. `estimatedDocumentCount()` reads a number from the metadata and is immediate, but takes no filter. `db.orders.distinct("city")` returns `["Cairo", "Pune"]`.

### Exercise

Write a query for `products`: price below 50, in stock, sorted by the largest stock first, and only `name` and `stock`. Then explain why `{ price: { $lt: 50 }, stock: { $ne: 0 } }` could return a product without a field `stock`.

### Solution

```javascript
db.products
  .find({ price: { $lt: 50 }, stock: { $gt: 0 } }, { _id: 0, name: 1, stock: 1 })
  .sort({ stock: -1 })
```

The result is the notebook (200) and the lamp (12). `$ne: 0` is true for a missing field, because a missing value is not equal to 0. `$gt: 0` needs a number, so it does not match.

### Key points

- Conditions in one document are combined with "and". Use `$or` for alternatives.
- Do not repeat a key in a filter, because the last one wins.
- `null` matches missing fields too, and `$ne` also finds missing fields.
- Replace a large `skip` with a condition on the last seen key.

### Questions

Question: What does the filter { email: null } match?
Answer: Documents where email is null, and documents that have no field email. To find only missing fields use $exists: false, and to find only real nulls use $type: "null".

Question: Why is skip slow for high page numbers?
Answer: The server walks through all skipped entries before it returns the first result. Its work grows with the page number. Range based paging uses the last sort key and _id of the previous page as a filter, so an index leads directly to the start.

Question: How do you write "price above 5 and below 20"?
Answer: Put both operators in one object: { price: { $gt: 5, $lt: 20 } }. If you write the key price twice, JavaScript keeps only the last one, and the first condition is lost without an error.

Question: What is the difference between countDocuments and estimatedDocumentCount?
Answer: countDocuments runs the filter and counts the matching documents or index entries, so it is exact and can be slow. estimatedDocumentCount returns the number from the collection's metadata. It is fast, cannot filter, and can be wrong after a crash or in a sharded cluster.

## Querying nested documents and arrays
Real documents contain other documents and lists. Their queries follow a few rules that differ from what you expect at first. Most wrong results in MongoDB come from the rules for arrays.

### Fields inside documents

Use **dot notation**, and put the name in quotes.

```javascript
db.products.find({ "size.height": { $gte: 45 } })
db.products.find({ size: { height: 50, width: 30 } })
```

Both find the backpack, but they ask different questions. The first asks for one inner field. The second compares the **whole** inner document, including the order of its fields. `{ size: { width: 30, height: 50 } }` finds nothing. And when someone adds a `depth`, the second query stops finding the backpack. So use dot notation.

### Simple arrays

When a field holds a list, a condition on it is true if **at least one element** fits.

```javascript
db.products.find({ tags: "gift" })
db.products.find({ tags: ["paper", "gift"] })
db.products.find({ tags: { $all: ["gift", "paper"] } })
db.products.find({ tags: { $size: 1 } })
```

| Query | Finds |
|---|---|
| `tags: "gift"` | pen set and backpack: one element is equal |
| `tags: ["paper", "gift"]` | pen set: the list is exactly this, in this order |
| `$all` | pen set: contains both, in any order |
| `$size: 1` | notebook: the list has exactly one element |

`$size` accepts only a number, not a comparison. For "at least two tags", ask whether the second element exists: `{ "tags.1": { $exists: true } }`. Positions begin at 0.

### Arrays of documents and the classic mistake

You want orders in which a pen was bought at least five times in one line.

```javascript
db.orders.insertOne({
  _id: 106, customer: "Ravi", city: "Pune", status: "open",
  day: ISODate("2026-04-07"),
  items: [{ sku: "pen", qty: 1, price: 12 }, { sku: "note", qty: 8, price: 4 }]
})

db.orders.find({ "items.sku": "pen", "items.qty": { $gte: 5 } })
db.orders.find({ items: { $elemMatch: { sku: "pen", qty: { $gte: 5 } } } })
db.orders.deleteOne({ _id: 106 })
```

The first query **finds** order 106, although only one pen was bought. Each condition looks for any element: one line has the sku `pen`, and another line has the quantity 8. With `$elemMatch`, one and the same element must meet all conditions, so the second query finds nothing here. The last line removes the extra order again.

You need the same operator for a range on a plain list. `{ scores: { $gt: 80, $lt: 90 } }` matches `[70, 95]`, because 95 is above 80 and 70 is below 90. `{ scores: { $elemMatch: { $gt: 80, $lt: 90 } } }` asks for one number between them.

| Situation | Write |
|---|---|
| one condition on elements | dot notation |
| several conditions on the same element | `$elemMatch` |
| the element at a known position | `"items.0.sku"` |

### Negation and arrays

`{ tags: { $ne: "gift" } }` means that **no** element is `gift`. It finds the lamp and the notebook. `{ "items.sku": { $ne: "bag" } }` finds orders without any bag, including those with an empty list. If you want orders that have at least one line that is not a bag, write `{ items: { $elemMatch: { sku: { $ne: "bag" } } } }`.

### Returning a part of an array

A large list costs network time. A projection can cut it.

```javascript
db.orders.find({ _id: 104 }, { items: { $slice: 1 } })
db.orders.find({ "items.sku": "bag" }, { "items.$": 1 })
db.orders.find({}, { items: { $elemMatch: { sku: "bag" } } })
```

`$slice: 1` returns the first element, `$slice: -5` the last five. `"items.$"` returns the first element that matched the filter. `$elemMatch` in a projection returns the first element that fits its own condition, independent of the filter. To get **all** matching elements, use `$filter` in an aggregation, which a later chapter covers.

The result of the second query is:

```text
[
  { _id: 103, items: [ { sku: 'bag', qty: 1, price: 55 } ] },
  { _id: 104, items: [ { sku: 'bag', qty: 1, price: 55 } ] }
]
```

### Lists inside lists

You can nest further, for example a list of sections that each hold a list of questions. Queries still work with dots, but updates of the inner list get complicated, and indexes on two lists at once are not possible. If you need more than one level of lists, consider a collection of its own for the inner things.

### Exercise

A collection `students` has documents such as `{ name: "Tara", marks: [{ subject: "math", points: 91 }, { subject: "art", points: 60 }] }`. Write filters for: (a) students with at least 90 points in math, (b) students with no mark below 50, (c) students with at least three marks.

### Solution

```javascript
db.students.find({
  marks: { $elemMatch: { subject: "math", points: { $gte: 90 } } }
})
db.students.find({
  marks: { $not: { $elemMatch: { points: { $lt: 50 } } } }
})
db.students.find({ "marks.2": { $exists: true } })
```

For (a), two separate conditions would also find someone with 60 in math and 95 in art. For (b), think in the negative: there is no element with fewer than 50 points. It also finds students without any mark, so add `"marks.0": { $exists: true }` if they should not count.

### Key points

- Use dot notation for inner fields. Comparing a whole inner document needs the same fields in the same order.
- A condition on a list is true if any element fits.
- Several conditions on one element need `$elemMatch`.
- `$ne` on a list means that no element has this value.

### Questions

Question: What is the difference between { "items.sku": "pen", "items.qty": 5 } and $elemMatch with the same conditions?
Answer: With dot notation each condition may be met by a different element of the array. So an order with one pen and five notebooks matches. $elemMatch requires that a single element meets all conditions.

Question: Why can { address: { city: "Pune", zip: "411001" } } miss a matching person?
Answer: It compares the complete inner document, with the same fields in the same order. A person with an additional street, or with zip before city, does not match. Use "address.city" and "address.zip".

Question: How do you find documents whose array has at least three elements?
Answer: Check that the third element exists: { "marks.2": { $exists: true } }. $size works only with an exact number. If you ask this often, store the count in a field and index it.

Question: How do you return only the array elements that match, and not the whole array?
Answer: With the positional projection "items.$" or $elemMatch in the projection you get the first matching element. For all matching elements use an aggregation with $filter.

## Inserting, updating and deleting
Two servers sell the last lamp at the same moment. Both read `stock: 1`, both write `stock: 0`, and two customers get a confirmation. MongoDB offers updates that run on the server, in one step. Use them, and this problem goes away.

### Inserting

```javascript
db.customers.insertOne({ _id: 1, name: "Mina", visits: 0 })
db.customers.insertMany(
  [{ _id: 1, name: "Copy" }, { _id: 2, name: "Omar" }],
  { ordered: false }
)
```

The second statement reports error 11000, a duplicate key, for `_id: 1`. With `ordered: true`, the default, MongoDB stops at the first error. With `ordered: false` it goes on, so Omar is inserted. Use this for imports where some documents may exist already.

### Updating with operators

An update has a filter that chooses the document and a second document that says what to change.

```javascript
db.products.updateOne(
  { sku: "lamp", stock: { $gte: 1 } },
  { $inc: { stock: -1 }, $set: { lastSoldAt: new Date() } }
)
```

The answer contains `matchedCount` and `modifiedCount`. If `matchedCount` is 0, there was no lamp left. The check and the change happen in one atomic step, so the last lamp is sold once.

| Operator | Does |
|---|---|
| `$set` | sets fields, also `"size.height"` inside |
| `$unset` | removes fields |
| `$inc`, `$mul` | adds to, or multiplies, a number |
| `$min`, `$max` | writes only if the new value is smaller, or larger |
| `$rename` | changes the name of a field |
| `$currentDate` | sets the server's time |
| `$setOnInsert` | sets fields only when an upsert inserts |

`updateMany` changes all documents that match. Each document is changed atomically, but not all of them together. Another client can see half of them changed.

> `$set: { size: { height: 45 } }` replaces the whole inner document and loses the width. `$set: { "size.height": 45 }` changes one field.

### Replacing

`replaceOne(filter, document)` exchanges everything except `_id`. This is dangerous after a read. If your program reads a document, edits it in memory and writes it back, it also writes back old values of fields that somebody else changed in the meantime. Prefer operators. If you must replace, protect it with a version:

```javascript
db.pages.replaceOne(
  { _id: 7, version: 3 },
  { title: "Opening hours", body: "...", version: 4 }
)
```

If `matchedCount` is 0, somebody was faster. Read again and repeat. This is **optimistic locking**.

### Upserts

An **upsert** updates the document, or inserts one when nothing matches.

```javascript
db.pageViews.updateOne(
  { page: "/home", day: "2026-03-01" },
  { $inc: { views: 1 }, $setOnInsert: { firstSeen: new Date() } },
  { upsert: true }
)
```

The new document gets the fields of the filter, plus the changes. For this to be safe you need a **unique index** on `{ page: 1, day: 1 }`. Without it, two clients at the same moment can both find nothing and both insert. With the index, one of them gets a duplicate key error and updates on a second try. For simple equality filters on the unique key, the server repeats it on its own.

### Updates with a pipeline

Sometimes the new value depends on other fields. Then pass a **list** as the second argument. It may use the expressions of the aggregation framework, where `"$price"` is the value of the field.

```javascript
db.products.updateMany({}, [
  { $set: { discounted: { $round: [{ $multiply: ["$price", 0.9] }, 2] } } }
])
```

Do not forget the brackets. Without them, `"$price"` is treated as part of a plain value and the update does not do what you want.

### Deleting

```javascript
db.orders.deleteMany({ status: "cancelled", day: { $lt: ISODate("2026-01-01") } })
```

`deleteOne` removes the first match, `deleteMany` all of them. `deleteMany({})` empties the collection, document by document. `drop()` removes it at once with its indexes. Run a `countDocuments` with the same filter first when you work by hand.

A mistake that has emptied real databases: a variable in the filter is `undefined`, and the driver drops the field or sends `null`. The filter becomes `{}` or matches all documents without the field. Check your inputs before a delete.

### Many operations at once

```javascript
db.products.bulkWrite([
  { updateOne: { filter: { sku: "pen" }, update: { $inc: { stock: 50 } } } },
  { updateOne: { filter: { sku: "cup" }, update: { $set: { price: 7 } },
                 upsert: true } },
  { deleteOne: { filter: { sku: "old" } } }
], { ordered: false })
```

`bulkWrite` sends many operations in one message. This saves network round trips and is the right way for imports. It is not a transaction: if one operation fails, the others remain.

### Exercise

Write one update for a game. The player 5 finished with 320 points. Raise `games` by 1, set `best` to 320 only if it is higher than the old best, remember the time in `lastPlayed`, and create the player if it does not exist, with `joined` set to now.

### Solution

```javascript
db.players.updateOne(
  { _id: 5 },
  {
    $inc: { games: 1 },
    $max: { best: 320 },
    $currentDate: { lastPlayed: true },
    $setOnInsert: { joined: new Date() }
  },
  { upsert: true }
)
```

`$max` compares on the server, so two games that end at the same time cannot lower the best result. `$setOnInsert` has an effect only when the player is new.

### Key points

- Change fields with operators on the server, not by reading, editing and replacing.
- Put the condition into the filter, and check `matchedCount`.
- An upsert needs a unique index to be safe with several clients.
- `updateMany` is atomic for each document, not for all of them together.

### Questions

Question: Two servers sell the last item at the same time. How do you prevent selling it twice?
Answer: Use one update with the condition in the filter: updateOne({ sku, stock: { $gte: 1 } }, { $inc: { stock: -1 } }). The server runs both one after the other on the document. The second finds no match, so its matchedCount is 0 and that customer is told that it is sold out.

Question: What is the difference between updateOne with $set and replaceOne?
Answer: $set changes only the named fields and leaves the rest. replaceOne exchanges the whole document except _id, so fields that you did not include are lost, and concurrent changes by others are overwritten.

Question: Why does an upsert need a unique index?
Answer: Two clients can run the same upsert at the same time, both find nothing, and both insert a document. A unique index on the filter fields lets only one insert succeed, and the other becomes an update after a retry.

Question: What does ordered: false change in insertMany or bulkWrite?
Answer: The server continues after an error and may run the operations in any order, also in parallel. You get a list of all errors at the end. With ordered: true it stops at the first error, and the rest is not executed.

## Changing arrays and find-and-modify
A shopping cart is a document with a list of lines. You add a line, change its quantity, remove it. Each action changes a list inside a document. MongoDB has operators for each of these, and they are atomic.

### Adding elements

```javascript
db.carts.insertOne({ _id: 9, items: [], log: [] })

db.carts.updateOne({ _id: 9 }, { $push: { items: { sku: "pen", qty: 1 } } })
db.carts.updateOne({ _id: 9 }, { $addToSet: { tags: "gift" } })
db.carts.updateOne({ _id: 9 }, {
  $push: {
    log: { $each: [{ event: "open" }], $slice: -20 }
  }
})
```

- `$push` appends an element. If the field does not exist, it creates the list.
- `$addToSet` appends only if an equal element is not there yet. Two documents are equal only if all fields are equal in the same order, so it is best for simple values.
- `$each` adds several elements. Together with `$slice: -20`, the list keeps only its last 20 elements. This prevents lists that grow forever. `$sort` can order the list, and `$position` inserts at a place.

### Removing elements

```javascript
db.carts.updateOne({ _id: 9 }, { $pull: { items: { sku: "pen" } } })
db.carts.updateOne({ _id: 9 }, { $pop: { log: -1 } })
```

`$pull` removes **all** elements that match the condition. `$pop` removes the last element with `1` and the first with `-1`.

### Changing elements

There are three ways to say which element you mean.

| Form | Changes |
|---|---|
| `items.$` | the first element that matched the filter |
| `items.$[]` | all elements |
| `items.$[line]` with `arrayFilters` | all elements that meet a condition |

```javascript
db.orders.updateOne(
  { _id: 104, "items.sku": "note" },
  { $set: { "items.$.qty": 12 } }
)
db.orders.updateMany(
  {},
  { $set: { "items.$[line].large": true } },
  { arrayFilters: [{ "line.qty": { $gte: 5 } }] }
)
```

In the first statement, the filter must contain the list, or the server does not know what `$` means. In the second, `line` is a name that you choose. The condition for it stands in `arrayFilters`. (To follow the results in later lessons, set the quantity in order 104 back to 10 and remove `large` with `$unset: { "items.$[].large": "" }`.)

### Add or raise in one step

A customer adds two pens. If the line exists, raise its quantity. If not, add a line. Two updates with exact filters do it:

```javascript
const raised = db.carts.updateOne(
  { _id: 9, "items.sku": "pen" },
  { $inc: { "items.$.qty": 2 } }
)
if (raised.matchedCount === 0) {
  db.carts.updateOne(
    { _id: 9, "items.sku": { $ne: "pen" } },
    { $push: { items: { sku: "pen", qty: 2 } } }
  )
}
```

The second filter says "only if there is still no pen". If another request added the line between the two statements, the second one matches nothing. Then the code starts again. Without that condition, the cart could get two lines with pens.

If you often search a list by a key, an object can be simpler than a list: `{ items: { pen: 2, note: 1 } }`. Then `$inc: { "items.pen": 2 }` does everything in one step, and creates the field when needed. The price is that you cannot easily index or query all lines by their quantity, and the keys must not contain dots or a `$` at the start.

### findOneAndUpdate

`updateOne` tells you how many documents changed, but not what they contain. `findOneAndUpdate` changes one document and returns it, in one atomic step.

```javascript
db.counters.findOneAndUpdate(
  { _id: "invoice" },
  { $inc: { last: 1 } },
  { upsert: true, returnDocument: "after" }
)
```

Each call returns another number, even with many clients. `returnDocument: "after"` gives the new state. Without it, you get the document as it was before the change.

This is also the base of a simple job queue:

```javascript
db.jobs.findOneAndUpdate(
  { state: "ready", runAfter: { $lte: new Date() } },
  {
    $set: { state: "running", lockedUntil: new Date(Date.now() + 60000) },
    $inc: { tries: 1 }
  },
  { sort: { runAfter: 1 }, returnDocument: "after" }
)
```

Each worker gets another job, since the change of the state makes the job invisible for the next search. If a worker dies, `lockedUntil` passes, and a cleaning query sets the job back to `ready`. An index on `{ state: 1, runAfter: 1 }` keeps it fast. `findOneAndDelete` and `findOneAndReplace` work in the same way.

### Large arrays are slow

Each change of a list writes the whole document again in the storage engine, and an index on a list has an entry for each element. A list of 20 comments is fine. A list of 50,000 is not. If it can grow without end, use a collection of its own.

### Exercise

A document `{ _id: 1, seats: [{ no: 1, by: null }, { no: 2, by: "Omar" }, { no: 3, by: null }] }` describes a small room. Write one update with which Mina books seat 3 only if it is still free. How do you know whether it worked?

### Solution

```javascript
const result = db.rooms.updateOne(
  { _id: 1, seats: { $elemMatch: { no: 3, by: null } } },
  { $set: { "seats.$.by": "Mina" } }
)
print(result.modifiedCount === 1 ? "booked" : "taken")
```

`$elemMatch` is necessary. With `"seats.no": 3, "seats.by": null`, seat 3 could be taken while seat 1 is free, and the filter would still match.

### Key points

- `$push` with `$each` and `$slice` keeps a list short.
- `$` means the first matched element, `$[]` all, and `$[name]` those chosen by `arrayFilters`.
- `findOneAndUpdate` changes a document and returns it in one atomic step.
- Lists that grow without a limit belong in their own collection.

### Questions

Question: How do you update one element of an array inside a document?
Answer: Match the element in the filter and use the positional operator, as in { $set: { "items.$.qty": 3 } }. For several elements or a condition that is not in the filter, use $[name] with arrayFilters. The update of the document is atomic.

Question: When would you use findOneAndUpdate and not updateOne?
Answer: When you need the document after or before the change, and another client must not come in between. Typical cases are a number counter and a job queue, where each worker must get a different job.

Question: How do you keep only the latest 100 entries in an embedded list?
Answer: Push with $each and add $slice: -100 in the same update. The server appends the new entries and cuts the list in one atomic step, so the document never grows beyond that.

Question: What is the difference between $push and $addToSet?
Answer: $push always appends. $addToSet appends only if no equal element exists. For documents, equal means the same fields with the same values in the same order, so a changed timestamp makes a new element. $addToSet also has to compare with every element, which is slow for long lists.
