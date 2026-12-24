---
title: Caching in depth
level: intermediate
---

## Cache patterns for reads and writes
A **cache** keeps the result of slow work in a fast place, so that the next request can use it again. It helps when the same data is read many times between two changes. A start page that costs 200 milliseconds of database work and is read 1,000 times per second is a perfect case. A report that one person opens once a month is not.

The most important number is the **hit rate**, the part of the reads that the cache can answer. The average read time is `hit rate * cache time + miss rate * database time`. The effect on the database is even clearer. With a hit rate of 90%, the database sees 10% of the reads. With 95%, it sees 5%, which is half as much. So the step from 90 to 95 halves the load.

### Where caches live

A request passes several places that can hold a copy: the browser, the CDN, the memory of the application process, a shared cache such as a key-value store in memory, and the database itself, which keeps used blocks in memory. The nearer to the user, the faster it is, and the harder it is to clear.

| Place | Speed | Shared by | Problem |
|---|---|---|---|
| Browser | no network at all | one user | you cannot clear it |
| CDN | near the user | everybody | only for public data |
| Process memory | nanoseconds | one server | each server has another copy |
| Shared cache | under a millisecond | all servers | one more system to run |

### Cache-aside

This is the most common pattern. The application asks the cache first. On a miss it reads the database and puts the result into the cache with a time limit.

```python
database = {7: "Lamp"}
cache = {}
reads = 0


def get_product(product_id):
    global reads
    if product_id in cache:
        return cache[product_id]
    reads += 1
    value = database[product_id]
    cache[product_id] = value
    return value


def rename_product(product_id, name):
    database[product_id] = name
    cache.pop(product_id, None)


get_product(7), get_product(7)
print("database reads:", reads)
rename_product(7, "Desk lamp")
print(get_product(7), reads)
```

Output:
```text
database reads: 1
Desk lamp 2
```

Only data that someone asked for is stored. If the cache fails, the application still works, only slower, if the database can carry the load. The first read of each item is slow.

### Why delete and not update

After a write, `rename_product` deletes the entry and does not write the new value into the cache. Suppose two writers update the cache themselves. Writer A changes the database, then writer B does. But B's cache write arrives before A's. Now the cache has the older value, and it stays there. A delete has no value to be wrong about. The next reader loads the current one.

Change the database first and delete afterwards. If you delete first, a reader can miss, load the old value from the database, and store it again before your write is done.

Even in the right order, a rare race remains: a reader misses and reads the old value, then a writer changes the database and deletes the entry, and then the slow reader stores its old value. A time limit on each entry makes such mistakes end by themselves.

### Other patterns

| Pattern | How it works | Good | Bad |
|---|---|---|---|
| Read-through | the cache loads from the database itself | simple application code | the cache must know how to load |
| Write-through | write to cache and database, then confirm | cache is always fresh | slower writes, unused entries |
| Write-back | write to cache, database later in groups | very fast writes | data is lost if the cache fails |
| Write-around | write only to the database | no unused entries | first read after a write misses |
| Refresh-ahead | reload popular entries before they end | no slow reader | may load what nobody needs |

**Write-back** fits values that change all the time and may lose a little, such as view counters. Collect 1,000 increments in memory and write one update per second. Never use it alone for money.

### What to cache

Cache the result that costs most to build. That can be a database row, but also a finished piece of a page or a list of ids. For lists, store the ids in one entry and the objects in their own entries. If a product changes, you delete one entry, not a hundred lists that contain it.

Choose keys that contain everything the result depends on: `product:7:en:v3` has the language and a version of the format. If you forget the language, users will see the wrong one. If you forget the user or the rights, you create a security hole.

> Ask first whether you need the cache. An index can turn 200 milliseconds into 2, with no second copy that can be wrong.

### Exercise

A read takes 1 millisecond from the cache and 20 from the database. Compare a hit rate of 80% with one of 98%: calculate the average time and the database reads at 10,000 reads per second.

