---
title: Data modeling and consistency
level: intermediate
---

## One table for each query
In a relational design you store each fact once and join when you read. Cassandra cannot join, so you turn the work around: you store the data in the shape in which it will be read. If two screens read the same facts in two ways, you make two tables. This is called **query first design**.

### The method

1. Write down every question that the application asks, with the values that are known and the order that is wanted.
2. For each question, make a table. The known values with `=` become the partition key. Columns for ranges and order become clustering columns.
3. Add columns to the key until each row is unique.
4. Estimate the size of the largest partition. If it can grow without limit, add a bucket.
5. Decide how the copies are kept in step.

Take a web shop with these questions:

| No. | Question | Known | Order |
|---|---|---|---|
| 1 | show one order | order id | none |
| 2 | orders of a customer | customer id | newest first |
| 3 | orders to pack today | status, day | oldest first |

```sql
CREATE TABLE orders_by_id (
  order_id uuid PRIMARY KEY,
  customer_id uuid, ordered_at timestamp, status text, total decimal
);

CREATE TABLE orders_by_customer (
  customer_id uuid, ordered_at timestamp, order_id uuid,
  status text, total decimal,
  PRIMARY KEY (customer_id, ordered_at, order_id)
) WITH CLUSTERING ORDER BY (ordered_at DESC, order_id ASC);

CREATE TABLE orders_by_status (
  status text, day date, ordered_at timestamp, order_id uuid,
  customer_id uuid,
  PRIMARY KEY ((status, day), ordered_at, order_id)
);
```

`order_id` is the last part of the key in the second and third table only to make rows unique. The name of a table says what it answers.

### Why copies are acceptable here

Disk is the smallest cost in this design. Writes are cheap, because Cassandra only appends. Reads that touch one partition are fast and stay fast when the data grows. So you pay with a little more writing, once, and save work at every read.

Copy only the columns that the screen shows. A list of orders needs the date and the total, not the shipping address.

### Keeping the copies in step

A new order writes three rows. If the program dies after the second write, the tables differ. Use a **logged batch** for writes that belong together, which guarantees that all of them happen in the end. A later lesson explains its limits.

A change of a value that is part of a key is harder. When an order goes from `paid` to `packed`, its row in `orders_by_status` must move: you delete the old row and insert a new one, because key columns cannot be updated. This gives tombstones in the partition of `paid`. If rows move all the time, that table becomes a queue, and Cassandra is bad at queues. For question 3, it may be better to keep packing work in another system and to use Cassandra for the history.

### When requirements change

A new question usually means a new table, filled from an existing one by a program or a job in a tool such as Spark. The primary key of a table cannot be changed later. You can add normal columns at any time with `ALTER TABLE`. This stiffness is the main reason to think about the questions first.

### Exercise

A library app must show: the current loans of a member, and all past loans of a book copy, newest first. Design the tables.

### Solution

```sql
CREATE TABLE loans_by_member (
  member_id uuid, due_on date, copy_id uuid, title text,
  PRIMARY KEY (member_id, due_on, copy_id)
);

CREATE TABLE loans_by_copy (
  copy_id uuid, lent_at timestamp, member_id uuid, returned_at timestamp,
  PRIMARY KEY (copy_id, lent_at)
) WITH CLUSTERING ORDER BY (lent_at DESC);
```

A returned book is deleted from the first table and gets `returned_at` in the second. A member has few loans at a time, so the deletes do no harm there. The title is copied, because the list shows it.

### Key points

- Begin with the questions, and build one table for each way of reading.
- Known values form the partition key, and ranges and order form the clustering columns.
- Copies of data are normal, and the program must keep them in step.
- A changed key column means delete and insert, never an update.

### Questions

Question: Why is duplicated data accepted in Cassandra but avoided in a relational database?
Answer: Cassandra has no joins, and a read is fast only if one partition holds the answer. Writes are cheap, so storing the same facts in several tables is a good trade. The price is that the application must keep the copies in step.

Question: How do you design a table for a new screen?
Answer: I write down the query with its known values and its order. Values with equality become the partition key, range and order columns become clustering columns, and an id makes the row unique. Then I estimate the partition size and add a bucket if it can grow without limit.

Question: An order changes its status, and status is part of the partition key. How do you write that?
Answer: Key columns cannot be updated. The program deletes the row under the old status and inserts it under the new one, in a logged batch with the other tables. If this happens very often, tombstones pile up, and I would look for another design.

