---
title: Replication and sharding
level: intermediate
---

## Leader and follower replication
One database server has two problems. When it stops, everything stops. And it can answer only so many reads. **Replication** keeps the same data on several servers. It gives safety, more reads, and copies near distant users.

### How it works

In the most common setup, one server is the **leader**. All writes go there. The leader writes each change to its log and sends the log to the **followers**, also called replicas. They apply the changes in the same order. Reads can go to any of them.

```text
writes -> leader --log--> follower 1 -> reads
             |
             +-----log--> follower 2 -> reads
```

A new follower starts with a copy of the data from a known position in the log and then reads everything after it. If a follower stops for an hour, it continues from its last position.

### Synchronous or asynchronous

When may the leader say "saved"?

- **Asynchronous**: at once, after its own write. Writes are fast. But if the leader dies before the followers have the change, a confirmed write is lost.
- **Synchronous**: only when a follower has it too. Nothing is lost when the leader dies. But each write waits for the network, and if that follower stops, writes stop.
- **Semi-synchronous**: one of several followers must confirm, and it does not matter which. This is a common middle way.

| Mode | Write speed | Loss when the leader dies |
|---|---|---|
| Asynchronous | fast | the last changes |
| Semi-synchronous | one extra round trip | none, if a follower with the data takes over |
| Fully synchronous | as slow as the slowest | none, but one failure stops writes |

### Replication lag

With asynchronous replication, followers are behind. Usually it is milliseconds, but under heavy load it can be minutes. Three confusing effects follow.

1. **Your own write is missing.** You change your name, reload, and see the old one, because the read went to a follower. Solution: read the user's own data from the leader for a short time after a write. Or give the client the log position of its write, and read only from followers that have reached it.
2. **Time goes backward.** The first read hits a fresh follower and shows a comment. The second hits a slower one, and the comment is gone. Solution: send one user always to the same follower.
3. **An answer comes before its question.** Two related changes are seen in the wrong order. This happens when they live in different shards. Solution: keep related data together.

```python
log = []
followers = {"near": 0, "far": 0}


def write(change):
    log.append(change)
    return len(log)


def read(name, need=0):
    position = followers[name]
    if position < need:
        return "leader", log[-1]
    return name, log[position - 1] if position else None


position = write("name=Ana")
followers["near"] = position
position = write("name=Anna")
print(read("near"))
print(read("near", need=position))
```

Output:
```text
('near', 'name=Ana')
('leader', 'name=Anna')
```

The second read says which position it needs, and the follower does not have it, so the leader answers.

### Failover

When the leader dies, a follower must take over. This is **failover**. The steps are: notice that the leader is gone, choose the follower with the newest data, make it the leader, and send all clients to it. Each step can go wrong.

- **Too quick or too slow.** With a short timeout, a small network problem causes an unneeded switch. With a long one, the outage lasts longer.
- **Lost writes.** The new leader may lack the last changes of the old one. When the old one comes back, it has rows that nobody else knows. They are usually thrown away.
- **Split brain.** The old leader was not dead, only cut off. Now two servers accept writes, and the data goes apart. The old one must be stopped for certain, by cutting its power or access, or by a number that grows with each leader, so that writes with an old number are refused.

Because of these cases, the decision is usually made by a group of machines that vote. The lesson about consensus explains how. Practice the switch regularly. A failover that was never tested will fail on the worst day.

### What replication does not do

Followers do not help with writes, because each one must also carry out every write. And replication is not a **backup**. If someone deletes a table, the deletion is copied within a second. You need separate copies from earlier points in time, and you must practice the restore.

> A sentence for interviews: "Replicas give me read capacity and a spare. They do not give me write capacity, and they do not replace backups."

### Exercise

A shop uses one leader and two asynchronous followers. After an order, the page "my orders" sometimes does not show the new one. Give two solutions and say what each costs.

### Solution

- Read "my orders" from the leader. Simple and always right, but the leader gets more reads. It is fine if this page is a small part of the traffic.
- Remember in the session the time of the last write of this user, and read from the leader for 10 seconds after it. The leader gets few extra reads, but if the lag is longer than 10 seconds, the problem returns. Watch the lag.

