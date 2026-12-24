---
title: Managed databases and caches
level: intermediate
---

## RDS: running a relational database
You can install PostgreSQL on an EC2 instance. Then you also own the patches, the backups, the monitoring, the standby and the night when the disk is full. **RDS** (Relational Database Service) does this work for PostgreSQL, MySQL, MariaDB, Oracle, SQL Server and Db2. You get an address and a password and use normal SQL. You do not get access to the operating system.

### Creating one

```bash
aws rds create-db-instance --db-instance-identifier orders \
  --engine postgres --db-instance-class db.m7g.large \
  --allocated-storage 100 --max-allocated-storage 500 --storage-type gp3 \
  --multi-az --storage-encrypted --backup-retention-period 14 \
  --master-username dbadmin --manage-master-user-password \
  --db-subnet-group-name data --vpc-security-group-ids "$DB_SG" \
  --no-publicly-accessible --deletion-protection
```

- The **subnet group** lists isolated subnets in at least two zones.
- `--max-allocated-storage` lets the disk grow by itself up to this size. It never shrinks.
- `--manage-master-user-password` stores the password in Secrets Manager and rotates it.
- A **parameter group** holds the settings of the engine, such as `max_connections`. Some take effect only after a restart.

Encryption can only be chosen at creation. For an existing database you copy a snapshot with encryption and restore from the copy.

### Multi-AZ is not a read replica

This is the most frequent RDS question in interviews.

| Property | Multi-AZ instance | Read replica |
|---|---|---|
| Purpose | survive a failure | serve more reads |
| Copying | synchronous | asynchronous, may lag |
| Can you read from it? | no | yes, with its own address |
| Failover | automatic, the address stays | you promote it by hand |
| Other Region | no | yes |

With **Multi-AZ**, a standby in another zone receives each write before the commit returns. If the primary fails, RDS changes the DNS record to the standby, usually in one to two minutes. Open connections break, so your app must connect again. A newer form, the **Multi-AZ DB cluster**, has two standbys that you can read from, and a faster failover.

A **read replica** can be behind by milliseconds or minutes. If a user saves a profile and the next page reads from a replica, the old data may appear. Send such reads to the primary.

### Backups

Automated backups take a snapshot each day and keep the transaction logs. So you can restore to **any second** within the retention time, up to 35 days, except for about the last five minutes.

A restore always creates a **new** instance with a new address. It does not change the old one. Plan for this: after the restore you must adjust the parameter group, the security groups and the address that the app uses. Practice it once a quarter.

**Manual snapshots** stay until you delete them. Automated backups of a deleted instance disappear after a time, so take a final snapshot. Copies in another account protect against attackers.

### Maintenance and upgrades

Small version updates can run in your weekly maintenance window. Major versions you start yourself. For these, **blue/green deployments** make a full copy (green) that follows production (blue). You upgrade and test the green side, and then switch in about a minute.

### Connections

Each connection to PostgreSQL costs memory. When 400 Lambda functions connect at once, the database refuses. **RDS Proxy** sits between, keeps a small pool of open connections and shares them. It also makes failover smoother, because clients stay connected to the proxy.

You can sign in with a short-lived token from IAM in place of a password. This works well for people and small apps, but creating many new connections per second with tokens is slow.

### Watching it

| Metric | What it tells |
|---|---|
| `CPUUtilization`, `DBLoad` | how busy, and how many sessions wait |
| `FreeableMemory` | too small for the working set? |
| `FreeStorageSpace` | a full disk stops the database |
| `DatabaseConnections` | close to the limit? |
| `ReplicaLag` | age of the data on replicas |

**Database Insights** (the successor of Performance Insights) shows which statements cause the load and what they wait for. Look there before you choose a bigger instance. A missing index is cheaper than twice the hardware.

### Exercise

A table was emptied by mistake at 14:20. It is 14:50, and orders are still coming in. Automated backups are on. How do you bring the table back without losing the new orders?

### Solution

