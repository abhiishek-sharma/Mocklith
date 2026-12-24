---
title: First steps with MongoDB
level: basic
---

## Documents, collections and BSON
A web shop sells lamps with a height and a color, books with an author and a number of pages, and food with a date. In a relational database, you need many columns that are mostly empty, or a set of tables that must be joined for each page. MongoDB stores each product as one **document** that has exactly the fields it needs.

```javascript
{
  _id: 4,
  name: "Backpack",
  price: 55,
  tags: ["travel", "gift"],
  size: { height: 50, width: 30 }
}
```

A document is a set of names with values. A value can be a number, a text, a date, a list, or another document. If you know JSON, you can read it.

### The vocabulary

| MongoDB | Relational database |
|---|---|
| database | database |
| collection | table |
| document | row |
| field | column |
| `_id` | primary key |
| embedded document or array | often a second table with a join |

A **collection** is a group of documents. By default, it does not check their shape. Two documents in one collection may have different fields. This is flexible, and it is a responsibility: the shape of the data now lives in your code. A later chapter shows how to add rules.

### Every document has an _id

The field `_id` is unique in its collection and cannot change. If you do not give one, the driver creates an **ObjectId**, a value of 12 bytes that looks like `ObjectId("65f0a1b2c3d4e5f601020304")`.

| Bytes | Content |
|---|---|
| 4 | seconds since 1970 |
| 5 | a random value made once per process |
| 3 | a counter |

So many programs can create ids at the same time without asking the server, and the ids are roughly sorted by the time of creation. You can also use your own value, such as a country code or an order number, if it is unique and never changes.

> An ObjectId is not a secret. It shows when the document was made, and others can be guessed. Always check whether the user may see a document, not only whether they know its id.

### BSON, the format on the wire and on disk

MongoDB does not store text. It stores **BSON**, a binary form of JSON with more types. The server can jump over a field without reading it, and it knows the type of each value.

| Type | In the shell | Notes |
|---|---|---|
| 32-bit integer | `Int32(5)` | up to about 2.1 billion |
| 64-bit integer | `Long("5000000000")` | for large ids and sums |
| floating point | `5.5` or `Double(5)` | not exact |
| decimal | `Decimal128("19.99")` | exact, for money |
| string | `"Pune"` | UTF-8 |
| date | `ISODate("2026-03-01T10:00:00Z")` | milliseconds, always UTC |
| boolean, null | `true`, `null` | null is a value, not a missing field |
| array, object | `[1, 2]`, `{ a: 1 }` | up to 100 levels deep |
| binary | `BinData(...)`, `UUID("...")` | hashes, keys, small images |

Three points cause real bugs.

**Numbers and texts are different.** `{ price: 55 }` does not match `{ price: "55" }`. If one import writes texts, your queries miss those documents and show no error. Different kinds of numbers, however, compare by value, so `5` matches `5.0`.

**Money needs Decimal128** or whole cents. A normal number is a floating point value, and `0.1 + 0.2` is not exactly `0.3`.

**Dates must be real dates.** A text such as `"03/01/2026"` cannot be sorted or compared correctly. The database has only UTC, so save the user's time zone in a second field if you need it.

### The limits

A document may have at most 16 MB. That is a lot of text, and it is a warning: a document that grows toward this limit is a design mistake, usually a list without an end. Files belong in an object store. MongoDB also has **GridFS**, a convention of the drivers that cuts a file into pieces in two collections.

### When MongoDB fits

It fits well when data is read and written as whole things, such as a product, a user profile or a form; when shapes vary or change often; and when you expect to spread the data over several servers later.

A relational database is the better choice when many different queries combine the same data in ways that you do not know yet, when most operations change several records under strict rules, or when a team depends on SQL for reports. MongoDB can join and has transactions, but a design that needs them everywhere works against the database.

### One operation, one document

The key promise: a change to **one document** is atomic. Other readers see it completely or not at all, even when it changes ten fields and two lists. If an order holds its lines inside itself, you can never see an order with half of its lines. Good designs use this fact, as you will see in the chapter about schema design.

### Exercise

Turn these three rows of two tables into one document: customer 7 is Mina from Pune; she has the phone numbers `111` (home) and `222` (work). Choose good types and say why.

### Solution

