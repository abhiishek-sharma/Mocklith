---
title: Inside MongoDB and running it
level: advanced
---

## WiredTiger, memory and watching the server
A database that was fast for a year gets slow within a week, although nobody changed the code. Usually the data that is used every day no longer fits into memory. To see that coming, you must know how MongoDB stores data and what it keeps in memory.

### The storage engine

**WiredTiger** is the part of `mongod` that stores documents and indexes. Each collection and each index is a B-tree in a file of its own.

- Documents are compressed in blocks on disk, with **snappy** by default. `zstd` compresses better and costs more processor time. Index entries leave out repeated beginnings of keys.
- Writers lock single documents, not the whole collection. If two operations change the same document at the same time, one of them notices the conflict and repeats its work. You do not see this, except in a transaction.
- Readers see a consistent state from an older version of the document, so they do not wait for writers.

### The cache

WiredTiger has its own **cache** with uncompressed documents and index pages. By default it takes half of the memory minus 1 GB. With 32 GB, that is 15.5 GB. The rest is used by the operating system for its file cache, by connections, sorts and aggregations. In a container, make sure that MongoDB sees the limit of the container, or set `--wiredTigerCacheSizeGB`.

The data that your application uses regularly is the **working set**: the hot documents and the hot parts of the indexes. If it fits into the cache, most reads take microseconds. If not, each miss needs a read from disk, which is a hundred times slower or worse. The step comes suddenly.

### From a write to the disk

1. The change is made in the cache. The page is now dirty.
2. A record goes to the **journal**, a log file. It is written to disk at the latest after 100 milliseconds, or at once if the write asks for it with `j: true` or a write concern of `majority`.
3. Every 60 seconds, a **checkpoint** writes all dirty pages to the data files and creates a consistent state.

After a crash, MongoDB starts from the last checkpoint and repeats the journal. If too many pages are dirty, the threads of the application must help to write them out, and the latency rises. This shows that the disk cannot keep up.

### Deleting does not shrink files

When you delete documents, the space inside the files is used again for new ones, but the files keep their size. The command `compact` can give space back. To replace most of a collection, copying the rest into a new collection is often better.

### What to watch

```javascript
const s = db.serverStatus();
print("connections", s.connections.current);
print("cache used", s.wiredTiger.cache["bytes currently in the cache"]);
print("cache max", s.wiredTiger.cache["maximum bytes configured"]);
print("pages read", s.wiredTiger.cache["pages read into cache"]);
db.orders.stats({ scale: 1024 * 1024 }).totalIndexSize;
```

In the terminal, `mongostat` prints a line per second with operations, cache and connections, and `mongotop` shows which collections cost the most time.

| Signal | Possible meaning |
|---|---|
| pages read into the cache rise strongly | the working set no longer fits |
| cache nearly full and many dirty pages | the disk is too slow for the writes |
| many queued operations | overload, or one very slow operation |
| examined documents far above returned ones | missing indexes |
| replication lag grows | a secondary cannot keep up |
| connections near the limit | clients are created per request |
| disk more than 80 percent full | plan now, not at 95 |

A monitoring system should collect these and raise alarms. Hosted clusters show them in their console.

### Tuning, in the right order

1. Fix the queries and indexes. This gives the most.
2. Make the working set smaller: remove unused indexes, move large rarely used fields into another collection, archive old data.
3. Add memory.
4. Use faster disks. MongoDB should run on SSDs.
5. Distribute the data over shards.

Changing parameters of the engine is hardly ever the answer. On Linux, follow the notes for production: use the XFS file system, allow enough open files, and give the machine a small `vm.swappiness`. `mongosh` prints warnings about such points when it connects. Read them.

### Exercise

A server has 64 GB of memory. The collection has 400 GB of data and 60 GB of indexes. Users mostly read documents of the last 30 days, about 15 GB, with an index of 40 GB that begins with a random id. Reads from disk are high. Explain, and suggest two improvements.

### Solution

The cache has about 31.5 GB. The hot documents would fit, but the index with random ids is touched everywhere, so all of its 40 GB is hot. Together they need 55 GB. First, look for a smaller index: one that begins with the date keeps the recent entries together, so that only a small part of it is hot. Second, drop unused indexes, or move documents older than a year into an archive. If neither is possible, double the memory.