## Keeping partitions small
A chat table with `PRIMARY KEY (room_id, sent_at)` works well in tests. A year later the largest room has 80 million messages in one partition. Reads of that room are slow, and the three nodes that hold it are always busy. A partition is never split over nodes, so its size is your job.

### How large is too large

A common guide is to stay below 100 MB and about 100,000 rows. Newer versions handle larger ones better, but repair, compaction and deletes still work on partitions, and large ones cause pauses. The hard limit of two billion values in a partition is far beyond anything useful.

Estimate before you build:

```python
def partition_mb(rows, bytes_per_row):
    return rows * bytes_per_row / 1_000_000


per_day = 24 * 60 * 60 // 10
for name, days in [("day", 1), ("month", 30), ("year", 365)]:
    rows = per_day * days
    print(f"{name:5} {rows:>9} rows {partition_mb(rows, 60):7.1f} MB")
```

Output:
```text
day        8640 rows     0.5 MB
month    259200 rows    15.6 MB
year    3153600 rows   189.2 MB
```

This is a sensor with one value every ten seconds and 60 bytes for each row. A month fits. A year does not.

### Time buckets

Put a part of the time into the partition key:

```sql
CREATE TABLE messages (
  room_id uuid,
  month   text,
  sent_at timeuuid,
  author  text,
  body    text,
  PRIMARY KEY ((room_id, month), sent_at)
) WITH CLUSTERING ORDER BY (sent_at DESC);
```

The program computes `'2026-03'` from the time when it writes and when it reads. To show the newest 50 messages it asks the current month first. If fewer than 50 come back, it asks the month before.

A quiet room may have no messages for a year, and the program would ask twelve empty buckets. Store the list of used buckets in a small table, `room_id` as partition key and `month` as clustering column, and read that first.

Choose the bucket for the largest case, and check it for the smallest. A bucket of one hour makes a query for a week 168 partitions.

### Buckets by number

Sometimes there is no time in the question, or the load at one moment is the problem. All page views of "today" go to one partition, and its nodes get every write. Then add a number:

```python
from zlib import crc32

BUCKETS = 8


def bucket_for(event_id):
    return crc32(event_id.encode()) % BUCKETS


def insert_key(day, event_id):
    return (day, bucket_for(event_id))


def read_keys(day):
    return [(day, bucket) for bucket in range(BUCKETS)]


print(insert_key("2026-03-01", "view-1001"))
print(len(read_keys("2026-03-01")))
```

Output:
```text
('2026-03-01', 2)
8
```

Writes are spread over eight partitions, and so over more nodes. The reader must send eight queries in parallel and join the results. Compute the number from an id and not at random. Then you can find a single event again, and a repeated write goes to the same place.

### Finding large partitions

`nodetool tablestats shop.messages` shows the maximum partition size, and `nodetool tablehistograms shop messages` shows how sizes are distributed. When compaction meets a partition above a limit, it writes a warning with its key to the log. Look for these warnings before users complain.

You cannot split a partition afterwards. You create a new table with a better key, write to both, copy the old data, and switch the reads.

### Exercise

A service stores 200 events per second for each of 1,000 machines, 100 bytes for each event. Queries ask for one machine and some hours. Choose a bucket.

### Solution

One hour has 720,000 events, which is 72 MB. A day would be 1.7 GB. So a bucket of one hour fits the size in megabytes, but it is far above 100,000 rows. I would take ten minutes: 120,000 rows and 12 MB. A query for three hours reads 18 partitions in parallel. The key is `((machine_id, ten_minutes), at, event_id)`.

### Key points

- Estimate rows and bytes of the largest partition before you create a table.
- Add a time bucket when data grows with time, and a number when one key gets too many writes.
- The reader must know or compute all buckets.
- A bad partition key can be repaired only with a new table.

### Questions

Question: Why is a very large partition a problem although the cluster has free space?
Answer: A partition lives as a whole on its replicas, so those few nodes carry all its data and traffic. Compaction, repair and reads of it need much memory and time. Adding nodes does not help, because it cannot be split.

Question: Why does orders_by_status include the day in its partition key?
Answer: There are few statuses, so without the day all paid orders ever made would sit in one partition that keeps growing on the same nodes. The day limits the size of each partition and spreads the load over time.

Question: You added a bucket number from 0 to 7. What changes for the reader?
Answer: It does not know which bucket holds a row unless it can compute it from the id. For a list it must read all eight buckets in parallel and merge the results. So buckets help writes and make reads more expensive.

