---
title: Project, a small in-memory store
level: advanced
---

## Project part 1: an LRU cache
In this chapter you build a small in-memory store, step by step, as a service might use it in front of a slow database. It gets a size limit, an expiry time per entry, ordered scans and tests. Each part joins structures from earlier chapters.

The first part is a **cache** with a limit. When it is full and a new entry comes, an old one must go. Which one? A popular rule is **least recently used** (LRU): remove the entry that was not used for the longest time. The hope is that what was used lately will be used again soon.

### What is needed

Two operations, both in O(1):

- `get(key)` returns the value and marks the entry as just used.
- `put(key, value)` stores an entry. If the cache is over its limit, it removes the least recently used one.

A hash table finds an entry in O(1), but it does not know which one is the oldest. A list in the order of use knows the oldest, but it cannot find an entry quickly. So take both, and let them point at the same nodes.

```text
map:   "a" ---+         "b" --+        "c" ---+
              v               v               v
[head] <--> [a] <--> ... <--> [b] <--> ... <--> [c] <--> [tail]
        most recently used             least recently used
```

The list must be **doubly linked**, because an entry in the middle must be taken out when you hold only its node. Sentinels remove the special cases. And each node stores its **key** too: when the last node is removed, you must also delete its entry in the map, and for that you need the key. This is the detail that is forgotten most often.

### The code

```python
class Entry:
    __slots__ = ("key", "value", "prev", "next")

    def __init__(self, key=None, value=None):
        self.key, self.value = key, value
        self.prev = self.next = None


class LRUCache:
    def __init__(self, limit):
        self.limit = limit
        self.entries = {}
        self.head, self.tail = Entry(), Entry()
        self.head.next, self.tail.prev = self.tail, self.head

    def _unlink(self, entry):
        entry.prev.next, entry.next.prev = entry.next, entry.prev

    def _to_front(self, entry):
        entry.prev, entry.next = self.head, self.head.next
        self.head.next.prev = entry
        self.head.next = entry

    def get(self, key, default=None):
        entry = self.entries.get(key)
        if entry is None:
            return default
        self._unlink(entry)
        self._to_front(entry)
        return entry.value

    def put(self, key, value):
        entry = self.entries.get(key)
        if entry:
            entry.value = value
            self._unlink(entry)
        else:
            entry = self.entries[key] = Entry(key, value)
        self._to_front(entry)
        if len(self.entries) > self.limit:
            oldest = self.tail.prev
            self._unlink(oldest)
            del self.entries[oldest.key]

    def keys(self):
        entry = self.head.next
        while entry is not self.tail:
            yield entry.key
            entry = entry.next


cache = LRUCache(limit=2)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")
cache.put("c", 3)
print(cache.get("b", "gone"), list(cache.keys()))
cache.put("a", 9)
print(cache.get("a"), list(cache.keys()))
```

Output:
```text
gone ['c', 'a']
9 ['a', 'c']
```

Follow the steps with the most recent on the left:

```text
put a      a
put b      b a
get a      a b          reading changes the order too
put c      c a          b was the last one and is removed
put a      a c          an update also counts as a use
```

### The short way

In Python, `collections.OrderedDict` is a hash table with a linked list inside. `move_to_end` and `popitem(last=False)` do the same work in a few lines. In Java, a `LinkedHashMap` with access order and an overridden `removeEldestEntry` is an LRU cache. Mention these in an interview, and then offer to write it by hand, since that is usually what is wanted.

```python
from collections import OrderedDict


class ShortLRU(OrderedDict):
    def __init__(self, limit):
        super().__init__()
        self.limit = limit

    def read(self, key, default=None):
        if key not in self:
            return default
        self.move_to_end(key)
        return self[key]

    def write(self, key, value):
        self[key] = value
        self.move_to_end(key)
        if len(self) > self.limit:
            self.popitem(last=False)


cache = ShortLRU(2)
for key in "aba":
    cache.write(key, key.upper())
cache.write("c", "C")
print(list(cache), cache.read("b"))
```

Output:
```text
['a', 'c'] None
```