### Key points

- WiredTiger locks documents, compresses data on disk, and keeps an uncompressed cache.
- The cache is half of the memory minus 1 GB by default.
- A write is safe on one server when its journal record is on disk. Checkpoints follow every minute.
- Performance falls suddenly when the working set outgrows the cache.

### Questions

Question: What is the working set, and why does it matter?
Answer: It is the part of the documents and indexes that is used regularly. If it fits into the cache, reads are served from memory. If it grows beyond that, many reads go to disk and the latency jumps. Smaller indexes, archived data or more memory help.

Question: What is the difference between the journal and a checkpoint?
Answer: The journal is a log to which changes are written within 100 milliseconds or at once. A checkpoint writes all changed pages to the data files every 60 seconds. After a crash the server loads the last checkpoint and repeats the journal records after it.

Question: You deleted half of a collection, but the disk is as full as before. Why?
Answer: WiredTiger keeps the file size and marks the space as free for new documents of this collection. compact can return space to the system, or you copy the remaining documents to a new collection and drop the old one.

Question: What does WiredTiger lock during an update?
Answer: Only the document. Other documents of the same collection can be changed at the same time. If two operations change the same document, one succeeds and the other detects a write conflict and is repeated by the server.

## Replica sets, elections and the oplog
A single server fails one day. The disk breaks, or somebody restarts it for an update. A **replica set** is a group of servers with the same data. If one fails, another takes over within seconds, without a person. In production you never run MongoDB in any other way.

### The members

One member is the **primary**. It takes all writes. The others are **secondaries**. They copy the changes from the primary, or from another secondary.

```javascript
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "db1.example.com:27017" },
    { _id: 1, host: "db2.example.com:27017" },
    { _id: 2, host: "db3.example.com:27017" }
  ]
})
rs.status()
```

`rs.status()` shows each member with its state, such as `PRIMARY`, `SECONDARY` or `RECOVERING`, and the time of its last operation. `rs.printSecondaryReplicationInfo()` shows how far each one is behind.

Three members with data, in three different data centers or zones, are the standard. A set can have up to 50 members, and up to 7 of them vote.

### The oplog

The primary writes each change into the **oplog**, a capped collection in the database `local`. A secondary reads new entries from there and applies them. The entries are **idempotent**: applying one twice gives the same result. So `$inc: { n: 1 }` is stored as "set n to 8". An `updateMany` on 100,000 documents becomes 100,000 entries.

The oplog has a fixed size, so old entries are overwritten. The time that it covers is the **oplog window**. `rs.printReplicationInfo()` shows it. If a secondary is off for longer than this window, it can no longer catch up and needs an **initial sync**, a full copy of all data. Make the window at least one to three days long.

### Elections

Members send each other a heartbeat every two seconds. If the secondaries do not hear from the primary for 10 seconds, one of them calls an election. It wins if it gets the votes of a **majority of all voting members**, and only a member with sufficiently new data gets a vote. In total, a failover usually takes less than 15 seconds.

The majority counts all members, not only those that are alive.

| Voting members | Majority | May fail |
|---|---|---|
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |

Two members are no better than one, and four no better than three. If a network cut separates a primary from the majority, it steps down and becomes a secondary. So there are never two primaries that can both confirm a write with majority. This prevents **split brain**.

During an election there is no primary. Writes wait, and drivers with retryable writes repeat them. Your application should survive some seconds of errors. Test it: `rs.stepDown()` makes the primary give up its role.

### Special members

| Setting | Effect |
|---|---|
| `priority: 0` | never becomes primary, for example in a far data center |
| `hidden: true` | invisible for the application, for backups or reports |
| `secondaryDelaySecs: 3600` | stays one hour behind, as protection against mistakes |
| arbiter | votes but has no data |

An **arbiter** looks like a cheap third member. It has a trap: if one of the two servers with data fails, writes with majority cannot be confirmed any more, because only one of the needed two has the data. Prefer three members with data.

### Rollback

