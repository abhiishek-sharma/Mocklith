---
title: Inside a node and in production
level: advanced
---

## The write path and the read path
Cassandra writes faster than it reads, deletes make it slower, and updates do not free space. All three follow from one decision: files on disk never change. This design is called a **log structured merge tree**.

### Writing

1. The node appends the write to the **commit log**, a file that is only ever extended.
2. It puts the values into a **memtable**, a sorted table in memory, one for each table.
3. It answers the coordinator.
4. When memtables are full, they are written to disk as an **SSTable**, a sorted file that is never changed. The matching part of the commit log can then go.

Nothing is searched and nothing is read, so a write costs little. After a crash, the node reads the commit log again and rebuilds the memtables. By default the log is forced to disk every ten seconds and not for every write. A crash of one server can therefore lose the last seconds on that server, and the other replicas cover it. This is another reason for three replicas in different zones.

### Reading

One row may have parts in the memtable and in several SSTables, for example an old name in one file and a new price in another. A read collects the parts and keeps the newest value of each column. To avoid opening every file, each SSTable has helpers:

- A **Bloom filter** in memory says "certainly not here" or "maybe here" for a partition key.
- An index leads to the place of the partition in the file.
- The smallest and largest clustering values and timestamps let the read skip files.

```python
from hashlib import sha256


class BloomFilter:
    def __init__(self, bits=64, hashes=3):
        self.bits, self.hashes, self.field = bits, hashes, 0

    def positions(self, key):
        digest = sha256(key.encode()).digest()
        return [digest[i] % self.bits for i in range(self.hashes)]

    def add(self, key):
        for position in self.positions(key):
            self.field |= 1 << position

    def maybe(self, key):
        return all(self.field >> p & 1 for p in self.positions(key))


bloom = BloomFilter()
for key in ["mina", "omar", "lea"]:
    bloom.add(key)
print([bloom.maybe(k) for k in ["mina", "omar", "lea"]])
wrong = sum(bloom.maybe(f"user{n}") for n in range(1000))
print("false alarms below 2 percent:", wrong < 20)
```

Output:
```text
[True, True, True]
false alarms below 2 percent: True
```

The filter never misses a key that exists. It sometimes says "maybe" for one that does not, and then one file is opened for nothing.

### What this means for you

| Observation | Reason |
|---|---|
| writes are cheap, also with random keys | only appending |
| a row that is updated often is slow to read | its parts are in many SSTables |
| an update does not free space | the old value stays until compaction |
| reading a missing row can be cheap | Bloom filters say no |
| `SELECT` of a wide partition is slow | many blocks from many files |

`nodetool flush` writes the memtables to disk. `nodetool tablehistograms shop orders_by_customer` shows how many SSTables a read had to open. If the 95th percentile is far above 3 or 4, look at compaction or at the data model.

### Caches and memory

The **key cache** remembers where partitions are in the files. The **row cache** keeps whole rows and helps only for small tables that nearly never change. It is off by default. The most important cache is again the file cache of the operating system. Heap memory is for the Java process itself. Very large heaps with long garbage collection pauses make a node look dead to the others, so follow the size that the documentation gives for your version, and measure.

### Key points

- A write goes to the commit log and the memtable, and later to an SSTable that never changes.
- A read merges the parts of a row by timestamp, and Bloom filters skip files.
- Overwriting the same rows often makes reads slower until compaction joins the parts.
- The commit log protects against a crash, with a short gap that the replicas cover.

### Questions

Question: Why are writes in Cassandra usually cheaper than reads?
Answer: A write only appends to a log and updates memory. A read may have to check several files on disk and merge the pieces by timestamp, though Bloom filters and compaction reduce that work.

Question: What does a Bloom filter do, and can it be wrong?
Answer: It tells in memory whether an SSTable may contain a partition. It can wrongly say yes, which costs one useless look into a file. It never wrongly says no, so no data is missed.

Question: What happens to data in memory when a node loses power?
Answer: The memtables are gone, but the node replays the commit log at the start. Writes of the last seconds may not have been forced to disk yet on that node. Other replicas have them, and hints or repair bring the node up to date.

## Compaction and tombstones
SSTables pile up, and the same row is spread over more and more of them. **Compaction** reads several SSTables, merges them, keeps the newest values and writes one new file. It runs in the background and needs disk traffic and free space.

### Strategies

| Strategy | How it works | Good for |
|---|---|---|
| size tiered, STCS (the default) | joins files of similar size | many writes, few updates |
| leveled, LCS | keeps levels without overlap, so a row is in few files | many reads and updates; costs more disk traffic |
| time window, TWCS | one file for each time window | time series with TTL |
| unified, UCS (since 5.0) | one strategy with settings between the first two | new clusters on 5.0 |

