---
title: Project with a parcel tracking service
level: advanced
---

## Parcel service part 1: model, rules and safe updates
You will build the database of a parcel service. Drivers scan parcels at each station. Customers open a page and see where their parcel is. The office wants numbers per day and city. Scanners have a bad connection, so they often send the same scan twice, or in the wrong order.

### Step 1: write down the work

| Operation | How often |
|---|---|
| store a scan | 500 per second |
| show one parcel with its history | 300 per second |
| show a customer's parcels, newest first | 50 per second |
| list parcels that are late | every minute |
| numbers per day and city | dashboard, a few per minute |

The parcel page is the main read. It needs the parcel and all its scans. A parcel has 5 to 20 scans, never thousands. So the scans go **into** the parcel. One read shows the page, and one update stores a scan together with the new state.

### Step 2: the document

```javascript
{
  _id: "P-1001",
  sender: { id: 7, name: "Mina" },
  to: { name: "Omar", street: "Lake Road 4", city: "Pune" },
  state: "in_transit",
  promisedFor: ISODate("2026-03-04T18:00:00Z"),
  createdAt: ISODate("2026-03-01T08:00:00Z"),
  lastScanAt: ISODate("2026-03-02T05:10:00Z"),
  scans: [
    { id: "s-1", at: ISODate("2026-03-01T09:00:00Z"), station: "Delhi 2",
      state: "accepted" },
    { id: "s-2", at: ISODate("2026-03-02T05:10:00Z"), station: "Pune 1",
      state: "in_transit" }
  ]
}
```

The number of the parcel is the `_id`, since it is unique and never changes. The sender is an extended reference: the id for joining, and the name for the page. The address is a copy on purpose. If Omar moves next year, this parcel still went to the old street. `state` and `lastScanAt` repeat the newest scan, because lists and searches need them without opening the array.

### Step 3: rules

```javascript
db.createCollection("parcels", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["_id", "sender", "to", "state", "createdAt", "scans"],
    properties: {
      _id: { bsonType: "string", pattern: "^P-[0-9]+$" },
      state: { enum: ["created", "accepted", "in_transit", "delivered", "lost"] },
      createdAt: { bsonType: "date" },
      lastScanAt: { bsonType: "date" },
      scans: {
        bsonType: "array", maxItems: 200,
        items: { bsonType: "object", required: ["id", "at", "station", "state"] }
      }
    }
  } }
})
```

`maxItems: 200` is a safety limit. A scanner that goes wild cannot blow up a document.

### Step 4: store a scan

Three things can go wrong: the same scan arrives twice, an old scan arrives late, and two scans arrive at the same moment. One update with a pipeline handles all of them.

```javascript
function addScan(parcelId, scan) {
  return db.parcels.updateOne(
    { _id: parcelId, "scans.id": { $ne: scan.id } },
    [
      { $set: { scans: { $sortArray: {
        input: { $concatArrays: ["$scans", [scan]] }, sortBy: { at: 1 }
      } } } },
      { $set: {
        state: { $last: "$scans.state" },
        lastScanAt: { $max: "$scans.at" }
      } }
    ]
  );
}
```

Read it line by line.

- The filter finds the parcel only if no scan with this id is in the list. A repeated scan matches nothing, and nothing changes.
- The first stage appends the scan and sorts the list by time. So a late scan goes to its right place.
- The second stage takes the state from the last scan. `"$scans.state"` is the list of all states, in order. If an old scan arrives after "delivered", the parcel stays delivered.
- The complete update is atomic. Two scans at the same moment are applied one after the other.

When `matchedCount` is 0, there are two possible reasons: the scan was already there, or the parcel does not exist. The program checks which one it is with a small `find`. In the first case it answers "OK", because for the scanner the work is done.

> The scan contains input from outside. Check its types in the application first. In a pipeline, a text that begins with `$` would be read as a field name, so wrap free text in `$literal`, or refuse it.

### Step 5: create a parcel

