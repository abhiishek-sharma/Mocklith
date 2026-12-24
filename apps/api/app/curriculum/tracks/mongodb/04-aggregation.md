---
title: The aggregation pipeline
level: intermediate
---

## Pipelines: match, group, project and sort
`find` returns documents as they are. But the owner of the shop asks "what did we earn per city?" That needs filtering, grouping and calculating. The **aggregation pipeline** does it. Documents flow through a list of **stages**. Each stage takes the documents of the one before, changes them, and passes them on.

### The first pipeline

The orders are the five from the first chapter.

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$city", orders: { $sum: 1 } } },
  { $sort: { orders: -1 } }
])
```

```text
[ { _id: 'Pune', orders: 2 }, { _id: 'Cairo', orders: 1 } ]
```

Follow the documents.

1. `$match` uses the same language as `find`. Three of the five orders are paid: 101, 102 and 104.
2. `$group` makes one document for each different value of `_id`. Here `_id` is the city. `$sum: 1` adds one for each document, so it counts.
3. `$sort` orders the two results.

Note the `$` in `"$city"`. In an expression, `"$city"` means the value of the field `city`, and `"city"` is only a text. If you forget the sign, all documents fall into one group with the name "city".

### Grouping

`_id` in `$group` can be a field, a calculation, several fields, or `null` for one group with everything.

```javascript
db.orders.aggregate([
  { $group: {
      _id: { city: "$city", status: "$status" },
      customers: { $addToSet: "$customer" },
      firstDay: { $min: "$day" }
  } }
])
```

The operators inside a group are called **accumulators**.

| Accumulator | Gives |
|---|---|
| `$sum`, `$avg`, `$min`, `$max` | calculations; `$sum: 1` counts |
| `$count: {}` | the number of documents |
| `$push`, `$addToSet` | a list of all values, or of the different ones |
| `$first`, `$last` | the value of the first or last document, useful after a sort |
| `$top`, `$bottom`, `$topN` | the first documents by an order that you give |
| `$median`, `$percentile` | middle values, since version 7.0 |

`$avg` and `$sum` skip values that are not numbers. If half of your prices are texts, the sum is too small and there is no error.

After `$group`, the original fields are gone. Only `_id` and what you computed is left.

### Shaping documents

- `$project` chooses and computes fields: `{ $project: { _id: 0, customer: 1, month: { $month: "$day" } } }`.
- `$set` (also called `$addFields`) adds or changes fields and keeps all others.
- `$unset` removes fields.
- `$replaceRoot` makes an inner document the new document.

Here is the total for each order. `$sum` works over a list too.

```javascript
db.orders.aggregate([
  { $set: { total: { $sum: { $map: {
      input: "$items", as: "i",
      in: { $multiply: ["$$i.qty", "$$i.price"] }
  } } } } },
  { $project: { customer: 1, total: 1 } },
  { $sort: { total: -1 } },
  { $limit: 2 }
])
```

```text
[ { _id: 104, customer: 'Lena', total: 95 },
  { _id: 103, customer: 'Mina', total: 55 } ]
