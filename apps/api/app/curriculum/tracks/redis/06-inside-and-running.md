---
title: Inside Redis and running it
level: advanced
---

## One thread, slow commands and latency
At 14:03 every service of the company gets slow for four seconds. The database is fine, and the network is fine. Someone ran `KEYS *` on Redis. To see such things coming, you must know how Redis works through its commands.

### The event loop

Redis has one **main thread**. It runs a loop:

1. Ask the operating system which connections have data.
2. Read the commands from them.
3. Execute them, one after the other.
4. Write the answers.
5. From time to time, do small jobs such as removing expired keys.

This is called an **event loop**. It serves thousands of connections with one thread, because most connections are idle at any moment. It needs no locks, and each command is atomic. The price: whatever takes long in step 3 makes **everyone** wait.

Is Redis really single-threaded? The commands are. Around them there are helpers: background threads that free memory for `UNLINK` and flush files, a child process for snapshots, and, if you set `io-threads`, extra threads that read and write the network data. Valkey and Redis 8 have improved this last part a lot. The execution of commands stays in order, one at a time.

### How much work is a command

| Cost | Commands |
|---|---|
| constant, O(1) | `GET`, `SET`, `INCR`, `HGET`, `HSET`, `LPUSH`, `LPOP`, `SADD`, `SISMEMBER` |
| logarithmic, O(log n) | `ZADD`, `ZRANK`, `ZSCORE` is even constant |
| size of the answer | `LRANGE`, `ZRANGE`, `HGETALL`, `SMEMBERS`, `MGET` |
| size of the data | `KEYS`, `SUNION`, `LREM`, `SORT`, `DEL` of a large value, `FLUSHALL` |

n is the number of elements in the key. The documentation of each command gives its cost. For a command of the last two groups, think of the largest key that will ever exist, not of the one in your test.

A few numbers help. A simple command needs a few microseconds. Walking through a million elements needs from a tenth of a second to a second. In this time, 100,000 other commands could have run.

### Finding the slow ones

The **slow log** keeps commands whose execution took longer than a limit, 10 milliseconds by default.

```text
CONFIG SET slowlog-log-slower-than 5000
SLOWLOG GET 2
1) 1) (integer) 14
   2) (integer) 1772373780
   3) (integer) 4120331
   4) 1) "KEYS"
      2) "*"
   5) "10.0.3.7:51544"
   6) "report-job"
```

The lines are a number, the time, the duration in **microseconds** (here 4.1 seconds), the command, and the address and name of the client. The time measures only the execution, not the waiting before it. So `GET` commands that waited four seconds behind this one do **not** appear.

`INFO commandstats` shows calls and average time for each command. `INFO latencystats` gives percentiles. For large keys, use:

```bash
redis-cli --bigkeys
redis-cli --memkeys
redis-cli --latency
```

The first two walk through all keys with `SCAN` and report the largest ones of each type, by number of elements and by memory. The third measures the time of `PING` all the time.

### Other causes of delay

| Cause | Sign | Cure |
|---|---|---|
| large values | network busy, single slow `GET` | split, compress |
| many keys expire together | peaks at regular times | vary the times |
| the child process for a snapshot is created | peak at each save, `latest_fork_usec` in `INFO` | less memory per server, do it on the replica |
| slow disk with the append only file | warnings about fsync in the log | faster disk, `everysec` |
| memory is swapped to disk | everything slow | more memory, a lower `maxmemory` |
| transparent huge pages in Linux | peaks after a snapshot starts | turn them off |
| a long Lua script | `BUSY` errors | shorten it |

`LATENCY DOCTOR` gives a report in plain words, if you have set `latency-monitor-threshold` to a number of milliseconds.

### Preventing it

Forbid dangerous commands for the application with access rules, as a later lesson shows. Work in portions with `SCAN` and its relatives. Delete with `UNLINK`. Run reports on a replica. And limit the size of each key in your design: a set of all users is a time bomb, while a set per day or per group is not.

### Exercise

A service stores all open orders in one hash `orders:open`, with 300,000 fields of 2 KB each. A page calls `HGETALL` every five seconds to show how many there are and the newest ten. What happens, and how do you change it?

### Solution

`HGETALL` reads 600 MB, copies it into the answer buffer and sends it. Redis is busy for a large part of a second or more, the network for longer, and all others wait. For the number, `HLEN orders:open` takes constant time. For the newest ten, keep a sorted set `orders:open:by-time` with the time as the score, read ten ids with `ZRANGE ... 0 9 REV`, and then fetch these ten with `HMGET`. Both structures are changed together in a transaction.

### Key points

- All commands run one after another in the main thread, so one slow command stops all.
- Know the cost of a command for your largest key.
- The slow log shows the culprits, not the commands that had to wait.
- Split large keys, and use `SCAN`, `UNLINK` and replicas for heavy work.

