---
title: Redis
group: data
summary: Use Redis for caching, counters and locks, and know its limits in production.
aliases: Redis Cache, Redis Cluster, Valkey
---

# Basic

## Keys that expire
Redis is a server that keeps data in memory, so reads and writes are very fast. You store a value under a key and read it back by that key. Give temporary data a time to live, and Redis removes it for you. `SET` with `EX` writes the value and its expiry in one step. `TTL` shows the seconds left, or -1 when the key never expires. One trap: a plain `SET` on an existing key also clears its old expiry, so give the expiry again or add `KEEPTTL`.

```bash
redis-cli SET session:81 "user-42" EX 1800
redis-cli TTL session:81
redis-cli GET session:81
```

Question: A key was meant to expire in 30 minutes, but after an update it stays forever. What happened?
Answer: The update used a plain SET, which replaces the value and removes the existing expiry. Set the expiry again with EX, or use KEEPTTL to keep the old one.

## Choosing a data type
A Redis value is more than text. A hash holds fields of one object, so you can change one field alone. A list is an ordered queue. A set holds unique members and answers "is this in the group?" quickly. A sorted set keeps members ordered by a score, which suits leaderboards. Picking the right type lets the server do the work. If you store a whole object as one JSON string, then changing a single field means reading, editing and writing it all, and two clients can overwrite each other.

```bash
redis-cli HSET user:42 name Mina visits 1
redis-cli HINCRBY user:42 visits 1
redis-cli SADD online 42 57
redis-cli ZADD scores 310 mina 280 omar
redis-cli ZRANGE scores 0 9 REV WITHSCORES
```

Question: Why is a sorted set a better fit for a leaderboard than a plain list?
Answer: A sorted set keeps every member ordered by its score as scores change, so reading the top players is quick. With a list, you would have to find and move entries yourself.

## Atomic counters and rate limits
Redis runs each command as one step that no other command can interrupt. So `INCR` is a safe counter even when many servers call it at once, which makes it handy for limiting requests. Count each request under a key that contains the user and the minute, and refuse when the count is too high. If you increment first and set the expiry in a separate call, a crash between the two leaves a counter that never expires. Send both in a transaction. The `NX` option of `EXPIRE`, available since Redis 7, sets the expiry only when there is none.

```bash
redis-cli <<'END'
MULTI
INCR rate:42:1015
EXPIRE rate:42:1015 60 NX
EXEC
END
```

Question: Why should the increment and the expiry be sent together and not as two separate calls?
Answer: If the program stops after the increment, the key never gets an expiry and the counter lives forever, so the user could stay blocked. In one transaction, both commands run together.

# Intermediate

## Cache aside and stale data
In the cache aside pattern, the app looks in Redis first. On a miss it reads the database, stores the result with an expiry and returns it. When data changes, update the database and then delete the cached key, so the next read loads the new value. An expiry is still needed as a safety net, because a delete can fail or a slow reader can write back an old value. Watch for a popular key that expires: hundreds of requests may miss together and hit the database at once. Let one request rebuild the value while others wait, and add a little random time to expiries.

```python
import json


def get_product(cache, db, product_id):
    key = f"product:{product_id}"
    cached = cache.get(key)
    if cached is not None:
        return json.loads(cached)
    product = db.load_product(product_id)
    cache.set(key, json.dumps(product), ex=300)
    return product
```

Question: You already delete the cached key on every update. Why keep an expiry as well?
Answer: The delete can fail, or a slow read can store an old value just after the delete. The expiry limits how long such stale data can stay in the cache.

## Memory limits and eviction
Memory is finite, so set `maxmemory` and decide what happens when it is full. The default policy, `noeviction`, refuses writes with an error. For a pure cache, `allkeys-lru` removes keys that were not used recently, and `allkeys-lfu` removes keys used least often. The `volatile` policies only remove keys that have an expiry, so if no key has one, writes still fail. Redis checks a small sample of keys, so eviction is close to exact order but not perfect. Do not mix a cache with data you cannot lose in the same instance, since they need opposite policies.