For the results of a function, the decorator `functools.lru_cache` is all you need.

### Weak sides of LRU

- **One long scan ruins it.** A nightly report reads a million old records once. Each of them enters the cache and pushes out something useful. Databases therefore let new pages enter in the middle of the list, or require a second use before an entry counts as valuable.
- **It ignores how often** something is used. The next part treats that.
- **Reading is writing.** Every `get` changes the list. So with several threads, even reads need a lock. Large caches split the keys into several independent parts with a lock each, or they use an approximation. The **clock** method gives each entry one bit, "used since the last check", and a hand goes round and removes the first entry without it. Redis picks a few random keys and removes the oldest of them.

> A cached value of None and a missing key look the same with `get`. If None is a possible value, use a special default object to tell them apart.

### Exercise

Add a method `delete(key)` to `LRUCache` that returns True if the key was present. Then say in which order you would update the map and the list, and whether the order matters.

### Solution

```python
def delete(self, key):
    entry = self.entries.pop(key, None)
    if entry is None:
        return False
    self._unlink(entry)
    return True
```

With one thread the order does not matter, as long as both are done. With several threads, both changes must happen under the same lock, or another thread could see an entry that is in one structure and not in the other. Both parts together are one invariant: the map and the list hold exactly the same entries.

### Key points

- An LRU cache joins a hash table, which finds an entry, with a doubly linked list, which keeps the order of use.
- Each node stores its key, so that the map entry can be deleted when the node is removed.
- `get` changes the order too, so reads need protection in programs with threads.
- A long scan pushes out useful entries, which is why databases use changed versions.

### Questions

Question: Design a cache with get and put in O(1) that removes the least recently used entry.
Answer: Use a hash map from the key to a node of a doubly linked list. The list is ordered by use, with the newest in front. Get moves the node to the front. Put adds or updates a node at the front, and if the limit is passed, it removes the node at the end and its map entry.

Question: Why does each list node need to store the key?
Answer: When the cache is full, the last node of the list is removed. Its entry in the hash map must go as well, and the map is found by key. Without the key in the node, you would have to search the whole map.

Question: Why would a singly linked list not be enough?
Answer: Moving an entry to the front means taking it out of the middle. For that, the node before it must be linked to the node after it. A singly linked list would have to walk from the head to find the node before, which is O(n).

Question: The hit rate of an LRU cache drops every night when a report runs. Why, and what can you do?
Answer: The report reads many entries once, and each pushes out one that is used often. Let the report bypass the cache, or use a policy that needs a second access before an entry is kept for long, such as a segmented LRU, or one that counts how often entries are used.

## Project part 2: an LFU cache
Think of a news site. The front page is read a thousand times an hour. An old article is read once, just now. LRU thinks that the old article is more valuable, because it was used last. **Least frequently used** (LFU) counts instead: when room is needed, the entry with the **smallest number of uses** goes. If several have the same count, the least recently used of them goes.

### From slow to fast

A first idea is a counter per entry and a search for the smallest when needed. That is O(n) per removal. A heap with the counter as priority makes it O(log n), but the counter changes with every use, so you need lazy deletion.

It works in O(1), and the reason is a small fact: a counter only ever grows **by one**. So group the entries by their count. A used entry moves from group c to group c + 1. Inside a group, keep the order of use.

```text
count 1:   d  b           oldest first
count 2:   a
count 5:   c
smallest count: 1         next to go: d
```

What is the smallest count? Keep it in a variable.

- When a **new** entry comes in, its count is 1, so the smallest is 1.
- When a used entry leaves the smallest group and that group becomes empty, the smallest count goes up by one. The entry itself has just moved there, so this group is not empty.

So no search is ever needed.

### The code

An `OrderedDict` per group keeps the order of use and can remove any key in O(1).