A primary takes a write, confirms it to the client, and dies before any secondary has it. Another member becomes primary. When the old one returns, its last writes do not exist in the common history. It must remove them: a **rollback**. The removed documents are saved in files, but for the application they are gone. The next lesson shows how the write concern `majority` prevents this for confirmed writes.

### Maintenance without downtime

For updates, take one secondary after the other: stop it, update, start it, wait until it has caught up. At the end, let the primary step down and do the same there. This is a **rolling** maintenance. MongoDB is upgraded one major version at a time in this way. Then you raise the `featureCompatibilityVersion` after some days, which turns on the new storage features and makes going back difficult.

### Exercise

A company has two data centers. It puts two members in A and one in B. What happens when A fails, when B fails, and when the line between them is cut? How would you improve the setup?

### Solution

If A fails, B has one of three votes, no majority, so there is no primary. B can only be read. If B fails, A has two votes and continues. If the line is cut, A keeps or elects the primary, and B stays secondary. So a failure of A stops all writes. A third location solves it: one member in each of A, B and C. Then any single location can fail. If C is small, it can hold just one member with `priority: 0`.

### Key points

- One primary takes writes, and secondaries repeat the oplog.
- An election needs a majority of all voting members, so use an odd number.
- The oplog window limits how long a member may be away.
- Writes that did not reach a majority can be rolled back after a failover.

### Questions

Question: What happens when the primary of a replica set fails?
Answer: The secondaries notice missing heartbeats after about 10 seconds. One of them with recent data calls an election and becomes primary if it gets a majority of the votes. Drivers find the new primary by themselves, and retryable writes are repeated. When the old one returns, it joins as a secondary.

Question: Why does a replica set with two members not give high availability?
Answer: The majority of two is two. If one fails, the other cannot win an election and steps down or stays secondary, so no writes are possible. You need three voting members to survive the loss of one.

Question: What is the oplog?
Answer: A capped collection in which the primary records every change in an idempotent form. Secondaries read and apply it, and change streams are built on it. Because its size is fixed, a member that is away for longer than its time window needs a full initial sync.

Question: Why do entries in the oplog say "set n to 8" and not "add 1 to n"?
Answer: They must be idempotent. After a restart or a new sync, a secondary may apply some entries a second time. Setting a value again changes nothing, while adding again would give a wrong result.

Question: What is wrong with a set of two data members and an arbiter?
Answer: When one data member fails, a primary exists thanks to the arbiter's vote, but a write with majority concern cannot be confirmed, since only one member has data. The application then waits or loses safety. A third data member avoids this.

## Write concern, read concern and read preference
Is a write safe when the server says "OK"? Can a read show something that later disappears? In a replica set, the answer depends on three settings. They let you choose between speed and safety for each operation, and interviewers like to see whether you can keep them apart.

### Write concern: who must confirm

```javascript
db.payments.insertOne(
  { orderId: 77, amount: Decimal128("40.00") },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
)
```

| Value | OK means | Risk |
|---|---|---|
| `w: 0` | sent, no answer | you do not even see errors |
| `w: 1` | the primary has it | lost if the primary fails before it was copied |
| `w: "majority"` | a majority has it in its journal | survives a failover |
| `j: true` | also in the journal on disk | for `w: 1`, survives a crash of the process |

Since version 5.0, `majority` is the default in normal replica sets. It costs one network round trip to the nearest secondary. Use `w: 1` only for data that you can lose, such as page views.

`wtimeout` limits the waiting. If the time runs out, you get an error, but the write is **not undone**. It exists on the primary and will probably reach the others. So before you repeat, make sure that a repetition is harmless, for example with your own `_id`.

### Read concern: how safe is what I see

| Level | Returns |
|---|---|
| `local` | the newest data of this member, which may be rolled back later; the default |
| `available` | like local, but in sharded clusters possibly also orphaned documents |
| `majority` | only data that a majority has, so it cannot be rolled back |
| `linearizable` | the primary checks that it is still the primary, so you see every write that was confirmed before; slow |
| `snapshot` | the state of one moment over several reads |

An example for the difference: the primary has a write that no other member has yet. A `local` read on the primary shows it. If the primary then fails, the write is rolled back, and the user has seen something that never happened. A `majority` read would not have shown it yet.

