---
title: In depth
level: advanced
---

## Write concern and read concern
A replica set has one primary that takes writes and secondaries that copy them. If the primary fails, the others elect a new one. Write concern says how many members must confirm a write. With `w: 1`, only the primary has it, so a failover can roll it back. With `w: "majority"`, an acknowledged write survives a normal failover. Read concern `"majority"` returns only data that will not be rolled back. Reading from secondaries can return old data because copying takes time. It is not a free way to scale: every secondary applies all the writes too.

```javascript
db.payments.insertOne(
  { orderId: 77, amount: 40 },
  { writeConcern: { w: "majority", wtimeout: 5000 } }
);

db.payments.find({ orderId: 77 }).readConcern("majority");
```

### Key points

- Only the primary had the write when it confirmed it.

### Questions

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

### Key points

- New dates are always the highest values, so all inserts land on the same shard while the others stay idle.

### Questions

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

### Key points

- The driver can run the function again after a temporary error, and the transaction can still fail at the end.

### Questions

Question: Why should you not send a confirmation email inside the function you pass to withTransaction?
Answer: The driver can run the function again after a temporary error, and the transaction can still fail at the end. The email could go out twice, or go out for a change that never happened, so send it after the commit.