```javascript
db.parcels.insertOne({
  _id: "P-1002", sender: { id: 7, name: "Mina" },
  to: { name: "Lena", street: "Hill Street 9", city: "Delhi" },
  state: "created", createdAt: new Date(),
  promisedFor: new Date(Date.now() + 3 * 86400000), scans: []
}, { writeConcern: { w: "majority" } })
```

If the client repeats the request after a network error, it sends the same `_id`, and error 11000 tells the server that the parcel exists. The number comes from the counter that you know from `findOneAndUpdate`, or from a range of numbers that each office gets in advance.

### Exercise

A driver marks a parcel as delivered and adds a signature image of 60 KB. The team wants to store it in the scan. What do you say?

### Solution

The page and every scan update read and write the whole document. With the image, it grows from 2 KB to over 60 KB, and 300 page views per second load it for nothing. Put the image into an object store or into its own collection with the parcel number, and keep only a reference in the scan. The page loads it when someone opens the proof of delivery. This is the subset idea: the hot document contains only what is shown.

### Key points

- List the operations and their frequency before you draw a document.
- Embed the scans, because they are few and always read with the parcel.
- An id for each event makes repeats harmless.
- An update with a pipeline can append, sort and derive fields in one atomic step.

### Questions

Question: Why are the scans embedded and not stored in their own collection?
Answer: A parcel has only a few scans, they are shown together with it, and the state must fit the newest scan. One document gives one read for the page and one atomic update for a scan. If there were thousands of scans per parcel, a separate collection would be better.

Question: How does the design deal with the same scan arriving twice?
Answer: Each scan has its own id from the device. The filter of the update requires that no scan with this id exists. The second attempt matches nothing and changes nothing, so the operation is idempotent.

Question: Why is the state stored in the parcel although it can be read from the last scan?
Answer: Lists and searches filter by state, and a plain field can be indexed simply. It is a computed value, and since it is set in the same atomic update as the scan, it cannot differ from the list.

Question: The address is copied into each parcel. Is that a problem when a customer moves?
Answer: No, it is desired. The parcel records where it was sent. The address book of the customer lives in another document and can change without touching old parcels.

## Parcel service part 2: lists, numbers, live updates and growth
The core works. Now come the lists, the dashboard, messages to customers, and the question of what happens when there are a hundred times more parcels.

### Step 6: indexes for the other operations

```javascript
db.parcels.createIndex({ "sender.id": 1, createdAt: -1 })
db.parcels.createIndex(
  { promisedFor: 1 },
  { partialFilterExpression: {
      state: { $in: ["created", "accepted", "in_transit"] } } }
)
```

The first serves the list of a customer: equality, then sort. The second is partial. Of 50 million parcels, perhaps 400,000 are on their way, and only they are in the index. The query for late parcels must repeat the condition:

```javascript
db.parcels.find({
  state: { $in: ["created", "accepted", "in_transit"] },
  promisedFor: { $lt: new Date() }
}, { "to.city": 1, promisedFor: 1 }).sort({ promisedFor: 1 }).limit(100)
```

Check with `explain("executionStats")` that the plan has an IXSCAN on this index and that about 100 documents are examined.

The page of one parcel needs no index of its own, because it searches by `_id`.

### Step 7: numbers for the dashboard

The office wants, for each day and city, the delivered parcels and how many of them were late. Computing this over all parcels takes long. So a job computes the last three days again every ten minutes and stores the result.

```javascript
const since = new Date(Date.now() - 3 * 86400000);
since.setUTCHours(0, 0, 0, 0);
db.parcels.aggregate([
  { $match: { state: "delivered", lastScanAt: { $gte: since } } },
  { $group: {
      _id: {
        day: { $dateTrunc: { date: "$lastScanAt", unit: "day" } },
        city: "$to.city"
      },
      delivered: { $sum: 1 },
      late: { $sum: { $cond: [{ $gt: ["$lastScanAt", "$promisedFor"] }, 1, 0] } }
  } },
  { $merge: { into: "deliveriesByDay", whenMatched: "replace" } }
])
```

`since` is set to midnight, so that the oldest day is computed completely. Otherwise the job would replace a full day by a part of it. The `$match` needs an index on `{ state: 1, lastScanAt: 1 }`. The job can run twice without harm. The dashboard reads some hundred documents from `deliveriesByDay` and sorts by `"_id.day"`.