```python
from collections import OrderedDict, defaultdict


class LFUCache:
    def __init__(self, limit):
        self.limit = limit
        self.values = {}
        self.count = {}
        self.groups = defaultdict(OrderedDict)
        self.smallest = 0

    def _use(self, key):
        count = self.count[key]
        group = self.groups[count]
        del group[key]
        if not group:
            del self.groups[count]
            if self.smallest == count:
                self.smallest += 1
        self.count[key] = count + 1
        self.groups[count + 1][key] = None

    def get(self, key, default=None):
        if key not in self.values:
            return default
        self._use(key)
        return self.values[key]

    def put(self, key, value):
        if self.limit == 0:
            return
        if key in self.values:
            self.values[key] = value
            self._use(key)
            return
        if len(self.values) == self.limit:
            group = self.groups[self.smallest]
            victim, _ = group.popitem(last=False)
            if not group:
                del self.groups[self.smallest]
            del self.values[victim], self.count[victim]
        self.values[key] = value
        self.count[key] = 1
        self.groups[1][key] = None
        self.smallest = 1


cache = LFUCache(limit=2)
cache.put("a", 1)
cache.put("b", 2)
cache.get("a")
cache.put("c", 3)
print(cache.get("b", "gone"), sorted(cache.count.items()))
cache.get("c")
cache.put("d", 4)
print(sorted(cache.count.items()), cache.smallest)
```

Output:
```text
gone [('a', 2), ('c', 1)]
[('c', 2), ('d', 1)] 1
```

Follow the second half. After `get("c")`, both a and c have the count 2, and the smallest is 2. The new entry d needs room. In group 2, a has been waiting longer than c, so a goes.

The removal happens **before** the new entry is stored. If you stored first, the new entry with the count 1 would be the smallest and would throw itself out.

### Costs

| Operation | LRU | LFU |
|---|---|---|
| get, put | O(1) | O(1) |
| structures | map and one list | two maps and a list per count |
| quick to adapt to new habits | yes | no |
| safe from long scans | no | yes, mostly |

### Weak sides of LFU

- **Old fame.** An entry that was used ten thousand times last week stays, although nobody wants it now. The usual cure is **aging**: halve all counters from time to time, or let them decay with time.
- **New entries have a hard start.** They come in with the count 1 and are the first to leave. A burst of new entries can keep pushing each other out.
- **More memory** per entry for the counts.

Modern caches combine the two ideas. One common design has a small LRU part for new entries and a large part for proven ones. A small count-min sketch estimates how often a key was seen lately, also for keys that are not in the cache. A new entry enters the large part only if its estimate is higher than that of the entry that would leave. So a tiny structure with estimates makes the decision, as you learned in the lesson on Bloom filters.

### How to compare policies

Do not argue about policies, measure them. Record the keys that your program really asks for, called a **trace**. Then run each policy on the trace and compare the **hit rate**, the share of requests that the cache could answer.

```python
from collections import OrderedDict


def lru_hits(trace, limit):
    cache, hits = OrderedDict(), 0
    for key in trace:
        if key in cache:
            hits += 1
            cache.move_to_end(key)
        else:
            cache[key] = True
            if len(cache) > limit:
                cache.popitem(last=False)
    return hits


popular = ["home", "news"] * 20
scan = [f"old{n}" for n in range(30)]
mixed = [k for pair in zip(popular, scan + scan) for k in pair]
print(lru_hits(popular, 2), "of", len(popular))
print(lru_hits(mixed, 2), "of", len(mixed))
print(lru_hits(mixed, 4), "of", len(mixed))
```

Output:
```text
38 of 40
0 of 80
38 of 80
```

With room for two entries, a scan that runs at the same time destroys the hit rate completely. With four, the popular pages survive. A cache that is slightly too small can be useless, so the size matters as much as the policy.

### Exercise

Run `LFUCache` with a limit of 2 on `mixed` in your head for the first eight keys: home, old0, news, old1, home, old2, news, old3. Which gets are hits? A miss is followed by a put.

### Solution

```text
home   miss   home:1
old0   miss   home:1 old0:1
news   miss   home goes (oldest with count 1)     old0:1 news:1
old1   miss   old0 goes                           news:1 old1:1
home   miss   news goes                           old1:1 home:1
old2   miss   old1 goes                           home:1 old2:1
news   miss   home goes                           old2:1 news:1
old3   miss   old2 goes                           news:1 old3:1
```