### Questions

Question: Is Redis single-threaded?
Answer: The execution of commands is, which makes each command atomic without locks. Other threads exist for freeing memory, flushing files and, if configured, for reading and writing network data. Snapshots are written by a child process.

Question: The slow log is empty, but clients report times of 200 ms. How can that be?
Answer: The slow log measures only the execution of single commands. The time can be lost in the network, in waiting behind many medium commands, in swapping, in the start of a snapshot, or in the client itself, for example when its connection pool is empty.

Question: Which commands are dangerous in production, and what do you use instead?
Answer: KEYS, replaced by SCAN. DEL on huge values, replaced by UNLINK. HGETALL, SMEMBERS and LRANGE 0 -1 on large collections, replaced by partial reads or the SCAN variants. FLUSHALL should be forbidden for applications.

Question: Why can a cluster with 16 cores show only one core busy with Redis?
Answer: One Redis process executes commands in one thread. To use more cores, run several processes, usually as nodes of a cluster, or turn on I/O threads if the network handling is the limit.

## Memory, encodings and eviction
Redis keeps everything in memory, so memory is the first limit you reach. Two questions matter. How much does my data really need? And what happens when the memory is full?

### What a key costs

The value is only a part. For each key, Redis stores the name, an entry in the main hash table, and an object with type, encoding and usage information. Together this is about 50 to 90 bytes, and more with an expiry.

```text
> SET n 42
OK
> MEMORY USAGE n
(integer) 48
> SET s hello
OK
> OBJECT ENCODING s
"embstr"
> OBJECT ENCODING n
"int"
```

These are the numbers of version 7.0. Yours can differ a little.

### Compact encodings

Redis stores small collections in another way than large ones. The type is the same for you, but the **encoding** inside changes.

| Type | Small | Large |
|---|---|---|
| string | `int` for whole numbers, `embstr` up to 44 bytes | `raw` |
| hash | `listpack` | `hashtable` |
| sorted set | `listpack` | `skiplist` with a hash table |
| set | `intset` for whole numbers, `listpack` since 7.2 | `hashtable` |
| list | `listpack` or `quicklist` | `quicklist`, a chain of listpacks |

A **listpack** is one block of memory with the elements one after the other, without pointers. To find something, Redis walks through it, which is quick for some hundred elements. When a hash gets more than 512 fields, or one value longer than 64 bytes, it is converted into a real hash table, which needs several times more memory. It does not go back when it shrinks. The limits can be set, for example `hash-max-listpack-entries`. For sorted sets it is 128 elements.

The effect is large. In a test with version 7.0, 100,000 short names were stored in two ways: as single keys `u:N:name`, and as hashes of 100 fields each. The first needed about 91 bytes per name, the second about 16.

### maxmemory

Without a limit, Redis grows until the operating system ends the process. So always set one.

```text
> CONFIG SET maxmemory 2gb
OK
> CONFIG SET maxmemory-policy allkeys-lru
OK
```

Leave a reserve. The limit covers the data, but not everything: during a snapshot, changed pages are copied, and buffers for clients and replicas also need space. On a machine with 16 GB, 10 to 12 GB is a sensible limit.

### Eviction policies

When the limit is reached, each command that needs more memory first triggers **eviction**: Redis removes keys according to the policy.

| Policy | Removes |
|---|---|
| `noeviction` (default) | nothing; writes fail with an `OOM` error, reads go on |
| `allkeys-lru` | keys that were not used for the longest time |
| `allkeys-lfu` | keys that are used least often |
| `allkeys-random` | any |
| `volatile-lru`, `volatile-lfu`, `volatile-random` | the same, but only among keys with an expiry |
| `volatile-ttl` | those that expire soonest |

For a pure cache, take `allkeys-lru` or `allkeys-lfu`. LFU is better when a few keys are popular for a long time and something else reads many keys only once. For data that must not disappear, take `noeviction` and an alarm. If a `volatile` policy finds no key with an expiry, it behaves like `noeviction`.

**Do not mix** a cache and a queue in one server. There is only one policy. With `allkeys-lru`, your jobs can be evicted. With `noeviction`, the cache fills the memory, and then new jobs are refused. Use two servers.

### The LRU is approximate

A true list of all keys by last use would cost memory. Redis takes a sample of five keys and removes the oldest among them (and remembers good candidates between the rounds). This simulation shows how the size of the sample changes the quality.

```python
import random


def average_age_rank(sample_size, rounds=2000):
    rng = random.Random(7)
    ranks = []
    for _ in range(rounds):
        sample = [rng.random() for _ in range(sample_size)]
        ranks.append(max(sample))
    return sum(ranks) / rounds


for size in (1, 5, 10):
    print(size, round(average_age_rank(size), 1))
```