Showing the new order directly from the answer of the write request helps as well, because no read is needed at that moment.

### Key points

- Writes go to the leader, and followers apply its log in order.
- Asynchronous copies are fast and can lose the last writes. Synchronous ones are safe and slower.
- Lag causes missing own writes and time that goes backward. Route such reads with care.
- Failover needs a sure way to stop the old leader.
- Replicas are not backups.

### Questions

Question: A user updates a profile, reloads and sees the old data. What happened?
Answer: The write went to the leader and the read to a follower that had not received it yet. I would read a user's own data from the leader shortly after a write, or wait for a follower that has reached the position of that write.

Question: What is split brain, and how do you avoid it?
Answer: Two servers both believe that they are the leader and accept writes, usually after a network problem. A majority vote ensures that only one can be chosen, and the old one is stopped or its writes are refused because they carry an older leader number.

Question: Does adding replicas help when the database is busy with writes?
Answer: No. Every replica must apply all writes, so each one carries the full write load. For writes you need better queries and indexes, larger machines, batching, or sharding.

Question: What do you lose with asynchronous replication when the leader fails?
Answer: The writes that were confirmed to clients but not yet sent to a follower. If this is not acceptable, use semi-synchronous replication, so that at least one follower has each confirmed write.

## Multi-leader, leaderless and quorums
With one leader, all writes travel to one place. A user in Sydney waits for a leader in Frankfurt. And during a failover nobody can write. Two other designs accept writes in several places. The price is that two people can change the same thing at the same time.

### Several leaders

In **multi-leader** replication, for example, each region has a leader. Users write to the near one, and the leaders send changes to each other in the background. Writes are fast, and a region can work alone during a network break. The same model describes a calendar app that works offline: every device is a leader.

The hard part is a **conflict**. Ana changes a title to "Plan A" in Europe while Ben changes it to "Plan B" in Asia. Both were told "saved". What now?

| Way to resolve | Result | Danger |
|---|---|---|
| Last write wins | the change with the later time stays | the other is lost without a word, clocks differ |
| Keep both | the application or the user decides | more work, users may be confused |
| Merge by rule | for example, unite two sets | not every kind of data can be merged |
| Avoid | each record has one home region | that region must be reachable for writes |

Avoiding conflicts is the best choice when it is possible. If the data of a European user is only changed in Europe, there is nothing to resolve.

There are also data types made for merging, **CRDTs** (conflict-free replicated data types). A simple one is a counter where each region counts only its own additions, and the total is the sum. The order of messages does not matter, and repeats do no harm:

```python
def merge(a, b):
    return {key: max(a.get(key, 0), b.get(key, 0)) for key in a.keys() | b.keys()}


europe = {"eu": 3}
asia = {"asia": 5}
europe["eu"] += 1

europe = merge(europe, asia)
asia = merge(asia, europe)
asia = merge(asia, europe)
print(sum(europe.values()), sum(asia.values()), europe == asia)
```

Output:
```text
9 9 True
```

### No leader

In a **leaderless** store, the client (or a node that acts for it) sends each write to all replicas of the key, and waits for some of them. Reads also ask several replicas. If one is down, the others answer, and there is no failover at all.

Three numbers describe it:

- **N**: how many replicas a key has, often 3
- **W**: how many must confirm a write
- **R**: how many must answer a read

If **W + R > N**, the group that confirmed the write and the group that answers the read share at least one replica. So the read sees at least one copy with the newest confirmed write. This is a **quorum**.

| N, W, R | What you get |
|---|---|
| 3, 2, 2 | overlap, works with one replica down |
| 3, 3, 1 | fast reads, writes stop if one is down |
| 3, 1, 3 | fast writes, reads stop if one is down |
| 3, 1, 1 | fastest, but reads can be old |

Each value carries a version, so that the reader knows which answer is newer. When it sees an old copy, it can send the new value there. This is **read repair**. For keys that nobody reads, a background process compares replicas and copies what is missing. It uses a tree of hashes, a **Merkle tree**, to find differences without sending all data.