1. Restore to a point in time, 14:19, which creates a new instance next to production.
2. Connect to it and check that the table is complete.
3. Export this one table, for example with `pg_dump --table`, and load it into production under another name.
4. Insert the missing rows into the real table, and keep rows that were created after 14:20.
5. Delete the temporary instance.

Pointing the app at the restored instance would throw away all orders since 14:19.

### Key points

- RDS runs the database, and you own the data, access, settings and queries.
- Multi-AZ is for failures, and read replicas are for reads and may lag.
- A restore creates a new instance with a new address.
- Use RDS Proxy when many short-lived clients connect.

### Questions

Question: What is the difference between Multi-AZ and read replicas in RDS?
Answer: Multi-AZ keeps a synchronous standby in another zone and fails over by itself, and in the classic form it takes no reads. Read replicas are asynchronous copies with their own address that serve reads and may lag. You can use both together.

Question: What happens to your application during an RDS failover?
Answer: Existing connections break, and for a minute or two new ones fail, until DNS points to the new primary. The application must reconnect with retries and must not cache the IP address. RDS Proxy shortens the interruption for clients.

Question: How do you encrypt an existing unencrypted RDS instance?
Answer: You cannot switch it on in place. Take a snapshot, copy it with a KMS key, restore a new instance from the encrypted copy, and move the application. To keep the downtime short, replicate changes to the new instance until the switch.

Question: The database refuses connections when traffic to your Lambda functions grows. What do you do?
Answer: Each parallel function opens its own connections, so the limit is reached. Put RDS Proxy between them, reuse one connection per execution environment, and limit the concurrency of the function. Raising max_connections alone uses up the memory.

## Aurora and scaling relational databases
In RDS, each instance has its own disk, and a replica must repeat all writes. **Aurora** is a database by AWS that speaks PostgreSQL or MySQL, but has another storage design. The instances share **one storage layer** that is spread over three zones.

### How the storage works

- Data is divided into segments of 10 GB. Each segment has **six copies**, two in each of three zones.
- A write counts when **four of six** copies have it. A repair or recovery read needs three of six. So Aurora keeps writing after the loss of a whole zone, and keeps the data after the loss of a zone plus one more copy.
- The database sends only its log records to the storage, and the storage builds the pages. There are no large checkpoint writes.
- Broken copies are repaired from the others in the background.

Because all instances read the same storage, a new replica needs no copy of the data. It is ready in minutes, whatever the size, and its lag is usually below 100 milliseconds.

### Instances and endpoints

A cluster has one **writer** and up to 15 **readers**. You connect by names, not by instances.

| Endpoint | Goes to |
|---|---|
| cluster (writer) | the current writer |
| reader | one of the readers, chosen per connection |
| custom | a group that you define, for example for reports |

If the writer fails, a reader takes over, often in less than 30 seconds. Without a reader, Aurora must first create a new instance, which takes minutes. So production needs **at least one reader in another zone**, with a high failover priority and the same size as the writer.

Note that the reader endpoint balances connections, not queries. A pool that opens ten connections once and keeps them will not use a new reader.

### Features that depend on the storage

- **Clone**: a full copy of the database in minutes. It shares the storage and stores only changed pages (copy on write). This is ideal for testing a migration on real sizes.
- **Global Database**: a copy in other Regions with a lag of usually about a second, for reading near users and for disasters.
- **Backtrack** (MySQL version only): turn the cluster back in time without a restore.
- **Serverless v2**: the size of an instance follows the load in small steps, and it can pause when idle. It fits uneven load and test systems. For constant high load, fixed instances usually cost less.

### RDS or Aurora?

| Choose RDS when | Choose Aurora when |
|---|---|
| the load is small and steady | reads need several replicas |
| you need an engine or extension that Aurora lacks | failover must be fast |
| cost for a small database matters most | the database grows to many terabytes |

Aurora has two ways to charge for storage traffic: per request, or a higher fixed rate without charges per request ("I/O-Optimized"). A database with heavy reading and writing is often cheaper with the second.

### When one writer is not enough

Aurora scales reads well, but one instance takes all writes. Before you look for another database, go through this list:

1. Find the expensive statements and fix them.
2. Move reads to replicas and repeated reads to a cache.
3. Use a bigger writer. The largest types are very large.
4. Move tables with simple access, such as sessions or events, to DynamoDB.
5. Split the data by customer over several clusters (**sharding**). It is a big change for your code.

AWS also offers **Aurora DSQL**, a serverless database that speaks a part of PostgreSQL and accepts writes in several Regions with strong consistency. It uses optimistic concurrency, so transactions can fail at commit and must be repeated, and not all PostgreSQL features exist.

### Handling lag in code

A simple rule is to read from the writer for a few seconds after a user has written.

```python
class Router:
    def __init__(self, sticky_seconds=3):
        self.sticky = sticky_seconds
        self.last_write = {}

    def wrote(self, user, now):
        self.last_write[user] = now

    def endpoint_for_read(self, user, now):
        age = now - self.last_write.get(user, float("-inf"))
        return "writer" if age < self.sticky else "reader"


router = Router()
router.wrote("dana", now=100)
print(router.endpoint_for_read("dana", now=101))
print(router.endpoint_for_read("dana", now=104))
print(router.endpoint_for_read("omar", now=101))
```

Output:
```text
writer
reader
reader
```

### Exercise

A cluster has one writer and one reader of half the size, both used at about 60 percent of CPU. The writer fails at noon. What happens, and what should have been different?

### Solution

The small reader becomes the writer. It must now do all writes and also the reads, with half of the processing power. It is overloaded, answers become slow, and connections pile up. It looks like a second failure.

Better: readers that can take over have the size of the writer. There are two of them in other zones, so that one remains for reads. And the load of the instances stays low enough that the loss of one can be carried. A small reader for reports is fine, if it gets the lowest failover priority.

### Key points

- All Aurora instances share a storage with six copies in three zones.
- A write needs four of six copies.
- Failover is fast only if a reader exists, and it should be as large as the writer.
- Clones make a full test copy in minutes.
- Aurora scales reads, but one instance still takes all writes.

### Questions

Question: How does Aurora differ from normal RDS?
Answer: In RDS each instance has its own storage and replicas repeat the writes. Aurora separates computing from a shared storage layer with six copies in three zones. So replicas need no copy of the data, lag is small, failover is faster, and storage grows and repairs itself.

Question: Why does Aurora write to four of six copies?
Answer: With six copies in three zones and a write quorum of four, writes continue when a whole zone with two copies is lost. Because a read quorum of three overlaps with every write quorum, the latest data can always be found, even after a zone and one more copy are lost.

Question: Your Aurora cluster has only a writer. What is the risk?
Answer: The data is safe in three zones, but if the instance fails, Aurora must create a new one, which takes many minutes. With a reader in another zone, failover usually takes less than a minute. The storage protects the data, and the reader protects the availability.

Question: You added a reader, but it gets no traffic. Why?
Answer: The reader endpoint distributes new connections. Pools that keep connections open stay with the old readers. Set a maximum age for connections in the pool, or restart the applications step by step.

## DynamoDB: tables, keys and queries
A relational database becomes harder to run as it grows. **DynamoDB** makes another trade. It answers in a few milliseconds at almost any size, and you never manage a server. In return you must know your queries in advance, because it has no joins and only a few ways to find data.

### Items and keys

A **table** holds **items**, and an item has **attributes**. Only the key is fixed. Other attributes can differ from item to item. An item can have at most 400 KB.

The **primary key** has one of two forms:

- Only a **partition key**, for example `session_id`.
- A **partition key and a sort key**, for example `customer_id` and `order_date`.

DynamoDB hashes the partition key to choose a **partition**, the place where the item is stored. Items with the same partition key lie together, ordered by the sort key. This picture explains everything else:

- You must always give the partition key to read quickly.
- Within one partition key you can read ranges of the sort key.
- One very popular partition key can overload its partition.

### Reading