```sql
ALTER TABLE readings WITH compaction = {
  'class': 'TimeWindowCompactionStrategy',
  'compaction_window_unit': 'DAYS',
  'compaction_window_size': 1
} AND default_time_to_live = 2592000;
```

With TWCS and one TTL for the whole table, all data of an old file expires together, and Cassandra deletes the file without reading it. This is the cheapest way to delete. It breaks if you write old timestamps late, or update and delete single rows, because then old and new data mix.

STCS may need as much free space as the files that it joins. Keep up to half of the disk free with it, and less with the others.

### Tombstones

A delete must reach all replicas. If a node simply removed the row, a replica that missed the delete would look as if it had a newer row and would bring it back. So a delete writes a **tombstone**, a marker with a timestamp that hides older values.

Reads must step over tombstones. Ten thousand deleted rows before the first living one mean ten thousand steps for one result. Cassandra warns at 1,000 tombstones in a query and stops the query at 100,000 by default. This is why a work queue is a bad use: rows are added at one end and deleted at the other, all day, in the same partition.

Where tombstones come from:

- `DELETE`, of course.
- Values with a TTL, once they expire.
- `null` in an insert. A driver that sends null for every empty field writes one for each. With prepared statements, leave the value unset.
- Replacing a whole collection.

### When deleted data comes back

A tombstone is kept for `gc_grace_seconds`, ten days by default. After that, compaction may drop it. Now think of a node that was down when the delete arrived and is repaired only after 20 days. The others have dropped both the row and the tombstone. The old node still has the row, and spreads it as if it were new.

```python
GRACE_DAYS = 10


def after_repair(day):
    healthy = {"deleted_at": 0} if day <= GRACE_DAYS else {}
    stale = {"row": "Mina"}
    if "deleted_at" in healthy:
        return "row stays deleted"
    return f"row is back: {stale['row']}"


print("repair on day 5: ", after_repair(5))
print("repair on day 20:", after_repair(20))
```

Output:
```text
repair on day 5:  row stays deleted
repair on day 20: row is back: Mina
```

The rule is: every node takes part in a **repair** at least once within the grace period. If a node was down longer than that, do not start it again. Remove it and add a new one. Lowering `gc_grace_seconds` to get rid of tombstones faster is safe only if repairs run more often, or if the data is never deleted by hand and only expires.

### Avoiding tombstones in the design

1. Delete a whole partition and not row by row. That is one marker.
2. Let data expire with one TTL and TWCS.
3. Start reads after the deleted part, for example `WHERE queue = 'a' AND at > ?`.
4. Do not send nulls.

`nodetool tablestats` shows the average and maximum number of tombstones for each read in the last minutes.

### Exercise

A table holds shopping carts: `PRIMARY KEY (cart_id, product_id)`. When a cart is saved, the program deletes all rows of the cart one by one and inserts the current ones. Reads are slow. Explain and improve.

### Solution

Every save writes a tombstone for each product, so a cart that is saved 50 times has hundreds of markers around ten living rows. Better: write only the differences, insert or update what changed and delete only what the customer removed. A TTL of some weeks removes old carts. If carts are always read and written as a whole, one row with the content as text or a frozen collection also works.

### Key points

- Compaction merges files and removes old values; choose the strategy by the pattern of reads and writes.
- For time series, use TWCS with one TTL, and do not change old rows.
- A delete writes a tombstone, and many of them slow down reads.
- Repair every node within gc_grace_seconds, or deleted data can return.

### Questions

Question: How can a deleted row come back in Cassandra?
Answer: A replica was down and never got the tombstone. After the grace period the other nodes removed their tombstones, so when the old replica is repaired its live copy looks valid and spreads. Regular repair within the grace period prevents this.

Question: Why is a queue a bad use of Cassandra?
Answer: Rows are written and deleted in the same partition all the time. Each read of the next item must step over the tombstones of all recent items, so it gets slower until queries fail. A message broker is made for this.

Question: Which compaction strategy do you choose for sensor data that is kept for 30 days?
Answer: The time window strategy, with a table TTL of 30 days and windows of a day. Data of one day ends in one file, and the whole file is dropped when it has expired. That avoids tombstone work. It needs data that arrives roughly in order and is not updated later.

## Repair, new nodes, backups and monitoring
A cluster of Cassandra keeps running through many failures, and that hides problems. Copies drift apart, disks fill, repairs stop. This lesson is about the work that must happen regularly.

### How replicas come together again