### Solution

A miss also pays for the cache lookup, so it takes 21 milliseconds.

- 80%: 0.8 * 1 + 0.2 * 21 = 5 milliseconds, and 2,000 database reads per second.
- 98%: 0.98 * 1 + 0.02 * 21 = 1.4 milliseconds, and 200 database reads per second.

The average is about 3.6 times better, and the database has ten times less work.

### Key points

- A cache pays off when data is read many times between changes.
- Cache-aside: read the cache, on a miss read the database and store the result with a time limit.
- On a write, change the database first, then delete the entry.
- Write-back is fast and can lose data. Use it only where that is acceptable.
- The key must contain everything the value depends on.

### Questions

Question: Why do you delete a cache entry after a write instead of updating it?
Answer: Two writers can reach the cache in another order than the database, so an update can leave the older value there. Deleting has no such problem, because the next reader loads the current value. It also avoids storing values that nobody reads.

Question: What is the difference between write-through and write-back?
Answer: Write-through writes to the cache and the database before it confirms, so both agree but writes are slower. Write-back confirms after the cache and writes to the database later, often in groups. It is faster, but changes are lost if the cache fails first.

Question: Raising the hit rate from 98% to 99% sounds small. Why can it matter?
Answer: The database sees only the misses. They fall from 2% to 1%, so the database gets half the load. The average latency changes little, but the capacity of the database matters much more.

Question: Can stale data stay in a cache-aside cache even if you always delete after writing?
Answer: Yes. A reader can miss and read the old value, then a write and its delete happen, and then the reader stores the old value. It is rare. A time limit, or storing versions and refusing older ones, keeps the effect short.

## Eviction, time limits and invalidation
Memory is limited, and data changes. So every cache needs two rules: what to throw away when it is full, and when a value is too old. The first is **eviction**, the second is **invalidation**. Many bugs in real systems come from the second.

### Eviction: what goes when it is full

| Policy | Removes | Works well when |
|---|---|---|
| LRU | the least recently used entry | recent use predicts the next use |
| LFU | the least frequently used entry | a stable group is popular for long |
| FIFO | the oldest entry | simple, order of arrival is enough |
| Random | any entry | no use pattern, very cheap |

**LRU** is the usual start. It has one weakness: a scan. If a nightly job reads a million old rows once, it pushes out everything useful. **LFU** resists that, because rows used once have a low count, but yesterday's stars stay too long. Modern caches mix both ideas. For example, they let a new entry in only if it is used more often than the one that must leave.

An LRU cache needs a fast lookup and a fast change of order. A dictionary that remembers its order gives both:

```python
from collections import OrderedDict


class LruCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.items = OrderedDict()

    def get(self, key):
        if key not in self.items:
            return None
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        self.items[key] = value
        self.items.move_to_end(key)
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)


cache = LruCache(2)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")
cache.put("c", 3)
print(list(cache.items), cache.get("b"))
```

Output:
```text
['a', 'c'] None
```

Inside, such a structure is a hash table together with a doubly linked list, so all steps take constant time. Building this by hand is a popular coding question. Shared caches in production often only approximate LRU. They look at a few random entries and remove the oldest of them, which saves memory and is nearly as good.

### Time limits

A **TTL** is the time an entry may live. It is the simplest form of invalidation, and it also limits the damage of every bug in the other forms. Choose it by asking: how wrong may this be, and for how long?

- exchange rates on an overview page: a minute
- product descriptions: an hour
- a list of countries: a day
- rights of a user: seconds, or none, because a removed right must work quickly

### Invalidation on change

If data must be fresher than its TTL, act when it changes.

1. **Delete by key.** The code that writes also deletes. This works when you know all keys that depend on the data. It breaks when a new team adds a second writer and forgets.
2. **Events.** The database change is sent as an event, and a small service deletes the entries. All writers are covered, even a manual fix in the database. There is a short delay.
3. **Versions in the key.** The key contains a number: `cart:7:v12`. After a change, the number is 13, and nobody asks for the old entry. It leaves by eviction. This is the same idea as a hash in a file name. You need a fast place for the current number.