## Collections, own types and counters
Some data belongs to a row but has several values: phone numbers, tags, an address. A second table would be too much for three phone numbers. CQL has types for this.

### Set, list and map

```sql
CREATE TABLE profiles (
  user_id uuid PRIMARY KEY,
  tags    set<text>,
  phones  map<text, text>,
  steps   list<text>
);

UPDATE profiles SET tags = tags + {'chess', 'tea'} WHERE user_id = ?;
UPDATE profiles SET tags = tags - {'tea'} WHERE user_id = ?;
UPDATE profiles SET phones['home'] = '555-0101' WHERE user_id = ?;
UPDATE profiles SET steps = steps + ['signed up'] WHERE user_id = ?;
```

| Type | Holds | Note |
|---|---|---|
| `set` | different values, sorted | adding twice does no harm |
| `map` | keys with values, sorted by key | one entry can be changed alone |
| `list` | values in order, repeats allowed | adding twice gives two entries |

Prefer a `set` or a `map`. If a write to a list is repeated after a timeout, the entry is there twice. Changing a list by its position, or removing from it, makes Cassandra read before it writes.

A collection is always read as a whole. Keep it small, up to some dozens of entries. If it can grow without limit, such as the followers of a user, it must be a table with clustering columns.

> Assigning a whole collection, `SET tags = {'chess'}`, first writes a tombstone for the old content. Many such updates to the same row make reads slow. Use `+` and `-` for changes.

### Own types

A **user defined type** groups fields under one name.

```sql
CREATE TYPE address (street text, city text, zip text);

CREATE TABLE customers (
  customer_id uuid PRIMARY KEY,
  home        frozen<address>,
  others      map<text, frozen<address>>
);

INSERT INTO customers (customer_id, home)
VALUES (uuid(), {street: 'Lake Road 4', city: 'Pune', zip: '411001'});
```

`frozen` means that the value is stored as one piece. You can only replace it as a whole. A collection inside another collection must be frozen, and so must a collection in a primary key. That is usually what you want for an address.

### Counters

"Add one" is dangerous with last write wins. Two clients read 7, both write 8, and one visit is lost. The type `counter` adds correctly on several nodes at the same time.

```sql
CREATE TABLE page_views (
  page text,
  day  date,
  views counter,
  PRIMARY KEY (page, day)
);

UPDATE page_views SET views = views + 1
WHERE page = '/home' AND day = '2026-03-01';
```

The rules are strict:

- A counter table holds only counters beside its key columns.
- You can only add and subtract, never insert or set a value. It has no TTL.
- An update is **not idempotent**. This word means that repeating an operation does not change the result, and here it does. If a write times out, you do not know whether it counted. Repeat it, and it may count twice. Do not repeat it, and it may be missing.
- After you delete a counter, do not use it again. The result is not defined.

So counters suit page views and likes, where a small error does not matter. They do not suit stock or money. For exact numbers, store each event as a row with its own id and add them up, or keep the sum in another system.

### Vectors

Version 5.0 adds a type for lists of numbers that describe the meaning of a text or an image, `vector<float, 384>`, together with an index for the nearest neighbors. It lets you search for similar items without a second database.

### Exercise

Users can follow topics. A user follows up to 30 topics, while a topic can have a million followers. The app needs both lists. How do you store them?

### Solution

The topics of a user are few, so `topics set<text>` in the row of the user is enough. The followers of a topic can be a million, which is far too many for a collection. They get a table with a bucket: `PRIMARY KEY ((topic, bucket), user_id)`. Following a topic writes to both, best in a logged batch. Both writes are idempotent, so they can be repeated safely.

### Key points

- Collections are for small lists that are read as a whole, and sets and maps are safer than lists.
- `frozen` stores a value as one piece that is only replaced as a whole.
- Counters add correctly on many nodes, but a repeated update may count twice.
- Anything that grows without limit belongs in a table with clustering columns.

### Questions

Question: Why should the followers of a user not be stored in a set column?
Answer: A collection is read as a whole and has no paging, so a large one makes every read of the row slow. Followers can grow without limit. They belong in a table where each follower is a row, sorted by a clustering column.

Question: Why is a counter not safe for stock?
Answer: Its updates are not idempotent. After a timeout nobody knows whether the change was applied, so a retry may count twice. A counter also cannot check a condition such as not going below zero. A lightweight transaction on a normal column can.

Question: What does frozen mean?
Answer: The value of a collection or a user defined type is stored as one block. It can be compared and used in a key, but single fields cannot be changed. To change it, you write the whole value again.

