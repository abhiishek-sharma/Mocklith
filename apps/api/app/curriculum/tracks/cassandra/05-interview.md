---
title: Interview preparation
level: advanced
---

## Core questions and typical traps
Interviews about Cassandra test two things: whether you understand the ring, and whether you can design a table for a given question. This lesson covers the first, and the next one the second.

### A short answer to "what is Cassandra?"

"A distributed database without a main node. The partition key is hashed to find the replicas of a row. Writes are appended, so they are cheap. For each request I choose how many replicas must answer. Tables are designed for queries, with copies of data where needed. It fits high write rates and known access patterns, and does not fit joins or changing questions." That takes half a minute, and each sentence opens a door.

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| partition key, clustering column | where the row is; how rows are sorted there |
| replication factor, consistency level | how many copies exist; how many must answer |
| unavailable, timeout | nothing was tried; the result is unknown |
| logged batch, LWT | several writes that all happen; one write with a condition |
| hint, repair | a short note for a node that is down; a full comparison |
| TTL, tombstone | when data ends; the marker that hides it |
| memtable, SSTable | in memory, changes; on disk, never changes |
| snapshot, backup | links on the same disk; a copy in another place |

### Traps

- "Does an insert fail if the key exists?" No, it overwrites. Only `IF NOT EXISTS` checks.
- "Is a failed write rolled back?" No. It may appear later.
- "Does QUORUM with RF 2 survive a dead node?" No. A quorum of 2 is 2.
- "Does adding nodes fix a hot partition?" No. One partition stays on its replicas.
- "Do batches make inserts faster?" No, unless all rows are in one partition.
- "Can I sort by any column?" Only by clustering columns within a partition.
- "Does a delete free space?" At first it uses more.

### Calculating a quorum

A quorum is half of the replicas, rounded down, plus one.

```python
for rf in (1, 2, 3, 5):
    quorum = rf // 2 + 1
    print(f"RF {rf}: quorum {quorum}, may fail {rf - quorum}")
print("two sites with RF 3, QUORUM:", 6 // 2 + 1)
```

Output:
```text
RF 1: quorum 1, may fail 0
RF 2: quorum 2, may fail 0
RF 3: quorum 2, may fail 1
RF 5: quorum 3, may fail 2
two sites with RF 3, QUORUM: 4
```

The last line shows why `QUORUM` with two data centers always waits for the far one: four answers cannot come from three local replicas.

### Reading a schema aloud

You get a table and some queries, and you say which ones work. Look at the partition key first: all of its columns with `=`? Then the clustering columns from left to right.

### Exercise

`CREATE TABLE trips (city text, day date, driver_id uuid, trip_id uuid, km double, PRIMARY KEY ((city, day), driver_id, trip_id))`. Which queries work without `ALLOW FILTERING`?

1. `WHERE city = 'Pune'`
2. `WHERE city = 'Pune' AND day = '2026-03-01'`
3. `WHERE city = 'Pune' AND day = '2026-03-01' AND trip_id = ?`
4. `WHERE city = 'Pune' AND day = '2026-03-01' AND driver_id = ? ORDER BY trip_id DESC`
5. `WHERE city = 'Pune' AND day >= '2026-03-01'`

### Solution

Query 2 works, since the whole partition key is given. Query 1 does not, because the day is missing. Query 3 does not, because `driver_id` was skipped. Query 4 depends on a detail: the order must be the defined one or its exact reverse for all clustering columns. The defined order is ascending for both. With `driver_id` fixed by `=`, `ORDER BY trip_id DESC` is accepted, since it reads that part backward. If you are not sure in the interview, say so and give the safe form, `ORDER BY driver_id DESC, trip_id DESC`. Query 5 does not work, because a partition key column allows only `=` and `IN`.

### Key points

- Explain with the hash, the replicas, the append, and the level for each request.
- A quorum is RF divided by two, rounded down, plus one.
- For a schema, check the whole partition key first and then the clustering columns without gaps.

### Questions

Question: Explain how Cassandra stays available when a node fails.
Answer: Every row has several replicas on different nodes and racks, and any node can coordinate. With RF 3 and LOCAL_QUORUM, two answers are enough, so one dead node changes nothing for the client. The coordinator keeps hints for the dead node and delivers them when it returns, and repair closes the rest.

Question: Compare Cassandra with a relational database for an order system.
Answer: Orders with stock, payments and reports need transactions, joins and flexible questions, so I would keep them in a relational database. Cassandra can take over parts with very high volume and simple access, such as the event history of each order or sessions. Choosing it for the core would move consistency work into the application.

Question: How does Cassandra differ from MongoDB?
Answer: MongoDB stores documents, has a primary node in each replica set for writes, and offers flexible queries, secondary indexes and transactions. Cassandra has no primary, spreads writes over all nodes, and needs tables made for each query. I choose it for write load and several active regions, and MongoDB for flexible documents.

Question: What are gossip and seeds?
Answer: Gossip is the protocol in which nodes exchange their state with a few others every second, so all of them learn who is up. Seeds are the first contacts that a new node asks. They are not leaders, and the cluster runs on when they fail.

## Design tasks and incidents with full answers
Here you practice longer tasks. Speak while you work: the interviewer grades the way. Always begin with the questions that the data must answer, then the size, then the key.