Output:
```text
1 0.5
5 0.8
10 0.9
```

1.0 would mean that always the oldest key is removed. With one random key, you hit the middle on average. With five, the victim is older than about 83 percent of all keys. That is good enough and very cheap. `maxmemory-samples 10` makes it better and slower.

### Fragmentation

Compare `used_memory` with `used_memory_rss` in `INFO memory`. The second is what the operating system has given to Redis. If it is much higher, the memory is **fragmented**: many small free gaps after many changes. The ratio stands in `mem_fragmentation_ratio`. Values around 1.0 to 1.5 are normal. With `activedefrag yes`, Redis tidies up while it runs. A ratio clearly below 1 is worse, since a part of the memory has been swapped to disk.

### Saving memory

1. Give every temporary key an expiry.
2. Shorten key names that exist millions of times.
3. Put many tiny values into small hashes.
4. Compress large texts in the application.
5. Use HyperLogLog or bitmaps where they fit.
6. Look for forgotten keys: `redis-cli --memkeys`, and `SCAN` with `OBJECT IDLETIME key`.

### Exercise

You need to store 80 million pairs of a short code (7 characters) and a long URL (60 bytes on average). Estimate the memory for single string keys, and suggest a cheaper form.

### Solution

Per pair: about 7 plus 60 bytes of content and roughly 70 bytes of overhead, so near 140 bytes. That is about 11 GB for 80 million, plus reserve. With hashes, group by the first three characters: `HSET u:abc defg <url>`. With 62 possible characters, this makes about 238,000 groups of some 340 fields. The groups must stay at or below 512 fields, and no value may be longer than 64 bytes, or the hash loses its compact form. Then a pair needs about 70 bytes, so near 6 GB. The price is a little more work per lookup, because Redis walks through the block. Some URLs are longer than 64 bytes, so `hash-max-listpack-value` must be raised to about 200. Also ask whether all codes must be in memory. Most are never used again, so a database with a cache for the popular ones may be much cheaper.

### Key points

- Each key costs 50 to 90 bytes in addition to its content.
- Small collections have a compact encoding that saves most of the overhead.
- Always set `maxmemory` with a reserve, and choose the policy on purpose.
- A cache and a queue need different policies, so they need different servers.

### Questions

Question: What happens when Redis reaches maxmemory?
Answer: That depends on the policy. With noeviction, the default, commands that need memory fail with an OOM error, while reads work. With an allkeys or volatile policy, Redis removes keys, chosen from a small sample by last use, frequency or expiry, until there is room.

Question: What is the difference between LRU and LFU eviction?
Answer: LRU removes what was not used for the longest time. LFU removes what is used least often, with a counter that slowly decreases. LFU keeps popular keys even if a scan has just touched many other keys once.

Question: How does Redis store a small hash, and when does this change?
Answer: As a listpack, one compact block with fields and values next to each other. When it gets more fields than hash-max-listpack-entries, or a value longer than hash-max-listpack-value, Redis converts it to a hash table, which is faster for large sizes but needs more memory.

Question: With the policy volatile-lru, writes fail with an OOM error. Why?
Answer: This policy may only remove keys with an expiry. If no key has one, or all of them are already gone, there is nothing to evict, and Redis behaves as with noeviction. Give the cache entries an expiry or use an allkeys policy.

## Persistence with snapshots and the append only file
Redis works in memory, and a restart empties the memory. For a pure cache that is acceptable. For sessions, queues and counters it is not. Redis can write its data to disk in two ways, and you must decide how much you may lose.

### Snapshots (RDB)

A **snapshot** is one compact file, `dump.rdb`, with all data of one moment.

```text
save 3600 1 300 100 60 10000
```

This line in `redis.conf` is the default. It means: write a snapshot after 3600 seconds if at least 1 change was made, after 300 seconds if there were 100, and after 60 seconds if there were 10,000. `BGSAVE` starts one by hand.

How can Redis write gigabytes while data keeps changing? It calls `fork`. The operating system creates a **child process** that sees the same memory. No data is copied at first. When the main process changes a page of memory, the system copies this page, so the child still sees the old one. This is **copy on write**. The child writes the file in peace and then replaces the old one.

Two costs follow. `fork` itself stops the main thread for a moment, about 10 to 20 milliseconds per gigabyte on many machines. And while the child is writing, changed pages exist twice. With many writes, the memory can grow by a large part. This is why you need the reserve.

After a crash, you lose everything since the last snapshot, which can be minutes.

### The append only file (AOF)

With `appendonly yes`, Redis writes every changing command to a log. At a restart, it runs the log again.

