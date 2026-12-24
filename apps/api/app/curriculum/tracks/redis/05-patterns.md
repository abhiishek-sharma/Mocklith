---
title: Caching, rate limits and locks
level: intermediate
---

## Cache patterns and keeping data fresh
Most teams meet Redis as a cache in front of a database. The first version is written in an hour. The hard part is the question "when is the cached value wrong, and for how long?" This lesson gives you the patterns and their weak points.

### Cache aside

The application looks into the cache first. On a **miss** it reads the database, stores the result and returns it. This is **cache aside**, also called lazy loading.

```python
import json


def get_product(r, db, product_id):
    key = f"product:v1:{product_id}"
    cached = r.get(key)
    if cached is not None:
        return json.loads(cached)
    product = db.load_product(product_id)
    r.set(key, json.dumps(product), ex=300)
    return product


def save_product(r, db, product):
    db.save_product(product)
    r.delete(f"product:v1:{product['id']}")
```

Only what is asked for gets cached. If Redis fails, the database still has everything. The first reader of each value waits longer.

### After a change: delete, do not write

`save_product` writes to the database and then **deletes** the key. Why not store the new value directly? Think of two updates at nearly the same time. A saves price 10 to the database, B saves 12. Then B writes 12 to the cache, and A, a little slower, writes 10. The database says 12 and the cache 10 until the entry expires. With deletion, the next reader loads the current value.

And why first the database and then the delete? If you delete first, a reader can come in between, find nothing, load the **old** value from the database and store it.

Even the right order leaves a small gap:

1. A reader misses and loads the old value from the database.
2. A writer changes the database and deletes the key.
3. The reader, delayed, stores the old value.

This is rare, since the reader must be slower than the whole write. It is the reason why every entry needs an **expiry time**, even if you delete on each change. The time is the upper limit for how long an error can live. It also helps when the delete fails because the network breaks.

### The other patterns

| Pattern | How it works | Good | Bad |
|---|---|---|---|
| cache aside | application fills on a miss | simple, only used data | first read slow, short staleness |
| read through | the cache library loads by itself | clean code | same as above |
| write through | each write goes to cache and database | cache is warm | writes slower, also unread data cached |
| write behind | write to the cache, database later | very fast writes | data lost if Redis fails before |
| refresh ahead | renew before the end | no slow reads | extra work for unread data |

**Write behind** suits counters: count views with `INCR`, and let a job add them to the database once a minute. If Redis crashes, some views are lost, which is acceptable. For orders it is not.

### How long should an entry live

Ask how old the value may be. The number of stars of an article: ten minutes. The list of countries: a day. The balance of an account: do not cache it, or only within one request. With a longer time, more requests are **hits**, and more of them see old values. Vary the time a little, `300 + random.randint(0, 60)`, so that entries that were created together do not end together.

### Measuring

The **hit rate** is hits divided by all lookups. `INFO stats` shows `keyspace_hits` and `keyspace_misses` for the entire server. Better, count per kind of key in your application. What a hit rate means for the database, you see here:

```python
def database_reads(requests, hit_rate):
    return round(requests * (1 - hit_rate))


for rate in (0.80, 0.90, 0.95, 0.99):
    print(f"{rate:.0%}", database_reads(10_000, rate))
```

Output:
```text
80% 2000
90% 1000
95% 500
99% 100
```

From 95 to 99 percent looks small, but the database gets five times fewer reads. The other direction is just as strong: if the rate falls from 99 to 95, the load on the database rises five times.

### What to cache

Cache what is read often, is expensive to compute, and changes seldom. A lookup by primary key that takes a millisecond gains little. Cache finished results, such as the data for a page, and not every single row. Be careful with values that depend on the user: the key must contain everything that changes the result, such as language, currency and rights. A key without the user id has shown many people the account of someone else.

When you change the format of the value, raise the version in the key, `product:v2:42`. Old and new servers then do not read each other's entries during a release.

