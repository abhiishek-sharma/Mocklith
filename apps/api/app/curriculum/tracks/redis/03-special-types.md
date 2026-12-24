---
title: Bitmaps, counting, places, streams and documents
level: intermediate
---

## Bitmaps, HyperLogLog and geo
Three special tools solve three special problems with very little memory: "who was here on which day", "how many different visitors", and "what is near me". They are not really new types. Bitmaps and HyperLogLog are stored as strings, and places are stored in a sorted set.

### Bitmaps: one bit per user

A string is a row of bits. You can set and read each one by its position.

```text
> SETBIT active:0301 7 1
(integer) 0
> SETBIT active:0301 12 1
(integer) 0
> SETBIT active:0302 7 1
(integer) 0
> GETBIT active:0301 12
(integer) 1
> BITCOUNT active:0301
(integer) 2
> BITOP AND both active:0301 active:0302
(integer) 2
> BITCOUNT both
(integer) 1
```

The user's number is the position. `SETBIT` returns the old value of the bit. `BITCOUNT` counts the ones, here two active users on March 1. `BITOP AND` combines two days, so `both` holds the users who came on both days. The answer of `BITOP` is the length of the result in bytes.

For ten million users, one day needs ten million bits, which is 1.25 MB. A set with the same users would need hundreds of megabytes. But the memory depends on the **highest** number, not on how many bits are set. If your ids are large and far apart, or are UUIDs, a bitmap is the wrong choice: `SETBIT x 4000000000 1` creates a value of 500 MB at once and blocks the server while it does so.

`BITPOS` finds the first 0 or 1. `BITFIELD` treats the string as an array of small numbers, for example counters of 8 bits each.

### HyperLogLog: counting different things

How many **different** visitors did a page have? A set would give the exact number, but it must store each visitor. **HyperLogLog** answers with a small error, about 0.81 percent on average, and never uses more than about 12 KB, whether you count a thousand or a billion.

```text
> PFADD visitors:a mina omar lena
(integer) 1
> PFADD visitors:a mina
(integer) 0
> PFADD visitors:b lena tara
(integer) 1
> PFCOUNT visitors:a
(integer) 3
> PFCOUNT visitors:a visitors:b
(integer) 4
> PFMERGE visitors:all visitors:a visitors:b
OK
```

The idea behind it: each item is turned into a hash, a number that looks random. The more different items you have seen, the more likely it is that one of the hashes begins with many zeros. From the longest rows of zeros in 16,384 groups, it computes an estimate. The same item always gives the same hash, so repeats change nothing.

With several names, `PFCOUNT` counts the union, so Lena counts once. This is its great strength: keep one per day, and get the number for any week without counting anyone twice. What it cannot do: say **who** was there, or whether a certain person was.

| Need | Type |
|---|---|
| exact number and the members | set |
| exact number, numbered users | bitmap |
| about how many, any ids, tiny memory | HyperLogLog |
| "probably seen before?" | Bloom filter, in Redis 8 or as a module |

### Geo: places and distances

```text
> GEOADD shops 73.8567 18.5204 center 73.9143 18.5679 airport
(integer) 2
> GEOADD shops 72.8777 19.0760 mumbai
(integer) 1
> GEODIST shops center airport km
"8.0505"
> GEOSEARCH shops FROMLONLAT 73.86 18.53 BYRADIUS 10 km ASC WITHDIST
1) 1) "center"
   2) "1.1231"
2) 1) "airport"
   2) "7.1104"
```

The order is **longitude, then latitude**. `GEOSEARCH` finds everything in a circle (`BYRADIUS`) or a rectangle (`BYBOX`), sorted by distance with `ASC`. Add `COUNT 5` for the five nearest.

Inside, the two numbers are mixed into one number of 52 bits, a **geohash**, and used as the score in a sorted set. Places that are near each other mostly have similar numbers. So `ZREM shops mumbai` removes a place, and there is no `GEODEL` command. The positions are rounded by less than a meter.