| `appendfsync` | Flushes to disk | Loss at a power failure |
|---|---|---|
| `always` | before the answer to the client | none for confirmed writes; slow |
| `everysec` (default) | once a second, in the background | about one second, at worst two |
| `no` | when the operating system wants | often up to 30 seconds |

If only the Redis process crashes, but not the machine, then even `no` loses almost nothing, because the operating system already has the data.

The log grows: a counter that was raised a million times has a million lines. So Redis **rewrites** it from time to time. A child process writes the current state in compact form, and new commands are added behind it. This happens when the file has doubled since the last rewrite and is larger than 64 MB. The beginning of the file is in the RDB format, which loads quickly. In version 7, the log is a folder, `appendonlydir`, with a base file and small files for the changes after it.

If the machine dies in the middle of a write, the last command in the file may be cut off. Redis ignores this end at the start and reports it. For worse damage, `redis-check-aof --fix` repairs the file by cutting it, so make a copy first.

### Comparison

| Property | RDB | AOF |
|---|---|---|
| possible loss | minutes | about a second |
| file size | small | larger |
| start time | fast | slower, but better with the RDB beginning |
| load in normal operation | peaks | steady small writes |
| backup | copy one file | copy a folder, with care |

Both together are the usual advice when the data matters: AOF for small losses, RDB files for backups. If both exist, Redis loads the AOF, because it is more complete.

> A trap: you turn on `appendonly yes` in the configuration file of a server that had only snapshots, and restart. Redis finds the setting, creates an empty log, and starts **empty**. Instead, turn it on in the running server with `CONFIG SET appendonly yes`, wait for the first rewrite to finish, and then change the file.

### No persistence

For a cache that can be filled again, turn both off: `save ""` and `appendonly no`. You avoid the memory peaks and the disk. But think of the avalanche after a restart with an empty cache. A snapshot now and then can still be useful to start warm.

There is one dangerous combination: a primary **without** persistence, an automatic restart, and replicas. The primary crashes and comes back empty within a second, before anyone notices. The replicas copy the empty state from it, and all copies are gone. So either turn on persistence on the primary, or prevent the automatic restart.

### Backups

Copy finished `dump.rdb` files to another machine or an object store, for example each hour, and keep some daily ones. Copying is safe at any time, since a new file replaces the old one in one step. Test the restore: put the file into the data folder of a stopped test server, start it, and compare the number of keys with `DBSIZE`. The same file can be loaded by newer versions, but not always by older ones.

### Exercise

Choose the settings: (a) a cache of rendered pages, (b) shopping carts, where the loss of a second is acceptable, (c) a queue of payments that must not lose anything confirmed.

### Solution

(a) `save ""` and `appendonly no`, with `allkeys-lru`. (b) `appendonly yes` with `appendfsync everysec`, plus snapshots for backups. (c) `appendfsync always` comes closest on one machine, but it is slow, and a broken disk still loses all. Payments belong in a database with replication that confirms on several machines. If Redis must be used, combine `always` with a replica and wait for its confirmation, and keep the order in the database as well, so that the queue can be built again.

### Key points

- Snapshots are compact but lose everything since the last one.
- The append only file with `everysec` loses about one second.
- Both use a child process with copy on write, so they need spare memory.
- A primary without persistence that restarts by itself can empty its replicas.

### Questions

Question: What is the difference between RDB and AOF?
Answer: RDB writes the complete data into one compact file from time to time. It is quick to load, but changes since the last file are lost. AOF logs every write and replays it at the start. With everysec it loses about a second, but the files are larger. Many systems use both.

Question: How can Redis write a consistent snapshot while it goes on serving writes?
Answer: It forks a child process, which shares the memory of the parent. When the parent changes a page, the operating system copies this page first, so the child keeps seeing the old state. The child writes the file, and the parent continues.

Question: Memory use rises strongly during each snapshot. Why?
Answer: Because of copy on write. Every page that the main process changes while the child is writing is copied. With many writes, a large part of the memory can exist twice. Leave a reserve above maxmemory, or make snapshots on a replica.

Question: Can Redis lose data that it confirmed to a client?
Answer: Yes, with the usual settings. With everysec, a power failure loses about the last second. After a failover, writes that were not yet copied to the replica are lost. Only fsync always reduces the first, and WAIT makes the second less likely.

## Replication and automatic failover with Sentinel
One server can fail. A copy on a second machine can take over, and it can also answer reads. Redis makes copies easy. What needs care is the change from one server to the other, and the writes that may be lost in it.

### A replica

```bash
redis-cli -h replica.example.com REPLICAOF primary.example.com 6379
redis-cli -h replica.example.com INFO replication
```