### Read preference: whom do I ask

| Mode | Reads from |
|---|---|
| `primary` | only the primary; the default |
| `primaryPreferred` | the primary, or a secondary if there is none |
| `secondary` | only secondaries |
| `secondaryPreferred` | secondaries, or the primary if there is none |
| `nearest` | the member with the shortest network time |

```javascript
db.orders.find({ city: "Pune" }).readPref("secondaryPreferred")
```

Secondaries are behind. A user who saves something and reads it from a secondary may see the old state. `maxStalenessSeconds` (at least 90) leaves out members that are too far behind.

Do not use secondaries to get more capacity for your normal traffic. If you have three members that are all 60 percent busy and one fails, the other two cannot carry the load. Secondaries are right for reports, for exports, and for users on another continent who can live with slightly old data.

### Causal consistency: read your own writes

If you do want to read from secondaries, a **session** can guarantee an order.

```javascript
const session = db.getMongo().startSession({ causalConsistency: true });
const people = session.getDatabase("shop").people;
people.updateOne({ _id: 7 }, { $set: { city: "Delhi" } },
  { writeConcern: { w: "majority" } });
people.find({ _id: 7 }).readPref("secondary").readConcern("majority").toArray();
session.endSession();
```

The session remembers the logical time of its last write. The secondary waits until it has reached this time and only then answers. So you see your own change. Both `majority` settings are needed for the full guarantee.

### Typical combinations

| Data | Write concern | Read concern | Read preference |
|---|---|---|---|
| payments, orders | majority | majority | primary |
| profile, normal pages | majority | local | primary |
| nightly report | any | majority | secondary |
| page views, logs | w: 1 | local | any |

### Exercise

A shop writes orders with `w: 1`. After a failover, three customers have a confirmation e-mail, but their orders do not exist. Explain what happened. What do you change, and what does it cost?

### Solution

The primary confirmed the orders after storing them only for itself, and the e-mails went out. It failed before a secondary had copied them. The new primary never had them, and when the old one came back, it rolled them back. With `w: "majority"`, the confirmation comes only when at least two of three members have the order, and such a member wins the election. The cost is the time to the fastest secondary, normally a few milliseconds in one region. The three orders can perhaps be found in the rollback files of the old primary.

### Key points

- Write concern decides when a write is confirmed, read concern which data you may see, read preference which member you ask.
- `w: "majority"` survives a failover, `w: 1` may not.
- A timeout of the write concern does not undo the write.
- Reads from secondaries can be old, and they are no reserve for normal load.

### Questions

Question: Explain the difference between write concern and read concern.
Answer: Write concern says how many members must have a write before the client gets its confirmation. Read concern says which state a read may return, for example only data that a majority has. Together, majority for both means that you read only confirmed data that no failover can remove.

Question: Your write with w: "majority" returns a wtimeout error. Is the document saved?
Answer: Probably yes. The primary has it, but not enough members confirmed it in time. MongoDB does not undo it. Check whether it exists, or make the operation safe to repeat, before you send it again.

Question: Should you send reads to the secondaries to make the application faster?
Answer: Not for normal traffic. The data can be out of date, each secondary must also apply all writes, and after the failure of one member the others would be overloaded. It makes sense for reports, for backups, and for users who are far from the primary.

Question: How can a user read their own write from a secondary?
Answer: With a causally consistent session. The driver sends the logical time of the last write along, and the secondary waits until it has applied everything up to it. Write and read should both use majority.

## Transactions and concurrency
A change to one document is atomic, and a good model puts related data into one document. But a transfer from one account to another changes two. If the program stops in between, money has disappeared. For such cases, MongoDB has transactions over several documents, collections and shards.

### A transaction in code

```python
from pymongo import ReadPreference
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern


def transfer(client, source, target, amount):
    accounts = client.bank.accounts
    entries = client.bank.entries

    def work(session):
        taken = accounts.update_one(
            {"_id": source, "balance": {"$gte": amount}},
            {"$inc": {"balance": -amount}},
            session=session,
        )
        if taken.matched_count == 0:
            raise ValueError("not enough money")
        accounts.update_one(
            {"_id": target}, {"$inc": {"balance": amount}}, session=session
        )
        entries.insert_one(
            {"from": source, "to": target, "amount": amount}, session=session
        )

    with client.start_session() as session:
        session.with_transaction(
            work,
            read_concern=ReadConcern("snapshot"),
            write_concern=WriteConcern("majority"),
            read_preference=ReadPreference.PRIMARY,
        )
```