### What a quorum does not promise

W + R > N sounds like perfect consistency, but it is not. A write that reached only one replica and then failed is reported as an error, yet a later read may still see it. Two writes at the same time have no clear order. Some stores also accept a write on a replacement node when the right one is down, a **sloppy quorum**. The write is then safe, but a reader may miss it until it is handed back.

So use quorums for data that may be a little unclear for a moment: carts, views, sensor data. For "only one person can have this seat", use a store with a leader and a condition in the write.

> W and R are often set per request. A login check can read with a quorum, and a view counter with R = 1.

### Exercise

You have N = 5 replicas. You want to survive the loss of two replicas for reads and writes, and a read should see the newest confirmed write. Choose W and R.

### Solution

W = 3 and R = 3. With two replicas lost, three are left, so both are still possible. 3 + 3 = 6 > 5, so read and write groups always share at least one replica. W = 4 and R = 2 would also overlap, but writes would stop when two replicas are down.

### Key points

- Several leaders make writes near and fast, and create conflicts.
- Last write wins is easy and silently loses changes.
- In a leaderless store, W + R > N makes the read and write groups overlap.
- Read repair and background comparison bring old replicas up to date.
- A quorum is not a transaction. Do not use it alone for unique things.

### Questions

Question: What does W + R > N mean?
Answer: Any group of W replicas that confirmed a write and any group of R replicas that answer a read have at least one member in common. So a read reaches at least one replica with the latest confirmed write, and versions show which value that is.

Question: Why is last write wins dangerous?
Answer: Two people can both be told that their change was saved, and one of them is thrown away without notice. "Last" also depends on clocks that differ between machines. It is fine for data like a cache or a last-seen time, not for documents or orders.

Question: When would you use multi-leader replication?
Answer: When users in several regions need fast writes, or devices must work offline, and conflicts are rare or can be merged. If possible, give each record a home region, so that conflicts cannot happen.

Question: How does a leaderless store repair a replica that was down for an hour?
Answer: Other nodes may have kept its missed writes and hand them over. Reads that find an old value on it write the newer one back. A background process compares hash trees with other replicas and copies the remaining differences.

## Sharding: dividing data over machines
Replicas hold all data, and each takes all writes. When the data or the writes are too much for one machine, you divide them. Each part is a **shard**, also called a partition, and each row belongs to exactly one. Each shard then has its own replicas.

Do not start with this. First try better indexes, a cache, a larger machine, read replicas, and moving old data away. Sharding makes many simple things hard.

### The shard key

One or more columns decide where a row goes. This **shard key** is the most important choice, and it is very hard to change later. A good key has three properties:

- It has many different values, so that data can be spread.
- Load is even: no value gets a large part of the traffic.
- Most queries contain it, so that a request goes to one shard.

### Ways to map a key to a shard

| Way | How | Good | Bad |
|---|---|---|---|
| Range | A to F here, G to M there | range queries stay on one shard | new data by time hits one shard |
| Hash | hash of the key decides | even spread | no range queries over the key |
| Directory | a table says where each key lives | full freedom, easy moves | the table must be fast and always there |
| Region | by country of the user | near users, legal rules | uneven sizes |

Look at what happens with a date as the key, and with a user id:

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

All messages of today go to one shard, and the others rest.

### Hot shards

Even a good key can fail for one value. If you shard by customer and one customer has a third of all orders, its shard is too hot. Options: give the large customer a shard of its own with a directory, or add a small number to its key, such as `customer9#0` to `customer9#7`. Writes are then spread over eight places, and reads must ask all eight and merge.

### What becomes hard

- **Queries without the key.** "All orders of product 7" must ask every shard if you sharded by customer. This is slow, and the slowest shard decides. If you need it often, keep a second copy sharded by product, updated by events.
- **Joins.** They work only when the rows are in the same shard. So shard related tables by the same key: users, their orders and order lines all by `customer_id`.
- **Transactions across shards.** These need a protocol between machines, or a series of steps with compensation. A later lesson covers them.
- **Unique values and counters.** "This email is unique" cannot be checked inside one shard if you shard by id. Keep a separate table with the email as its key. For ids, a counter per shard gives equal numbers, so use ids that are unique across machines.