| Operation | Needs | Result |
|---|---|---|
| `GetItem` | the full primary key | one item |
| `Query` | a partition key, optional condition on the sort key | a sorted range |
| `Scan` | nothing | reads the whole table |
| `BatchGetItem` | up to 100 full keys | those items |

```python
import boto3
from boto3.dynamodb.conditions import Key

table = boto3.resource("dynamodb").Table("orders")

page = table.query(
    KeyConditionExpression=Key("customer_id").eq("c-17")
    & Key("order_date").begins_with("2026-05"),
    ScanIndexForward=False,
    Limit=20,
)
orders = page["Items"]
next_key = page.get("LastEvaluatedKey")
```

`ScanIndexForward=False` gives the newest first. One answer has at most 1 MB. If `LastEvaluatedKey` is present, there is more, and you pass it as `ExclusiveStartKey` in the next call.

A **filter expression** removes items **after** they were read. You pay for all the items that were read. So a scan with a filter that returns three items can still read the whole table. `Scan` is fine for exports and tiny tables, and wrong for a web page.

### Reads: eventually or strongly consistent

By default a read is **eventually consistent**: it may miss a write from the last moment. With `ConsistentRead=True` you always see the newest state, for twice the read capacity.

### Writing safely

`PutItem` replaces the whole item. `UpdateItem` changes single attributes. Both accept a **condition**, which is checked in the same step as the write.

```python
table.update_item(
    Key={"customer_id": "c-17", "order_date": "2026-05-03#8841"},
    UpdateExpression="SET #s = :paid, version = version + :one",
    ConditionExpression="#s = :open",
    ExpressionAttributeNames={"#s": "status"},
    ExpressionAttributeValues={":paid": "paid", ":open": "open", ":one": 1},
)
```

If the order is no longer open, the call fails with `ConditionalCheckFailedException`, and nothing changes. So two processes cannot both mark it as paid. `#s` is needed because `status` is a reserved word.

### Designing the keys

Begin with the questions of your app, not with the entities. For an online shop:

1. Show the last 20 orders of a customer.
2. Show one order with its lines.
3. Show all open orders of a warehouse.

Many designs keep several kinds of items in one table (**single-table design**) with general key names:

| pk | sk | attributes |
|---|---|---|
| `CUSTOMER#c-17` | `PROFILE` | name, email |
| `CUSTOMER#c-17` | `ORDER#2026-05-03#8841` | total, status |
| `ORDER#8841` | `LINE#1` | product, quantity |
| `ORDER#8841` | `LINE#2` | product, quantity |

One query on `CUSTOMER#c-17` with a sort key that begins with `ORDER#` answers the first question. One query on `ORDER#8841` answers the second. The third needs an index, which is the topic of the next lesson.

A single table saves requests but is harder to read for newcomers. Several tables are fine too, if you do not need items of different kinds together.

### Good and bad partition keys

A good partition key has many different values, and the traffic spreads over them: user IDs, order IDs, device IDs. Bad ones are `status`, `country`, or today's date. All of today's writes would go to one partition.

### Exercise

A chat app needs: the newest 50 messages of a room, and all rooms of a user. Design the keys for both.

### Solution

- Messages: `pk = ROOM#<room>`, `sk = MSG#<timestamp>#<message id>`. A query with `ScanIndexForward=False` and `Limit=50` gives the newest. The ID behind the time keeps two messages of the same millisecond apart.
- Membership: `pk = USER#<user>`, `sk = ROOM#<room>`, written when a user joins. One query lists the rooms.

One very busy room could become hot. A room with thousands of messages per second would need its messages spread over several keys, for example by adding the hour to the partition key.

### Key points

- The partition key decides where an item is stored, and the sort key orders items within it.
- Query reads a range of one partition key, and Scan reads everything.
- Filters do not save capacity, because they run after the read.
- Conditions make writes safe when several processes compete.
- Start the design from the list of questions.

### Questions

Question: When would you choose DynamoDB over a relational database?
Answer: When the access patterns are known and simple, the scale or the traffic peaks are large, and steady low latency matters more than flexible queries. If you need joins, ad hoc reports or many relations with rules between tables, a relational database fits better.