### Step 8: tell the customer

When a parcel is delivered, the customer gets a message. Do not send it in the request of the scanner. The message service may be slow, and the scanner would wait. A small program listens to a change stream:

```python
PIPELINE = [
    {"$match": {
        "operationType": "update",
        "updateDescription.updatedFields.state": "delivered",
    }}
]


def run(parcels, positions, sent):
    saved = positions.find_one({"_id": "delivered-mail"})
    options = {"resume_after": saved["token"]} if saved else {}
    with parcels.watch(PIPELINE, **options) as stream:
        for change in stream:
            parcel_id = change["documentKey"]["_id"]
            try:
                sent.insert_one({"_id": f"{parcel_id}:delivered"})
                send_message(parcel_id)
            except DuplicateKeyError:
                pass
            positions.replace_one(
                {"_id": "delivered-mail"},
                {"token": change["_id"]},
                upsert=True,
            )
```

`change["_id"]` is the resume token. The collection `sent` prevents a second message when an event is delivered again. Consider the order: this code first notes and then sends. If it crashes between the two, the customer gets **no** message. The other order could send **two**. You must choose, because exactly once is not possible across two systems. For a message about a parcel, two are better than none, so a careful version writes `state: "sending"` first, then sends, then sets `state: "sent"`, and a job looks for entries that were left at `sending`.

### Step 9: test the difficult parts

Write tests against a real MongoDB in a container, not against an imitation, because the update pipelines must really run.

- Send the same scan ten times in parallel. The list must contain it once.
- Send "delivered" first and then an older scan. The state must stay "delivered".
- Call `rs.stepDown()` during a load test. After some seconds everything must go on, and no confirmed scan may be missing.

### Step 10: growth

Today there are 50 million parcels of 2 KB, or 100 GB before compression. In a year it could be a billion.

1. **Archive.** After 90 days nobody looks at a delivered parcel. A job moves old ones to a cheaper place. This keeps the hot set small. A TTL index could delete them directly, if the law and the business allow it.
2. **Shard**, if the writes are still too many. `{ _id: 1 }` would be poor, since the numbers grow, and all new parcels would go to one shard. `{ _id: "hashed" }` spreads scans and page views evenly, and both are targeted, because they know the number. The customer's list and the late parcels must then ask all shards. They are rare, so this is acceptable.

The choice follows from the table in step 1: 800 of 850 operations per second use the parcel number.

### Exercise

The late list must run separately for each city, because every office looks only at its own. Which index do you use, and does the sharding decision change?

### Solution

The partial index becomes `{ "to.city": 1, promisedFor: 1 }` with the same condition: equality first, then range and sort. Each office reads only its own entries. The shard key stays. A key that begins with the city would be bad: few different values, very large cities, and the page of a parcel would not know the city. The list of an office runs once per minute, so asking all shards does not matter.

### Key points

- Partial indexes keep "work that is still open" small and fast.
- Summaries are computed again for whole recent days and stored with `$merge`.
- Send messages outside of the request, and decide between twice and never.
- The table of operations decides about the shard key.

### Questions

Question: Why does the statistics job compute the last three days completely and not add new parcels to the old numbers?
Answer: Computing a day again and replacing the result is idempotent. The job can fail, run twice or meet late scans, and the numbers are right after the next run. Adding would count parcels twice after a repeat.

Question: Can you guarantee that a customer gets exactly one message?
Answer: Not across a database and a separate message service. A crash between sending and recording leaves you uncertain. You can choose at least once and give each message an id so that the receiver can drop repeats, or at most once and accept missing messages.

Question: Why is a hashed shard key right for the parcels?
Answer: Nearly all operations look up one parcel by its number, so equality is all they need, and a hash spreads growing numbers evenly over the shards. The few queries by customer or date go to all shards, which is acceptable because they are rare.

Question: What does the partial index on promisedFor require from the query?
Answer: The query must contain a condition that lies within the filter of the index, here the same list of open states. Without it, the planner cannot be sure that the index has all results, and will not use it.