No hit at all. LFU has the same problem here as LRU, because the popular pages never get the chance to reach the count 2. This is the "hard start" from the list above. A sketch that remembers the counts of keys outside the cache solves it.

### Key points

- LFU removes the entry with the fewest uses, and the oldest of those on a tie.
- Counters grow by one, so entries can move between groups by count, and every operation is O(1).
- The smallest count becomes 1 on an insert, and it goes up by one when its group gets empty through a use.
- Old counts must fade, or former favorites block the cache. Measure the hit rate on real traces.

### Questions

Question: How do you build an LFU cache with O(1) operations?
Answer: Keep a map from key to value and count, and a group for each count that holds its keys in the order of use. A use moves the key from group c to group c + 1. A variable holds the smallest count, so the victim is the oldest key in that group.

Question: Why can the smallest count be updated without a search?
Answer: A new entry has the count 1, so then the smallest is 1. Otherwise it changes only when the last entry of the smallest group is used. This entry moves to the next count, so the smallest is exactly one higher.

Question: When is LFU better than LRU, and when is it worse?
Answer: It is better when some keys stay popular for a long time and when scans over rare keys happen. It is worse when interests change quickly, because old favorites keep high counts. Aging the counts reduces that problem.

Question: How would you decide between two cache policies for a real service?
Answer: Record the sequence of requested keys for a while and run both policies on it with several cache sizes. Then compare the hit rates, and also the cost of each miss and of the bookkeeping. The result depends on the workload, so a general answer is not reliable.

## Project part 3: expiry and ordered scans
The cache now limits its size. A real store needs two more things. Entries must disappear after some time, such as a login that is valid for 30 minutes. And someone will ask for all keys that begin with `user:42:`. A hash table can do neither well. This part adds one structure for each need.

### Expiry: which entry ends next?

"Which one is next?" is the question of a **heap**. Put `(end time, key)` into a min-heap. To clean up, look at the top, and remove entries as long as they are over.

Two problems appear, and you know both from the lesson on priority queues.

- A key can be written **again** with a later end. The old heap entry is then out of date. Use lazy deletion: compare the heap entry with the current end time in the map, and ignore it when they differ.
- Between two cleanups, an entry can be over but still present. So `get` must check the time itself. The heap only frees memory. The check in `get` makes the answers right.

This pair of methods, a check on reading plus a regular cleanup, is how caches work in practice.

### Ordered scans: a second index

For ranges and prefixes, the keys must be sorted. Keep a sorted list of the keys **beside** the hash table. Finding a place is O(log n) with `bisect`. An insert moves items, O(n), but as one fast block. For larger stores, replace the list by a skip list or a B-tree. The rest of the code stays the same.

A second structure that helps to find data in another order is called an **index**, just as in a database. It makes reads possible and makes each write a little slower.

### A clock you can control

Code that calls `time.time()` directly is hard to test, because a test would have to wait. Pass the clock in as a function. In production it is `time.monotonic`, which never goes back when somebody changes the system time. In a test it is a function that returns a number of your choice.

```python
import heapq
from bisect import bisect_left, insort


class Store:
    def __init__(self, clock):
        self._clock = clock
        self._data = {}
        self._ends = []
        self._keys = []

    def set(self, key, value, seconds=None):
        end = None if seconds is None else self._clock() + seconds
        if key not in self._data:
            insort(self._keys, key)
        self._data[key] = (value, end)
        if end is not None:
            heapq.heappush(self._ends, (end, key))

    def get(self, key, default=None):
        value, end = self._data.get(key, (default, None))
        if end is not None and end <= self._clock():
            self.delete(key)
            return default
        return value

    def delete(self, key):
        if key not in self._data:
            return False
        del self._data[key]
        del self._keys[bisect_left(self._keys, key)]
        return True

    def clean(self):
        """Remove entries that are over, and return how many."""
        now, removed = self._clock(), 0
        while self._ends and self._ends[0][0] <= now:
            end, key = heapq.heappop(self._ends)
            if key in self._data and self._data[key][1] == end:
                removed += self.delete(key)
        return removed

    def scan(self, prefix):
        self.clean()
        place = bisect_left(self._keys, prefix)
        while place < len(self._keys) and self._keys[place].startswith(prefix):
            yield self._keys[place], self._data[self._keys[place]][0]
            place += 1


now = 0
store = Store(clock=lambda: now)
store.set("user:7:name", "Mira")
store.set("user:7:cart", ["tea"], seconds=10)
store.set("user:71:name", "Noor")
store.set("user:7:login", "ok", seconds=10)
store.set("user:7:login", "ok", seconds=50)
print(list(store.scan("user:7:")))
now = 20
print(store.get("user:7:cart", "over"), store.get("user:7:login"))
print(store.clean(), [key for key, _ in store.scan("user:")])
```