Question: What is the difference between Query and Scan?
Answer: Query needs a partition key and reads only the matching items in sort key order. Scan reads every item in the table and filters afterwards, so its time and cost grow with the table. Regular requests should always use GetItem or Query.

Question: What is a hot partition?
Answer: Too much traffic goes to one partition key, more than one partition can handle, while the rest of the table is idle. The requests are throttled. Choose a key with many evenly used values, add a suffix to spread writes, or cache popular reads.

Question: How do you stop two workers from processing the same order with DynamoDB?
Answer: Use a conditional update that changes the status from open to processing only if it is still open. The check and the write are one step, so only one worker succeeds, and the other receives ConditionalCheckFailedException and moves on.

## DynamoDB in production: indexes, capacity and streams
Your table works. Then come new questions that its key cannot answer, a bill that depends on every kilobyte, and other systems that must know about changes.

### Secondary indexes

| Property | Global (GSI) | Local (LSI) |
|---|---|---|
| Key | any partition and sort key | same partition key, other sort key |
| Create | at any time | only with the table |
| Consistency | eventually consistent only | strong reads possible |
| Capacity | its own | shared with the table |
| Limit | 20 per table by default | 5, and 10 GB per partition key value |

A **GSI** is a second copy of the data that DynamoDB keeps up to date in the background. An item without the index attributes is not in the index. This allows a **sparse index**: give only open orders the attribute `open_warehouse`, and remove it when the order is done. The index stays small and answers "all open orders of a warehouse" at once.

Choose which attributes the index copies (its **projection**). Fewer attributes cost less, but reading missing ones needs a second request.

If a GSI cannot keep up with writes, it slows down writes to the table too. So its partition key must also spread well.

### Capacity

Capacity is counted in units:

- One **read unit** is one strongly consistent read per second of up to 4 KB, or two eventually consistent ones.
- One **write unit** is one write per second of up to 1 KB.

Sizes are rounded up, and transactions need twice as much.

```python
import math


def read_units(item_kb, per_second, strong=False):
    units = math.ceil(item_kb / 4) * per_second
    return units if strong else math.ceil(units / 2)


def write_units(item_kb, per_second):
    return math.ceil(item_kb) * per_second


print(read_units(6, 100), read_units(6, 100, strong=True))
print(write_units(1.5, 40))
```

Output:
```text
100 200
80
```

With **on-demand** mode you pay per request and need no plan. It is the right start. With **provisioned** mode you set the units, usually with auto scaling, and pay less when the load is steady and known.

One partition delivers at most 3000 read units and 1000 write units per second. DynamoDB splits busy partitions and moves unused capacity to hot ones, but a single item can never get more than this. For a counter that everybody updates, write to ten counters with a random suffix and add them when reading.

### When you are throttled

The error is `ProvisionedThroughputExceededException` or `ThrottlingException`. The SDK repeats the call with backoff. If it still fails, check: is it one hot key (CloudWatch Contributor Insights shows the top keys), a GSI that is too small, or the total?

### Transactions

`TransactWriteItems` changes up to 100 items in one step, also across tables. Either all changes happen or none. Example: create the order and reduce the stock with the condition `stock >= :quantity`. A transaction can fail because another one touches the same items, so be ready to repeat it. A **client token** makes the repetition safe.

`BatchWriteItem` is something else. It only saves round trips for up to 25 writes, and some can fail. Look at `UnprocessedItems` and send those again.

### Streams

**DynamoDB Streams** is a list of all changes of the last 24 hours, in order for each item. A Lambda function can read it and update a search index, send an email or keep a total. The function may get the same record twice, so its work must be repeatable.

### Other tools

- **TTL**: name an attribute with an end time in seconds. DynamoDB deletes expired items in the background for free, usually within a few days. So also filter by the time when you read.
- **Point-in-time recovery**: restore to any second of the last 35 days, into a new table. Turn it on for all important tables.
- **Global tables**: copies in several Regions that all accept writes. In the usual mode the last writer wins, so two Regions that change the same item at the same time lose one change. A mode with strong consistency across Regions exists too, with slower writes.
- **DAX**: a cache in front of DynamoDB that answers repeated reads in microseconds.