## Replication and tunable consistency
A row has three replicas. A write reaches two of them, and the third is restarting. A reader asks the third. What does it see? In Cassandra you decide how sure you want to be, for each request.

### Replication

The **replication factor**, RF, is the number of copies in each data center.

```sql
CREATE KEYSPACE shop WITH replication = {
  'class': 'NetworkTopologyStrategy', 'delhi': 3, 'mumbai': 3
};
```

`NetworkTopologyStrategy` puts the copies on different racks, as far as possible. If you call each zone of your cloud region a rack and have three of them, the loss of a zone removes one copy of everything and not more. The coordinator always sends a write to all replicas. The question is only how many answers it waits for.

### Consistency levels

| Level | Waits for | Use |
|---|---|---|
| `ONE`, `LOCAL_ONE` | one replica | fastest; may return old data |
| `QUORUM` | more than half of all replicas | strong, but waits for far data centers |
| `LOCAL_QUORUM` | more than half in the local data center | the usual choice |
| `EACH_QUORUM` | more than half in every data center | rare; every site must be reachable |
| `ALL` | every replica | fails when one node is down |
| `ANY` | even only a stored hint; writes only | almost never |

The rule: if the number of replicas that confirmed a write (W) and the number that answer a read (R) add up to more than RF, the two groups share at least one node. The read then sees the write.

```python
from itertools import combinations


def always_overlap(rf, write, read):
    nodes = range(rf)
    return all(
        set(w) & set(r)
        for w in combinations(nodes, write)
        for r in combinations(nodes, read)
    )


for name, write, read in [("ONE/ONE", 1, 1), ("QUORUM/QUORUM", 2, 2),
                          ("ALL/ONE", 3, 1), ("ONE/QUORUM", 1, 2)]:
    survives = 3 - max(write, read)
    print(f"{name:14} sees last write: {always_overlap(3, write, read)}, "
          f"nodes that may fail: {survives}")
```

Output:
```text
ONE/ONE        sees last write: False, nodes that may fail: 2
QUORUM/QUORUM  sees last write: True, nodes that may fail: 1
ALL/ONE        sees last write: True, nodes that may fail: 0
ONE/QUORUM     sees last write: False, nodes that may fail: 1
```

Quorum for both is the balance that most systems choose: with RF 3 it needs two answers, so one node may be down. With RF 2 a quorum is also 2, and no node may fail. That is why RF 3 is the usual minimum.

### What a read does

For `LOCAL_QUORUM`, the coordinator asks one replica for the data and another one for a **digest**, a hash of the data. If they agree, you get the answer. If not, it fetches the full data, takes the newest value of each column, sends it to the replicas that were behind, and answers. This is **read repair**. If one replica is slow, the coordinator may ask another one before the time is over. This is a speculative retry.

### What an error tells you

- **Unavailable**: the coordinator knew before it began that too few replicas are alive. Nothing was written.
- **Write timeout**: it did not get enough answers in time. The write may still have happened on some replicas and may appear later. It is not rolled back.
- **Read timeout**: too few replicas answered in time. You can repeat it.

This is a favorite question. A failed write in Cassandra does not mean "nothing happened". So make writes idempotent, with ids that the client creates, and repeat them.

### Between data centers

Each data center has a full set of copies. The application in Delhi uses `LOCAL_QUORUM` with its own nodes and does not wait for Mumbai. Changes arrive there shortly after. If one site is lost, the application goes on with the other, and may miss the last moments before the failure.

### Exercise

A keyspace has RF 3 in one data center. Orders must be seen at once by the customer after saving. View counts may be a little old. Choose the levels for both.

### Solution

Orders: `LOCAL_QUORUM` for writing and reading. 2 + 2 is more than 3, and one node may fail. View counts: `LOCAL_ONE` for both, since a slightly old number does no harm and it is faster. The level is set for each statement, so both can use one cluster.

### Key points

- W + R > RF means that a read sees the last confirmed write.
- LOCAL_QUORUM with RF 3 is the usual choice and survives one dead node.
- A write timeout does not mean that nothing was written, so writes must be safe to repeat.
- Each data center has its own full set of replicas.

### Questions

Question: With three replicas, why are quorum writes and quorum reads often better than writing to all and reading from one?
Answer: Both make reads see the latest confirmed write. But writing to ALL fails as soon as one node is down, while quorum needs only two of three and keeps working.