For groups, one version for many entries is useful: `menu-version = 5`, and all keys of the menu contain it. Raise it, and the whole group is out of use at once.

### Two levels of cache

A popular item can be kept in the memory of each application server for a few seconds, in front of the shared cache. This saves the network. But now a delete must reach every server. You can send the delete to all servers by a message, or accept a TTL of some seconds in the first level. Most teams accept the short TTL.

### Measuring

Watch the hit rate, the number of evictions, memory use and the latency of the cache. A hit rate that falls while evictions rise means that the cache is too small, or that something fills it with useless entries. A low hit rate with few evictions means that keys are too specific or the TTL is too short.

> "Clear the whole cache" is not a harmless action. If the database cannot carry the full load, it will fail at that moment. The next lesson shows how to avoid this.

### Exercise

A news site caches articles by `article:<id>` with a TTL of 10 minutes. Editors complain that corrections show up late. A colleague suggests a TTL of 5 seconds. Suggest something better and explain it.

### Solution

Keep the 10 minutes, and delete `article:<id>` when an editor saves. Do it from an event that follows the database commit, so that every way of editing is covered. Corrections are then visible within about a second, and the hit rate stays high. A TTL of 5 seconds would make the database load many times higher for articles that hardly ever change. If a CDN also holds the page, the same event must clear it there.

### Key points

- LRU is a good default, and a large scan can empty it of useful data.
- A TTL answers how wrong a value may be and for how long, and it repairs forgotten deletes.
- Events from the database cover all writers. Deletes in the code cover only the writers that remember.
- A version in the key makes old entries unreachable without deleting them.

### Questions

Question: How would you implement an LRU cache with constant-time operations?
Answer: Use a hash table from key to node and a doubly linked list in order of use. A read moves the node to the front. An insert adds at the front and, when full, removes the node at the end and its key. Each step changes only a few pointers.

Question: When is LFU better than LRU?
Answer: When a stable set of items is popular for a long time and other items are read once, such as during a scan. LRU would push out the popular items. LFU needs counters that fade over time, or old favorites never leave.

Question: Your hit rate dropped from 95% to 60% after a release. What do you check?
Answer: First the keys: a new part such as a session id makes every key unique. Then the TTL, evictions and memory, and whether the traffic itself changed. I would also watch the database at once, because it now gets eight times more reads.

Question: Why keep a TTL if you already delete entries when data changes?
Answer: Deletes can be lost, a writer can forget them, and rare races can store an old value again. The TTL limits how long any such mistake lasts. It is a safety net, so it can be long.

## When the cache makes things worse
A cache can hide a database that is too weak to work alone. You notice this only on the day when the cache is empty. The problems below cause real outages, and interviewers like to ask for each of them.

### Stampede: many misses for one key

The entry for the start page ends. At this moment 1,000 requests per second want it, and building it takes 2 seconds. All of them miss, and up to 2,000 requests start the same expensive query. The database becomes slow, building takes longer, and more requests arrive. This is a **cache stampede**, also called thundering herd.

Ways out:

- **One builder.** The first request that misses takes a lock for this key. Others wait briefly or use the old value. This is called request coalescing or single flight.
- **Serve stale.** Keep the entry longer than its official end. After the end, return the old value and let one background job refresh it. No user waits.
- **Early refresh.** Shortly before the end, each request refreshes with a small chance that grows as the end comes closer.

```python
import threading
import time

builds = 0
cache, locks = {}, {}
guard = threading.Lock()


def build():
    global builds
    builds += 1
    time.sleep(0.05)
    return "page"


def get(key):
    if key in cache:
        return cache[key]
    with guard:
        lock = locks.setdefault(key, threading.Lock())
    with lock:
        if key not in cache:
            cache[key] = build()
    return cache[key]


threads = [threading.Thread(target=get, args=("home",)) for _ in range(20)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print("builds:", builds)
```