For a taxi application, store the positions of the cars with `GEOADD` each few seconds. Single members cannot expire, so keep a second sorted set with the time of the last message, and remove the cars that are silent. For shapes such as delivery zones, or filters such as "open now", use a database with real geographic functions.

### Exercise

A learning app wants to show each user a calendar of the days in a year on which they studied, and the number of those days. There are two million users. Compare a bitmap per user with a set per user.

### Solution

With a bitmap per user, the day of the year is the position: `SETBIT study:2026:7 59 1` for March 1, when January 1 is 0. A year has 365 bits, so 46 bytes, plus the overhead of the key. `BITCOUNT study:2026:7` gives the number, and `GET` returns all 46 bytes for the calendar. A set of up to 365 numbers is stored compactly too, with two bytes each, so up to 730 bytes. For two million users this is the difference between roughly 200 MB and 1.6 GB in the worst case. The bitmap also makes it easy to find days in a row in the program.

### Key points

- A bitmap needs one bit per number up to the highest one, so it needs small, dense ids.
- HyperLogLog counts different items with about 1 percent error in 12 KB, and can be merged.
- Geo commands take longitude first and store places in a sorted set.
- Choose an exact type when you must know who, not only how many.

### Questions

Question: How do you count unique visitors per day and per week for a site with 50 million users?
Answer: Use a HyperLogLog per day with PFADD, and PFCOUNT with the seven keys for the week. Each key needs at most about 12 KB, and people who came on several days are counted once. The error is about one percent. If the number must be exact, use sets or bitmaps.

Question: When is a bitmap a bad idea?
Answer: When the ids are not small numbers without large gaps. The memory depends on the highest position, so one user with the id four billion creates a string of 500 MB. For few active users out of many, a set can also be smaller.

Question: How does Redis store geographic positions?
Answer: As members of a sorted set. Longitude and latitude are combined into one 52-bit number that serves as the score, so near places usually have near scores. A search reads a few ranges of scores and then checks the real distance.

Question: Can you ask a HyperLogLog whether a certain user is in it?
Answer: No. It stores only 16,384 small counters, not the items. It can give an estimate of how many different items were added and can be merged with others. For membership, use a set, or a Bloom filter if some false positives are acceptable.

## Streams and consumer groups
An order arrives. The mail service, the warehouse and the statistics must all hear about it. Each may be slow or restarting, and nothing may be lost. A list gives each item to only one reader and forgets it. A **stream** is a log: entries are added at the end, stay there, and several groups read at their own speed.

### Adding and reading

```text
> XADD orders 1-0 id 101 total 54
"1-0"
> XADD orders 2-0 id 102 total 20
"2-0"
> XLEN orders
(integer) 2
> XRANGE orders - + COUNT 1
1) 1) "1-0"
   2) 1) "id"
      2) "101"
      3) "total"
      4) "54"
```

An entry has an id and fields with values, like a small hash. In real programs you write `*` in place of the id: `XADD orders * id 101 total 54`. Redis then makes one from the time in milliseconds and a number, such as `1772355600000-0`. Ids always grow. The example uses `1-0` and `2-0` so that the results are easy to read.

`XRANGE orders - +` reads from the smallest to the largest id, and `XREVRANGE` backwards. Because the ids contain the time, you can also ask for a period.

`XREAD BLOCK 5000 STREAMS orders 2-0` waits up to 5 seconds for entries after `2-0`. Every client that reads in this way gets all entries. This fits a live view.

### Consumer groups

A **consumer group** spreads the entries over several workers. Each entry goes to one worker of the group, and another group gets all of them again.

```text
> XGROUP CREATE orders mail 0
OK
> XREADGROUP GROUP mail worker1 COUNT 1 STREAMS orders >
1) 1) "orders"
   2) 1) 1) "1-0"
         2) 1) "id"
            2) "101"
            3) "total"
            4) "54"
> XPENDING orders mail
1) (integer) 1
2) "1-0"
3) "1-0"
4) 1) 1) "worker1"
      2) "1"
> XACK orders mail 1-0
(integer) 1
```