```javascript
{
  _id: 7,
  name: "Mina",
  city: "Pune",
  phones: [
    { kind: "home", number: "111" },
    { kind: "work", number: "222" }
  ]
}
```

A person has few phone numbers, and they are shown together with the person, so they belong inside. The numbers are texts, because they can begin with `0` or `+` and nobody calculates with them.

### Key points

- A document holds nested fields and lists, up to 16 MB.
- `_id` is unique and never changes. An ObjectId contains the time of its creation.
- BSON has real types, and the number 55 does not match the text "55".
- A change to one document is always atomic.

### Questions

Question: What is BSON, and why does MongoDB not simply store JSON?
Answer: BSON is a binary format with the structure of JSON. It has more types, such as dates, 64-bit integers, decimals and binary data, and it stores lengths, so that the server can skip fields quickly. JSON is only text and knows one kind of number.

Question: What does an ObjectId consist of, and what follows from that?
Answer: Four bytes of time in seconds, five random bytes per process, and a counter of three bytes. Clients can create ids without the server, and sorting by _id is roughly sorting by creation time. It is not a secret and must not replace an access check.

Question: Why does a query for price 20 not find a document whose price was imported from a CSV file?
Answer: The import probably stored the price as a string. MongoDB compares types, so the number 20 and the text "20" are different. Convert the field during the import, and add a validation rule so that it cannot happen again.

Question: What does it mean that operations on a single document are atomic?
Answer: All changes of one update to one document become visible together, or none does. Other clients never see a half changed document. So related data in one document does not need a transaction.

## Installing MongoDB and the first session
You learn the query language by typing it. This lesson starts a server, shows the shell, and creates the two small collections that the rest of the course uses.

### Starting a server

The easiest way is a container.

```bash
docker run --name mongo -d -p 27017:27017 \
  -v mongodata:/data/db \
  mongo:8 --replSet rs0
docker exec -it mongo mongosh --eval 'rs.initiate()'
docker exec -it mongo mongosh
```

`mongod` is the server process. 27017 is its usual port. `--replSet rs0` and `rs.initiate()` turn the single server into a **replica set** with one member. You do not need this for simple queries, but transactions and change streams work only in a replica set, so it is good to have it from the start. If a program outside the container cannot connect, add `?directConnection=true` to the address, since the set knows itself only by the container's name.

You can also install the packages for your system from the MongoDB repository, or use a hosted cluster such as MongoDB Atlas. There you get a connection string and no server work.

A connection string looks like this:

```text
mongodb://app:secret@db1.example.com:27017,db2.example.com:27017/shop?replicaSet=rs0
mongodb+srv://app:secret@cluster.example.com/shop
```

The first lists the servers. The second asks the DNS for them. Keep such strings out of your code, since they contain a password.

### The shell

`mongosh` is the command line client. It is a JavaScript environment, so you can use variables and loops.

| Command | Does |
|---|---|
| `show dbs` | lists databases |
| `use shop` | switches to `shop`, which need not exist yet |
| `show collections` | lists collections |
| `db.stats()` | sizes of the current database |
| `db.orders.countDocuments()` | counts |
| `db.orders.find().help()` | shows what you can do with a result |
| `it` | shows the next 20 results |
| `exit` | leaves |

MongoDB creates databases and collections when you insert the first document. That is convenient, and it also means that a typing error creates something new. `db.order.insertOne(...)` in place of `db.orders` gives no error, and you search for your data later. If a collection seems empty, check its name and `db.getName()` first.

### The sample data

```javascript
use shop

db.products.insertMany([
  { _id: 1, sku: "lamp", name: "Desk lamp", price: 30, stock: 12,
    tags: ["home", "light"], size: { height: 40, width: 15 } },
  { _id: 2, sku: "note", name: "Notebook", price: 4, stock: 200,
    tags: ["paper"] },
  { _id: 3, sku: "pen", name: "Pen set", price: 12, stock: 0,
    tags: ["paper", "gift"] },
  { _id: 4, sku: "bag", name: "Backpack", price: 55, stock: 7,
    tags: ["travel", "gift"], size: { height: 50, width: 30 } }
])
```

The answer lists the ids: `{ acknowledged: true, insertedIds: { '0': 1, '1': 2, '2': 3, '3': 4 } }`.

