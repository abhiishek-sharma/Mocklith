---
title: Schema design and patterns
level: intermediate
---

## Embed or reference
In a relational database, you first look at the data and split it until nothing is repeated. In MongoDB, you first look at the **work**: which pages read what, how often, and which data changes together. The main decision is always the same. Does related data live inside the document, or in its own collection?

### Two ways to store one relation

Embedded:

```javascript
{ _id: 101, customer: "Mina", items: [{ sku: "lamp", qty: 1, price: 30 }] }
```

Referenced:

```javascript
{ _id: 55, title: "Water plants less", authorId: 9 }
{ _id: 9, name: "Lena", about: "Writes about gardens" }
```

With **embedding**, one read brings everything, and one update changes everything atomically. With a **reference**, the document stores the `_id` of another one, and you need a second query or a `$lookup`. MongoDB does not check that the other document exists. There are no foreign keys.

### Questions that decide

| Question | Embed | Reference |
|---|---|---|
| Is it read together with the parent? | mostly | seldom |
| How many are there? | a few, with a known limit | many, or without a limit |
| Does it live without the parent? | no | yes |
| Do several parents share it? | no | yes |
| Does it change often on its own? | no | yes |

The lines of an order belong into the order: read together, limited, without a life of their own. A product does not belong into the order as a whole, because thousands of orders share it.

### One to few, one to many, one to very many

**One to few**, such as a person and their addresses: embed a list.

**One to many**, such as a book and some hundred reviews: use an own collection with a field `bookId` and an index on it. You can add the three newest reviews to the book for its page.

**One to very many**, such as a device and its measurements: always an own collection, with the reference on the side of the many. A list of millions of ids in the parent would break the 16 MB limit long before the end, and each new element would rewrite the parent.

```javascript
db.reviews.createIndex({ bookId: 1, createdAt: -1 })
db.reviews.find({ bookId: 7 }).sort({ createdAt: -1 }).limit(10)
```

### Many to many

A student takes several courses, and a course has many students. Put the list of ids on the side where it stays short.

```javascript
db.students.insertOne({ _id: 1, name: "Tara", courseIds: [10, 12] })
db.students.createIndex({ courseIds: 1 })
db.students.find({ courseIds: 10 })
```

The index has one entry for each course of each student, so "all students of course 10" is a quick search too. If the relation has its own data, such as a grade or a date, make a collection `enrollments` with one document per pair, as you would in SQL.

### Copies on purpose

An order page shows the name of the product. If the order stores only a `productId`, each page needs a lookup. So copy the name and the price into the order line. This is called **denormalization**. Ask two questions about each copy.

1. **Should it change when the original changes?** The price in an order must not. It is what the customer agreed to. This is not a copy but a historical fact.
2. **If it should change, how, and how late may it be?** An author's name in 2,000 articles must be updated in all of them, with an `updateMany` in the background. For some seconds, readers see the old name. If that is acceptable, and names change rarely, the copy is worth it.

Copy data that is read often and changes seldom. Do not copy a stock level.

### The atomic boundary

A document is also the unit of safety. Data with a rule across it should be in one document. "The total of the order is the sum of its lines" is easy to keep when both are inside, since one update changes both. If a rule crosses documents, you need a transaction. If you need transactions in most operations, move the borders of your documents.

### Typical mistakes

- **Tables rebuilt as collections.** Ten small collections, and every page uses four `$lookup` stages.
- **Lists without an end.** Comments, log entries, followers inside the parent.
- **Documents that are too large for their use.** A list page needs a title, but each document has 800 KB of text. The server reads whole documents into memory, so the cache is filled with text that nobody shows.
- **One collection per customer or per day.** Thousands of collections, each with indexes, cost memory and files. Use a field and an index.

### Exercise

Design the documents for a cooking site. A recipe has ingredients, steps, an author, tags and comments. The recipe page shows the recipe, the author's name, and the newest 5 comments with a link to all. Popular recipes have 20,000 comments.

### Solution

