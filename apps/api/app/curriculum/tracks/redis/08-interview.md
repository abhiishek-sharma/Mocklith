---
title: Redis interview preparation
level: advanced
---

## Redis review, tricky facts and scenario questions
Redis comes up in almost every interview for backend work, often inside a larger question: "design a rate limiter", "make this page faster", "how do you prevent double work". This lesson gives you a compact review, the facts that catch people, and longer scenarios as exercises. Answer each one aloud first.

### How to answer

Name the data type and the commands, then the cost, then what can go wrong. For "How would you build a leaderboard?" say: "A sorted set with the player as the member and the points as the score. `ZINCRBY` changes it, `ZRANGE REV` reads the top, `ZREVRANK` gives a place, all in logarithmic time. For equal points, I would count higher scores with `ZCOUNT`. The set must fit on one node." Three sentences, and the interviewer knows that you have used it.

Always say what happens when Redis is empty or down. Many candidates forget it, and it is the first thing that an experienced interviewer asks.

### The right type for the task

| Task | Type and command |
|---|---|
| cache an object | string with `EX`, or a hash |
| count views | `INCR` |
| do it only once | `SET key 1 NX EX` |
| unique visitors | HyperLogLog, `PFADD`, `PFCOUNT` |
| daily active users with numbers as ids | bitmap |
| ranking | sorted set |
| tasks for later | sorted set with the time as the score |
| last 50 entries | list with `LTRIM` |
| tags, common friends | set, `SINTER` |
| simple queue | list with `BLMOVE` |
| queue with confirmation | stream with a consumer group |
| message to all connected servers | pub/sub |
| shops near me | `GEOSEARCH` |

### The sentences to remember

| Topic | One sentence |
|---|---|
| Speed | data in memory, simple commands, one thread without locks |
| Atomic | each command, each `MULTI` block, each script; no rollback |
| Expiry | removed on access and by random samples, so memory is freed a little later |
| Eviction | `noeviction` by default; for a cache an `allkeys` policy |
| Persistence | snapshots lose minutes, the log with `everysec` about a second |
| Replication | asynchronous, so a failover can lose confirmed writes |
| Sentinel, Cluster | the first gives failover, the second also divides the keys |
| Slots | CRC16 modulo 16,384, braces keep keys together |
| Locks | `SET NX PX` with a token, a script to release, a fencing token for safety |

### Facts that catch people

**`SET` removes the expiry** of a key, unless you write `KEEPTTL`. `INCR` keeps it.

**`EXPIRE` with a negative time deletes the key** at once.

**A failed command in `MULTI` does not undo the others.**

**`KEYS`, `SMEMBERS` and `HGETALL` on large data stop all clients.**

**`TTL` returns -1 for no expiry and -2 for no key.**

**An empty collection does not exist.** When you remove the last item of a list, set or hash, the key disappears, and its expiry with it.

**Pub/sub stores nothing.** Who is not connected gets nothing.

**`XACK` does not delete** the entry from the stream.

**Adding nodes does not help a hot key.**

**A replica answers with old data**, and `WAIT` does not make Redis strictly consistent.

You can check two of these at once:

```text
> RPUSH q job1
(integer) 1
> EXPIRE q 100
(integer) 1
> LPOP q
"job1"
> EXISTS q
(integer) 0
> RPUSH q job2
(integer) 1
> TTL q
(integer) -1
```

The list disappeared with its last item. The new list has no expiry.

### Compared with other tools

- **Memcached**: only strings, several threads, no persistence. Good for a plain cache.
- **A relational database**: the source of truth, with durable transactions and free queries. Redis stands beside it.
- **Kafka or RabbitMQ**: built for many messages, long storage or complex routing. Streams are enough for moderate needs when you already run Redis.
- **A local cache in the process**: even faster, but each server has its own copy, so changes must be announced.

### Exercise

Scenario 1: A product page takes 900 ms. 90 percent of the time goes into three database queries. The page gets 2,000 requests per second for 50,000 products. Prices change several times a day and must be right within ten seconds. Design the cache.

### Solution