Output:
```text
builds: 1
```

The second look into the cache, inside the lock, is essential. The threads that waited must see that the work is already done. With many servers, this gives at most one build per server, which is often good enough. For one build in total, use a lock in the shared cache with a time limit.

### Avalanche: many keys end together

After a restart, you fill the cache with 100,000 entries, all with a TTL of one hour. One hour later all end within seconds, and the database gets everything at once. The answer is **jitter**: add a random part to each TTL, for example 60 minutes plus or minus 10%.

The same happens when a cache server dies. Divide the data over several cache servers, so that only a part is lost, keep a copy of each, and limit how many requests may go to the database at the same time.

### Penetration: keys that do not exist

Someone asks for `/products/999999999`. It is not in the cache, not in the database, and so it is never stored. An attacker can send millions of such requests, and each one reaches the database. Store "does not exist" for a short time, for example 30 seconds. Or keep a Bloom filter with all existing ids, and refuse ids that are surely unknown. Also check the format of input and limit requests per client.

### Hot key: too much for one server

A cache divides keys over servers. A star posts a photo, and one key gets 300,000 reads per second, all on one cache server. More servers do not help, because the key lives on one. Two things help: a copy in the memory of every application server for one or two seconds, or several copies with names such as `photo:9#1` to `photo:9#8`, where each reader chooses one at random.

A **big key** is a related problem. A value of 5 MB takes long to send and blocks others. Divide it.

### Cold start

After an outage the cache is empty. If you open the site for everyone, the database fails again. Warm the cache with the most used entries first, let traffic in slowly, and protect the database with a limit.

| Problem | Sign | Main answer |
|---|---|---|
| Stampede | one key, many misses | one builder, serve stale |
| Avalanche | many keys end together | random part in the TTL |
| Penetration | misses for unknown ids | cache "not found", Bloom filter |
| Hot key | one cache server is busy | local copy, several copies |
| Cold start | empty cache after a restart | warm up, limit traffic |

> Test without the cache. If the database can carry only 10% of the traffic alone, the cache is not an optimization. It is a part that the system cannot live without, and it needs copies and a plan like the database.

### Exercise

A shop starts a sale at 10:00. At that second, the price list entry is deleted, and 50,000 users press reload. Describe two changes that keep the database calm, and what a user sees.

### Solution

Build the new price list before 10:00 and store it under a new key, such as `prices:sale-10`. At 10:00, the application starts to read this key, so nobody misses. As a second safety, use a single builder with the old value as the fallback. If the new entry is missing, one request builds it, and others get the old list for a moment. For the sale, the checkout still reads the exact price from the database, so nobody pays a wrong price.

### Key points

- One popular entry that ends can start thousands of equal queries. Let one request rebuild it and serve the old value meanwhile.
- Add a random part to TTLs, so that entries do not end together.
- Cache "not found" for a short time.
- A single hot key needs copies, not more servers.
- Know whether your database survives an empty cache.

### Questions

Question: What is a cache stampede, and how do you prevent it?
Answer: A popular entry ends and many requests miss at once, so all run the same expensive work. Let only one of them rebuild it while others wait or get the old value, or refresh the entry before it ends.

Question: What is the difference between a stampede and an avalanche?
Answer: A stampede is many requests for one missing key. An avalanche is many keys missing at the same time, because they ended together or a cache server died. The first needs a single builder, the second needs random end times and copies of the cache.

Question: How do you protect the database from requests for ids that do not exist?
Answer: Store a short-lived "not found" marker in the cache, so repeated requests stop there. For many different ids, a Bloom filter of known ids refuses most of them. Input checks and rate limits stop the obvious attacks.

Question: One key gets most of the traffic. Why does adding cache servers not help?
Answer: The key belongs to one server, so the others do not take any of its load. You need copies of this key: a very short local cache in each application server, or several named copies from which readers choose at random.