### Exercise

A page shows the "top articles" of a site, computed by a query of 2 seconds. It is viewed 500 times per second. The editors want new articles to appear within a minute. Which pattern do you use, and what is the problem with plain cache aside here?

### Solution

With cache aside and an expiry of 60 seconds, every entry ends once a minute. In the 2 seconds until the new one is ready, 1000 requests miss, and each starts the same query. This is a stampede, the subject of the next lesson. Use refresh ahead: a job computes the list every 30 seconds and writes it with an expiry of, for example, 10 minutes. No visitor ever waits, the database runs one query per 30 seconds, and if the job fails, the old list remains for some time.

### Key points

- Cache aside: read the cache, on a miss read the database and store with an expiry.
- On a change, write the database first and then delete the key.
- Always set an expiry, because deletes can fail and races exist.
- The key must contain everything that the result depends on.

### Questions

Question: Explain the cache aside pattern.
Answer: The application asks the cache first. If the value is there, it is returned. If not, the application reads the database, stores the value with an expiry and returns it. After a change, the application updates the database and deletes the cached key.

Question: Why do you delete the cache entry after an update and not overwrite it?
Answer: Two writers can write to the database in one order and to the cache in the other, which leaves an old value in the cache. A delete has no such order problem, because the next reader loads the current value. It also avoids caching values that nobody reads.

Question: Why have an expiry when every update deletes the key?
Answer: A delete can fail, somebody can change the database by another way, and a slow reader can store an old value just after the delete. The expiry limits how long such a wrong value lives, and it removes entries that nobody uses.

Question: What is the risk of write behind?
Answer: The write is confirmed when it is only in Redis. If Redis loses its data before the job has written it to the database, the change is lost. It fits counters and statistics, not orders or money.

## Stampedes, empty results and hot keys
A cache works well for months. Then, on the busiest day, the database collapses within seconds. Three effects are the usual reasons, and interviewers love them: many requests miss at once, requests ask for things that do not exist, or one single key gets all the traffic.

### The stampede

A popular entry expires. In the same second, 800 requests find nothing, and all 800 start the same expensive query. The database gets slow, so the queries take longer, and more requests miss. This is a **cache stampede**, also called thundering herd.

**Cure 1: only one computes.** The first one that misses takes a short lock. The others wait a moment and look again.

```python
import json
import time


def get_or_compute(r, key, ttl, compute):
    for attempt in range(50):
        cached = r.get(key)
        if cached is not None:
            return json.loads(cached)
        if r.set(f"lock:{key}", "1", nx=True, ex=10):
            value = compute()
            r.set(key, json.dumps(value), ex=ttl)
            r.delete(f"lock:{key}")
            return value
        time.sleep(0.05)
    return compute()
```

If the one with the lock dies, the lock ends after 10 seconds. The last line is a way out: after 2.5 seconds, a waiting request computes for itself.

**Cure 2: serve old, compute in the background.** Store the value together with a time at which it should be renewed, which comes before the real expiry. When a request finds that this time has passed, it returns the old value at once, and one request, chosen by the lock, renews it. Nobody waits. This is the best solution when slightly old values are acceptable.

**Cure 3: renew early by chance.** Each reader decides by a random number whether to renew before the end. The closer the end, the more likely. With many readers, one of them renews in time, and no lock is needed.

```python
import math


def should_renew(now, expires_at, compute_seconds, random_value, beta=1.0):
    head_start = -compute_seconds * beta * math.log(random_value)
    return now + head_start >= expires_at


for seconds_left in (60, 10, 2):
    wins = sum(
        should_renew(0, seconds_left, 2, step / 1000) for step in range(1, 1000)
    )
    print(seconds_left, "seconds left:", wins, "of 999")
```

Output:
```text
60 seconds left: 0 of 999
10 seconds left: 6 of 999
2 seconds left: 367 of 999
```