### Common mistakes

1. A table scan in a web request.
2. Large items. An item of 200 KB costs 200 write units for each small change. Store large content in S3 and keep its key in the item.
3. A list inside an item that grows without end, until 400 KB are reached. Make each entry its own item.
4. Floating point for money. boto3 does not accept `float`. Use `Decimal` or store cents as whole numbers.

### Exercise

A table of support tickets has the key `ticket_id`. A new page must show all **open** tickets of a team, oldest first. There are 30 million closed tickets and about 2,000 open ones. Design the index, and say how a ticket leaves it.

### Solution

Create a GSI with the partition key `open_team` and the sort key `created_at`. When a ticket is created, set `open_team` to the team name. When it is closed, update the item with `REMOVE open_team`. Closed tickets are then not in the index, so it holds about 2,000 items and not 30 million. Query it with `open_team = "billing"` and `ScanIndexForward=True`. The index is eventually consistent, so a ticket may appear a moment later. An index on `status` alone would put all open tickets on one partition key and copy all the closed ones too.

### Key points

- A GSI answers new questions and is eventually consistent. A sparse one holds only some items.
- A read unit covers 4 KB and a write unit 1 KB, always rounded up.
- One partition has a fixed limit, so popular keys must be split or cached.
- TTL deletes late, and streams may deliver twice.

### Questions

Question: What is the difference between a GSI and an LSI?
Answer: A GSI has its own partition and sort key, its own capacity, can be added later and offers only eventually consistent reads. An LSI has the partition key of the table with another sort key, must be created with the table, allows strong reads, and limits the items of one partition key value to 10 GB.

Question: Which capacity mode do you choose for a new application?
Answer: On-demand, because the load is unknown and it follows peaks without planning. When the traffic is steady and measured, provisioned capacity with auto scaling costs less. The mode can be changed later.

Question: How do you react when some items change in DynamoDB?
Answer: Turn on DynamoDB Streams and connect a Lambda function, or EventBridge Pipes, to it. The stream keeps changes in order per item for 24 hours. The consumer must be idempotent and needs a failure destination, so that one bad record does not block the shard.

Question: An item with TTL set in the past still appears in queries. Is this a bug?
Answer: No. TTL deletion runs in the background and usually happens within a few days after the time has passed. Add a filter on the expiry attribute in your reads if expired items must not be shown.

## ElastiCache and caching patterns
The start page of a shop runs the same five queries for every visitor. The answer changes once an hour. Asking the database a thousand times per second for it is wasteful. A **cache** keeps the answer in memory and returns it in less than a millisecond.

**ElastiCache** runs cache servers for you, with three engines: **Valkey**, **Redis OSS** and **Memcached**. Valkey is an open source continuation of Redis with the same commands, and a good default. Memcached only stores simple values, without copies. **MemoryDB** is a related service that writes every change to a durable log, so it can be a main database.

### Cache-aside

The most used pattern is **cache-aside**, also called lazy loading. The app asks the cache first, then the database, and fills the cache.

```python
import json


class FakeCache(dict):
    def setex(self, key, seconds, value):
        self[key] = value


cache, queries = FakeCache(), []


def load_product(product_id):
    queries.append(product_id)
    return {"id": product_id, "name": "Desk lamp"}


def get_product(product_id):
    key = f"product:v2:{product_id}"
    if (hit := cache.get(key)) is not None:
        return json.loads(hit)
    product = load_product(product_id)
    cache.setex(key, 300, json.dumps(product))
    return product


get_product(7)
print(get_product(7)["name"], len(queries))
```

Output:
```text
Desk lamp 1
```

The second call never reached the database. The key has a version, `v2`. When the format of the value changes, a new version avoids reading old data with new code.

### When data changes