The three operations become visible together, or none of them does. `with_transaction` starts it, runs `work`, commits, and repeats when the server reports a temporary problem.

The most frequent mistake is to forget `session=session` in one of the calls. That operation then runs **outside** of the transaction, is visible at once, and stays when the rest is rolled back. There is no warning.

### How it works

- All reads see one **snapshot**, the state at the start of the transaction.
- Changes are collected and become visible to others only at the commit.
- Two transactions that change the same document do not wait for each other. The second one fails at once with a **WriteConflict**. The error has the label `TransientTransactionError`, and `with_transaction` runs the function again.
- A normal update outside of a transaction that meets a document in an open transaction waits and repeats itself, until the transaction ends.

So `work` can run several times. It must not do anything that cannot be undone, such as sending a mail or calling a payment service. Do that after the commit. An error of your own, such as the `ValueError` here, ends the transaction, and nothing is stored.

If the commit itself is interrupted, the driver sends it again (label `UnknownTransactionCommitResult`). A commit can safely be repeated.

### Limits and cost

| Limit | Value |
|---|---|
| running time | 60 seconds by default |
| waiting for a lock on a collection | 5 milliseconds by default |
| needed | a replica set or a sharded cluster |

While a transaction is open, the server must keep old versions of documents in its cache. Long or large transactions put pressure on it. Keep them short, and change some dozens of documents rather than a hundred thousand. Transactions over several shards use a two-phase commit and are clearly slower.

### Write skew

Snapshots do not prevent every anomaly. Two doctors are on duty, and at least one must stay. Both transactions read "two on duty", and each sets another doctor to "off". They change different documents, so there is no conflict. Now nobody is on duty. The cure is to make them touch the same document, for example a counter in the document of the shift:

```javascript
db.shifts.updateOne({ _id: "2026-03-01", onDuty: { $gte: 2 } },
  { $inc: { onDuty: -1 } }, { session })
```

Now the second transaction gets a conflict, repeats, and finds only one.

### Often you do not need one

1. **Put it into one document.** An order with its lines needs no transaction.
2. **Order the steps.** Insert the order first with the state `pending`, then lower the stock, then set `confirmed`. A job cleans up orders that stay pending. After any crash, the state is understandable.
3. **Saga.** For steps in several services, each step has a counter step that undoes it, such as "refund" for "charge". A transaction cannot cover another service anyway.
4. **Outbox.** You must change a document and send a message. Store the message in a list inside the same document, or in a collection `outbox` in the same transaction. A worker, or a change stream, sends it afterwards.

### Exercise

A function reads the stock of a product inside a transaction with `find_one`, checks it in Python, and writes the new number with `$set`. Is this safe when many people buy? Is there a simpler way?

### Solution

It is safe if both calls get the session. When two transactions change the same product, one gets a write conflict and is repeated with fresh data. But many buyers of one product then mean many conflicts and repeats. A single `update_one({"_id": p, "stock": {"$gte": 1}}, {"$inc": {"stock": -1}})` is atomic by itself, needs no transaction, and is much faster. Without a transaction, the version with read and `$set` would lose updates.

### Key points

- Every operation in a transaction needs the session as a parameter.
- Write conflicts abort a transaction, and `with_transaction` repeats the function.
- Nothing that cannot be undone belongs into the function.
- Prefer one document, ordered steps or an outbox before you use transactions everywhere.

### Questions

Question: Does MongoDB support ACID transactions?
Answer: Yes. Changes to one document were always atomic. Transactions over several documents, collections and shards exist too, with snapshot isolation. They need a replica set, are limited to 60 seconds by default, and cost more than single document changes, so a good schema needs them rarely.

Question: What is a TransientTransactionError?
Answer: A label on errors after which the whole transaction can be tried again, such as a write conflict or a lost primary. withTransaction in the drivers repeats the callback for it. So the callback must be free of side effects outside the database.