The program tests 999 evenly spread values in place of real random ones. A minute before the end, nobody renews. Ten seconds before, about 1 in 150 readers does, and that is enough for a busy key.

### Many keys at once: the avalanche

At 8:00 a job fills the cache with 50,000 entries, each with a life of one hour. At 9:00 all of them end together. The same happens after Redis was restarted empty. The cures: vary the expiry times, let the most important entries be loaded by a job before traffic comes, and limit the number of parallel queries to the database, so that it stays alive while the cache fills.

### Empty results: penetration

Requests for `product:999999999`, which does not exist, find nothing in the cache and nothing in the database. So nothing is stored, and every request goes to the database. An attacker can use this on purpose. The cures:

- Store the **absence** too: a special value such as `"none"` with a short expiry of 30 to 60 seconds. Delete it when the thing is created.
- Reject impossible ids before any lookup.
- For very many different ids, ask a Bloom filter first.

Note in the code of the last lesson: if `load_product` returns `None`, then `json.dumps` stores `null`, and reading it gives `None` again. So it caches the absence, but with the full 300 seconds. Choose the time on purpose.

### One key for all: the hot key

A famous product gets 200,000 reads per second. They all go to **one** Redis node, because a key lives on one node, no matter how many the cluster has. Its processor or its network reaches the limit.

- **Local cache**: each application server keeps the value in its own memory for one or a few seconds. With 50 servers, 200,000 reads become 50 per second. This is the simplest and strongest cure.
- **Copies**: store the value under `product:42:0` to `product:42:9`, and let each reader pick one at random. In a cluster, the copies land on different nodes. A change must write all of them.
- **Read replicas**, if slightly old values are fine.

For a hot **counter**, spread the writes over ten keys and add them up when you read.

`redis-cli --hotkeys` finds such keys if the eviction policy is one of the LFU policies. Otherwise, count in the application.

### Overview

| Name | Cause | Main cure |
|---|---|---|
| stampede | one popular key expires | one computes, or serve old values |
| avalanche | many keys expire together, or an empty cache | different times, warming up |
| penetration | things that do not exist | store the absence |
| hot key | one key gets most of the traffic | local cache, copies |

### Exercise

After a deployment, all key names changed from `v1` to `v2`. The database broke down for ten minutes. Explain, and give a plan for next time.

### Solution

With the new names, the cache was in effect empty. All requests went to the database at once, an avalanche caused by our own release. Next time, warm up the most important keys under the new names before the switch, for example with a job that computes the 10,000 most used entries. Release to a few servers first, so that the cache fills under a small load. The code could also read `v1` as a fallback and convert it, if the formats allow it. In addition, a limit for parallel queries per server would have protected the database.

### Key points

- Protect expensive values, so that only one request computes them.
- Serving a slightly old value is often better than letting anyone wait.
- Cache "does not exist" for a short time.
- A hot key does not get faster with more nodes. Use a local cache or copies.

### Questions

Question: What is a cache stampede, and how do you prevent it?
Answer: A popular entry expires and many requests compute it at the same time, which overloads the database. Let only one request compute, protected by a short lock, while others wait or get the old value. Renewing before the expiry, by a job or by chance, avoids the moment completely.

Question: What is cache penetration?
Answer: Requests for data that does not exist miss the cache every time and always reach the database. Store a marker for "not found" with a short expiry, check ids before the lookup, and for large numbers use a Bloom filter.

Question: Adding nodes to your cluster did not help with one overloaded node. What is the likely reason?
Answer: A hot key. A single key lives in one slot on one node, so more nodes do not spread its load. A short local cache in the application servers removes most of the reads, or the value is copied under several names.

Question: Why do you add a random part to the expiry time?
Answer: Entries that were created at the same moment, by a job or after a restart, would otherwise expire at the same moment and cause many misses together. A random part spreads this over time.