In the configuration file, the line is `replicaof primary.example.com 6379`, together with `masterauth` if there is a password. The **primary** takes writes. A **replica** gets all changes and refuses writes from clients (`replica-read-only yes`).

1. The replica connects and asks for the data.
2. The primary makes a snapshot with a child process and sends it. This is a **full synchronization**.
3. From then on, it sends each changing command as it happens.

If the connection breaks for a short time, the replica asks for the missing part only. The primary keeps the last changes in a ring buffer, the **replication backlog**. The default of 1 MB is small. With many writes it covers only seconds, and then a full synchronization is needed again. A value of 100 MB or more is better for busy servers.

Expired keys are removed by the primary, which sends a delete to its replicas. A replica does not show an expired key, even if the delete has not arrived yet.

### Replication is asynchronous

The primary answers the client **before** the replicas have the change. So:

- A read from a replica can be old, usually by less than a millisecond, and by more under load.
- If the primary dies, its last writes may be missing on the replica that takes over.

`WAIT 1 100` makes the client wait until one replica has confirmed all its earlier writes, for at most 100 milliseconds. It returns the number of replicas that did. This makes a loss less likely, but it is no guarantee, since the primary has already executed the write, and another replica may be chosen.

On the primary, `min-replicas-to-write 1` with `min-replicas-max-lag 10` refuses writes when no replica has been heard from within 10 seconds. So a primary that has been cut off stops taking writes that would be lost later.

### Sentinel

Who notices that the primary is dead, and who promotes the replica? **Sentinel** is a separate mode of Redis for this purpose. You run at least three Sentinel processes on different machines.

```text
sentinel monitor shop 10.0.0.11 6379 2
sentinel down-after-milliseconds shop 5000
sentinel failover-timeout shop 60000
sentinel parallel-syncs shop 1
```

`shop` is a name for the group. The `2` is the **quorum**, the number of Sentinels that must agree that the primary is down.

1. A Sentinel gets no answer for 5 seconds and thinks that the primary is **subjectively down**.
2. It asks the others. When 2 agree, it is **objectively down**.
3. The Sentinels elect a leader among themselves. This needs a **majority** of all Sentinels.
4. The leader chooses the best replica: first by priority, then the one with the most data.
5. It makes this replica the primary, points the others to it, and tells the clients.

When the old primary comes back, it becomes a replica, and writes that only it had are thrown away.

### The client must know Sentinel

A fixed address in the application does not survive a failover. The library asks Sentinel for the current address.

```python
from redis.sentinel import Sentinel

sentinel = Sentinel(
    [("10.0.0.21", 26379), ("10.0.0.22", 26379), ("10.0.0.23", 26379)],
    socket_timeout=0.5,
)
primary = sentinel.master_for("shop", socket_timeout=0.5)
replica = sentinel.slave_for("shop", socket_timeout=0.5)
primary.set("lamp", 30)
```

26379 is the port of Sentinel. During the failover, writes fail for some seconds, so your code needs a retry with a pause. Managed services do the same work for you behind one address.

### Split brain

The network divides. The primary is alone with some clients, and the Sentinels with a replica are on the other side. They elect a new primary. For a while, both take writes. When the network heals, the old one becomes a replica, and its writes of this time are lost. The setting `min-replicas-to-write` shortens this time, as it makes the lonely primary refuse writes. It cannot prevent it completely. Redis prefers to be available over being strictly consistent, and you must know this when you choose what to store in it.

### Reading from replicas

Use replicas for many reads that tolerate old values, for reports, and for slow commands. Do not read a value from a replica that you have just written, or that decides about money or locks.

### Exercise

You have two machines, each with a Redis server and a Sentinel. The quorum is 1. The machine with the primary fails. What happens? What is the smallest setup that works?

### Solution

The remaining Sentinel sees that the primary is down, and the quorum of 1 is reached. But to start the failover, it must be elected by a majority of all Sentinels, and 1 of 2 is not a majority. So nothing happens, and there is no primary. The smallest setup has three machines with a Sentinel each. The third can be small and hold only the Sentinel. Then two remain after a failure, and that is a majority.

### Key points

- Replication is asynchronous, so a failover can lose the last writes.
- A larger backlog avoids full synchronizations after short interruptions.
- Sentinel needs at least three processes on different machines, since a majority must agree.
- Clients must ask Sentinel for the current primary and repeat writes during a failover.

### Questions

Question: How does Redis replication work?
Answer: A replica first gets a full snapshot from the primary and then a stream of all changing commands. After a short break it asks only for the missing part from the primary's backlog. It is asynchronous, so the primary does not wait for replicas before it answers.

Question: What does Redis Sentinel do?
Answer: Several Sentinel processes watch the primary and its replicas. If enough of them agree that the primary is down, they elect a leader, which promotes a replica, reconfigures the others and tells clients the new address. It gives high availability but does not divide the data.