Question: One update inside your transaction stays although the transaction was aborted. Why?
Answer: The session was probably not passed to that call. The operation then ran on its own, outside of the transaction. Every operation must receive the session.

Question: How do you change a document and reliably send a message about it?
Answer: Write the message to an outbox in the same atomic step, inside the document or in a second collection with a transaction. A worker reads the outbox, sends the message and marks it as sent. It can happen twice after a crash, so the receiver must recognize repeats.

## Sharding and choosing a shard key
A replica set copies the same data to all members. It helps against failures, but each server still holds everything and one primary takes all writes. When the data or the writes are too much for the largest sensible machine, you split the data. In MongoDB, this is built in and is called **sharding**.

### The parts

- A **shard** is a replica set that holds a part of the data.
- **`mongos`** is a router. The application connects to it as to a normal server.
- The **config servers** are a replica set that stores which data is where.

```javascript
sh.enableSharding("shop")
db.orders.createIndex({ customerId: 1, _id: 1 })
sh.shardCollection("shop.orders", { customerId: 1, _id: 1 })
sh.status()
```

You choose for each large collection a **shard key**, one or more fields. An index that begins with these fields must exist. MongoDB divides the range of the key into **chunks**, usually up to 128 MB, and gives them to the shards. The **balancer** moves chunks in the background when one shard has clearly more data than another. Collections that are not sharded live on one shard.

### Targeted and scattered queries

```javascript
db.orders.find({ customerId: 42 })
db.orders.find({ status: "late" })
```

The first contains the beginning of the shard key. `mongos` asks only the shard that has customer 42. This is a **targeted** query. The second does not contain it, so all shards must be asked, and the results are merged: **scatter-gather**. With 20 shards, each such query costs 20 servers some work, and the slowest one decides the time. You do not gain capacity for them by adding shards.

### What makes a good key

| Property | Why | Bad example |
|---|---|---|
| many different values | a chunk with only one value cannot be split | `country` |
| no value too frequent | all its documents must stay together | a `customerId` with half of all orders |
| does not only grow | otherwise all inserts go to the last chunk | `createdAt`, ObjectId |
| part of most queries | queries go to one shard | a random number |

These wishes contradict each other, so you must weigh them. For orders, `{ customerId: 1, _id: 1 }` is a good compromise: the inserts are spread over the customers, the orders of one customer are together, and the `_id` allows splitting even a very large customer.

A **hashed** key, `{ deviceId: "hashed" }`, spreads values that grow evenly. Queries for a single value remain targeted, but ranges go to all shards. This small calculation shows both effects.

```javascript
const shards = 4;
const hash = n => (Math.imul(n, 2654435761) >>> 0) / 2 ** 32;
const ids = Array.from({ length: 1000 }, (_, i) => 9000 + i);

const byRange = [0, 0, 0, 0];
const byHash = [0, 0, 0, 0];
for (const id of ids) {
  byRange[Math.min(shards - 1, Math.floor(id / 2500))]++;
  byHash[Math.floor(hash(id) * shards)]++;
}
console.log("by range:", byRange.join(" "));
console.log("by hash: ", byHash.every(n => n > 200 && n < 300));
```

Output:
```text
by range: 0 0 0 1000
by hash:  true
```

The newest 1,000 ids all land on the last shard with ranges, and evenly on all four with a hash.

### Mistakes and how to repair them

A chunk that cannot be split because all of its documents have the same key is a **jumbo chunk**. It stays where it is and makes one shard too full. `refineCollectionShardKey` adds a field to the end of the key, so that splitting works again.

If the key was simply wrong, `sh.reshardCollection("shop.orders", { customerId: 1 })` builds the collection with a new key while it is in use. It copies all the data, needs a lot of space, and slows writes for a short time at the end. It is a rescue and not a plan.

### What gets harder

- **Unique indexes** must begin with the shard key. A unique `email` in a collection sharded by `customerId` is not possible. Keep a small separate collection for it, with the address as its key.
- **Updates of one document** should contain the shard key or `_id`. With only `_id`, the server must ask all shards.
- **Joins and transactions** across shards work, but slowly.
- **Backups** must be consistent over all shards.
- **Moving chunks** costs disk and network. Set a time window for the balancer if you have a quiet period.