1. `XGROUP CREATE orders mail 0` makes the group `mail`, which begins at the start of the stream. With `$` instead of `0`, it begins with new entries only. `MKSTREAM` at the end creates the stream if it is missing.
2. `XREADGROUP` asks for entries as `worker1`. The sign `>` means "entries that nobody in this group has received".
3. The entry is now **pending** for `worker1`: delivered but not confirmed. `XPENDING` shows the number, the lowest and highest id, and the count per worker.
4. After the work, `XACK` confirms it.

### When a worker dies

Its entries stay pending. Two mechanisms bring them back.

- The same worker, after its restart, first reads with an id in place of `>`: `XREADGROUP GROUP mail worker1 STREAMS orders 0`. It gets its own unfinished entries again.
- Other workers take over what has waited too long: `XAUTOCLAIM orders mail worker2 60000 0 COUNT 10` takes up to ten entries that have been pending for over 60 seconds.

So an entry can be processed **twice**: the first worker had finished but died before `XACK`. This is called **at least once** delivery. Your work must tolerate it, for example with a mark `SET done:mail:1-0 1 NX EX 86400`, or an update in the database that has no effect the second time.

`XPENDING orders mail - + 10` also shows how often each entry was delivered. If an entry fails five times, something is wrong with the entry itself. Move it to another stream for a person to look at, and confirm it. Otherwise it blocks the workers again and again.

### A worker

```python
def run_worker(r, stream, group, name, handle):
    while True:
        claimed = r.xautoclaim(stream, group, name, 60000, "0-0", count=10)
        entries = claimed[1]
        if not entries:
            reply = r.xreadgroup(group, name, {stream: ">"}, count=10, block=5000)
            entries = reply[0][1] if reply else []
        for entry_id, fields in entries:
            handle(entry_id, fields)
            r.xack(stream, group, entry_id)
```

Each round first looks for abandoned entries and then waits for new ones. If `handle` raises an error, the entry is not confirmed and comes again later.

### Keep the stream short

Confirmed entries are **not** deleted. The stream grows until you cut it.

```text
XADD orders MAXLEN ~ 100000 * id 103 total 55
XTRIM orders MINID ~ 1772355600000
```

`MAXLEN ~ 100000` keeps about the newest 100,000 entries. The sign `~` allows Redis to remove only complete blocks, which is much cheaper than cutting exactly. Make the limit large enough that no group loses entries which it has not read yet. `XINFO GROUPS orders` shows the `lag`, the number of entries that a group has still to read. This is the most important number to watch.

### Streams, lists, pub/sub or Kafka

| Property | List | Pub/sub | Stream |
|---|---|---|---|
| entry stays after reading | no | no | yes |
| several independent readers | no | yes | yes, one group each |
| survives a reader that is off | yes | no | yes |
| confirmation | by hand | no | built in |

A system such as Kafka stores the log on disk, for weeks and on many servers, and handles far more data. A stream must fit in memory and lives on one server, as one key. For moderate amounts, it is much simpler to run.

### Exercise

A stream `uploads` has a group `resize` with three workers. In the morning, `XPENDING` shows 400 entries for `worker2`, and no other worker has any. New uploads work. What has happened, and what do you do?

### Solution

`worker2` received these entries but never confirmed them. It probably died or hangs, or its code forgets `XACK`. The other workers get only new entries, because `>` never returns pending ones. Let the others call `XAUTOCLAIM` regularly with a limit above the longest normal processing time. That solves the case now and in the future. Then check whether the work was perhaps finished and only the confirmation is missing. In this case it is done twice, which must be harmless.

### Key points

- A stream keeps entries after they are read, and ids grow with time.
- In a group, each entry goes to one worker and stays pending until `XACK`.
- `XAUTOCLAIM` rescues entries of dead workers, so entries can be processed twice.
- Cut streams with `MAXLEN ~`, and watch the lag of the groups.

### Questions

Question: What is the difference between a Redis stream and pub/sub?
Answer: Pub/sub sends a message only to clients that are connected at that moment and stores nothing. A stream stores entries, so readers can come later, read again, and confirm. With consumer groups, several workers share the entries.