```

`$map` goes through the list and calculates a value for each element. `$$i` with two signs is a variable, here the current element, while `$items` with one sign is a field.

### The small stages

`$limit` and `$skip` cut the stream. `$count: "n"` returns one document with the number. `$sortByCount: "$city"` is short for grouping, counting and sorting. `$sample: { size: 5 }` picks random documents.

### The order matters

Each stage sees only what the earlier ones let through. So the order changes the result, and also the speed.

- `$match` **before** `$group` filters documents, like `WHERE` in SQL. **After** `$group` it filters groups, like `HAVING`.
- `$sort` and then `$limit` gives the top. `$limit` and then `$sort` sorts some random documents.
- A `$match` at the very beginning can use an index. After a stage that changes the documents, it usually cannot.

| SQL | Pipeline |
|---|---|
| WHERE | `$match` at the start |
| GROUP BY | `$group` |
| HAVING | `$match` after `$group` |
| SELECT list | `$project` |
| ORDER BY, LIMIT | `$sort`, `$limit` |
| JOIN | `$lookup` |
| UNION ALL | `$unionWith` |

### Building it step by step

Do not write ten stages at once. Write the first, add `{ $limit: 3 }`, look at the result, and add the next. When a pipeline returns nothing, remove stages from the end until something appears. The stage that you removed last is the guilty one. In code, build the list from named parts, such as `const onlyPaid = { $match: { status: "paid" } }`.

### Exercise

Show for each customer the number of orders and the last order day, but only for customers with at least two orders.

### Solution

```javascript
db.orders.aggregate([
  { $group: { _id: "$customer", orders: { $sum: 1 }, last: { $max: "$day" } } },
  { $match: { orders: { $gte: 2 } } },
  { $sort: { _id: 1 } }
])
```

The result has Mina with 2 orders and March 3, and Omar with 2 orders and April 5. The `$match` stands after the group, because the count does not exist before.

### Key points

- Each stage works on the output of the stage before.
- `"$field"` is the value of a field, and `"$$name"` is a variable.
- `$match` early filters documents and can use an index, `$match` after `$group` filters groups.
- After `$group`, only `_id` and the accumulators exist.

### Questions

Question: What is the aggregation pipeline?
Answer: A list of stages through which the documents of a collection flow. Each stage filters, reshapes, groups, joins or sorts, and passes its output to the next. It runs on the server, so only the final result goes over the network.

Question: What is the difference between a $match before and after $group?
Answer: Before the group it filters single documents, can use an index, and reduces the work of all later stages. After the group it filters the computed groups, for example by their count. They correspond to WHERE and HAVING in SQL.

Question: What does the _id field mean in $group?
Answer: It is the key of the group. All documents with the same value go into one group, and the value becomes the _id of the result. It can be a field, an expression, a document with several fields, or null for one group over everything.

Question: A pipeline groups by "city" and returns a single document. What is wrong?
Answer: The dollar sign is missing. "city" is a constant text, so every document has the same key. "$city" refers to the value of the field.

## Working with lists and joins: unwind and lookup
Which product earned the most? The quantities are inside a list in each order, and the names are in another collection. You need two more stages: one that opens lists, and one that joins.

### $unwind opens a list

`$unwind` makes one document for each element of a list. All other fields are repeated.

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $unwind: "$items" },
  { $group: {
      _id: "$items.sku",
      pieces: { $sum: "$items.qty" },
      income: { $sum: { $multiply: ["$items.qty", "$items.price"] } }
  } },
  { $sort: { income: -1 } }
])
```

```text
[
  { _id: 'note', pieces: 15, income: 60 },
  { _id: 'bag', pieces: 1, income: 55 },
  { _id: 'lamp', pieces: 1, income: 30 },
  { _id: 'pen', pieces: 2, income: 24 }
]
```

The three paid orders have five lines together, so five documents come out of `$unwind`. Then `items` is no longer a list but a single line, and `"$items.sku"` is its article.

Two things to watch.

- A document whose list is empty or missing **disappears**. Order 105 with `items: []` would be lost. To keep it, write `{ $unwind: { path: "$items", preserveNullAndEmptyArrays: true } }`.
- After `$unwind`, an order with three lines appears three times. If you now sum a field of the order, such as a delivery fee, it counts three times. Group back by `_id` first, or compute per order before you open the list.

`includeArrayIndex: "position"` adds the position of the element.

### $lookup joins another collection

```javascript
db.orders.aggregate([
  { $match: { _id: 101 } },
  { $unwind: "$items" },
  { $lookup: {
      from: "products",
      localField: "items.sku",
      foreignField: "sku",
      as: "product"
  } },
  { $set: { product: { $first: "$product" } } },
  { $project: { _id: 0, name: "$product.name", qty: "$items.qty" } }
])
```

```text
[ { name: 'Desk lamp', qty: 1 }, { name: 'Pen set', qty: 2 } ]
```

For each incoming document, `$lookup` finds all documents in `from` whose `foreignField` equals the `localField`, and puts them as a **list** into the field `as`. If there is none, the list is empty, and the document stays. So it behaves like a left outer join. `$first` takes the first element of the list. When exactly one partner is expected, `$unwind: "$product"` does the same, but it drops documents without a partner.