## Rate limiting
An API should allow each customer 100 requests per minute. Without a limit, one faulty program can use up the capacity of all others, and guessing passwords is free. The counters must be shared by all your servers and be very fast. That is a perfect task for Redis.

### Fixed window

Count per customer and minute.

```text
> INCR rate:7:29539260
(integer) 1
> EXPIRE rate:7:29539260 120 NX
(integer) 1
```

The number at the end is the current minute, that is the time in seconds divided by 60. If `INCR` returns more than 100, refuse the request with status 429. Send both commands together in `MULTI`. Otherwise a crash between them leaves a counter without an end, and a customer may be blocked forever if the key has no minute in its name.

This is simple and needs little memory, but it has a weak point at the border. A customer can send 100 requests in the last second of a minute and 100 in the first second of the next. That is 200 within two seconds.

### Sliding log

Store the time of each request in a sorted set, remove those older than a minute, and count the rest. A script makes it one step.

```lua
local key, now = KEYS[1], tonumber(ARGV[1])
local window, limit = tonumber(ARGV[2]), tonumber(ARGV[3])
redis.call("ZREMRANGEBYSCORE", key, "-inf", now - window)
if redis.call("ZCARD", key) >= limit then
  return 0
end
redis.call("ZADD", key, now, ARGV[4])
redis.call("PEXPIRE", key, window)
return 1
```

The arguments are the time and the window in milliseconds, the limit, and a unique id for the request, because two requests in the same millisecond must be two members. This is exact, but it stores every request. With a limit of 10,000 per hour and many customers, it needs a lot of memory.

### Sliding counter

A good middle way uses the counters of the current and the previous window. The previous one counts only with the part that still overlaps.

```python
def estimate(previous, current, seconds_into_window, window=60):
    overlap = (window - seconds_into_window) / window
    return previous * overlap + current


print(estimate(previous=80, current=30, seconds_into_window=15))
print(estimate(previous=100, current=100, seconds_into_window=1) > 100)
```

Output:
```text
90.0
True
```

15 seconds into the new minute, 45 of the last 60 seconds belong to the previous one, so 75 percent of its 80 requests count. The second line shows that the trick at the border no longer works. This needs only two small numbers per customer.

### Token bucket

Imagine a bucket that holds 20 tokens and gets 5 new ones per second. Each request takes one. If the bucket is empty, the request is refused. So short bursts of up to 20 are allowed, and on average no more than 5 per second. This suits real programs, which often send a few requests together.

You need no timer that fills the bucket. Store the number of tokens and the time of the last request, and calculate what has been added since then.

```lua
local rate, size = tonumber(ARGV[1]), tonumber(ARGV[2])
local time = redis.call("TIME")
local now = tonumber(time[1]) + tonumber(time[2]) / 1000000
local saved = redis.call("HMGET", KEYS[1], "tokens", "at")
local tokens = tonumber(saved[1]) or size
local at = tonumber(saved[2]) or now
tokens = math.min(size, tokens + (now - at) * rate)
local allowed = 0
if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
end
redis.call("HSET", KEYS[1], "tokens", tostring(tokens),
  "at", string.format("%.6f", now))
redis.call("EXPIRE", KEYS[1], math.ceil(size / rate) + 1)
return {allowed, tostring(tokens)}
```

`TIME` gives the clock of the server, so different clocks of your application servers do not matter. The key expires when the bucket would be full again anyway, because a missing key counts as a full bucket.

### Comparison

| Method | Exact | Memory per customer | Bursts |
|---|---|---|---|
| fixed window | no, up to double at the border | one number | at the border |
| sliding log | yes | one entry per request | up to the limit |
| sliding counter | nearly | two numbers | up to the limit |
| token bucket | yes, by its own rule | two numbers | up to the size of the bucket |

### Good manners

Answer with status 429 and the header `Retry-After`, so that honest programs know when to come back. Choose the key with care. A limit per IP address can hit a whole school behind one address, while a limit per account does not protect the login page. Use both, with different numbers.