**Zones** bind ranges of the key to certain shards. If the key begins with `region`, the data of European customers can stay on servers in Europe.

### Do not shard too early

First improve indexes and schema, archive old data, and take a bigger server. One replica set can handle several terabytes and tens of thousands of operations per second. But begin early enough: distributing data costs work, and a cluster at its limit has no reserve for it.

### Exercise

A chat application stores messages with `roomId`, `sentAt`, `userId` and `text`. Main query: the newest 50 messages of a room. Some rooms are very active. Evaluate these keys: `{ sentAt: 1 }`, `{ roomId: 1 }`, `{ roomId: 1, sentAt: 1 }`, `{ _id: "hashed" }`.

### Solution

`{ sentAt: 1 }` sends all new messages to one shard. `{ roomId: 1 }` makes the main query targeted, but a very active room becomes a jumbo chunk. `{ roomId: 1, sentAt: 1 }` is the best: the query goes to the shard or the few shards with this room, comes out sorted, and large rooms can be split by time. `{ _id: "hashed" }` spreads writes perfectly, but every query for a room must ask all shards. One limit remains with the best key: a single extremely active room writes to one shard at a time.

### Key points

- `mongos` routes queries with the shard key to one shard, and others to all.
- A good key has many values, spreads writes, and occurs in the main queries.
- Keys that only grow need a hash or a different first field.
- Resharding is possible but expensive, so test the key with real queries first.

### Questions

Question: What makes a good shard key?
Answer: High cardinality, an even distribution, no values that only grow, and presence in most queries. Often a compound key is best, such as customer and order id. Then writes are spread, the queries of a customer go to one shard, and large customers can still be split.

Question: Why is an ObjectId or a timestamp a poor ranged shard key?
Answer: New values are always the largest, so all inserts go to the last chunk and thus to one shard, while the others are idle. A hashed key spreads them, at the price that range queries go to all shards.

Question: What is a scatter-gather query?
Answer: A query without the shard key. The router must send it to all shards and merge the answers. It is slower, and it does not scale when you add shards, because every shard works on every query.

Question: How do you enforce a unique e-mail address when users are sharded by another key?
Answer: A unique index must contain the shard key at its start, so it cannot be done directly. Keep a second collection with the e-mail address as its key, insert there first, and create the user only if that succeeds, or do both in a transaction.

Question: What is the difference between replication and sharding?
Answer: Replication copies the same data to several servers for safety and availability. Sharding splits the data so that each server holds only a part, for more storage and more writes. In production every shard is itself a replica set.

## Security and backups
Databases have been found open on the internet, copied, and deleted, with a note demanding money. In almost every case, the server listened to the whole world and asked for no password. This lesson shows the few steps that prevent this, and what to do when data is lost anyway.

### Access

A new `mongod` installed from a package listens only on `localhost`, but does not check users. Before you open it to the network, turn on **authorization**.

```yaml
net:
  port: 27017
  bindIp: 127.0.0.1,10.0.0.11
  tls:
    mode: requireTLS
    certificateKeyFile: /etc/ssl/mongodb/server.pem
    CAFile: /etc/ssl/mongodb/ca.pem
security:
  authorization: enabled
  keyFile: /etc/mongodb/keyfile
replication:
  replSetName: rs0
```

This is a part of `/etc/mongod.conf`. `bindIp` lists the addresses on which it listens. `keyFile` holds a secret that the members of the replica set use among themselves. It is needed as soon as authorization is on.

Create the first administrator from the same machine, and then one account per purpose:

```javascript
use admin
db.createUser({
  user: "admin", pwd: passwordPrompt(),
  roles: [{ role: "userAdminAnyDatabase", db: "admin" }, "clusterMonitor"]
})
db.createUser({
  user: "shop_app", pwd: passwordPrompt(),
  roles: [{ role: "readWrite", db: "shop" }]
})
```

`passwordPrompt()` asks for the password, so it does not end up in the history. A user belongs to the database in which it was created. The client must name that one with `authSource=admin`. A forgotten `authSource` is the usual reason for "Authentication failed" with a correct password.