If `localField` is itself a list, `$lookup` matches any of its elements. With `localField: "items.sku"` on the original order, without `$unwind`, you get the products of all lines in one list.

> `foreignField` needs an index. Without one, the server searches the whole other collection for each document, or must build a table in memory first. 10,000 orders times 10,000 products is a hundred million comparisons.

### $lookup with its own pipeline

Often you do not want the complete partner documents.

```javascript
db.customers.aggregate([
  { $lookup: {
      from: "orders",
      localField: "name",
      foreignField: "customer",
      pipeline: [
        { $match: { status: "paid" } },
        { $sort: { day: -1 } },
        { $limit: 3 },
        { $project: { day: 1 } }
      ],
      as: "lastOrders"
  } }
])
```

This gives each customer with the three latest paid orders. The inner stages run for each customer, on the matching orders only. An index on `{ customer: 1, status: 1, day: -1 }` in `orders` makes it quick. If you need values from the outer document inside, define them with `let: { limit: "$level" }` and use `$$limit` in an `$expr`.

### Anti join

"Which products were never ordered?" Join, and keep those with an empty list.

```javascript
db.products.aggregate([
  { $lookup: { from: "orders", localField: "sku",
               foreignField: "items.sku", as: "found" } },
  { $match: { found: { $size: 0 } } },
  { $project: { name: 1 } }
])
```

With the sample data, every product was ordered, so the result is empty. For large collections this loads many orders only to see that they exist. Put `pipeline: [{ $limit: 1 }, { $project: { _id: 1 } }]` into the lookup.

### Joining too much

A list with `$push` or a lookup with thousands of partners can exceed 16 MB for one document, and the pipeline stops with an error. Limit the inner pipeline, or turn the question around and begin with the larger collection.

If every page of your application needs the same `$lookup`, the model is probably wrong. Copy the few fields that you need, as described in the lesson about the extended reference.

### Exercise

For each city, find the number of paid orders and the total number of pieces. The delivery cost is 5 per order. Compute `{ city, orders, pieces, delivery }`. Take care that the delivery cost is not counted once per line.

### Solution

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $set: { pieces: { $sum: "$items.qty" } } },
  { $group: { _id: "$city", orders: { $sum: 1 }, pieces: { $sum: "$pieces" } } },
  { $project: { _id: 0, city: "$_id", orders: 1, pieces: 1,
                delivery: { $multiply: ["$orders", 5] } } },
  { $sort: { city: 1 } }
])
```

```text
[ { orders: 1, pieces: 5, city: 'Cairo', delivery: 5 },
  { orders: 2, pieces: 14, city: 'Pune', delivery: 10 } ]