```javascript
db.recipes.insertOne({
  _id: 1,
  title: "Lentil soup",
  author: { id: 9, name: "Lena" },
  tags: ["soup", "winter"],
  ingredients: [{ name: "red lentils", amount: 200, unit: "g" }],
  steps: ["Wash the lentils.", "Cook for 20 minutes."],
  commentCount: 1,
  latestComments: [{ by: "Omar", text: "Very good", at: ISODate("2026-03-01") }]
})
db.comments.insertOne({
  recipeId: 1, by: "Omar", text: "Very good", at: ISODate("2026-03-01")
})
```

Ingredients and steps are limited and always read with the recipe. The author's name is copied, since it seldom changes, and the id leads to the full profile. All comments have their own collection with an index on `{ recipeId: 1, at: -1 }`. The recipe holds a count and the last five, kept short by `$push` with `$slice`. One read shows the page.

### Key points

- Start from the queries, not from the data.
- Embed what is read together, is limited in number, and has no life of its own.
- Reference what is shared, unlimited, or changes on its own.
- Copy fields that are read often and seldom change, and decide how copies are updated.

### Questions

Question: When do you embed and when do you reference?
Answer: I embed when the data is read with the parent, has a small fixed limit and does not exist without it, like the lines of an order. I reference when it is shared by several documents, can grow without limit, or is changed and read on its own.

Question: Is denormalization not a mistake?
Answer: In MongoDB it is a tool. A copied field saves a join on every read. It costs an extra update when the original changes, and readers may see an old value for a moment. It is a good deal for data that is read often and changes rarely, and a bad one for data such as stock levels.

Question: How would you model followers in a social network, where some people have ten million?
Answer: Not as a list in the user's document, because it would pass 16 MB and be slow to change. I would use a collection follows with one document per pair, unique on follower and followed, and an index in each direction. The number of followers is kept as a counter in the user.

Question: What happens in MongoDB when a referenced document is deleted?
Answer: Nothing. The reference stays and points to nothing, because there are no foreign keys. The application must delete or repair the references, if necessary in a transaction, and must handle a missing document when it reads.

## Patterns for large and busy data
Some problems appear in project after project, and good answers to them have names. This lesson shows the patterns for data that is large or read very often. In an interview, name the pattern, say what it solves, and say what it costs.

### Bucket

A device sends its temperature every ten seconds. With one document per value, you get 8,640 documents per device and day, each with its own `_id` and index entries. The **bucket pattern** groups values by a period.

```javascript
db.readings.updateOne(
  { sensor: 7, hour: ISODate("2026-03-01T10:00:00Z"), n: { $lt: 400 } },
  {
    $push: { values: { at: new Date(), c: 21.4 } },
    $inc: { n: 1, sum: 21.4 },
    $min: { low: 21.4 },
    $max: { high: 21.4 }
  },
  { upsert: true }
)
```

One document per hour holds 360 values, with their count, sum, lowest and highest value already computed. The average of an hour is `sum / n`, without reading any list. The index has 360 times fewer entries. The condition on `n` starts a new bucket if one gets too full.

For exactly this use, MongoDB has **time series collections**, which build the buckets internally, compress them by column and let you work with single measurements:

```javascript
db.createCollection("weather", {
  timeseries: { timeField: "at", metaField: "sensor", granularity: "seconds" },
  expireAfterSeconds: 60 * 60 * 24 * 90
})
db.weather.insertOne({ at: new Date(), sensor: 7, c: 21.4 })
```

Use them for measurements, prices over time and similar data that is added and seldom changed. Changes and deletes of single values are restricted. Build buckets by hand for other things, such as pages of a chat or a user's activity.

### Subset

A product has 5,000 reviews, but its page shows ten. If all are inside, every view loads megabytes. The **subset pattern** keeps the ten that are shown in the product, and all of them in another collection. The document stays small, and more of them fit into memory. The cost: a new review is written in two places.

### Extended reference

This is the copy from the last lesson with a name. The order contains not only `customerId` but also the few fields of the customer that the order page needs, for example name and city. You copy only what you use, not the whole customer.

### Computed

A page shows the average rating of a product. Computing it from 5,000 reviews on every view repeats the same work. The **computed pattern** stores the result and updates it when a review arrives:

```javascript
db.products.updateOne(
  { _id: 4 },
  { $inc: { ratingCount: 1, ratingSum: 5 } }
)
```

The average is the sum divided by the count. Reads are far more frequent than writes, so this saves nearly all of the work. A nightly job can compute the numbers again from the reviews and repair differences.

### Approximation

A counter of page views is increased 50,000 times per minute on one document. All these writes meet on the same place. The **approximation pattern** counts in the application and writes only sometimes, for example adding 100 in one of 100 cases. The number is slightly wrong, and nobody minds for page views. Never use it for money.

### Outlier

A shop's books have on average 50 buyers, so a list of buyers inside the book is fine. One book has 400,000. Do not design everything for this one. The **outlier pattern** handles the exception: normal books hold the list, and a book that passes a limit gets the flag `hasMore: true`, and its other buyers go to a second collection. The code reads the second part only when the flag is there.

### An overview

| Pattern | Problem | Cost |
|---|---|---|
| bucket | very many small documents over time | single values are harder to change |
| subset | large documents of which little is shown | two writes |
| extended reference | the same lookup on every read | copies can be old |
| computed | the same calculation on every read | the value must be kept right |
| approximation | too many writes on one counter | not exact |
| outlier | a few extreme cases | extra code path |

### Do not begin with patterns

Write the simplest model that serves your most important queries. Measure. Then add a pattern where a real problem shows. Each pattern moves work from reading to writing or into your code, and that work must be tested.

### Exercise

A news site shows for each article: title, text, the number of likes, the names of the first three people who liked it, and whether the current user liked it. Popular articles have a million likes. Which patterns do you use, and what do the documents look like?

### Solution

```javascript
db.articles.insertOne({
  _id: 1, title: "New bridge opens", body: "...",
  likeCount: 1, firstLikes: [{ userId: 9, name: "Lena" }]
})
db.likes.createIndex({ articleId: 1, userId: 1 }, { unique: true })
db.likes.insertOne({ articleId: 1, userId: 9 })
```

`likeCount` is the computed pattern, and `firstLikes` a subset with extended references. The million likes have their own collection. Its unique index prevents double likes and answers "did this user like it" with one lookup. A new like is first inserted into `likes`. Only if that succeeds is the counter raised.

### Key points

- Bucket: many small values become one document for a period. For measurements, use time series collections.
- Subset and extended reference keep in the document just what a page shows.
- Computed values move work from many reads to a few writes.
- Handle extreme cases as exceptions, not as the base of the design.

### Questions

Question: What is the bucket pattern, and when would you use a time series collection?
Answer: It groups many small records, such as measurements of one device in one hour, into one document, often with precomputed sums. That reduces the number of documents and index entries. For measurements with a time field, a time series collection does this inside the server with good compression, so I would use it first.

Question: How do you store an average rating so that reading it is cheap?
Answer: Keep the count and the sum in the product and raise both with $inc when a rating arrives. The average is computed by a division. Storing only the average would need a read before each write and is not safe with several writers.

Question: What does the subset pattern improve?
Answer: The size of the documents that are read often. Only the shown part is embedded, and the full list is in another collection. So one read serves the page, less data goes over the network, and more documents fit into the cache.

Question: One of a million users has 300 times more data than all others. How do you deal with that?
Answer: Use the outlier pattern. Keep the simple model for the normal case, mark the exceptional documents with a flag, and store their overflow in extra documents. The code checks the flag and reads the rest only then.

## Patterns for varied data, trees and versions
The second group of patterns is about shape: documents that differ from each other, data that forms a tree, and data whose shape changes while the application is running.

### Polymorphic

A calendar holds meetings, birthdays and flights. They share a title and a time, and differ in the rest. Put them in **one** collection with a field that names the kind.

```javascript
db.entries.insertMany([
  { kind: "meeting", start: ISODate("2026-03-02T09:00:00Z"),
    title: "Plan the spring sale", room: "B2", guests: [7, 9] },
  { kind: "flight", start: ISODate("2026-03-05T06:20:00Z"),
    title: "To Cairo", number: "XX 123", seat: "14A" }
])
db.entries.createIndex({ start: 1 })
```