Question: A write at QUORUM ends with a timeout. Is the data stored?
Answer: Unknown. One or more replicas may have stored it, and nothing is rolled back, so it can appear later. The client should repeat the write with the same id and values, which is safe when the write is idempotent.

Question: Is Cassandra an AP or a CP system?
Answer: By default it prefers availability: with low levels it answers even when replicas cannot reach each other. With QUORUM on both sides it refuses requests that cannot get a majority, which gives stronger consistency for the price of availability. So it depends on the level of each request.

## Lightweight transactions and batches
Two people register the user name "mina" at the same moment. With normal writes, both succeed and the later one wins. The first person then has an account that belongs to somebody else. You need a check and a write in one step.

### Lightweight transactions

```sql
INSERT INTO usernames (name, user_id) VALUES ('mina', ?) IF NOT EXISTS;

UPDATE accounts SET plan = 'pro' WHERE account_id = ? IF plan = 'free';
```

`IF` makes this a **lightweight transaction**, LWT. The answer has a column `[applied]`. If it is false, the row also shows the current values:

```text
 [applied] | name | user_id
-----------+------+--------------------------------------
     False | mina | 7b1c2f5e-0000-4000-8000-000000000001
```

Your program must read this answer. A refused LWT is not an error.

Inside, the replicas run **Paxos**, a protocol with which a majority agrees on one change after another for that partition. It takes several round trips between the nodes, so an LWT is several times slower than a normal write. Many clients that fight for the same partition slow each other down further.

Rules for use:

- Use it where a wrong result is worse than waiting: unique names, a state change, a lock with a TTL. Do not use it for every write.
- Never mix LWT and normal writes on the same data. A normal write does not take part in the protocol and can overwrite the agreed value.
- To read the newest agreed value, use the consistency level `SERIAL`, or `LOCAL_SERIAL` within one data center.
- It works in one partition only.

### Batches

`BATCH` looks like a tool for speed. It is not.

```sql
BEGIN BATCH
  INSERT INTO orders_by_id (order_id, customer_id, total) VALUES (?, ?, ?);
  INSERT INTO orders_by_customer (customer_id, ordered_at, order_id, total)
  VALUES (?, ?, ?, ?);
APPLY BATCH;
```

A **logged batch**, the default, promises that all statements are applied in the end. The coordinator first saves the batch on two other nodes. If it dies in the middle, they finish the work. There is no isolation between partitions: a reader can see the first table changed and the second not yet. There is also no rollback.

| Form | Promise | Use |
|---|---|---|
| logged, several partitions | all or nothing in the end | copies of the same fact in a few tables |
| any batch in one partition | atomic and isolated, one write | several rows of one partition |
| `UNLOGGED`, several partitions | none | do not use |

The common mistake is to load 1,000 rows with one batch. One coordinator must then pass everything on to all the nodes, while the driver could have sent each row to the right node at once. Cassandra warns above 5 KB and refuses above 50 KB by default. For loading, send single statements in parallel, some dozens or hundreds at a time.

### Atomicity in short

- One statement that changes one row, or several in one partition, is atomic and isolated.
- Several partitions are never isolated from each other.
- There is no `ROLLBACK`.

If a business step needs true transactions over many rows, such as moving money between accounts, use a database that offers them.

### Exercise

A shop sells the last ticket. Write a table and a statement so that two buyers cannot both get it, and say what the program does with the answer.

### Solution

```sql
CREATE TABLE seats (
  event_id uuid, seat text, buyer_id uuid,
  PRIMARY KEY (event_id, seat)
);

UPDATE seats SET buyer_id = ?
WHERE event_id = ? AND seat = 'C12' IF buyer_id = null;
```

The rows of the free seats must exist, or the condition is also true for a seat that does not exist. The program reads `[applied]`. If it is false, the seat is gone, and the buyer gets another offer. After a timeout, the program reads the row with `LOCAL_SERIAL` and compares the buyer with its own, since the change may have been made.

### Key points

- `IF` turns a write into a lightweight transaction with Paxos, which is safe but slow.
- Always read `[applied]`, and never mix LWT with normal writes on the same data.
- A logged batch keeps a few tables in step and is not a way to load faster.
- Only changes inside one partition are isolated.

### Questions

Question: What is a lightweight transaction, and what does it cost?
Answer: A write with a condition, such as IF NOT EXISTS. The replicas agree with Paxos, so the check and the write are one step. It needs several round trips between nodes, so it is much slower than a normal write and should be used only where it is needed.