```

`"$items.qty"` gives the list of all quantities of the order, and `$sum` adds them. There is no `$unwind`, so each order is still one document when it is counted. This is also faster.

### Key points

- `$unwind` turns each list element into a document and drops documents with empty lists.
- Fields of the parent are repeated after `$unwind`, so do not sum them.
- `$lookup` is a left outer join that puts the partners into a list.
- Index the `foreignField`, and limit the inner pipeline.

### Questions

Question: What does $unwind do, and what happens to documents with an empty array?
Answer: It outputs one document per array element, with the other fields repeated. Documents where the array is empty or missing are dropped, unless you set preserveNullAndEmptyArrays to true.

Question: How does $lookup differ from an SQL join?
Answer: It always keeps the document on the left and collects all matches in an array field, so it is a left outer join that returns nested data. For an inner join, add an $unwind or a $match that removes empty arrays.

Question: A $lookup takes minutes. What do you check?
Answer: First whether the foreignField has an index in the other collection. Then whether a $match before it can reduce the incoming documents, and whether an inner pipeline can limit and project the partners. If the same lookup runs all the time, I would copy the needed fields into the document.

Question: After $unwind on the lines, the sum of a shipping fee is too high. Why?
Answer: The order appears once for each of its lines, and its shipping fee with it. Compute the per order values before the unwind, or group by the order id first and take the fee with $first.

## Expressions for dates, texts, conditions and lists
Inside the stages you calculate with **expressions**. There are more than a hundred operators, and nobody knows them all. This lesson shows the thirty that solve most tasks, grouped by what you want to do.

### The form

An expression is a document with one operator: `{ $add: ["$price", 5] }`. Expressions can be nested. Constants stand for themselves. If a text must begin with a `$`, protect it: `{ $literal: "$5" }`.

### Numbers

`$add`, `$subtract`, `$multiply`, `$divide`, `$mod`, `$abs`, `$ceil`, `$floor` do what their names say. `{ $round: ["$x", 2] }` rounds to two places. A division by zero ends the whole pipeline with an error, so guard it with `$cond`.

### Conditions

```javascript
db.products.aggregate([
  { $project: {
      _id: 0,
      name: 1,
      state: { $switch: {
        branches: [
          { case: { $eq: ["$stock", 0] }, then: "sold out" },
          { case: { $lt: ["$stock", 10] }, then: "few left" }
        ],
        default: "available"
      } },
      height: { $ifNull: ["$size.height", "unknown"] }
  } }
])
```

```text
[
  { name: 'Desk lamp', state: 'available', height: 40 },
  { name: 'Notebook', state: 'available', height: 'unknown' },
  { name: 'Pen set', state: 'sold out', height: 'unknown' },
  { name: 'Backpack', state: 'few left', height: 50 }
]
```

`$cond: [condition, a, b]` is the short form for two cases. `$ifNull` replaces a missing or null value.

With `$cond` inside `$sum`, you count several things in one group. This is how you turn rows into columns:

```javascript
db.orders.aggregate([
  { $group: {
      _id: "$city",
      paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } },
      open: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } }
  } },
  { $sort: { _id: 1 } }
])
```

```text
[ { _id: 'Cairo', paid: 1, open: 0 }, { _id: 'Pune', paid: 2, open: 1 } ]
```

> `$eq` in an expression is not the same as `$eq` in a `$match`. In an expression it compares two values, `{ $eq: ["$a", "$b"] }`, and returns true or false. In a filter it belongs to a field, `{ a: { $eq: 5 } }`, and looks inside lists.

### Dates

| Expression | Gives |
|---|---|
| `{ $year: "$day" }`, `$month`, `$dayOfWeek`, `$hour` | a part; Sunday is 1 |
| `{ $dateTrunc: { date: "$day", unit: "month" } }` | the start of the month |
| `{ $dateToString: { date: "$day", format: "%Y-%m" } }` | a text |
| `{ $dateAdd: { startDate: "$day", unit: "day", amount: 14 } }` | a later date |
| `{ $dateDiff: { startDate: "$a", endDate: "$b", unit: "day" } }` | crossed borders of days |
| `{ $dateFromString: { dateString: "2026-03-01" } }` | a date from a text |

All of them take a `timezone`, for example `"Asia/Kolkata"`. Without it, they work in UTC. A sale at 01:00 in Pune is on the day before in UTC. So a report by local day needs the time zone, or some sales land on the wrong day.

`$dateTrunc` is the best way to group by month or week, because the result is still a date that sorts correctly and includes the year.

### Texts

`$concat`, `$toUpper`, `$toLower`, `$trim`, `$split`, `$strLenCP`, `$substrCP`, `$replaceAll`, and `$regexMatch`. The letters `CP` mean that the operator counts characters and not bytes. `$concat` gives `null` if one part is missing.

### Changing types

`$toInt`, `$toDecimal`, `$toDate`, `$toString` and `$toObjectId` convert, and stop the pipeline with an error if a value does not fit. `$convert` lets you say what to do instead:

```javascript
{ $convert: { input: "$price", to: "decimal", onError: null, onNull: null } }
```

### Lists without $unwind

Opening a list and grouping it again is slow. For work **inside** one document, use list operators.

| Operator | Does |
|---|---|
| `$size` | number of elements |
| `$filter` | keeps elements that meet a condition |
| `$map` | changes each element |
| `$reduce` | combines all elements into one value |
| `$in` | tells whether a value is in the list |
| `$arrayElemAt`, `$first`, `$last`, `$slice` | picks elements |
| `$sortArray` | sorts the list |
| `$setUnion`, `$setIntersection`, `$setDifference` | set operations |
| `$concatArrays`, `$zip`, `$range` | builds lists |

```javascript
db.orders.aggregate([
  { $match: { _id: 104 } },
  { $project: {
      large: { $filter: {
        input: "$items", as: "i", cond: { $gte: ["$$i.qty", 5] }
      } },
      text: { $reduce: {
        input: "$items", initialValue: "",
        in: { $concat: ["$$value", "$$this.sku", ";"] }
      } }
  } }
])
```

```text
[ { _id: 104, large: [ { sku: 'note', qty: 10, price: 4 } ], text: 'note;bag;' } ]
```

In `$reduce`, `$$value` is the result so far and `$$this` the current element.

### Objects

`$objectToArray` turns `{ pen: 2, note: 1 }` into a list of `{ k, v }` pairs, so that you can work with unknown field names, and `$arrayToObject` turns it back. `$mergeObjects` combines documents, with later values winning.

### Exercise

Show for each month (as a date) the number of orders that were not cancelled, and the share of paid ones in percent, rounded to whole numbers.

### Solution

```javascript
db.orders.aggregate([
  { $match: { status: { $ne: "cancelled" } } },
  { $group: {
      _id: { $dateTrunc: { date: "$day", unit: "month" } },
      orders: { $sum: 1 },
      paid: { $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] } }
  } },
  { $set: { percent: {
      $round: [{ $multiply: [100, { $divide: ["$paid", "$orders"] }] }, 0]
  } } },
  { $sort: { _id: 1 } }
])
```

March has 3 orders, 2 of them paid, so 67 percent. April has 1 order and 100 percent. `$divide` is safe here, because a group always contains at least one document.

### Key points

- `$cond` inside `$sum` counts several conditions in one pass.
- Group by time with `$dateTrunc`, and give the time zone of the business.
- `$filter`, `$map` and `$reduce` work inside a document and avoid `$unwind`.
- `$convert` with `onError` survives bad data.

### Questions

Question: How do you count paid and open orders per city in one query?
Answer: Group by city and use $sum with $cond for each status: add 1 when the status fits and 0 otherwise. The result has one document per city with both numbers as fields.

Question: Why can a daily sales report be wrong although every number is right?
Answer: Dates are stored in UTC, and grouping without a time zone uses days in UTC. Sales close to midnight in local time fall on the neighboring day. Pass the timezone to $dateTrunc or $dateToString.

Question: When do you use $filter and $map in place of $unwind?
Answer: When the result is computed for each document by itself, such as a total or the matching lines. The document stays whole, no second group is needed, and less data flows. $unwind is right when you group elements across documents.

Question: What is the difference between $field and $$name?
Answer: One dollar sign refers to a field of the current document. Two refer to a variable, such as the element in $map and $filter, a value from let, or a system variable such as $$ROOT and $$NOW.

## Windows, facets, unions and graphs
Some questions cannot be answered with one group. "Show each sale together with the running total." "Give me the list and the counts for the filter menu in one request." "Who reports to whom, at any depth?" Special stages exist for these.

### $setWindowFields

A window function calculates over neighboring documents, but keeps every document. `$group` would melt them together.

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $set: { total: { $sum: { $map: {
      input: "$items", in: { $multiply: ["$$this.qty", "$$this.price"] }
  } } } } },
  { $setWindowFields: {
      sortBy: { day: 1, _id: 1 },
      output: {
        running: {
          $sum: "$total",
          window: { documents: ["unbounded", "current"] }
        }
      }
  } },
  { $project: { total: 1, running: 1 } }
])
```

