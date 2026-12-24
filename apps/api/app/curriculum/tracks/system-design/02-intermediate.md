---
title: Going further
level: intermediate
---

## Read replicas and old data
A database can copy its changes to other servers, called replicas. Reads can go to them while writes go to one leader. This gives more room for reads and a spare server if the leader fails. Most setups copy asynchronously: the leader answers before the replicas have the change. So a replica can be behind for a moment, and a user who saves a profile and loads the page again may see the old version. Send such reads to the leader for a short time after a write, or wait until the replica has reached that write. Asynchronous copying also means that the newest writes can be lost if the leader dies. Synchronous copying avoids that, but each write must wait for another server.

### Key points

- The read went to a replica that had not received the change yet.

### Questions

Question: A user changes their name, reloads and sees the old one. The database has read replicas. What happened and what can you do?
Answer: The read went to a replica that had not received the change yet. Read the user's own data from the leader shortly after a write, or wait until the replica has caught up to that write.

## Splitting data over several databases
Replicas help with reads, but every one of them holds all data and takes all writes. When the data or the writes are too much for one machine, you split them: each shard holds a part. The shard key decides where a row goes, and it is the most important choice. A good key spreads the load evenly and is part of most queries, so a request goes to one shard. If you split messages by day, all of today's writes hit one shard. If you split by user, one very large customer can still be too big. Queries over all shards, joins and transactions between them become slow or hard. Try simpler things first: better indexes, a larger machine, caching, and moving old data away.

```python
import zlib
from collections import Counter

messages = [(f"user-{i % 50}", "2026-05-01") for i in range(1000)]


def shard(key):
    return zlib.crc32(key.encode()) % 4


by_day = Counter(shard(day) for user, day in messages)
by_user = Counter(shard(user) for user, day in messages)
print("by day:", sorted(by_day.items()))
print("by user:", sorted(by_user.items()))
```

Output:
```text
by day: [(2, 1000)]
by user: [(0, 260), (1, 240), (2, 260), (3, 240)]
```

### Key points

- All new messages have the same date, so every write goes to one shard while the others rest.

### Questions

Question: Why is the date often a bad shard key for a system that stores new messages all day?
Answer: All new messages have the same date, so every write goes to one shard while the others rest. A key such as the conversation or user id spreads the writes.

## Queues move slow work out of the request
If a request must send an email, resize a picture and update a report, the user waits for all of it, and one failure breaks everything. Do only what the answer needs, put the rest into a queue, and let workers handle it. A peak then makes the queue longer but does not break the site. You pay with new questions. The user may not see the result at once, so show a status. A message may arrive twice, so workers must be safe to repeat. Order may change with several workers. And if workers are always slower than the incoming work, the queue grows without end. Watch the age of the oldest message, because it shows how late your users' work really is.

### Key points

- Check and save the order inside the request, because the user must know whether it worked.

### Questions

Question: Which parts of placing an order would you do inside the request, and which through a queue?
Answer: Check and save the order inside the request, because the user must know whether it worked. Emails, invoices, reports and search updates can go through a queue, since a short delay does no harm.

## Safe repeats with idempotency keys
Networks fail at the worst moment. A client sends "pay 20" and gets no answer. Was it paid or not? If the client tries again, the customer may pay twice, and if it does not, perhaps nothing was paid. An idempotency key solves this. The client creates a unique id for the action and sends the same id with every attempt. The server stores the id with the result. If the id is already known, it returns the saved result and does not pay again. Store the id and the change in one transaction, with a unique rule in the database, so that two attempts at the same moment cannot both pass. Requests that set a value, such as "set the address to X", are naturally safe to repeat.

```python
results = {}
balance = 100


def pay(key, amount):
    global balance
    if key not in results:
        balance -= amount
        results[key] = f"paid {amount}, balance {balance}"
    return results[key]


print(pay("order-7", 20))
print(pay("order-7", 20))
print(balance)
```

Output:
```text
paid 20, balance 80
paid 20, balance 80
80
```

### Key points

- The client, once for each intended action, and it must send the same key again when it retries.

### Questions

Question: Who should create the idempotency key, the client or the server, and why?
Answer: The client, once for each intended action, and it must send the same key again when it retries. The server cannot know by itself whether two equal requests are one retry or two real payments.