Output:
```text
[('user:7:cart', ['tea']), ('user:7:login', 'ok'), ('user:7:name', 'Mira')]
over ok
0 ['user:71:name', 'user:7:login', 'user:7:name']
```

Look at the second half. At time 20, the cart is over, and `get` finds that out and deletes it. `clean` returns 0: the heap entry of the cart is popped, but the key is already gone. The first heap entry of the login, with the end 10, is popped too. It does not agree with the current end 50, so the login stays.

Notice also the prefix `"user:7:"` with the colon at the end. Without it, `"user:71:name"` would match as well. In the last scan, user 71 comes first, because the digit 1 has a smaller character number than the colon.

### What the structures cost

| Operation | Map | Heap | Sorted keys | Total |
|---|---|---|---|---|
| get | O(1) | none | only if over | O(1) usually |
| set, new key | O(1) | O(log n) | O(n), fast block move | O(n), or O(log n) with a skip list |
| set, known key | O(1) | O(log n) | none | O(log n) |
| scan with m results | O(m) | cleaning | O(log n + m) | O(log n + m) |

### Dangers

- **The heap grows** when keys are rewritten often, since each `set` leaves an old entry. Build the heap again from the map when it has, for example, more than twice as many entries as the map.
- **Changes during a scan.** `scan` is a generator. If the caller changes the store in the middle, positions move. Either collect the results into a list first, or work on a snapshot. That is where persistent structures are useful.
- **Three structures, one truth.** Every change must keep the map and the sorted keys equal. Only `set` and `delete` touch them, so there are only two places to check. Do not let other code change them directly.
- **Many ends at the same moment.** If a million entries end at midnight, the cleanup blocks everything. Remove a limited number per call, or add a small random time to each expiry.

### Alternatives for expiry

When there are millions of timers, a **timing wheel** is cheaper than a heap: an array with one bucket per second, used as a ring. A timer goes into the bucket of its end time, in O(1). Every second, the program empties one bucket. Operating systems and network servers use this, and accept that the time is rounded.

### Exercise

Write the method `_compact`, which builds the heap again from the map when the heap has more than twice as many entries as the map plus 10. Where do you call it, and what is its amortized cost?

### Solution

```python
def _compact(self):
    if len(self._ends) > 2 * len(self._data) + 10:
        self._ends = [
            (end, key) for key, (_, end) in self._data.items()
            if end is not None
        ]
        heapq.heapify(self._ends)
```

Call it at the end of `set`, after the push. It costs O(n), but after it the heap has at most as many entries as the map, so at least about n more writes must happen before the next one, as long as the map keeps its size. So it is O(1) amortized per write, the same argument as for a growing array.

### Key points

- A heap of end times finds expired entries, and a check in `get` keeps the answers right between cleanups.
- An old heap entry is recognized by comparing it with the current end time in the map.
- A sorted list of keys beside the hash table gives ranges and prefixes.
- Pass the clock in as a function, so that tests control the time.

### Questions

Question: How would you add expiry times to a key-value store?
Answer: Store the end time with each value and check it on every read, so an entry that is over is never returned. To free memory for keys that nobody reads, keep a min-heap of end times and remove from the top regularly. Outdated heap entries are skipped when they do not match the current end time.