```text
[ { _id: 101, total: 54, running: 54 },
  { _id: 102, total: 20, running: 74 },
  { _id: 104, total: 95, running: 169 } ]
```

- `partitionBy: "$city"` would start a new sum for each city.
- `sortBy` gives the order inside a partition.
- `window` says which neighbors count. `documents: [-2, 0]` is the current one and the two before. `range: [-6, 0], unit: "day"` takes all documents of the last seven days, even when some days are missing.

Other functions: `$rank`, `$denseRank`, `$documentNumber` for positions, `$shift` for the value of the previous or next document, `$expMovingAvg` for smoothing, `$locf` to fill gaps with the last known value.

The three best products of each category:

```javascript
db.products.aggregate([
  { $setWindowFields: {
      partitionBy: "$category",
      sortBy: { sold: -1 },
      output: { place: { $rank: {} } }
  } },
  { $match: { place: { $lte: 3 } } }
])
```

With `$rank`, equal values share a place, and the next place is skipped. Use `$documentNumber` when you need exactly three.

### Filling missing days

A chart needs a point for each day, also for days without a sale. `$densify` creates the missing documents, and `$fill` gives them values.

```javascript
{ $densify: { field: "day", range: { step: 1, unit: "day", bounds: "full" } } },
{ $fill: { output: { income: { value: 0 } } } }
```