Question: What happens to an entry when a consumer crashes before XACK?
Answer: It stays in the list of pending entries of that consumer. After a restart the consumer can read its own pending entries, or another one takes them over with XAUTOCLAIM after a waiting time. The entry may then be processed twice, so the work must be idempotent.

Question: Does XACK delete an entry from the stream?
Answer: No. It only removes it from the pending list of the group. Other groups may still need the entry. The stream is shortened with MAXLEN or MINID when adding, or with XTRIM.

Question: How do you notice that consumers are too slow?
Answer: XINFO GROUPS shows the lag, which is the number of entries not yet delivered to the group, and the number of pending ones. If the lag grows steadily, add consumers or make the work faster, and check that trimming does not remove unread entries.

## JSON, search, vectors and other newer types
For years, Redis users wrote their own indexes with sets and sorted sets. Extra modules then added documents, search and more. Since version 8, these are a part of Redis itself. With older versions or with Valkey, you need the modules or an own implementation, so check with `COMMAND INFO JSON.SET` whether your server knows them.

### JSON documents

A hash is flat. The JSON type stores nested data and lets you change a part of it on the server.

```text
JSON.SET product:42 $ '{"name":"Lamp","brand":"Northlight","price":30,
  "tags":["home"],"size":{"h":40}}'
OK
JSON.GET product:42 $.size.h
"[40]"
JSON.NUMINCRBY product:42 $.price 5
"[35]"
JSON.ARRAPPEND product:42 $.tags '"sale"'
1) (integer) 2
```

`$` is the root of the document, and `$.size.h` is a path into it. A path can match several places, so the answers are lists. The numbers and the list are changed in place and atomically. Your program does not send the whole document back.

Compared with a JSON text in a string, the document needs more memory, because it is stored as a tree, but small changes are cheap. If you always read and write everything, the plain string is still the simplest.

### Search and secondary indexes

With `FT.CREATE` you define an index over hashes or JSON documents whose keys begin with a certain text. Redis then keeps it up to date with every write.

```text
FT.CREATE idx:products ON JSON PREFIX 1 product: SCHEMA
  $.name AS name TEXT
  $.price AS price NUMERIC SORTABLE
  $.brand AS brand TAG
  $.tags[*] AS tag TAG
OK
FT.SEARCH idx:products "@tag:{home} @price:[10 50]" SORTBY price LIMIT 0 10
FT.AGGREGATE idx:products "*" GROUPBY 1 @brand REDUCE COUNT 0 AS n
```

| Field type | For |
|---|---|
| TEXT | words in longer text, with word stems and ranking |
| TAG | exact values such as categories |
| NUMERIC | ranges of numbers |
| GEO | places |
| VECTOR | similarity |

The first search finds products with the tag `home` and a price from 10 to 50. The second counts the products of each brand. This replaces the sets that you would otherwise maintain by hand. The index lives in memory as well and can be as large as the data. It is not a full replacement for a search engine or a database: everything must fit in memory, and there are no joins.

### Similarity with vectors

Machine learning models can turn a text or a picture into a list of numbers, a **vector** or embedding, so that similar things have vectors that point in similar directions. "Find similar products" then means "find the nearest vectors". You can store vectors in an index field of type `VECTOR`, or in a **vector set**, a type that Redis 8 brought:

```text
VADD similar VALUES 3 0.9 0.1 0.0 lamp
(integer) 1
VADD similar VALUES 3 0.8 0.2 0.1 lantern
(integer) 1
VADD similar VALUES 3 0.0 0.1 0.9 backpack
(integer) 1
VSIM similar VALUES 3 1.0 0.1 0.0 COUNT 2
1) "lamp"
2) "lantern"
```

`3` is the number of dimensions. Real models have several hundred or more. The search does not compare with every vector but follows a graph of neighbors, so it is fast and **approximate**: once in a while it misses one of the best. The size counts: a million vectors with 768 numbers of 4 bytes each are 3 GB, before compression.

### Probabilistic types