One query on `start` gives the whole week. With three collections, you would need three queries and a merge. The code looks at `kind` and decides how to show an entry. Use this when things are mostly queried together. If they are never read together, separate collections are clearer.

### Attribute

Products have many different properties, and customers filter by any of them: color, watts, material, screen size. An index on each of 80 fields is not possible, since a collection may have at most 64 indexes, and each one costs. The **attribute pattern** turns the fields into a list of pairs.

```javascript
db.goods.insertOne({
  name: "Desk lamp",
  attributes: [
    { k: "color", v: "red" },
    { k: "watts", v: 9 }
  ]
})
db.goods.createIndex({ "attributes.k": 1, "attributes.v": 1 })
db.goods.find({
  attributes: { $all: [
    { $elemMatch: { k: "color", v: "red" } },
    { $elemMatch: { k: "watts", v: { $lte: 10 } } }
  ] }
})
```

One index now serves all properties. The queries are longer. An alternative is a **wildcard index**, `{ "details.$**": 1 }`, which indexes every field below `details`. It leaves the documents natural, but one query can normally use it for only one of the fields.

### Trees

Categories, comments with answers, folders: a tree can be stored in several ways. Suppose the path Home > Lighting > Desk lamps.

| Form | A document looks like | Good for | Bad for |
|---|---|---|---|
| parent reference | `{ _id: "desk", parent: "lighting" }` | moving a branch, finding children | finding all descendants |
| child references | `{ _id: "lighting", children: ["desk"] }` | showing one level | large numbers of children |
| list of ancestors | `{ _id: "desk", ancestors: ["home", "lighting"] }` | all descendants, the path | moving a branch |
| path as text | `{ _id: "desk", path: ",home,lighting," }` | subtree by pattern | moving a branch |

The list of ancestors is the best general choice for categories, because they seldom move. Combine it with the parent:

```javascript
db.categories.insertMany([
  { _id: "home", parent: null, ancestors: [] },
  { _id: "lighting", parent: "home", ancestors: ["home"] },
  { _id: "desk", parent: "lighting", ancestors: ["home", "lighting"] }
])
db.categories.createIndex({ ancestors: 1 })
db.categories.find({ ancestors: "home" })
```

The last query returns everything below `home`, at any depth, from the index. With only a parent reference, you would use `$graphLookup`, which follows the references step by step.

### Schema versioning

You want to replace the field `phone: "111"` by a list `phones`. In a relational database, you change the table once. Here, old and new documents can live side by side, if they say which they are.

```javascript
{ _id: 1, name: "Mina", phone: "111" }
{ _id: 2, name: "Omar", schemaVersion: 2,
  phones: [{ kind: "work", number: "222" }] }
```

The code has one function that turns any version into the newest:

```javascript
function upgradeCustomer(doc) {
  if (!doc.schemaVersion) {
    const { phone, ...rest } = doc;
    const phones = phone ? [{ kind: "main", number: phone }] : [];
    return { ...rest, phones, schemaVersion: 2 };
  }
  return doc;
}

const old = { _id: 1, name: "Mina", phone: "111" };
console.log(JSON.stringify(upgradeCustomer(old)));
console.log(JSON.stringify(upgradeCustomer(upgradeCustomer(old))));
```

Output:
```text
{"_id":1,"name":"Mina","phones":[{"kind":"main","number":"111"}],"schemaVersion":2}
{"_id":1,"name":"Mina","phones":[{"kind":"main","number":"111"}],"schemaVersion":2}
```

The second line shows that the function is safe to run twice. Each document is upgraded when it is next saved (**lazy migration**), and a background job converts the rest in batches. Remember that **queries** see the stored form. Until the job is done, a search by number must look in both `phone` and `phones.number`.

### Document versioning

Some data needs its history, such as contracts. Keep the current state in one collection and copy the old state to a second one before each change, with a `revision` number. The current documents stay small and quick, and the history is there when someone asks. The change and the copy belong in one transaction, or you write the history first.

### Exercise

A forum has threads with answers, and answers to answers, up to any depth. A page shows a complete thread, up to 500 posts, in the right order and with indentation. Choose a tree form and write the query.