Question: Can a failover lose writes that were confirmed?
Answer: Yes. The primary confirms before the replicas have the write. If it dies in this moment, the promoted replica does not know it. WAIT and min-replicas-to-write reduce the risk but do not remove it.

Question: What is the difference between the quorum and the majority in Sentinel?
Answer: The quorum is the number of Sentinels that must agree that the primary is down. To carry out the failover, one Sentinel must also be elected by a majority of all of them. So with two Sentinels, one failure already prevents any failover.

## Redis Cluster and hash slots
One server is no longer enough: the data needs 200 GB, or a million writes per second must be executed. **Redis Cluster** divides the keys among several primaries, each with its own replicas. It is built in, but it changes some rules for your keys.

### Slots

The cluster has 16,384 **hash slots**. For each key, Redis calculates a checksum (CRC16) and takes it modulo 16,384. Each primary is responsible for a part of the slots. You can compute it yourself:

```python
import binascii


def key_slot(key):
    start = key.find("{")
    if start != -1:
        end = key.find("}", start + 1)
        if end > start + 1:
            key = key[start + 1:end]
    return binascii.crc_hqx(key.encode(), 0) % 16384


def node_for(slot, nodes=3):
    return slot * nodes // 16384


for key in ("cart:42", "profile:42", "cart:{42}", "profile:{42}"):
    slot = key_slot(key)
    print(key, slot, "node", node_for(slot))
```

Output:
```text
cart:42 15749 node 2
profile:42 2502 node 0
cart:{42} 8000 node 1
profile:{42} 8000 node 1
```

`cart:42` and `profile:42` are in different slots and here even on different nodes. If a key contains braces, only the text between them counts. This part is the **hash tag**. So `cart:{42}` and `profile:{42}` always share a slot.

Why slots, and not directly "checksum modulo the number of servers"? When you add a server, only some slots move to it. With a modulo of the number of servers, almost every key would have to move.

### Several keys in one command

A command, transaction or script with several keys works only if **all keys are in the same slot**. Otherwise you get:

```text
MGET cart:42 profile:42
(error) CROSSSLOT Keys in request don't hash to the same slot
```

Use hash tags for keys that belong together, such as all keys of one user. But do not put everything under one tag. All keys of a tag live on one node, and a tag for a very large customer makes a hot node.

A pipeline with keys of many slots is possible, because the client library splits it by node. It is then no transaction.

### Starting a cluster

```bash
redis-cli --cluster create \
  10.0.0.11:6379 10.0.0.12:6379 10.0.0.13:6379 \
  10.0.0.14:6379 10.0.0.15:6379 10.0.0.16:6379 \
  --cluster-replicas 1
redis-cli -c -h 10.0.0.11 SET user:7 Mina
redis-cli --cluster check 10.0.0.11:6379
```

Each server runs with `cluster-enabled yes`. Three primaries are the minimum, and with one replica each you need six servers. The nodes talk to each other on a second port, usually 16379, which the firewall must allow.

### How the client finds the node

The client library loads the map of slots at the start and sends each command directly to the right node. There is no proxy in between. If the map is old, the node answers with a redirection:

- `MOVED 5474 10.0.0.12:6379`: this slot now belongs to another node for good. The client updates its map.
- `ASK 5474 10.0.0.12:6379`: the slot is being moved right now. Ask there just this once.

`redis-cli -c` follows such answers. In a program, use the cluster class of the library, such as `redis.RedisCluster` in Python. The normal class reports `MOVED` as an error.

### Failures

The nodes watch each other. If the majority of the primaries cannot reach one of them within `cluster-node-timeout` (15 seconds by default), it is marked as failed, and one of its replicas takes over its slots after a vote. As with Sentinel, replication is asynchronous, so the last writes can be lost. If a primary **and** all of its replicas fail, its slots are missing. By default, the cluster then refuses all requests. With `cluster-require-full-coverage no`, the other slots go on working.

### Growing

```bash
redis-cli --cluster add-node 10.0.0.17:6379 10.0.0.11:6379
redis-cli --cluster rebalance 10.0.0.11:6379 --cluster-use-empty-masters
```

`add-node` brings in an empty server, and `rebalance` moves slots to it while the cluster is working. A very large key blocks both nodes while it is moved, which is one more reason to avoid large keys. Newer versions can move whole slots in a smoother way.

### Limits

- Only database 0 exists by default in Redis.
- `KEYS`, `SCAN` and `DBSIZE` work per node. For all keys, ask each primary.
- Lua scripts must name all their keys in `KEYS`, in one slot.
- One key cannot be divided. A hot or giant key stays on one node.

### Sentinel or Cluster