Question: A colleague speeds up an import by putting 500 inserts into one batch. What do you say?
Answer: It makes it slower. The rows belong to many partitions, so one coordinator carries the whole load and also writes a batch log. Single prepared statements sent in parallel go directly to the right nodes. Batches are for a few rows of the same partition or for copies of one fact.

Question: Does a logged batch give isolation?
Answer: Only when all its rows are in one partition. Over several partitions it only promises that everything is applied in the end. Another client may see some of the changes before the others.

## Indexes and materialized views
"We only need to find a user by email." A second table does that, but it means more code. Cassandra offers indexes and views that promise to do it for you. Some are good, and some are traps.

### Why an index is different here

In a cluster, an index can be stored in two ways. Cassandra's indexes are **local**: each node indexes only the rows that it stores. So a query by email without a partition key must ask nodes all over the ring, until all token ranges have answered. With 3 nodes that is nothing. With 100 nodes each such query becomes many internal requests, and the slowest of them decides the time.

It follows that an index is good when the query also gives the partition key, and acceptable when queries are rare or the cluster is small. For a frequent lookup by one value, a table is better:

```sql
CREATE TABLE user_id_by_email (
  email   text PRIMARY KEY,
  user_id uuid
);
```

Two reads by key, first the id and then the user, beat one search over the whole ring.

### The kinds of index

| Kind | Notes |
|---|---|
| secondary index (the old one) | bad for values that are unique or that nearly all rows share |
| SASI | experimental; do not begin with it |
| storage attached index, SAI | since 5.0 the recommended one |

```sql
CREATE INDEX orders_total_idx ON orders_by_customer (total) USING 'sai';
CREATE INDEX orders_status_idx ON orders_by_customer (status) USING 'sai';

SELECT order_id, total FROM orders_by_customer
WHERE customer_id = ? AND status = 'open' AND total > 100;
```

SAI allows ranges on numbers, combines several indexes with `AND`, and shares structures between the indexes of a table, so it uses less disk. The query above is the good case: the partition key limits it to one customer, and the indexes find the rows inside.

### Materialized views

A **materialized view** is a second table that Cassandra fills from the first one:

```sql
CREATE MATERIALIZED VIEW users_by_city AS
  SELECT city, user_id, name FROM users
  WHERE city IS NOT NULL AND user_id IS NOT NULL
  PRIMARY KEY (city, user_id);
```

It sounds perfect. In practice the view and its base table can come to differ without anybody noticing, there is no simple command to find and repair the difference, and writes become slower. The project marks views as experimental and turns them off by default. Know them for the interview, and write to two tables yourself in production.

### Which way to choose

1. The query has the partition key and a further condition: clustering column if possible, else SAI.
2. A frequent lookup by another unique value: your own second table.
3. Free text, spelling errors, ranking: a search engine such as Elasticsearch, fed from the same events.
4. Reports over all data: copy it to an analytics system, or use Spark on a separate data center of the cluster, so that reports do not disturb users.

### Exercise

A table `devices` has the key `device_id` and 5 million rows on 30 nodes. An administrator searches a few times a day by `serial_number`. The app itself searches by `owner_id` a thousand times per second. What do you create for each?

### Solution

For the administrator, an SAI index on `serial_number` is enough. Each search asks many nodes, but a few a day do not matter. For the owner, create `devices_by_owner` with `PRIMARY KEY (owner_id, device_id)`. A thousand queries per second over the whole ring would keep all nodes busy, while the table answers each with one partition.

### Key points

- Cassandra's indexes are local to each node, so a query without a partition key asks the whole ring.
- For frequent lookups by another value, write your own table.
- SAI is the index to use since version 5.0, best together with the partition key.
- Materialized views are experimental and can drift from their base table.

### Questions

Question: Why does a secondary index in Cassandra not behave like one in a relational database?
Answer: Each node indexes only its own rows. A query that gives only the indexed value must therefore ask nodes across the whole ring, so it gets slower and less reliable as the cluster grows. With the partition key in the query, it asks only one set of replicas and is fine.

Question: How do you find a user by email in a large cluster?
Answer: With a second table that has the email as partition key and holds the user id. The program writes both and reads two times by key. To keep emails unique, the insert into that table uses IF NOT EXISTS.

Question: Would you use a materialized view in production?
Answer: No. They are marked experimental, they slow down writes, and the view can become different from the base table without a built in way to find that out. I would keep a second table from the application, with a logged batch.