| Mechanism | When | Limits |
|---|---|---|
| hinted handoff | a replica was down; the coordinator keeps the write and sends it later | only for three hours by default |
| read repair | a read finds a difference | only for rows that are read |
| `nodetool repair` | you or a scheduler run it | compares everything; costs disk, processor and network |

Hints and read repair are helpers. Only the full repair, **anti entropy repair**, guarantees equal copies. The replicas compute a tree of hashes over their data, a **Merkle tree**, compare it, and send only the ranges that differ.

```bash
nodetool repair -pr shop
nodetool status
nodetool compactionstats
nodetool tpstats
nodetool netstats
```

`-pr` repairs only the main ranges of this node, so run it on every node, one after another. Without `-pr`, each range would be repaired several times. Most teams use a scheduler such as Reaper, an open source tool, which splits the work into small pieces. Each table must be done within its grace period, so once a week is a good habit.

### Adding and removing nodes

- **Add**: configure the new node with the cluster name, the seed nodes, its data center and rack, and start it. It takes over its ranges and copies the data from the others. Wait until `nodetool status` shows `UN`. Then run `nodetool cleanup` on the old nodes, which removes data that is no longer theirs.
- **Remove a living node**: `nodetool decommission` on it. It sends its data to the others first.
- **Replace a dead node**: start a new one with the option `cassandra.replace_address_first_boot` and the address of the dead one. If you do not want a replacement, `nodetool removenode` makes the others copy what is missing.

**Seed nodes** are only the first contacts for a new node. They have no special role afterwards. Name two or three for each data center.

> Add capacity before the disks are 50 to 60 percent full. A new node must read from the others, so growth in an emergency makes a loaded cluster even slower.

### Changing the replication factor

`ALTER KEYSPACE` changes only the setting. The data is not copied. After you raise RF, run a full repair, and until it ends read with a level that hides missing copies, such as `QUORUM`.

### Backups

`nodetool snapshot shop` creates links to all current SSTables on the node. It takes seconds and no extra space at first, but old files then cannot be freed, and the snapshot is on the same disk. Copy it to object storage and remove it with `nodetool clearsnapshot`. Do this on all nodes at about the same time, and save the schema with `DESCRIBE KEYSPACE`. Incremental backups keep links to each new SSTable as well. Medusa is a known open source tool for the whole process.

Replicas and a second data center do not replace a backup. A wrong `TRUNCATE` runs everywhere. By default Cassandra takes a snapshot before `TRUNCATE` and `DROP TABLE` (`auto_snapshot`), so look for that first in an accident.

### What to watch

| Number | Why |
|---|---|
| latency of reads and writes, 99th percentile | what users feel |
| pending compactions | grows when the disk cannot keep up |
| dropped mutations in `tpstats` | writes that a node threw away because it was too slow |
| hints, nodes down | replicas that miss data |
| tombstones and SSTables for each read | problems of the data model |
| garbage collection pauses | a node looks dead during long ones |
| disk use, age of the last repair | time left to act |

### Exercise

One node of six was down for four hours after a hardware problem. It is back and shows `UN`. Is anything left to do?

### Solution

Yes. Hints are kept for three hours, so the writes of the last hour of the failure did not reach it. Reads at `LOCAL_QUORUM` still give right answers, but one of three copies is incomplete for some rows. Run a repair on that node soon, at the latest within the grace period. If the node had been down for more than ten days, it should be replaced and not started.

### Key points

- Hints cover three hours and read repair only rows that are read, so scheduled repair is a must.
- After adding a node, run cleanup on the old ones; after raising RF, run a full repair.
- A snapshot is a local set of links and becomes a backup only when it is copied away.
- Pending compactions and dropped mutations show overload early.

### Questions

Question: Why do you need regular repairs when there are hints and read repair?
Answer: Hints are kept only for a few hours and can be lost with their coordinator. Read repair touches only rows that somebody reads. Rows that are rarely read stay different, and deleted data can come back after the grace period. Only a full repair compares all data.

Question: You raise the replication factor from 2 to 3. What must follow?
Answer: The command changes only the setting. Existing rows have no third copy yet, and a read at ONE could ask the empty replica. I run a full repair on all nodes and use QUORUM for reads until it is done.

Question: How do you add a node to a running cluster?
Answer: I set the same cluster name and seeds, start it, and let it copy its ranges from the others until it is up and normal. I add one after another, and then run cleanup on the old nodes, since they still hold data that has moved. I do this well before the disks are full.

## Drivers, slow queries and security
A good data model can still be slow if the program talks to the cluster in the wrong way. Most problems of this kind come from a few settings of the **driver**, the client library.

### One session, prepared statements