| Question | Sentinel | Cluster |
|---|---|---|
| all data fits on one server | yes, needed | not needed |
| more writes with more servers | no | yes |
| commands with any keys | yes | only in one slot |
| smallest setup | 2 servers, 3 Sentinels | 6 servers |

Do not take a cluster only for availability. First check whether the data fits on one larger machine.

### Exercise

A shop uses `MULTI` with `stock:42`, `cart:7` and `orders:open`. It moves to a cluster, and the transactions fail. Discuss the options.

### Solution

The three keys belong to a product, a user and the entire shop, so no sensible hash tag covers them. A common tag such as `{shop}` would put everything on one node, and the cluster would be useless. Think about what must really be atomic. The change of the stock is one key with a script. The order itself belongs in a database, with a transaction there. The cart can be deleted afterwards, and it does no harm if this fails once. `orders:open` can be a stream that receives the event last. So the large transaction becomes a series of steps that can be repeated safely.

### Key points

- The CRC16 of the key modulo 16,384 gives the slot, and slots belong to nodes.
- Several keys in one command must be in one slot. A hash tag in braces does that.
- `MOVED` updates the map of the client, `ASK` applies once.
- A cluster divides keys, but never one single key.

### Questions

Question: How does Redis Cluster decide where a key is stored?
Answer: It computes CRC16 of the key modulo 16,384, which gives a hash slot. Each primary owns a range of slots. If the key contains a part in braces, only this part is used, so that related keys can be placed together.

Question: What is the CROSSSLOT error, and how do you solve it?
Answer: A command, transaction or script used keys from different slots. Give the related keys a common hash tag, such as cart:{7} and profile:{7}. If they have nothing in common, split the operation into single commands.

Question: What is the difference between MOVED and ASK?
Answer: MOVED means that the slot permanently belongs to another node, so the client updates its map. ASK appears while a slot is being moved. The client asks the other node for this one request only and keeps its map.

Question: Your cluster has six primaries, but one of them has 90 percent of the load. What can be the reason?
Answer: A hot key, or a hash tag that is used by far too many keys. Both put the load on one slot and thus one node. Find the key by counting in the application or with redis-cli --hotkeys, then use a local cache, copies, or a finer tag.

Question: Does Redis Cluster guarantee that confirmed writes survive a failover?
Answer: No. Replication to the replicas is asynchronous. If a primary fails before a write was copied, the promoted replica does not have it. During a network split, a primary on the minority side also loses the writes that it accepted before it stopped.

## Security, monitoring and daily operation
Redis was made for use inside a trusted network. Servers that were open to the internet have been taken over within minutes: someone connected, needed no password, and wrote files with `CONFIG SET dir`. This lesson closes the doors and then shows what to watch each day.

### Do not be reachable

```text
bind 10.0.0.11 127.0.0.1
protected-mode yes
port 0
tls-port 6379
tls-cert-file /etc/redis/server.crt
tls-key-file /etc/redis/server.key
tls-ca-cert-file /etc/redis/ca.crt
aclfile /etc/redis/users.acl
```

- `bind` lists the addresses on which the server listens. Never a public one. A firewall allows only the application servers.
- **Protected mode** refuses connections from other machines as long as the default user has no password. Do not simply turn it off when a connection fails. It is telling you something. The official container image has it turned off, so there you must set a password yourself.
- `port 0` and `tls-port` allow only encrypted connections. Without TLS, passwords and data travel readable.

> `docker run -p 6379:6379` publishes the port on all addresses of the machine, and it can go around the rules of the usual Linux firewall tools. On a server, write `-p 127.0.0.1:6379:6379`, or use an internal network.

### Users and rights

The old way is one password for all, `requirepass`. Since version 6, **access control lists** (ACL) give each user its own rights.

```text
> ACL SETUSER shop on >long-random-value ~shop:* +@all -@dangerous
OK
> ACL SETUSER stats on >other-random-value ~shop:* +@read -@dangerous
OK
> ACL DRYRUN stats SET shop:lamp 30
"User stats has no permissions to run the 'set' command"
```

| Part | Means |
|---|---|
| `on` | the user may log in |
| `>text` | adds a password; only its hash is kept |
| `~shop:*` | keys that the user may touch |
| `&news:*` | channels for pub/sub |
| `+@read`, `-@dangerous` | allows or forbids a group of commands |
| `+get`, `-flushall` | allows or forbids one command |

The group `@dangerous` contains `KEYS`, `FLUSHALL`, `CONFIG`, `DEBUG`, `SHUTDOWN` and others. `ACL CAT dangerous` lists it. A few of its members, such as `INFO`, may be needed by your library, so allow them one by one. `ACL DRYRUN` tests a rule without running the command, and `ACL LOG` shows refused attempts. The wording of the answers differs a little between versions. Limit or switch off the user `default`, or everybody still gets in without a name.