| Role | Allows |
|---|---|
| `read`, `readWrite` | data of one database |
| `dbAdmin` | indexes, statistics, validation, but no reading of data |
| `userAdmin` | creating users, so in effect everything |
| `clusterMonitor` | reading the state for monitoring |
| `backup`, `restore` | what the tools need |
| `root` | everything; only for emergencies |

You can define your own roles, down to single collections and actions. Combine this with views when someone may see only some fields.

### Encryption

TLS protects data on the network. Encrypted disks protect against theft of a disk. With **client-side field level encryption**, the driver encrypts chosen fields before they leave the application. The server, its administrators and its backups see only encrypted bytes. **Queryable Encryption** goes further and allows equality and range searches on such fields. The keys are kept in a separate key service. Use this for the few really sensitive fields, not for all.

### Other protection

- Allow connections only from the application servers, by firewall or private network.
- Check input types against operator injection, as shown in the lesson about drivers.
- Switch off JavaScript on the server if you do not need it (`security.javascriptEnabled: false`).
- Install updates, and record administrative actions if your edition offers auditing.

### Backups

A replica set is **not** a backup. A wrong `deleteMany` reaches all members within a second.

```bash
mongodump --uri "$MONGO_URL" --oplog --gzip --archive=/backup/shop.gz
mongorestore --uri "$RESTORE_URL" --oplogReplay --gzip --archive=/backup/shop.gz
```

`mongodump` reads all documents and writes them as BSON, with the definitions of the indexes. With `--oplog`, it also records the changes that happen during the dump, and `--oplogReplay` applies them, so the result shows one moment. This works for a complete replica set, not for a single database. Dumps are simple and good up to some hundred gigabytes. The restore builds all indexes again, which takes long.

**Snapshots** of the disk are faster for large data. Journal and data must be on the same volume. For a sharded cluster, all parts must be copied at a consistent point, so use a tool made for it or a managed service.

**Point in time recovery** needs a snapshot plus the oplog since then. Managed services and the tools of the enterprise edition save the oplog continuously. In addition, a delayed member can save you from a mistake that you notice within the hour.

### Test it

Restore each month into a separate place. Count documents, run the application's most important queries, and measure the time. Keep copies in another account with other access rights, so that an attacker cannot delete them. Write down how much data you may lose and how long the recovery may take, and check whether your method fulfills both.

### Exercise

Someone ran `db.customers.updateMany({}, { $set: { level: "basic" } })` in production at 10:12. Before, 8 percent were `gold`. You have a snapshot from 02:00 and the oplog. The shop must keep running. What do you do?

### Solution

Do not restore over production, because all changes since 02:00 would be lost. Restore the snapshot on a separate server, and apply the oplog up to just before 10:12. From there, export the `_id` of all customers with `level: "gold"`. In production, set only those back to `gold` in batches, but not customers whose level was changed on purpose after 10:12. Then find out why a person could run this in production, and give people read access by default.

### Key points

- Turn on authorization and TLS, and do not bind to public addresses.
- Give each application its own user with `readWrite` on one database.
- `mongodump` with `--oplog` gives a consistent copy, and snapshots suit large data.
- A replica set does not protect against mistakes. Test your restores.

### Questions

Question: What are the first security steps for a new MongoDB server?
Answer: Enable authorization, create an administrator and a separate user with few rights for each application, bind only to private addresses behind a firewall, and require TLS. Then keep it updated and check that the backups are protected as well.

Question: Is a replica set with five members a backup?
Answer: No. Every delete or wrong update is copied to all members at once. It protects against failing machines. A backup is an older copy in another place that a mistake or an attacker in the live system cannot reach.

Question: When would you use client-side field level encryption?
Answer: When not even the administrators of the database or the hosting company may read certain fields, such as national identification numbers. The driver encrypts them before sending, and only clients with access to the key can read them. The cost is limited querying and careful handling of keys.

Question: Authentication fails although the password is right. What do you check?
Answer: The authentication database. Users are stored in the database in which they were created, often admin, and the connection string needs authSource=admin. Then I check for special characters in the password, which must be URL encoded, and the authentication mechanism.