These two stages come after a `$group` by day and a `$project` that makes `day` a normal field.

### $facet: several results in one request

A search page shows ten results, the total number, and the counts per city.

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $facet: {
      page: [{ $sort: { day: -1 } }, { $limit: 10 }, { $project: { customer: 1 } }],
      byCity: [{ $sortByCount: "$city" }],
      all: [{ $count: "n" }]
  } }
])
```

The result is **one** document with three lists. All parts read the same incoming documents. There are two limits. The result must fit into 16 MB. And inside a facet no index can be used, so put the `$match` in front of it. If the parts need different filters, separate queries that run at the same time are often faster.

### $bucket

`$bucket` groups numbers into ranges.

```javascript
db.products.aggregate([
  { $bucket: {
      groupBy: "$price",
      boundaries: [0, 10, 50, 100],
      default: "other",
      output: { n: { $sum: 1 }, names: { $push: "$name" } }
  } }
])
```

```text
[ { _id: 0, n: 1, names: [ 'Notebook' ] },
  { _id: 10, n: 2, names: [ 'Desk lamp', 'Pen set' ] },
  { _id: 50, n: 1, names: [ 'Backpack' ] } ]
```

Each group includes its lower border and excludes the upper one. `$bucketAuto` finds borders by itself, so that the groups are about equally large.

### $unionWith

`{ $unionWith: { coll: "orders2025", pipeline: [...] } }` adds the documents of another collection to the stream, as `UNION ALL` does. Use it to search current and archived orders together. Duplicates are not removed.

### $graphLookup

`$graphLookup` follows references again and again. Here each person knows only their own manager.

```javascript
db.staff.insertMany([
  { _id: 1, name: "Asha", boss: null },
  { _id: 2, name: "Ben", boss: 1 },
  { _id: 3, name: "Carla", boss: 2 },
  { _id: 4, name: "Deniz", boss: 2 }
])
db.staff.aggregate([
  { $match: { name: "Asha" } },
  { $graphLookup: {
      from: "staff", startWith: "$_id",
      connectFromField: "_id", connectToField: "boss",
      as: "team", depthField: "level"
  } },
  { $project: { _id: 0, name: 1, team: { $size: "$team" } } }
])
```

```text
[ { name: 'Asha', team: 3 } ]
```

It begins with Asha's `_id`, finds everyone whose `boss` has this value, takes their `_id` values, and repeats. Circles do not lead to an endless loop, since each document is visited once. `maxDepth` limits the steps. The field in `connectToField` needs an index, and the working memory is limited to 100 MB.

### Exercise

For each customer, show every order that was not cancelled, with the number of days since that customer's previous order.

### Solution

```javascript
db.orders.aggregate([
  { $match: { status: { $ne: "cancelled" } } },
  { $setWindowFields: {
      partitionBy: "$customer",
      sortBy: { day: 1 },
      output: { before: { $shift: { output: "$day", by: -1 } } }
  } },
  { $project: { customer: 1, daysSince: {
      $dateDiff: { startDate: "$before", endDate: "$day", unit: "day" }
  } } }
])
```

`$shift` with `by: -1` takes the value of the document before in the same partition. Mina's order 103 gets 2. The first order of each customer has no earlier one, so `before` is null, and the difference is null too.

### Key points

- `$setWindowFields` adds running totals, ranks and neighbors without losing documents.
- `$facet` returns several results of one input, without indexes inside.
- `$densify` and `$fill` close gaps in time series.
- `$graphLookup` follows references to any depth.

### Questions

Question: What is the difference between $group and $setWindowFields?
Answer: $group returns one document per group, and the single documents are gone. $setWindowFields computes a value over a partition or a moving window and adds it to each document. So it is right for running totals, ranks and comparisons with the previous document.

Question: How do you get a page of results together with the total count?
Answer: With $facet, after a common $match: one part sorts and limits, the other counts. For large collections, two separate queries can be better, because the count has to read all matches while the page can stop early with an index.

Question: How do you find all employees below a manager when each one stores only the boss?
Answer: Use $graphLookup with connectFromField _id and connectToField boss, starting from the manager's _id. It repeats the search until nothing new is found. If this is asked all the time, store the list of ancestors in each employee.

Question: What is a disadvantage of $facet?
Answer: The stages inside cannot use indexes, so the full input flows through each part, and the whole result must fit into one document of 16 MB. A selective $match before it is important.

## Fast pipelines and stored results
A pipeline that takes 20 milliseconds on a laptop can take a minute in production. It has the same rules as any query: read little, sort little, carry little. This lesson shows how the server executes a pipeline, and how to save results that are asked for again and again.

### What can use an index

Indexes help only at the **start** of a pipeline, while the documents are still those of the collection.

- a `$match` at the beginning
- a `$sort` at the beginning or directly after that `$match`
- a `$group` that takes only the first document per key, after a sort by an index
- the search in the other collection for `$lookup` and `$graphLookup`

As soon as a stage changes documents, the rest works on a stream in memory.

The optimizer helps you. It moves a `$match` in front of a `$project` or `$set` if the filter uses only unchanged fields. It combines `$sort` and `$limit`, so that only the best ten documents are kept in memory. It finds out which fields later stages need and reads only those. So you do not need a `$project` at the beginning to save memory. Still, write the `$match` first yourself, since the optimizer cannot see everything.

### Reading the plan

```javascript
db.orders.explain("executionStats").aggregate([
  { $match: { status: "paid", day: { $gte: ISODate("2026-04-01") } } },
  { $group: { _id: "$city", n: { $sum: 1 } } }
])
```

The first part of the answer, usually named `$cursor` or `queryPlanner`, shows how the documents were read. `IXSCAN` is good, and `COLLSCAN` means that the whole collection was read. Compare `totalDocsExamined` with `nReturned`. The next chapter explains these numbers.

### Memory and size limits

| Limit | Value |
|---|---|
| memory of a blocking stage | 100 MB, then temporary files on disk |
| one document, also between stages | 16 MB |
| stages in a pipeline | 1000 |

**Blocking** stages must see all input before they produce the first result: `$group`, `$sort` without an index, `$bucket`, `$setWindowFields`. The others let documents flow through one by one. Since version 6.0, blocking stages write to disk by default when they need more than 100 MB (`allowDiskUse`). It works but is slow, so treat it as a warning. A `$group` with `$push: "$$ROOT"` collects entire documents and is the usual reason.

### Typical improvements

1. **Filter by date.** A dashboard rarely needs all years.
2. **Group before `$lookup`.** Joining 12 cities is cheaper than joining 200,000 orders and then grouping them.
3. **Replace `$unwind` plus `$group` by `$filter`, `$map` or `$sum`** when the calculation stays inside one document.
4. **Sort and limit early**, before you compute additional fields.
5. **Cover the query.** If an index contains all needed fields, the documents are not read.

Here is the second improvement. It joins only after the result is small.

```javascript
db.orders.aggregate([
  { $match: { day: { $gte: ISODate("2026-03-01") } } },
  { $unwind: "$items" },
  { $group: { _id: "$items.sku", pieces: { $sum: "$items.qty" } } },
  { $sort: { pieces: -1 } },
  { $limit: 10 },
  { $lookup: { from: "products", localField: "_id",
               foreignField: "sku", as: "product" } }
])
```

### Saving results with $merge

Computing the income of all years on every page view is a waste. Compute it once and store it. `$merge`, always the last stage, writes the result into a collection.

```javascript
db.orders.aggregate([
  { $match: { status: "paid", day: { $gte: ISODate("2026-04-01") } } },
  { $unwind: "$items" },
  { $group: {
      _id: { day: "$day", city: "$city" },
      income: { $sum: { $multiply: ["$items.qty", "$items.price"] } }
  } },
  { $merge: { into: "incomeByDay", on: "_id",
              whenMatched: "replace", whenNotMatched: "insert" } }
])
```

The job computes only the recent days again and replaces those documents. Old days stay. The dashboard reads `incomeByDay`, which has a few hundred small documents. This is called an **on-demand materialized view**. MongoDB does not refresh it by itself, so a scheduler must run the job. `whenMatched` can also be `merge`, `keepExisting`, `fail`, or a pipeline that adds the new value to the old one.

`$out: "name"` also writes, but replaces the **entire** collection at the end. If it fails, the old collection stays.

> If a job runs again after an error, `replace` gives the same result as before. A pipeline that adds new values to old ones would count twice. Prefer jobs that you can safely repeat.

### Views

```javascript
db.createView("paidOrders", "orders", [
  { $match: { status: "paid" } },
  { $project: { customer: 1, city: 1, day: 1 } }
])
db.paidOrders.find({ city: "Pune" })
```

A **view** stores only the pipeline, and runs it at each read. It is useful to hide fields from certain users. It is not faster than the pipeline itself. If the view begins with a group, each read computes everything.

### find or aggregate

For filters, projections and sorting, `find` and `aggregate` have about the same speed. Use `find` for simple reads, because everybody can read it at a glance. For heavy analysis over the complete data, use a secondary server with the read preference `secondary`, or export the data into an analytical database.

### Exercise

This pipeline is slow. Say why, and write a better one.

```javascript
db.orders.aggregate([
  { $lookup: { from: "customers", localField: "customer",
               foreignField: "name", as: "c" } },
  { $unwind: "$items" },
  { $sort: { day: -1 } },
  { $match: { day: { $gte: ISODate("2026-04-01") } } },
  { $limit: 20 }
])
```

### Solution

It joins every order of all time, opens all lists and only then filters. The server may move some of this forward, but do not rely on it.

```javascript
db.orders.createIndex({ day: -1 })
db.customers.createIndex({ name: 1 })
db.orders.aggregate([
  { $match: { day: { $gte: ISODate("2026-04-01") } } },
  { $sort: { day: -1 } },
  { $unwind: "$items" },
  { $limit: 20 },
  { $lookup: { from: "customers", localField: "customer",
               foreignField: "name", as: "c" } }
])
```

The index gives the newest orders in order, `$limit` stops after 20 lines, and the join runs only 20 times.

### Key points

- Only the first stages can use an index of the collection.
- Filter, sort and limit early, and join late.
- Blocking stages use up to 100 MB of memory and then the disk.
- `$merge` stores results for later reads, and a job must refresh them.

### Questions

Question: Which stages of a pipeline can use an index?
Answer: A $match and a $sort at the start of the pipeline, before documents are changed, and the inner search of $lookup and $graphLookup on the other collection. After $group, $unwind or a computed $project, the later stages work in memory.

Question: What is the difference between $out and $merge?
Answer: $out replaces the whole target collection with the result. $merge writes document by document into an existing collection and can replace, merge, keep or insert. So $merge fits updates of a summary for recent days only.

Question: What is the difference between a view and an on-demand materialized view?
Answer: A view stores only the pipeline and computes the result on each read, so it is always current but not faster. A materialized view is a real collection filled by $merge. Reads are fast and it can have indexes, but it shows the state of the last run.

Question: A $group stage fails or gets very slow on a large collection. What do you do?
Answer: See whether a $match can reduce the input, and whether the group collects whole documents with $push where a count or $topN would do. The stage has 100 MB of memory and then uses the disk. For repeated questions, compute partial results per day with $merge.