Question: Why is checking the time in get not enough on its own?
Answer: Keys that are never read again would stay in memory for ever. The regular cleanup removes them. On the other hand, the cleanup alone is not enough, because an entry can be over before the next cleanup runs.

Question: How do you support a prefix scan in a store that is built on a hash table?
Answer: Add an ordered index of the keys, such as a sorted list, a skip list or a B-tree. Find the first key that is not smaller than the prefix, and walk on while the keys start with it. Every insert and delete must also update the index.

Question: Why should a time limit use a monotonic clock?
Answer: The normal system time can jump, for example when it is corrected. Then entries would end too early or live too long. A monotonic clock only moves forward at a steady rate, which is right for measuring durations.

## Project part 4: testing and measuring
A data structure is easy to get almost right. The normal cases work, and then once in ten thousand operations a link is wrong. This part shows how professionals find such mistakes, and how to measure whether the structure is really fast. The method works for every structure in this course.

### Compare with a simple model

Write a second version that is so simple that it is obviously right, even if it is slow. Then run the same random operations on both and compare after each step. This is called a **model-based test**.

For an LRU cache, the model is a plain list of pairs with the newest at the end. Each operation is O(n), and nobody cares.

```python
import random
from collections import OrderedDict


class ModelLRU:
    def __init__(self, limit):
        self.limit, self.pairs = limit, []

    def get(self, key):
        for pair in self.pairs:
            if pair[0] == key:
                self.pairs.remove(pair)
                self.pairs.append(pair)
                return pair[1]
        return None

    def put(self, key, value):
        self.pairs = [p for p in self.pairs if p[0] != key]
        self.pairs.append((key, value))
        self.pairs = self.pairs[-self.limit:]


class BuggyLRU:
    def __init__(self, limit):
        self.limit, self.items = limit, OrderedDict()

    def get(self, key):
        if key not in self.items:
            return None
        self.items.move_to_end(key)
        return self.items[key]

    def put(self, key, value):
        self.items[key] = value
        if len(self.items) > self.limit:
            self.items.popitem(last=False)


def find_difference(make, tries=200):
    best = None
    for seed in range(tries):
        rng = random.Random(seed)
        real, model, log = make(2), ModelLRU(2), []
        for step in range(30):
            key = rng.choice("abc")
            if rng.random() < 0.5:
                log.append(f"get {key}")
                same = real.get(key) == model.get(key)
            else:
                log.append(f"put {key}")
                real.put(key, step)
                model.put(key, step)
                same = True
            if not same:
                if best is None or len(log) < len(best):
                    best = log
                break
    return best


log = find_difference(BuggyLRU)
print(log is not None, len(log) <= 8)
```

Output:
```text
True True
```

The buggy cache forgets that an **update** also counts as a use. A short sequence shows it: put a, put b, put a, put c, get a. In the wrong version, a is removed, although b was older.

Some hints that make such tests strong:

- Use **few keys** and a **small limit**. With a thousand different keys, collisions between operations hardly ever happen, and the test finds nothing.
- Print the seed or the log of operations, so that you can repeat the failure. Keep the shortest log, because it explains the bug best.
- For Python, the library Hypothesis does this for you, and it also shortens the failing example.

### Check the invariants directly

After each operation, a helper can check the inner rules. It is slow and used only in tests.

| Structure | What to check |
|---|---|
| doubly linked list | for each node, `node.next.prev is node`; forward and backward have the same length |
| LRU cache | the map and the list hold the same keys, and not more than the limit |
| hash table | each key is findable; the size equals the number of entries |
| heap | no parent is larger than its child |
| search tree | the inorder walk rises; heights or colors obey the rules |
| the store of part 3 | the sorted keys equal `sorted(data)` |

A broken invariant shows the mistake at the step where it happens, not a thousand steps later.

### The cases that break structures

Write these as named tests, in addition to the random ones: empty, one item, exactly at the limit, one over the limit, the same key twice, deleting the first and the last item, deleting something that is not there, limit 0 and limit 1, and sorted input.

### Measuring speed

Big O predicts growth. A measurement shows whether the code follows the prediction. Do not look at one time. Time the program for n, 2n, 4n and look at the **ratio**.