### Growing: moving data

With `hash % 4`, a change to 5 shards moves about 80% of all rows, because nearly every result changes. A better way: create many more logical partitions than machines, for example 1,024, and never change this number. A table says which machine holds which partitions. A new machine takes over some of them, and only their rows move.

Moving a partition while the system runs goes like this. Copy the data to the new place. Send all later changes there too. When both are equal, switch the table to the new place. Keep the old copy for a while in case something is wrong.

```text
1024 partitions, 4 machines -> 256 each
add machine 5               -> each old machine gives about 51
rows that move              -> about 20%, not 80%
```

> Say in an interview when you would shard: "At 50,000 writes per second and 100 TB, one machine is not enough, so I shard by conversation id, because every query has it."

### Exercise

A ticket system has 5,000 companies. Agents always work inside one company: they list open tickets and search by customer. One company has 20% of all tickets. Choose a shard key and handle the large company.

### Solution

Shard by `company_id`. Every query has it, so requests go to one shard, and joins and transactions inside a company work. Use a directory that maps each company to a shard. Small companies share shards, and the largest gets its own machine. If it outgrows even that, divide only this company further, by `company_id` and a hash of the ticket id, and accept that its lists must ask several shards.

### Key points

- Shard only when indexes, caches, larger machines and replicas are not enough.
- The shard key should spread load evenly and be part of most queries.
- Never use the date alone as the key for new data.
- Keep rows that are used together in one shard.
- Use many fixed logical partitions, and move whole partitions when you grow.

### Questions

Question: What makes a good shard key?
Answer: It has many values, spreads both data and traffic evenly, and is part of nearly every query, so that a request goes to one shard. It should also never change for a row. For a chat, the conversation id is good, and the date is bad.

Question: Why is `hash(key) % number_of_servers` a problem when you add a server?
Answer: The result changes for most keys, so most of the data must move at once. Fixed logical partitions or consistent hashing move only about the part that the new server should own.

Question: How do you handle one customer that is far larger than the others?
Answer: Find it by measuring load per key. Then give it a shard of its own with a directory, or spread it over several sub-keys and merge the parts on reading. The second way costs more on each read.

Question: How do you guarantee unique emails when users are sharded by id?
Answer: The user shards cannot check it, because equal emails can lie in different shards. Keep a separate table with the email as its shard key and a unique rule, and reserve the email there before you create the user.

## Consistent hashing
You run four cache servers and choose one with `hash(key) % 4`. A server fails, and now you use `% 3`. For most keys the result is different, so most keys are looked up on a server that does not have them. The hit rate falls to nearly nothing, and the database gets the full load at the worst moment. **Consistent hashing** solves this: when a server comes or goes, only its share of the keys moves.

### The ring

Think of all hash values, from 0 to a very large number, as a circle. After the largest comes 0 again. Hash the name of each server to get its place on the circle. Hash each key as well. A key belongs to the first server that you meet when you go clockwise from the key.

```text
          0
     C         A          key k1 -> next clockwise is A
                          key k2 -> next clockwise is B
          B               if B leaves, k2 goes to C
```

If B leaves, only the keys that B had move, to the next server. All others stay. If a new server D comes, it takes a part of the keys from one neighbor only.

### Virtual nodes

With few servers, the places on the circle are uneven. One server may own half of it. And when B leaves, its full load falls on one neighbor, which may then fail as well.

The answer is **virtual nodes**. Each server is placed on the circle many times, for example 100 to 200 times, with names such as `A#0`, `A#1` and so on. The parts become small and mixed. Loads are more even, and when a server leaves, its keys are divided over all others. A stronger machine can get more virtual nodes.