```python
from cassandra import ConsistencyLevel
from cassandra.auth import PlainTextAuthProvider
from cassandra.cluster import Cluster, ExecutionProfile, EXEC_PROFILE_DEFAULT
from cassandra.policies import DCAwareRoundRobinPolicy, TokenAwarePolicy

profile = ExecutionProfile(
    load_balancing_policy=TokenAwarePolicy(DCAwareRoundRobinPolicy("delhi")),
    consistency_level=ConsistencyLevel.LOCAL_QUORUM,
    request_timeout=3,
)
cluster = Cluster(
    ["10.0.0.11", "10.0.0.12"],
    auth_provider=PlainTextAuthProvider("shop_app", read_secret("db-password")),
    execution_profiles={EXEC_PROFILE_DEFAULT: profile},
)
session = cluster.connect("shop")
find_orders = session.prepare(
    "SELECT order_id, total FROM orders_by_customer WHERE customer_id = ?"
)
find_orders.is_idempotent = True
rows = session.execute(find_orders, [customer_id])
```

- Create **one** session for the whole program at the start. It holds the connections to all nodes. A session for each request is the worst mistake.
- The addresses are only first contacts. The driver learns about the other nodes itself.
- **Prepared statements** are parsed once by the server. The driver learns which value is the partition key, can compute the token, and sends the request directly to a replica. This is **token aware** routing, and it saves one step in the network. Prepared statements also protect against CQL injection.
- Prepare a statement once and keep it, not in each request.
- A driver repeats a request on its own only if it is marked as idempotent.

### Paging

A large result comes in pages, 5,000 rows by default. The driver fetches the next page while you loop. For a web page, set a small page size and give the browser the **paging state**, a value that marks the position. There is no `OFFSET`. Protect the state against changes, for example with a signature.

### Many requests at once

Use the asynchronous calls to send independent queries in parallel, and set a limit on how many run at the same time. Without one, a fast program overloads the cluster, requests time out, and retries make it worse. If all nodes are too slow, retrying is harmful: wait with growing pauses and drop work that is not important.

### Finding a slow query

1. In cqlsh, `TRACING ON` shows every step of a query with its time: which nodes were asked, how many SSTables were read, how many tombstones were passed.
2. `nodetool tablehistograms` tells whether all queries of a table are slow or only some.
3. `nodetool toppartitions` samples the partitions with the most traffic, which shows a hot partition.
4. The node log warns about large partitions, large batches and tombstones, and can log slow queries.

| Trace shows | Likely cause |
|---|---|
| many tombstones | deletes, nulls, a queue pattern |
| many SSTables | rows updated over a long time; compaction is behind |
| many nodes asked | an index or `IN` without a partition key |
| one replica slow | hot partition, garbage collection, a bad disk |

### Security

A new installation lets everybody in. Change this first:

1. Set `authenticator: PasswordAuthenticator` and `authorizer: CassandraAuthorizer` in `cassandra.yaml`.
2. Raise the replication of the keyspace `system_auth` to 3 for each data center and repair it. Otherwise, the loss of one node can lock out everybody.
3. Log in with the default role `cassandra`, create your own administrator, and then take all rights from the default one.
4. Give each service its own role with only the rights it needs.
5. Turn on encryption for clients and between nodes, and keep ports 7000, 7199 and 9042 inside the private network. Port 7199 is JMX, which can control the node.

```sql
CREATE ROLE shop_app WITH PASSWORD = 'change-me' AND LOGIN = true;
GRANT SELECT, MODIFY ON KEYSPACE shop TO shop_app;
```

### Cost

Without speaking of prices, these decisions drive the bill: RF for each data center, number of copied tables, retention time, and compaction overhead on disk. TTLs, a suitable compression, and copying only needed columns save the most. A second data center doubles the storage, so put only the keyspaces there that need it.

### Key points

- Use one session, prepared statements and token aware routing with a local data center.
- Limit the number of parallel requests, and mark only safe statements as idempotent.
- TRACING ON shows tombstones, SSTables and the number of nodes for one query.
- Turn on login and rights, replicate system_auth, and remove the default role.

### Questions

Question: Why are prepared statements important with Cassandra?
Answer: The server parses them only once, and the driver learns the partition key, so it can send each request directly to a replica. They also separate values from code, which stops injection, and allow values to be left unset without writing nulls.

Question: How does an application page through a large partition without OFFSET?
Answer: With the paging of the driver. Each page brings a paging state that says where to go on. Another way is to remember the last clustering value and ask for rows after it. Both continue from a position and do not read the skipped rows again.

Question: How do you find out why one query takes two seconds?
Answer: I run it in cqlsh with tracing. The trace shows whether time goes into tombstones, many SSTables, a slow replica or a search over the ring. Then I compare with the table statistics to see whether it is one large partition or the whole table.