### Solution

Store each post with the thread and a path built from sortable parts.

```javascript
db.posts.insertMany([
  { thread: 5, path: "0001", text: "How do I clean a lamp?" },
  { thread: 5, path: "0001.0001", text: "With a dry cloth." },
  { thread: 5, path: "0001.0001.0001", text: "Thank you!" },
  { thread: 5, path: "0001.0002", text: "Switch it off first." }
])
db.posts.createIndex({ thread: 1, path: 1 }, { unique: true })
db.posts.find({ thread: 5 }).sort({ path: 1 })
```

Sorting by the path gives exactly the order of reading, and the number of dots is the depth. Posts never move, so the weakness of paths does not matter. The unique index prevents two answers with the same number.

### Key points

- Keep things that are queried together in one collection, with a field for the kind.
- The attribute pattern indexes many different properties with one index.
- For trees, a list of ancestors finds whole branches, and a parent reference makes moving easy.
- A version field lets old and new documents live side by side during a migration.

### Questions

Question: How do you model products with very different properties that users can filter by?
Answer: Common fields such as name and price are normal fields. For the varying ones I use a list of key and value pairs with one compound index on both, the attribute pattern. A wildcard index on a details object is an alternative when queries filter by one property at a time.

Question: How do you store a category tree so that all products below a category are found quickly?
Answer: Store in each category the list of its ancestors, and index it. A search for one ancestor returns the whole branch at any depth. Moving a branch then means updating all of its descendants, which is rare for categories.

Question: How do you change the shape of documents without downtime?
Answer: Add a version field. Deploy code that can read both versions and writes the new one. Convert old documents when they are saved, and the rest with a batched background job. When none is left, remove the old code and tighten the validation rules.

Question: What is the polymorphic pattern?
Answer: Documents of different kinds that share some fields live in one collection, and a field names the kind. It fits when they are listed or searched together, because one query and one index serve all of them.

## Validation rules and safe migrations
"MongoDB has no schema" is only half true. The database does not force one on you, but you can ask it to. Without rules, a typing error in one script leaves `prcie` in a thousand documents, and nobody notices until the monthly report.

### A validator

Give the collection a **JSON Schema**.

```javascript
db.createCollection("customers2", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "email", "createdAt"],
      properties: {
        name: { bsonType: "string", minLength: 1 },
        email: { bsonType: "string", pattern: "^[^@ ]+@[^@ ]+$" },
        createdAt: { bsonType: "date" },
        level: { enum: ["basic", "gold"] },
        phones: {
          bsonType: "array",
          maxItems: 10,
          items: {
            bsonType: "object",
            required: ["number"],
            properties: { number: { bsonType: "string" } }
          }
        }
      }
    }
  }
})
db.customers2.insertOne({ name: "Mina", email: "mina" })
```

The insert fails with `Document failed validation` (error 121). The error details list what is wrong: `createdAt` is missing, and `email` does not fit the pattern.

- `required` names the fields that must exist.
- `bsonType` names the type: `string`, `int`, `long`, `double`, `decimal`, `date`, `objectId`, `bool`, `array`, `object`. `"number"` accepts every kind of number. A list such as `["string", "null"]` allows several.
- `enum`, `minimum`, `maximum`, `pattern`, `maxItems` limit the values.
- `additionalProperties: false` forbids fields that are not listed. If you use it, you must list `_id` too. It catches typing errors, but every new field then needs a change of the rule first.

Rules that compare two fields use normal operators beside the schema: `{ $expr: { $lt: ["$startsAt", "$endsAt"] } }`. Combine both with `$and`.

### Changing the rules later

```javascript
db.runCommand({
  collMod: "customers2",
  validator: { $jsonSchema: { bsonType: "object", required: ["name"] } },
  validationLevel: "moderate",
  validationAction: "warn"
})
```

| Setting | Value | Effect |
|---|---|---|
| validationLevel | `strict` (default) | checks every insert and update |
| validationLevel | `moderate` | does not check updates of documents that were already invalid |
| validationAction | `error` (default) | refuses the write |
| validationAction | `warn` | accepts it and writes to the server's log |