```python
import hashlib
from bisect import bisect, insort
from collections import Counter


def place(text):
    return int.from_bytes(hashlib.md5(text.encode()).digest()[:8], "big")


class Ring:
    def __init__(self, servers, copies=100):
        self.points = []
        for server in servers:
            for number in range(copies):
                insort(self.points, (place(f"{server}#{number}"), server))

    def owner(self, key):
        index = bisect(self.points, (place(key),))
        return self.points[index % len(self.points)][1]


keys = [f"key-{n}" for n in range(10_000)]
before, after = Ring("ABCD"), Ring("ABCDE")
moved = [key for key in keys if before.owner(key) != after.owner(key)]
print("ring moved:", round(len(moved) / len(keys), 2))
print("they went to:", set(after.owner(key) for key in moved))
plain = sum(place(key) % 4 != place(key) % 5 for key in keys)
print("modulo moved:", round(plain / len(keys), 2))
print(sorted(Counter(before.owner(key) for key in keys).values()))
```

Output:
```text
ring moved: 0.19
they went to: {'E'}
modulo moved: 0.8
[2424, 2425, 2527, 2624]
```

The best possible value for the ring is 1/5, because the new server should own a fifth. With modulo, about four fifths of all keys move. Look at the last line too: even with 100 virtual nodes, the shares are not perfectly equal. `% len(self.points)` handles the end of the circle. A key behind the last point belongs to the first one.

### Copies on the ring

For replication, a key is stored on the first N different machines clockwise. "Different" is important: two virtual nodes of the same machine must not count as two copies. Good systems also look at racks or data centers, so that not all copies share one power supply.

### Other ways to the same goal

| Way | Idea | Remark |
|---|---|---|
| Ring | next server clockwise | servers can have any names and weights |
| Rendezvous hashing | hash key with each server, highest wins | very simple, looks at every server |
| Fixed partitions | key to one of 1,024 slots, table maps slots | easy to control, needs the table |

**Rendezvous hashing** is short enough to write in an interview: `max(servers, key=lambda s: hash(key + s))`. When a server leaves, only its keys choose a new winner. For ten servers, the extra work does not matter.

Many databases and caches use fixed slots with a table, because operators can then move single slots by hand and see clearly what lives where.

### Where it is used

It is used for cache clusters, leaderless databases, load balancers that should send equal keys to the same server, and chat systems that map a user to a connection server.

It does not solve a **hot key**. One key still belongs to one place. A variant sets an upper limit per server: when a server is already full, the key goes to the next one.

> The new server starts empty. For a cache, its keys miss first and fill slowly. For a database, the data must be copied before the server may answer. The ring only says who is responsible.

### Exercise

A cache cluster with 10 servers uses a ring with virtual nodes. One server dies. What part of the keys is missed, and how does the load of the others change? Compare with a ring that has one point per server.

### Solution

About 1/10 of the keys belonged to the dead server and are missed once. With virtual nodes, these keys spread over the nine others, so each gets about 11% more load. With a single point per server, all of them go to one neighbor, whose load roughly doubles. That can make this one fail too, and then the next.

### Key points

- With modulo, adding a server moves most keys. With consistent hashing, only the share of the new server moves.
- A key belongs to the next server clockwise on the ring.
- Virtual nodes make shares even and spread the load of a lost server.
- Replicas go to the next N different machines.
- It does not help against a single hot key.

### Questions

Question: What problem does consistent hashing solve?
Answer: When the number of servers changes, plain modulo hashing gives most keys a new server, so caches go cold or large amounts of data move. Consistent hashing moves only about 1/n of the keys, those of the server that came or went.

Question: Why do you need virtual nodes?
Answer: With one point per server, the parts of the ring have very different sizes, and a failed server gives all its load to one neighbor. Many points per server make the parts small and mixed, so shares are more even and the load of a failed server is spread.

Question: How are replicas placed on a hash ring?
Answer: Walk clockwise from the key and take the first N points that belong to different machines, better in different racks or zones. Points of a machine that is already chosen are skipped.

Question: What is rendezvous hashing?
Answer: For a key, compute a hash together with each server name and choose the server with the highest value. When a server leaves, only its keys get a new winner. It needs no ring, but looks at every server for each lookup, which is fine for small groups.