User input can do harm in key names. If a program builds `"shop:" + name`, a user may choose a name that leads to another key. Check the allowed characters. The protocol itself separates arguments safely, so there is no injection as with SQL, except when you build the text of a Lua script from input.

### What to watch

| Field in `INFO` | Meaning | Alarm |
|---|---|---|
| `used_memory` against `maxmemory` | how full | above 80 percent without eviction |
| `evicted_keys` | removed for lack of space | rises, and you did not expect it |
| `keyspace_hits`, `keyspace_misses` | hit rate | sudden change |
| `connected_clients` | connections | near `maxclients`, or rises steadily |
| `instantaneous_ops_per_sec` | commands per second | far from normal |
| `blocked_clients` | wait in `BLPOP` and similar | only for information |
| `rejected_connections` | limit was reached | above 0 |
| `master_link_status`, offset difference | replication | link down, growing gap |
| `latest_fork_usec` | time for the last fork | above some 100 ms |
| `rdb_last_bgsave_status`, `aof_last_write_status` | persistence | not `ok` |

By default, Redis refuses writes when the last snapshot failed (`stop-writes-on-bgsave-error yes`). An application that suddenly gets `MISCONF` errors usually has a full disk.

Also measure the time of a command **in the application**. That is what your users feel, and it includes the network and the waiting for a connection.

### Regular tasks

- **Upgrades** without interruption: update a replica, wait until it is in sync, make it the primary (`SENTINEL FAILOVER shop` or `CLUSTER FAILOVER`), then update the others.
- **Capacity**: draw the memory over months. Plan the next step when 60 to 70 percent is reached.
- **Tests**: `redis-benchmark -t get,set -P 1 -c 50` gives a first idea of the capacity. Test with your real sizes. A pipeline (`-P 16`) shows much higher numbers than your application will reach.
- **Failure practice**: stop the primary on purpose, at a quiet hour, and see whether the application recovers by itself.

On Linux, set `vm.overcommit_memory = 1`, or the fork for a snapshot may fail although there is enough memory, and turn off transparent huge pages. Redis writes a warning at the start if they are wrong.

### An emergency list

1. Is the server reachable? `PING`, and look at the log.
2. Memory full? `INFO memory`, then find large keys, raise the limit, or shorten expiry times.
3. Slow? `SLOWLOG GET 10`, `CLIENT LIST`, and `INFO commandstats`.
4. Too many clients? `CLIENT LIST` shows addresses and ages. A pool probably has a leak.
5. Before a restart: when was the last successful save? After a restart with a large file, the server loads for minutes and answers `LOADING`.

### Exercise

A monitoring program needs only `INFO`, `PING`, `SLOWLOG` and `LATENCY`, and no keys at all. Write the user. Then explain why `FLUSHALL` should be impossible for the application's own user, though developers sometimes need it in tests.

### Solution

```text
> ACL SETUSER watcher on >third-random-value resetkeys +info +ping +slowlog +latency
OK
> ACL DRYRUN watcher GET shop:lamp
"User watcher has no permissions to run the 'get' command"
```

`resetkeys` removes every key pattern. New users have none, but it is good to be explicit. `FLUSHALL` deletes everything of all applications in one moment. A test that runs by mistake with the production address has done this more than once. In the test environment, the user may have the right. In production, nobody needs it in normal work.

### Key points

- Bind to private addresses, require TLS and logins, and leave protected mode on.
- Give each application its own ACL user with a key pattern, without dangerous commands.
- Watch memory, evictions, hit rate, clients, replication and the last save.
- Practice failovers before you need them.

### Questions

Question: How do you secure a Redis server?
Answer: Put it in a private network, bind it only to internal addresses, turn on TLS, and create ACL users with key patterns and only the commands they need. Restrict the default user, forbid dangerous commands such as FLUSHALL, CONFIG and KEYS for applications, and keep the server updated.

Question: What is protected mode?
Answer: A safety net. As long as the default user has no password, Redis accepts connections only from the same machine and refuses all others with an explanation. The right reaction is to configure access and passwords, not to turn it off.

Question: Writes suddenly fail with MISCONF. What does it mean?
Answer: The last snapshot could not be saved, for example because the disk is full or the fork failed, and Redis refuses writes so that the problem is noticed. Look into the log, free the disk or fix the memory setting, and run BGSAVE again.

Question: Which numbers would you put on a dashboard for Redis?
Answer: Memory used against the limit, evictions, hit rate, commands per second, connected clients, replication gap, time of the last fork and state of the last save. Beside them the response times measured by the applications, because the server's own numbers do not include the network.