Cache aside with the finished page data as one JSON string: key `page:v1:<id>:<language>:<currency>`, since these change the content. On a price change, the application writes to the database and then deletes the key. An expiry of ten seconds would already satisfy the demand alone, but then each popular page is computed again every ten seconds. Better: split it. Description and pictures change seldom and live for ten minutes. Price and stock are a second small entry with ten seconds, or are deleted on each change. For popular products, protect the computation with a lock or serve the old value while one request renews it. Vary the expiry times. Memory: 50,000 entries of 10 KB are 500 MB, so `maxmemory 1gb` with `allkeys-lru` is enough. If Redis fails, a limit for parallel queries protects the database, and I would also improve the three queries, because the cache does not help the first visitor.

### Exercise

Scenario 2: Since the last release, memory grows by 1 GB per day. There is no eviction. How do you find the cause?

### Solution

First compare: `INFO keyspace` shows the number of keys and how many have an expiry. If the number of keys grows without an expiry, a new kind of key is missing its TTL. A `SCAN` over a sample, grouped by the first parts of the names, shows which kind grows, and `OBJECT IDLETIME` shows that nobody reads it. If the number of keys is stable, single keys grow: `redis-cli --bigkeys` and `--memkeys` find a list without `LTRIM`, a set without an end, or a stream without `MAXLEN`. Also look at client buffers with `INFO clients` and `CLIENT LIST`, since a slow subscriber can hold much memory. Fix the code, give the existing keys an expiry with a careful `SCAN` loop, and set `maxmemory` with an alarm at 80 percent.

### Exercise

Scenario 3: An online shop uses a Redis lock with 10 seconds of expiry so that each order is sent to the warehouse only once. Twice this month, an order was shipped double. Explain possible reasons and repair the design.

### Solution

The call to the warehouse took longer than 10 seconds, or the process paused. The lock expired, and a second worker started. Another way is a failover in which the replica did not have the lock yet. Or a worker finished late and deleted the lock of another with a plain `DEL`. A longer expiry makes it rarer but does not solve it. The lock is only an optimization here. Correctness must come from data: a status in the database that is changed by `UPDATE orders SET state = 'sending' WHERE id = ? AND state = 'paid'`, where only one worker gets a changed row. And the order number goes to the warehouse as an idempotency key, so that the same number is accepted only once. If a worker dies after sending, the next one can then safely send again.

### Exercise

Scenario 4: The primary fails on the busiest day. Sentinel promotes a replica within ten seconds. Afterwards, users report that they were logged out, that carts lost their last item, and the application on two servers keeps failing. Explain each point.

### Solution

Sessions and cart changes of the last moments before the failure had not reached the replica, because replication is asynchronous. New logins and the last items are therefore gone. A cart that matters can also be stored in the database, and `min-replicas-to-write` limits how long a lonely primary accepts writes. The two servers probably use a fixed address of the old primary, or a connection pool that did not notice the change. They must ask Sentinel for the address, use short time limits, and drop broken connections. Practicing a failover each month would have shown the third problem in advance.

### Key points

- Name the type, the commands, the cost and the weak point.
- Say what happens when Redis is empty, full or unreachable.
- A cache may forget. A lock may fail. Correctness belongs in the data.
- Look at expiry, large keys and hot keys first when something goes wrong.

### Questions

Question: How would you use Redis to speed up an existing application?
Answer: First measure which queries are frequent and slow. Then cache their results with cache aside, a clear key and an expiry, and delete entries when the data changes. I would track the hit rate, protect popular keys against stampedes, and make sure that the application still works when Redis does not answer.

Question: What guarantees do you have after Redis answers OK to a SET?
Answer: The value is in the memory of the primary, and all later reads there see it. With the usual settings it is written to disk within about a second, and to the replicas shortly after. So a crash or failover in this moment can lose it. For more safety there are appendfsync always and WAIT, but no strict guarantee.

Question: Which would you choose for a job queue: a list, a sorted set, or a stream?
Answer: A stream with a consumer group when jobs must not be lost, since it has confirmation and takes over jobs of dead workers. A list for simple jobs where a rare loss is acceptable. A sorted set when jobs have a time or a priority. For high volumes or long storage, a real message broker.

Question: When would you say no to Redis?
Answer: When the data is much larger than the memory that we want to pay for, when it is the only copy of something valuable, or when we need free queries and transactions with rollback. Also when one database with good indexes is fast enough, because each additional system must be run and monitored.