- **Expiry (TTL)**: the value disappears after some time. Old data is possible for that long. Always set a TTL, even if you use another way too.
- **Delete on write**: after changing the database, delete the key. The next reader loads the new value. Deleting is safer than writing the new value into the cache, because two writers can finish in the wrong order.
- **Write-through**: every write goes to the cache and the database. Reads always hit, but you store things that nobody reads.

### Three classic failures

1. **Stampede**: a popular key expires, and a thousand requests load it from the database at the same moment. Let only one request load it, with a short lock, or renew the key before it expires.
2. **Expiry at the same time**: you filled all keys at 09:00 with one hour of life, so all expire at 10:00. Add a random part to each TTL.
3. **Missing things**: requests for products that do not exist go to the database every time. Store "does not exist" for a short time too.

### Clusters, copies and failover

- A **node group** or shard has one primary and up to five replicas. With Multi-AZ on, a replica takes over when the primary fails.
- With **cluster mode** the keys are spread over many shards, so memory and writes scale. A command that touches several keys works only if all of them are in the same shard. A part in braces forces this: `{user:7}:cart` and `{user:7}:orders` go together.
- **ElastiCache Serverless** grows by itself, and you choose no node types.

Replicas are asynchronous, so a failover can lose the last writes. A cache should always be something that you can lose. Test what your app does when the cache is empty or gone. If the database cannot survive an empty cache, warm it up slowly.

### Memory and eviction

When the memory is full, the setting `maxmemory-policy` decides. `allkeys-lru` removes the keys that were not used for the longest time, which suits a cache. `noeviction` refuses writes, which suits a job queue. Watch these metrics:

| Metric | Meaning |
|---|---|
| hits / (hits + misses) | does the cache help? |
| `Evictions` | memory too small |
| `EngineCPUUtilization` | the main thread is busy |
| `CurrConnections` | clients that do not reuse connections |

The engine runs commands on one main thread. One slow command, such as `KEYS *` on millions of keys, blocks everybody. Use `SCAN`.

### More than a cache

The data types of Valkey and Redis solve other tasks well: sorted sets for rankings, counters with expiry for rate limits, and sessions with a TTL.

### Security

Put the cache into private subnets, allow port 6379 only from the app's security group, turn on encryption in transit, and use users with passwords or IAM authentication. Clients must then connect with TLS. Forgetting this gives a connection that hangs.

### Exercise

A product page is cached for one hour. When the shop changes a price, some customers see the old price in the list and pay the new one. The business accepts a delay of at most a few seconds. What do you change?

### Solution

1. Delete the keys of the product and of the lists that contain it, right after the change is committed in the database.
2. Keep a shorter TTL, for example 60 seconds, as a safety net for deletes that fail.
3. The order itself never trusts the cache. The checkout reads the price from the database, and if it differs from the one shown, it asks the customer to confirm.

The third point matters most. A cache may show, but it may not decide about money.

### Key points

- Cache-aside asks the cache, then the database, and stores the answer with a TTL.
- After a write, delete the key instead of updating it.
- Protect against stampedes, equal expiry times and repeated misses.
- A cache may be lost at any time, so the app must work without it.

### Questions

Question: Explain the cache-aside pattern and its weakness.
Answer: The application looks into the cache, loads from the database on a miss and stores the result with a TTL. Only requested data is cached, and a failing cache does not lose data. The weaknesses are a slower first request and old data until the key expires or is deleted.

Question: What is a cache stampede, and how do you prevent it?
Answer: When a popular key expires, many requests miss at once and all load it from the database. Prevent it with a short lock so that one request loads the value, by renewing popular keys early, and by adding a random part to expiry times.

Question: When do you use Memcached and when Valkey or Redis?
Answer: Memcached for a plain, simple cache of small values that uses several cores per node. Valkey or Redis for almost everything else: replicas and failover, rich data types, counters, locks, and publish and subscribe.

Question: The cache is full and Evictions are rising. What do you do?
Answer: Check the hit rate first. If it is still good, eviction of unused keys may be harmless. Otherwise add memory or shards, lower TTLs, stop caching large or seldom used values, and make sure that the policy evicts any key by last use.