### A frame for design tasks

1. Ask for the queries, the load, the retention, and how fresh the data must be.
2. Write the table with its primary key, and say aloud what each part does.
3. Calculate the largest partition.
4. Name the consistency level for writes and reads.
5. Say how data goes away.
6. Name one weakness of your own design.

The last step makes the best impression, because it shows that you see limits before others do.

### Exercise

"Design storage for a product that sends notifications. A user sees the newest 50, can mark them as read, and they disappear after 90 days. 20 million users, up to 200 notifications a day for the most active."

### Solution

The query is "newest notifications of a user". The table is `PRIMARY KEY (user_id, notification_id)` with a `timeuuid` in descending order, columns for type, text and `read_at`, and a TTL of 90 days. The largest partition has 18,000 rows of about 300 bytes, which is 5 MB, so no bucket is needed.

Marking as read is an update of one column. It must carry the remaining TTL, or `read_at` would stay after the rest has expired, and the row would remain with nothing else. So I write it with `USING TTL` and the seconds that are left. For "mark all as read" I store one time for each user and compare in the app, which is one write and not 200.

I write and read with `LOCAL_QUORUM`, or with `LOCAL_ONE` if a short delay is acceptable. The weakness: with updates over 90 days, the time window strategy does not work well, so I would start with the leveled or unified strategy and watch the number of SSTables for each read.

### Exercise

"Since yesterday, reads on one table time out. Writes are fine. What do you do?"

### Solution

I ask what changed yesterday: a release, more data, a cleanup job. Then I look at `nodetool status` and at pending compactions, to rule out a general problem. `nodetool tablestats` for the table shows latency, the largest partition and tombstones for each read. I trace one slow query.

If the trace shows many thousands of tombstones, a job probably deleted rows one by one. As first help, I change the query so that it starts after the deleted range, or I use smaller pages. Then I look at whether the data can expire by TTL, or whether whole partitions can be deleted. Lowering `gc_grace_seconds` for this table together with a repair and a compaction can clean up faster, but only after I am sure that all replicas have the deletes.

If the trace shows one large partition, the data model needs a bucket, and I plan a new table. If only one replica is slow, I look at its disk and its garbage collection.

### Exercise

"We want to move from one relational server to Cassandra because it is slow." How do you react?

### Solution

I first ask what is slow. Often an index, a cache or a read replica solves it in a day. Then I ask about the load. If the server has a few thousand writes per second and some hundred gigabytes, a relational database can handle it. I list the queries. If there are many joins, reports and transactions, most of the work would move into the application. If there is one part with a huge write rate, such as events or messages, I suggest moving only that part: new writes go to both systems, old data is copied, reads are compared and then switched. The rest stays. I would also name the operational side: at least three nodes, repairs, and people who know the system, or a managed service.

### Exercise

"A counter for likes shows wrong numbers after timeouts." Explain and improve.

### Solution

Counter updates are not idempotent, so a repeated update after a timeout may count twice. If like means "one user, one time", store the fact: `PRIMARY KEY (post_id, user_id)`, with a bucket for very popular posts. A repeated insert changes nothing. The number is shown from a counter or from a job that counts the rows now and then and corrects the counter table. Users accept a number that is a little old, but not that their like is lost.

### Before the interview

Practice on a real cluster: three containers with RF 3 on your computer are enough. Write with `QUORUM`, stop a node, write again, then stop a second one and read the error. Delete 2,000 rows and trace the query. Raise RF and see what is missing before the repair. Each of these is a story that you can tell.

### Key points

- Say the queries, the key, the largest partition, the level and the end of the data, in this order.
- For slow reads, look at tombstones, partition size, SSTables and the state of nodes.
- Suggest moving only the part of a system that needs Cassandra.
- Store facts with ids and not counters when the number must be right.

### Questions

Question: Design a table for the last 100 locations of each delivery driver.
Answer: PRIMARY KEY ((driver_id, day), at) with at in descending order and a TTL of a few days. The query reads today's partition with LIMIT 100, and yesterday's if fewer rows come back. One position every five seconds gives about 17,000 rows a day, which is a small partition.

Question: A cluster has a hot node at 95 percent processor load while the others are idle. Why?
Answer: Probably a hot partition: one key gets most of the requests, for example a constant or a very popular item. I find it with toppartitions. If all traffic goes to one coordinator, the driver is configured wrongly. For the first, I add a bucket or a cache. For the second, I use token aware balancing over the local data center.

Question: How do you roll out a new table for an existing question without downtime?
Answer: Create the table, let the program write to both, and copy old rows with a job that keeps the original write timestamps, so older copies cannot overwrite newer writes. Then compare samples, switch the reads, watch, and drop the old table later.

Question: Your data center connection breaks for an hour. What do users notice?
Answer: With LOCAL_QUORUM in each site, nothing at first: both sides go on with their own replicas. Changes do not reach the other side until the link is back. Hints and a repair then bring the copies together, and for conflicting changes the later timestamp wins.

Question: When would you use ScyllaDB or a managed service instead?
Answer: ScyllaDB speaks CQL and is written in C++, so the data model stays the same and it can use large machines well. A managed service takes away repairs, upgrades and backups. I would compare cost, supported features and how deep our own knowledge is, because some services limit CQL features.