```python
import timeit

for size in (20_000, 40_000, 80_000):
    slow = timeit.timeit(
        "while q: q.pop(0)", f"q = list(range({size}))", number=1)
    fast = timeit.timeit(
        "while q: q.popleft()",
        f"from collections import deque; q = deque(range({size}))", number=1)
    print(size, round(slow, 4), round(fast, 4))
```

The numbers differ from machine to machine, so no output is shown here. What you should see is the pattern: when the size doubles, the deque takes about twice as long in total, and the list takes about four times as long. The first is linear, the second quadratic.

| When n doubles, the time | Growth |
|---|---|
| stays the same | O(1) or O(log n) |
| doubles | O(n), or O(n log n) with a little more |
| is four times as long | O(n²) |

Rules for honest numbers: run several times and take the smallest or the median, use inputs like the real ones, and do not measure the preparation. In Java and JavaScript, warm the code up first, because the compiler improves it while it runs. For memory, Python has `tracemalloc`. `sys.getsizeof` counts only the outer object, not what it refers to.

### Several threads

The store is not safe when several threads use it. `set` changes three structures, and another thread could read between two of the changes. The simplest right solution is one lock around each public method.

```python
import threading


class SafeCounterCache:
    def __init__(self):
        self._lock = threading.Lock()
        self._data = {}

    def add(self, key):
        with self._lock:
            self._data[key] = self._data.get(key, 0) + 1
            return self._data[key]


cache = SafeCounterCache()
threads = [
    threading.Thread(target=lambda: [cache.add("hits") for _ in range(5000)])
    for _ in range(4)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(cache.add("hits"))
```

Output:
```text
20001
```

Reading a number, adding one and writing it back are separate steps. Without the lock, two threads can read the same old number, and one of the additions is lost. If one lock becomes a bottleneck, split the keys into 16 stores by their hash, with a lock each.

### Exercise

Write `check(cache)` for the `LRUCache` of part 1. It must raise an `AssertionError` if the links are wrong, if the map and the list differ, or if the limit is passed.

### Solution

```python
def check(cache):
    seen = []
    entry = cache.head
    while entry is not cache.tail:
        assert entry.next.prev is entry, "broken link"
        entry = entry.next
        if entry is not cache.tail:
            seen.append(entry.key)
    assert len(seen) == len(set(seen)), "a key appears twice"
    assert set(seen) == set(cache.entries), "map and list differ"
    assert len(seen) <= cache.limit, "too many entries"
```

Call it after every step of the random test. The walk begins at the sentinel, so the links at both ends are checked too. If a link formed a cycle, this loop would not end, so in a test you may also count the steps and stop after the limit.

### Key points

- Test a structure against a slow and simple model with many random operations.
- Use few keys and small limits, and keep the shortest failing sequence.
- Check invariants after each step, and write named tests for empty, one item, full and duplicates.
- Measure several sizes and compare the ratios. A change of several structures needs one lock.

### Questions

Question: How would you test a data structure that you wrote yourself?
Answer: First with named edge cases, such as empty, one item, full, duplicates and deleting the ends. Then with thousands of random operations that run on my structure and on a simple, slow model, comparing every result. In between I check the internal invariants. When something differs, I look for the shortest sequence that shows it.

Question: Why should a random test use only a few different keys?
Answer: Interesting bugs need operations that meet on the same key, such as update, remove and insert again. With a large set of keys, these meetings are rare, and the test passes although the bug is there. Few keys and a small limit cause them all the time.

Question: You doubled the input, and the run time became four times as long. What does that tell you?
Answer: The time grows about with the square of the input. Often a hidden linear operation inside a loop is the reason, such as pop(0) on a list, a membership test in a list, or building a string piece by piece. I would check with one more doubling and then profile.

Question: Is a cache built from a dict and a linked list safe for several threads in Python?
Answer: No. A single dict operation is safe in practice, but one cache operation changes the dict and several links. Another thread could run between these steps and see or cause a broken state. A lock around each public operation, including get, solves this.