What if Redis does not answer? Most sites let the request pass (**fail open**), since a missing limit is better than a site that is down. For password attempts, the opposite may be right.

### Exercise

A login page should allow at most 5 failed attempts per account within 15 minutes. After a successful login, the counter starts again. Write the commands. Why is a fixed window that begins with the first failure good enough here?

### Solution

```text
> SET fail:mina 0 NX EX 900
OK
> INCR fail:mina
(integer) 1
```

Run both after each failed attempt, in one transaction. `SET ... NX` creates the counter with its end only at the first failure, and `INCR` keeps this end. If the counter is 5 or more, refuse without checking the password. After a success, `DEL fail:mina`. The window begins with the first failure and not at a full minute, so there is no fixed border that an attacker could use, except once per 15 minutes, and that gives at most a few additional attempts.

### Key points

- Fixed window is simple but allows up to twice the limit at the border.
- A sliding counter needs two numbers and is nearly exact.
- A token bucket allows short bursts and limits the average.
- Checking and counting must be one atomic step, with `MULTI` or a script.

### Questions

Question: What is the weakness of a fixed window rate limiter?
Answer: The counter starts at zero at each border. A client can use the full limit at the end of one window and again at the start of the next, so twice the limit passes in a short time. Sliding windows or a token bucket avoid this.

Question: How does a token bucket work, and how do you store it in Redis?
Answer: The bucket has a maximum number of tokens and is refilled at a constant rate. Each request takes one token, or is refused if none is left. In Redis I store only the number of tokens and the time of the last update in a hash. A Lua script computes the tokens that were added since then and takes one.

Question: Why must INCR and EXPIRE be sent together?
Answer: If the program stops after INCR, the counter has no expiry and is never reset. Depending on the key, a customer stays blocked forever, or old counters fill the memory. A transaction or a script makes both one step.

Question: What should happen to requests when the rate limiter's Redis is down?
Answer: For normal traffic usually fail open: let the request pass, and raise an alarm, perhaps with a rough local limit. For security limits, such as attempts to log in, failing closed or a strict local limit can be better. The important thing is to decide it in advance.

## Distributed locks and their limits
Only one of your ten servers may run the monthly billing. Inside one program, you would use a mutex. Between programs on different machines, you need a lock in a shared place. Redis can provide one with a single command, and it is easy to do it wrong.

### A first lock, step by step

```text
> SET lock:billing token-a NX PX 30000
OK
> SET lock:billing token-b NX PX 30000
(nil)
```

`NX` lets only the first one succeed. `PX 30000` ends the lock after 30 seconds, even if the owner has crashed. Without an expiry, a crash would lock everyone out forever.

Why the token? Suppose that every client wrote the same value and released with a plain `DEL`. A takes the lock and works longer than 30 seconds. The lock expires. B takes it. Now A is done and calls `DEL`, which deletes the lock **of B**. C can enter while B is still working. So each owner uses a random token and deletes only its own lock:

```lua
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
```

It must be a script, because between a separate `GET` and `DEL` the lock could change its owner.

```python
import secrets
from contextlib import contextmanager


@contextmanager
def redis_lock(r, name, ttl_ms=30000):
    key, token = f"lock:{name}", secrets.token_hex(16)
    if not r.set(key, token, nx=True, px=ttl_ms):
        raise RuntimeError(f"{name} is locked")
    try:
        yield token
    finally:
        r.eval(RELEASE_SCRIPT, 1, key, token)
```

`RELEASE_SCRIPT` is the text of the script above. Client libraries have ready classes for this, such as `r.lock(...)` in Python. Prefer them.

### How long

If the time is too short, the lock ends during the work. If it is too long, everybody waits after a crash. A common way is a short time, such as 30 seconds, and a **watchdog**: a background thread that extends the lock every 10 seconds, with a script that checks the token, as long as the work goes on.

### Why this is not completely safe