These give answers that are nearly right, with a small fixed memory.

| Type | Question | Possible error |
|---|---|---|
| Bloom filter (`BF.ADD`, `BF.EXISTS`) | have I seen this? | "yes" may be wrong, "no" is always right |
| Cuckoo filter (`CF.`) | the same, and items can be deleted | "yes" may be wrong |
| Count-min sketch (`CMS.`) | how often did it occur? | may be too high |
| Top-K (`TOPK.`) | which are the most frequent? | may miss one at the border |
| t-digest (`TDIGEST.`) | what is the 99th percentile? | small deviation |

A **Bloom filter** is asked about in many interviews, so here is one in a few lines. It is a row of bits. Adding an item sets several bits that are computed from its hash. If at least one bit is 0 at the check, the item was surely never added.

```python
import hashlib


class BloomFilter:
    def __init__(self, bits, hashes):
        self.bits, self.hashes, self.field = bits, hashes, 0

    def positions(self, item):
        for number in range(self.hashes):
            digest = hashlib.sha256(f"{number}:{item}".encode()).digest()
            yield int.from_bytes(digest[:8], "big") % self.bits

    def add(self, item):
        for position in self.positions(item):
            self.field |= 1 << position

    def might_contain(self, item):
        return all(self.field >> p & 1 for p in self.positions(item))


names = BloomFilter(bits=10_000, hashes=7)
for number in range(1000):
    names.add(f"user{number}")
missed = sum(not names.might_contain(f"user{n}") for n in range(1000))
wrong = sum(names.might_contain(f"other{n}") for n in range(10_000))
print("missed:", missed, "| wrong yes below 2 percent:", wrong < 200)
```

Output:
```text
missed: 0 | wrong yes below 2 percent: True
```

Ten bits per item give about 1 percent wrong "yes" answers. The usual use: before asking a slow database whether a name is taken, ask the filter. If it says "no", the name is free, and you save the query.

### Time series

`TS.ADD` and `TS.RANGE` store measurements with a time, compress them, remove old ones, and compute averages per minute or hour. For small amounts of monitoring data this is convenient. For years of data, use a database made for it.

### Exercise

A shop with 30,000 products wants a page with filters for price, color and brand, and words in the name. The products are in PostgreSQL. Compare three ways: sets by hand, Redis search, and queries in PostgreSQL.

### Solution

30,000 rows are few. PostgreSQL with good indexes answers such filters in a few milliseconds, and there is nothing to keep in sync. Start there. Sets by hand handle color and brand well, but a price range needs a sorted set, and words are difficult. All this code would be yours. Redis search does all four filters in one query and is very fast, but the products must be copied to Redis and updated after each change, and the server needs the feature. It is worth it when the page has very many visitors, or when you already have the products in Redis.

### Key points

- The JSON type changes parts of nested documents atomically on the server.
- `FT.CREATE` keeps an index over hashes or JSON, so that you can filter without knowing the key.
- A Bloom filter never misses an item that was added, but it can say "yes" wrongly.
- These features belong to Redis 8 or to modules, so check your server first.

### Questions

Question: What is a Bloom filter, and what kind of error does it make?
Answer: A compact structure that answers whether an item was probably added. It can say yes for an item that was never added, but if it says no, that is certain. It is used in front of a slow lookup, to avoid questions for things that do not exist.

Question: When would you use the JSON type and not a string with JSON inside?
Answer: When parts of a nested document are read or changed on their own, such as raising a number or adding to a list. The server does this atomically without sending the whole text. For documents that are always read and written completely, a string is simpler and smaller.

Question: How can you find Redis data by something other than its key?
Answer: Either maintain your own indexes with sets and sorted sets and update them in the same transaction as the data, or use the search feature, which indexes hashes and JSON documents by a prefix and offers queries by text, tag, number, place and vector.

Question: What does "approximate" mean in a vector search?
Answer: The search follows a graph of near neighbors and does not compare with all vectors. So it is fast, but sometimes one of the true nearest is missing. Parameters let you trade speed for a better hit rate.