Adding a rule does **not** check existing documents. Find the bad ones with the schema as a filter:

```javascript
const rules = { bsonType: "object", required: ["name", "email"] };
db.customers2.find({ $nor: [{ $jsonSchema: rules }] }).limit(5)
```

A good way to introduce rules in an old system: find and repair the bad documents, set the rule with `warn` for some days, read the log, and then switch to `error`.

### Where should rules live

Check in both places. The application gives friendly messages ("Please enter an e-mail address") and can call other code. The database is the last guard against scripts, old versions and other services. Libraries such as Mongoose for Node.js define a schema in the application. That schema protects only what goes through this library.

Rules that MongoDB cannot check are references to other documents, and limits over several documents, except uniqueness through a unique index.

### Migrating a large collection

You want to convert the price from a floating point number to `Decimal128` in 40 million documents. One `updateMany` would run for a long time, load the replicas, and be hard to stop. Work in small steps, ordered by `_id`, and select only documents that still need the change.

```javascript
let last = MinKey();
while (true) {
  const ids = db.products
    .find({ _id: { $gt: last }, price: { $type: "double" } }, { _id: 1 })
    .sort({ _id: 1 }).limit(1000).toArray().map(d => d._id);
  if (ids.length === 0) break;
  db.products.updateMany(
    { _id: { $in: ids }, price: { $type: "double" } },
    [{ $set: { price: { $round: [{ $toDecimal: "$price" }, 2] } } }]
  );
  last = ids[ids.length - 1];
  sleep(100);
}
```

`MinKey()` is a special value smaller than all others. The filter on the type makes the job safe to repeat: after a crash, you start it again and it skips what is done. The pause lets the replicas keep up. This finds only values stored as `double`. In the shell, whole numbers such as 30 are stored as integers, so check with `$type` which types really exist before you begin:

```javascript
db.products.aggregate([
  { $group: { _id: { $type: "$price" }, n: { $sum: 1 } } }
])
```

This small query, "which types does this field have", is one of the most useful in an old database.

### The order of a migration

1. Release code that can read the old and the new form.
2. Release code that writes the new form.
3. Run the background job.
4. Check that no old document is left.
5. Remove the code for the old form, and make the validation rule strict.

### Exercise

A collection `bookings` should only accept documents with a `room` (integer from 1 to 40), `from` and `to` (dates), and `to` after `from`. Write the validator.

### Solution

```javascript
db.createCollection("bookings", {
  validator: {
    $and: [
      { $jsonSchema: {
          bsonType: "object",
          required: ["room", "from", "to"],
          properties: {
            room: { bsonType: "int", minimum: 1, maximum: 40 },
            from: { bsonType: "date" },
            to: { bsonType: "date" }
          }
      } },
      { $expr: { $lt: ["$from", "$to"] } }
    ]
  }
})
```

The schema checks each field alone, and `$expr` compares two. Overlapping bookings of the same room cannot be prevented here, because a validator sees only one document.

### Key points

- `$jsonSchema` lets the server refuse documents with a wrong shape.
- New rules do not check old documents. Search for them with `$nor`.
- Introduce rules with `warn` first, then switch to `error`.
- Migrate large collections in small, repeatable batches.

### Questions

Question: Is MongoDB schemaless?
Answer: The server does not require a schema, but every application has one, at least in its code. With $jsonSchema validators you can let the server enforce required fields, types and limits. So the schema is flexible, not absent.

Question: You add a validator to an existing collection. What happens with the old documents?
Answer: Nothing at first. They stay as they are and can be read. When such a document is updated, strict validation refuses the update if the result does not fit, while moderate validation lets updates of already invalid documents pass.

Question: How would you change a field in 50 million documents safely?
Answer: First deploy code that understands both forms. Then run a job that takes about a thousand documents at a time by _id, changes only those that still have the old form, and pauses between batches. It can be stopped and repeated, and the replicas do not fall behind.

Question: What can a validator not check?
Answer: Anything outside of the one document: whether a referenced document exists, whether two bookings overlap, or whether a total over a collection stays below a limit. Uniqueness needs a unique index, and the others need a transaction or application logic.