Even with a token and a watchdog, two clients can believe that they own the lock.

**The pause.** A takes the lock, and its process stops for 40 seconds, because of garbage collection, a virtual machine that is moved, or a slow disk. The lock expires, and B takes it and writes. Then A wakes up. It does not know that time has passed, and writes too.

**The failover.** A takes the lock on the primary. Replication is asynchronous. The primary dies before the lock was copied. The replica becomes primary, does not know the lock, and gives it to B.

The algorithm **Redlock** addresses the second problem. The client asks five independent Redis servers and owns the lock only if at least three agree within a short time. It costs more operation, it depends on the clocks of the servers, and it does **not** solve the problem of the pause.

### Fencing: the protected thing must help

The real solution is that the resource itself refuses the late one. With each lock, the client gets a number that always grows, a **fencing token**. The storage remembers the highest number that it has seen and refuses smaller ones.

```python
class Storage:
    def __init__(self):
        self.highest = 0
        self.content = None

    def write(self, fence, content):
        if fence < self.highest:
            return f"refused {content!r}: fence {fence} is old"
        self.highest = fence
        self.content = content
        return f"stored {content!r}"


storage = Storage()
fence_a = 33
fence_b = 34
print(storage.write(fence_b, "from B"))
print(storage.write(fence_a, "from A, after a long pause"))
print(storage.content)
```

Output:
```text
stored 'from B'
refused 'from A, after a long pause': fence 33 is old
from B
```

In Redis, `INCR lock:billing:fence` directly after taking the lock gives such a number. In a database, the check is a condition: `UPDATE ... SET ..., fence = 34 WHERE id = 1 AND fence <= 34`.

### Which kind of lock do you need

Ask what happens if two clients work at the same time.

- **Efficiency**: the work is done twice, which is a waste but not wrong. A nightly report, or renewing a cache. The simple Redis lock is enough.
- **Correctness**: money is lost, or data is broken. Then do not rely on a Redis lock alone. Use a transaction with a row lock in the database, a unique constraint, a fencing token, or a system that was built for coordination, such as ZooKeeper or etcd.

Often the lock is not needed at all. `INSERT` with a unique key `(customer, month)` makes sure that each invoice exists once, no matter how many billing jobs run.

### Exercise

A colleague writes: `SETNX lock:report 1`, then `EXPIRE lock:report 60`, then the work, then `DEL lock:report`. Name all errors.

### Solution

First, two commands: if the program dies between them, the lock never ends. `SET lock:report <token> NX EX 60` does it in one. Second, the value is the same for all, so nobody can know whose lock it is. Third, `DEL` without a check can delete the lock of another client after a delay. A random token and a script solve both. Fourth, nothing handles work that takes longer than 60 seconds. And finally, ask whether two reports at the same time would really do harm.

### Key points

- Take a lock with `SET key token NX PX time`, in one command.
- Release it with a script that compares the token.
- A paused owner or a failover can lead to two owners.
- For correctness, use fencing tokens or constraints in the resource itself.

### Questions

Question: How do you implement a simple distributed lock with Redis?
Answer: SET the key with a random token, NX and an expiry in one command. Whoever gets OK owns the lock. To release it, run a script that deletes the key only if it still contains the own token. The expiry frees the lock if the owner crashes.

Question: Why must the lock contain a random token?
Answer: If the owner is slow and the lock expires, another client may own it now. Without a token, the first one would delete the lock of the second when it finishes. The token lets the script check that the lock is still its own.

Question: What is a fencing token?
Answer: A number that grows with every lock that is given out. The client sends it with each write, and the storage refuses a write with a smaller number than it has seen. So a client that was paused and lost its lock cannot do damage afterwards.

Question: Would you use a Redis lock to prevent double payments?
Answer: Not as the only protection. After a pause or a failover two clients can hold the lock. I would use a unique constraint on the payment's request id, or a row lock in a database transaction. A Redis lock can be added to avoid useless double work.