```bash
redis-cli CONFIG SET maxmemory 2gb
redis-cli CONFIG SET maxmemory-policy allkeys-lru
redis-cli INFO stats | grep evicted_keys
```

Question: Why should a job queue and a cache not share one Redis instance?
Answer: The cache wants old keys evicted when memory is full, but losing a queue entry means losing work. One instance has one eviction policy, so one of the two gets the wrong behavior.

## Snapshots and the append only file
Redis lives in memory, so persistence is a choice. A snapshot (RDB) writes all data to one compact file from time to time. It loads fast, but a crash loses every change since the last snapshot. The append only file (AOF) logs each write and replays it at start. With the usual setting, `everysec`, a crash loses about one second of writes. You can use both. Snapshots and log rewrites fork the process, and pages that change during that time are copied, so leave spare memory. Neither replaces a backup on another machine.

```bash
redis-cli CONFIG SET appendonly yes
redis-cli CONFIG SET appendfsync everysec
redis-cli BGSAVE
redis-cli INFO persistence
```

Question: How much can you lose in a crash with snapshots alone, compared with an append only file set to everysec?
Answer: With snapshots alone you lose everything written since the last snapshot, which can be minutes. With the append only file flushed every second, you lose about one second of writes.

# Advanced

## One thread and slow commands
Redis runs commands one after another on a single main thread. Newer versions can use extra threads for network work, but the commands themselves still take turns. That is why each command is atomic, and why one slow command delays every client. `KEYS *` walks the whole key space and should not run in production. Use `SCAN`, which returns a small batch each time and may repeat a key. Deleting a huge key also takes time, so `UNLINK` frees the memory in the background. Look for big keys and commands that read a whole collection, and check `SLOWLOG`.

```bash
redis-cli SLOWLOG GET 5
redis-cli --bigkeys
redis-cli SCAN 0 MATCH "session:*" COUNT 200
redis-cli UNLINK old:report
```

Question: One engineer runs KEYS on a large production instance and every service slows down. Why?
Answer: Commands run one at a time on the main thread, and KEYS must visit every key. All other commands wait until it is done. SCAN does the same job in small steps so others can run between them.

## Locks and their limits
A simple lock is `SET key token NX PX 10000`: it succeeds only if the key is absent, and it expires in case the owner dies. Use a random token and release with a script that deletes the key only if the token is still yours. Otherwise you may delete a lock that expired and now belongs to someone else. This lock is not fully safe. The owner can pause for longer than the expiry and then keep writing, and replication is asynchronous, so a failover can lose the lock. Use it to avoid doing work twice. When correctness depends on it, make the protected resource reject old writers, for example with a rising version number.

```lua
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
```

Question: A worker holds a Redis lock with a 10 second expiry and then freezes for 15 seconds. What can go wrong?
Answer: The lock expires and another worker takes it, then the first wakes up and keeps working, so two workers act at once. The resource itself must reject the old one, for example by checking a version number that rises with each lock.

## Cluster slots and hash tags
Redis Cluster splits the keys over several servers. A hash of the key picks one of 16384 slots, and each slot belongs to one primary. Clients learn the map and go straight to the right server. The catch is that a command, transaction or script that uses several keys needs all of them in the same slot. If part of the key is in braces, only that part is hashed, so `cart:{42}` and `profile:{42}` stay together. Do not overuse this, because one tag for everything puts all load on one server. A single very popular key also cannot be split, however many servers you add.

```bash
redis-cli -c CLUSTER KEYSLOT "cart:{42}"
redis-cli -c CLUSTER KEYSLOT "profile:{42}"
redis-cli -c MGET "cart:{42}" "profile:{42}"
```

Question: Why do the keys cart:{42} and profile:{42} always land on the same server in a cluster?
Answer: When a key contains braces, only the text inside them is hashed. Both keys hash the text 42, so they get the same slot, and one command can use both.