```javascript
db.orders.insertMany([
  { _id: 101, customer: "Mina", city: "Pune", status: "paid",
    day: ISODate("2026-03-01"),
    items: [{ sku: "lamp", qty: 1, price: 30 },
            { sku: "pen", qty: 2, price: 12 }] },
  { _id: 102, customer: "Omar", city: "Cairo", status: "paid",
    day: ISODate("2026-03-01"), items: [{ sku: "note", qty: 5, price: 4 }] },
  { _id: 103, customer: "Mina", city: "Pune", status: "open",
    day: ISODate("2026-03-03"), items: [{ sku: "bag", qty: 1, price: 55 }] },
  { _id: 104, customer: "Lena", city: "Pune", status: "paid",
    day: ISODate("2026-04-02"),
    items: [{ sku: "note", qty: 10, price: 4 },
            { sku: "bag", qty: 1, price: 55 }] },
  { _id: 105, customer: "Omar", city: "Cairo", status: "cancelled",
    day: ISODate("2026-04-05"), items: [] }
])
```

Keep these five orders at hand. All results in the chapter about aggregation come from them. The totals are 54, 20, 55, 95 and 0.

### The first queries

```javascript
db.products.findOne({ sku: "pen" })
db.products.find({ price: { $lt: 20 } }, { name: 1, price: 1, _id: 0 })
```

The second returns two documents:

```text
[ { name: 'Notebook', price: 4 }, { name: 'Pen set', price: 12 } ]
```

The first argument is the **filter**. `{ $lt: 20 }` means "less than 20". Names that begin with `$` are operators. The second argument is the **projection**, the list of fields that you want. `findOne` returns one document or `null`, while `find` returns a **cursor**, a pointer to the results that fetches them in portions. The shell prints the first 20.

### Loading and saving files

```bash
mongoimport --uri "$MONGO_URL" --db shop --collection people \
  --type csv --headerline --columnsHaveTypes people.csv
mongoexport --uri "$MONGO_URL" --db shop --collection people \
  --out people.json
```

With `--columnsHaveTypes`, the header line of the CSV file names the types, as in `name.string(),born.date(2006-01-02)`. Without it, the tool guesses, and phone numbers become numbers. The date in the brackets is a sample that shows the format, not a value. These tools are for moving data and not for backups, because JSON cannot hold every BSON type exactly by default.

### Many test documents

A loop in the shell creates enough data to see what an index does.

```javascript
const batch = [];
for (let n = 1; n <= 100000; n++) {
  batch.push({
    userId: n % 5000,
    kind: n % 50 === 0 ? "buy" : "view",
    at: new Date(Date.UTC(2026, 0, 1) + n * 60000)
  });
  if (batch.length === 1000) db.events.insertMany(batch.splice(0));
}
db.events.countDocuments();
```

`batch.splice(0)` empties the list and returns its content, so each insert sends 1000 documents. The count is 100000.

### Exercise

Find the name and stock of all products that have more than 5 pieces, without `_id`. Then find out how many events of the kind `buy` exist.

### Solution

```javascript
db.products.find({ stock: { $gt: 5 } }, { name: 1, stock: 1, _id: 0 })
db.events.countDocuments({ kind: "buy" })
```

The first returns the desk lamp, the notebook and the backpack. The second returns 2000, since every fiftieth event is a purchase.

### Key points

- `mongod` is the server and `mongosh` the shell, which understands JavaScript.
- Databases and collections appear with the first insert, so a typing error creates a new one.
- `find(filter, projection)` returns a cursor, `findOne` a document or null.
- Start even a single server as a replica set, so that transactions and change streams work.

### Questions

Question: What does find return?
Answer: A cursor, not the documents themselves. The driver fetches the results in batches while you iterate, so a query with a million results does not need to fit in memory. The shell prints the first 20 automatically.

Question: You inserted documents, but show collections lists a collection that you did not expect. What happened?
Answer: Collections are created by the first insert, without a declaration. A typing error in the name, or a wrong current database, silently creates a new one. In a team, you can prevent this by giving the application no right to create collections.

Question: Why would you run a single development server as a replica set?
Answer: Multi-document transactions and change streams need the oplog of a replica set and give an error on a standalone server. A set with one member behaves like production in this respect.

Question: Why is mongoexport not a backup tool?
Answer: It writes JSON or CSV, which can lose exact types, and it does not export indexes and other settings. mongodump writes BSON together with the metadata, and larger systems use snapshots or a managed backup.
