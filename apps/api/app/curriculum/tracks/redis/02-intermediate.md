---
title: Going further
level: intermediate
---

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

### Key points

- The delete can fail, or a slow read can store an old value just after the delete.

### Questions

Question: You already delete the cached key on every update. Why keep an expiry as well?
Answer: The delete can fail, or a slow read can store an old value just after the delete. The expiry limits how long such stale data can stay in the cache.

## Memory limits and eviction
Memory is finite, so set `maxmemory` and decide what happens when it is full. The default policy, `noeviction`, refuses writes with an error. For a pure cache, `allkeys-lru` removes keys that were not used recently, and `allkeys-lfu` removes keys used least often. The `volatile` policies only remove keys that have an expiry, so if no key has one, writes still fail. Redis checks a small sample of keys, so eviction is close to exact order but not perfect. Do not mix a cache with data you cannot lose in the same instance, since they need opposite policies.

```bash
redis-cli CONFIG SET maxmemory 2gb
redis-cli CONFIG SET maxmemory-policy allkeys-lru
redis-cli INFO stats | grep evicted_keys
```

### Key points

- The cache wants old keys evicted when memory is full, but losing a queue entry means losing work.

### Questions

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

### Key points

- With snapshots alone you lose everything written since the last snapshot, which can be minutes.

### Questions

Question: How much can you lose in a crash with snapshots alone, compared with an append only file set to everysec?
Answer: With snapshots alone you lose everything written since the last snapshot, which can be minutes. With the append only file flushed every second, you lose about one second of writes.
