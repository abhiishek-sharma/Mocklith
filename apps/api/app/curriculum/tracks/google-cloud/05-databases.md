---
title: Databases and BigQuery
level: intermediate
---

## Cloud SQL, AlloyDB and Spanner: relational databases
Most apps need tables, transactions and SQL. You could install PostgreSQL on a machine, but then patches, backups and the failover at three in the morning are yours. Google Cloud offers three managed relational services. They differ in how far they grow and how much they ask of you.

| Service | Engine | Writes scale | Take it when |
|---|---|---|---|
| Cloud SQL | PostgreSQL, MySQL, SQL Server | up to one large machine | normal apps |
| AlloyDB | compatible with PostgreSQL | up to one large machine, reads much further | heavy PostgreSQL load, also with analysis |
| Spanner | Google's own, with SQL | over many machines and regions | one writing machine is not enough, or several regions must be consistent |

Start with Cloud SQL. It carries more load than most people think, if the queries have good indexes.

### Cloud SQL in production

```bash
gcloud sql instances create shop-db \
  --database-version=POSTGRES_17 --edition=enterprise \
  --region=europe-west1 --availability-type=REGIONAL \
  --tier=db-custom-4-16384 --storage-auto-increase \
  --network=shop --no-assign-ip \
  --enable-point-in-time-recovery --backup-start-time=02:00 \
  --database-flags=cloudsql.iam_authentication=on \
  --maintenance-window-day=SUN --maintenance-window-hour=4 \
  --deletion-protection
```

- `REGIONAL` keeps a **standby** in another zone. Each write goes to disks in both zones before it is confirmed. If the machine or the zone fails, the standby takes over with the same address, usually in about a minute. Open connections break.
- The standby **cannot be read**. For more reads, add **read replicas**. They copy asynchronously, so they can be behind.
- **Point-in-time recovery** restores to a moment in the last days. It always makes a **new** instance.
- Storage grows by itself, and it can never shrink.

A replica in **another region** is your protection against the loss of a region. You promote it by hand, and the last seconds can be missing.

### Connecting

The safest ways are the **Cloud SQL Auth Proxy**, a small program next to your app, or the **language connectors**, which are libraries. Both encrypt, check with IAM who may connect, and need no lists of allowed addresses. They need the role `roles/cloudsql.client`. They do **not** create a network path: if the database has only a private address, your program must be in a network that reaches it.

With **IAM database authentication**, a service account is a database user, and no password exists:

```python
import sqlalchemy
from google.cloud.sql.connector import Connector

connector = Connector(ip_type="PRIVATE", refresh_strategy="LAZY")


def connect():
    return connector.connect(
        "shop-prod-4821:europe-west1:shop-db",
        "pg8000",
        user="web@shop-prod-4821.iam",
        db="shop",
        enable_iam_auth=True,
    )


pool = sqlalchemy.create_engine(
    "postgresql+pg8000://", creator=connect, pool_size=5, max_overflow=0
)
```

The first string is the **connection name**: project, region, instance. The user is the service account without the ending `.gserviceaccount.com`. The account must be created as a user of the instance, and it still needs rights on the tables.

### Counting connections

Each open connection of PostgreSQL costs memory. With Cloud Run, the number grows quickly:

```python
def connections(instances, pool, services=1):
    return instances * pool * services


limit = 400
for instances in (10, 50, 100):
    used = connections(instances, pool=5)
    print(instances, used, "ok" if used < limit * 0.8 else "too many")
```

Output:
```text
10 50 ok
50 250 ok
100 500 too many
```

So limit the instances of the app, keep pools small, and for more use a **connection pooler** such as PgBouncer between. Cloud SQL offers a managed one for its higher editions.

### AlloyDB

AlloyDB separates computing from a storage that is spread over zones. A primary writes, and a **read pool** of several machines reads the same storage with very little delay. A **columnar engine** keeps chosen columns in memory for analysis. It is made for large PostgreSQL systems that reach the limit of Cloud SQL. Your drivers and SQL stay the same.

### Spanner

**Spanner** spreads a table over many machines and keeps full transactions with strong consistency, even around the world. It uses very exact clocks in Google's data centers for this. You choose a capacity in **nodes** or **processing units**, and more of them bring more throughput.

Rows are stored in the order of the primary key, and ranges of keys, called **splits**, are divided over machines. So a key that always grows, such as a date or a counter, sends all new rows to **one** machine. This is a **hotspot**. Use a random UUID, or put a field with many different values first.

```sql
CREATE TABLE Customers (
  CustomerId STRING(36) NOT NULL,
  Name STRING(200)
) PRIMARY KEY (CustomerId);

CREATE TABLE Orders (
  CustomerId STRING(36) NOT NULL,
  OrderId STRING(36) NOT NULL,
  Total NUMERIC
) PRIMARY KEY (CustomerId, OrderId),
  INTERLEAVE IN PARENT Customers ON DELETE CASCADE;
```

`INTERLEAVE IN PARENT` stores the orders of a customer directly beside the customer, so reading both together is quick. For reports, a **stale read** that accepts data some seconds old costs less, because any copy can answer.

Spanner also has a dialect of PostgreSQL. Moving an old system to it is still work, because keys and some features differ.

### Exercise

A shop with 3,000 orders per day on Cloud SQL is slow at noon. The processor is at 95 percent. A colleague proposes a move to Spanner. What do you answer, and what do you do?

### Solution

Three thousand orders per day are one write every half minute. The problem is not the writing capacity, so Spanner solves nothing here. Open **Query Insights** in Cloud SQL and look for the queries with the largest total time. Probably one of them reads a whole table for a list or a search. Add an index and check the plan with `EXPLAIN ANALYZE`. If many equal reads remain, use a cache or a read replica. Only then choose a larger machine.

### Key points

- Cloud SQL fits most apps, and AlloyDB and Spanner are for special size.
- The standby is for failover and cannot be read, and replicas are for reading.
- Connect with the Auth Proxy or a connector, and IAM users in place of passwords.
- Growing keys create hotspots in Spanner.

### Questions

Question: What is the difference between a standby and a read replica in Cloud SQL?
Answer: The standby in another zone gets each write at once and takes over by itself in a failure, but it cannot be read. A read replica is copied asynchronously, serves reads and can be a little behind. It must be promoted by hand to become a primary.

Question: What does the Cloud SQL Auth Proxy do, and what does it not do?
Answer: It encrypts the connection and checks with IAM that the caller may connect, so I need no allowed addresses or certificates of my own. It does not provide a network path to a private address, and it does not replace the rights inside the database.

Question: When would you choose Spanner over Cloud SQL?
Answer: When the writes are more than one machine can do, or when users in several regions need strong consistency and very high availability. For normal sizes, Cloud SQL is simpler and cheaper. With Spanner I must also design the keys against hotspots.

Question: Your service on Cloud Run gets "too many connections" from the database at peak times. What do you change?
Answer: I calculate the maximum instances times the pool size and compare it with the limit. Then I lower the pool and the maximum number of instances, raise the concurrency per instance so that fewer are needed, and add a pooler such as PgBouncer if that is not enough.

## Firestore, Bigtable and Memorystore
Not all data fits well into tables. A chat app wants live updates on phones. A network of sensors writes a million values per minute. A shop wants its hottest data in memory. For these cases there are three special services.

### Firestore: documents with live updates

**Firestore** stores **documents**, which are small sets of fields up to 1 MiB, in **collections**. A document can have collections below it, for example `rooms/r7/messages/m1`. It needs no servers to size, and clients can **listen**: when a document changes, every listening phone gets the new state.

```python
from google.cloud import firestore

db = firestore.Client()


@firestore.transactional
def reserve(transaction, reference, wanted):
    stock = reference.get(transaction=transaction).get("stock")
    if stock < wanted:
        return False
    transaction.update(reference, {"stock": stock - wanted})
    return True


item = db.collection("items").document("tea-01")
print(reserve(db.transaction(), item, 2))

orders = db.collection("orders")
query = (
    orders.where(filter=firestore.FieldFilter("customer", "==", "c-77"))
    .order_by("created", direction=firestore.Query.DESCENDING)
    .limit(20)
)
```

The transaction reads and writes as one unit. If somebody else changes the document in between, the function runs again, so it must not send mails or do other things outside.

How it thinks:

- You pay for each document that is read, written or deleted, plus storage. A list of 1,000 documents is 1,000 reads.
- **Every query uses an index**, so its speed depends on the size of the result and not of the collection. Single fields are indexed by themselves. A query with several fields, like the one above, needs a **composite index**. If it is missing, the error contains a link that creates it.
- There are no joins as in SQL. You store data the way you read it, and sometimes twice.
- One document should not be changed much more than once per second for long. For a counter with many writers, spread it over several documents and add them up.
- Document IDs that grow, such as dates, create a hotspot. Let Firestore make random ones.

Phones and browsers can use Firestore directly, without your server. Then **security rules** protect the data, not IAM:

```text
match /orders/{order} {
  allow read: if request.auth.uid == resource.data.customer;
  allow create: if request.auth.uid == request.resource.data.customer;
}
```

A rule such as `allow read, write: if true` opens the database to the world. This is a frequent cause of leaks. Server libraries ignore these rules and use IAM.

### Bigtable: huge numbers of small rows

**Bigtable** is for very large amounts with simple access: sensor data, events, profiles. A table has **one key** per row, and rows are sorted by it. Columns belong to **column families**, and each cell can keep several versions with times. There is no query language for joins, though simple SQL reads exist.

All depends on the **row key**, because only three quick ways to read exist: one key, a range of keys, or a prefix.

```python
def key(device, minute, newest_first=10_000_000):
    return f"{device}#{newest_first - minute:08d}"


rows = sorted(key(d, m) for d in ("d2", "d1") for m in (100, 101, 102))
for row in rows:
    print(row)
```

Output:
```text
d1#09999898
d1#09999899
d1#09999900
d2#09999898
d2#09999899
d2#09999900
```

The device comes first, so writes of many devices are spread. The time is turned around, so the **newest** row of a device stands first, and "the last ten values of d1" is a short read. A key that begins with the time would send all writes to one machine.

You pay for **nodes**, also when nothing happens. With several clusters in different zones or regions, Bigtable copies data between them, and reads from another cluster can be a little old. Below about a terabyte or a few thousand requests per second, another database is usually the better choice.

### Memorystore: data in memory

**Memorystore** runs **Valkey** or **Redis** for you. Use it for a cache, sessions, counters for limits and rankings. The usual pattern is **cache-aside**: ask the cache, on a miss ask the database and store the answer with an end time.

Three rules save you trouble. The app must work when the cache is empty, only slower. Each key has an end time. And no data lives **only** in the cache, unless you can lose it. The basic tier has one machine and is empty after a failure. For production, take a type with copies in several zones. It has only private addresses, so your app needs a way into the network.

### Choosing among all databases

| You need | Take |
|---|---|
| Tables, transactions, normal size | Cloud SQL |
| The same with much more load | AlloyDB |
| Relational beyond one machine, several regions | Spanner |
| Documents, mobile apps, live updates | Firestore |
| Very many simple reads and writes by key | Bigtable |
| Answers in under a millisecond, data may be lost | Memorystore |
| Reports over billions of rows | BigQuery |

It is normal to use two of them. Do not use five.

### Exercise

A company collects one value per minute from 200,000 electricity meters. An app shows a customer the last 24 hours of their meter. Once a month, an analyst compares all meters. Choose the stores and the key.

### Solution

200,000 values per minute are about 3,300 writes per second, all small and simple. Bigtable fits, with the key `meter#reversed-time`. The screen of the customer is a read of 1,440 neighboring rows. The analyst does not use Bigtable. The same events go through Pub/Sub into BigQuery as well, partitioned by day and clustered by meter. An alternative for the first part is a partitioned table in Cloud SQL, but at about 100 billion rows per year it would soon be too much.

### Key points

- Firestore charges per document read and needs an index for each kind of query.
- Security rules protect Firestore when clients use it directly.
- In Bigtable, the row key decides everything, and it must not begin with the time.
- A cache may vanish at any time, and the app must live with it.

### Questions

Question: Why is a timestamp at the start of a row key a problem in Bigtable or Spanner?
Answer: Rows are stored in key order, so all new rows land next to each other on the same machine. That machine is overloaded while the others are idle. The key should begin with something that spreads the writes, such as a device ID, and the time comes after it.

Question: How is a query in Firestore different from one in SQL?
Answer: Each query is answered from an index, so its speed depends on the number of results and not on the size of the collection. There are no general joins, and combined conditions need a composite index. So I model the data after the screens that read it and accept some copies.

Question: Your Firestore counter for likes fails at busy times. Why, and what helps?
Answer: All users write to the same document, and a single document supports only a low steady rate of writes, so transactions collide. I use a sharded counter: write to one of several documents by chance and add them up when reading, or collect the events and write the sum once per second.

Question: When is Bigtable the wrong choice?
Answer: For small data, for questions with many different filters, for joins and for transactions over several rows. It costs a constant amount for its nodes and only answers well by key or key range. Cloud SQL, Firestore or BigQuery fits those cases better.

## BigQuery: storage, queries and the bytes you read
A manager asks how sales per product changed over three years. On the running database, this query takes ten minutes and slows the shop. **BigQuery** is a separate place for such questions. It is a **data warehouse**: it reads billions of rows in seconds, and you manage no servers.

### How it works

It keeps data **by column** and not by row. A query over two columns reads only these two. Storage and computing are separate. The computing is measured in **slots**, which are units of processing, and a large query uses hundreds of them for some seconds.

Tables live in **data sets**, and a data set has a **location** that you cannot change. A query cannot join data from different locations.

### Two ways to pay

- **On demand**: by the bytes that a query **reads**, not by its result.
- **Capacity**: you pay for slots over time, with autoscaling. This is for companies with much and steady use.

So with the first way, the art is to read less.

```sql
CREATE TABLE shop.events (
  event_time TIMESTAMP NOT NULL,
  customer_id STRING,
  event_name STRING,
  amount NUMERIC
)
PARTITION BY DATE(event_time)
CLUSTER BY customer_id, event_name
OPTIONS (require_partition_filter = TRUE, partition_expiration_days = 1095);

SELECT event_name, COUNT(*) AS total
FROM shop.events
WHERE event_time >= TIMESTAMP '2026-03-01'
  AND event_time < TIMESTAMP '2026-03-02'
  AND customer_id = 'c-1042'
GROUP BY event_name;
```

- **Partitioning** cuts the table into days. The filter on `event_time` skips all other days.
- **Clustering** sorts the data inside each day by up to four columns. A filter on the first of them reads only some blocks. The order counts, as in an index: a filter on `event_name` alone helps little.
- `require_partition_filter` refuses queries that forget the filter.

How much this saves, as rough arithmetic:

```python
table = {"event_time": 8, "customer_id": 12, "event_name": 14, "payload": 900}
rows = 2_000_000_000
days = 1000


def gigabytes(columns, share=1.0):
    return round(rows * share * sum(table[c] for c in columns) / 1e9, 2)


print(gigabytes(table))
print(gigabytes(["event_time", "event_name"]))
print(gigabytes(["event_time", "event_name"], share=1 / days))
```

Output:
```text
1868.0
44.0
0.04
```

The first number is `SELECT *`. Naming two columns saves 97 percent, and one day out of 1,000 saves the rest.

### Before you run it

```bash
bq query --use_legacy_sql=false --dry_run \
  'SELECT event_name FROM shop.events
   WHERE event_time >= TIMESTAMP "2026-03-01"'
bq query --use_legacy_sql=false --maximum_bytes_billed=10000000000 \
  'SELECT COUNT(*) FROM shop.events
   WHERE event_time >= TIMESTAMP "2026-03-01"'
```

A **dry run** shows the bytes and costs nothing. The second flag stops a query that would read more than 10 GB. You can also set a daily limit per user or project.

`LIMIT 10` does **not** make a query on an ordinary table cheaper. The columns are read, and only then the result is cut. To look at a table, use the preview in the console, which is free. The same query twice in 24 hours can come from the **result cache** at no charge, if the tables did not change.

### Bringing data in

| Way | For |
|---|---|
| Load job from Cloud Storage | large files, at intervals |
| Storage Write API | rows in seconds |
| Pub/Sub subscription to BigQuery | events without your own code |
| Datastream | changes from a running database |
| External table, BigLake | files that stay in Cloud Storage |

Prefer **Parquet** or **Avro** files over CSV. They know their types and are read faster.

### Nested data

An order has several lines. In BigQuery, you may keep them inside the order as an **array of records**, and no join is needed:

```sql
SELECT o.order_id, line.sku, line.quantity
FROM shop.orders AS o, UNNEST(o.lines) AS line
WHERE o.order_date = DATE '2026-03-01' AND line.quantity >= 10;
```

`UNNEST` makes one row for each element of the array.

### Changing data

BigQuery is made for reading and adding, not for changing single rows all day. Collect changes and use one `MERGE`:

```sql
MERGE shop.customers AS target
USING shop.customers_new AS source
ON target.customer_id = source.customer_id
WHEN MATCHED THEN UPDATE SET name = source.name
WHEN NOT MATCHED THEN INSERT (customer_id, name)
  VALUES (source.customer_id, source.name);
```

With **time travel**, you see a table as it was up to seven days ago: `FROM shop.customers FOR SYSTEM_TIME AS OF TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 HOUR)`. This saves you after a wrong `DELETE`.

### Who may see what

Rights are given on data sets or tables. A user needs two: to **read the data** (`roles/bigquery.dataViewer`) and to **run queries** (`roles/bigquery.jobUser` on a project). With an **authorized view**, people see a view without having rights on the tables behind it. **Row-level policies** and **policy tags** on columns hide a part of the data.

### When a query is slow

Look at the **execution details**. A stage that waits for a few very large pieces shows **data skew**: one key has a large share of the rows. Filter before you join, join on fields with equal types, put the largest table first, and store partial results. A view that is calculated in advance, a **materialized view**, helps for sums that are asked all the time.

### Exercise

A dashboard for 50 people refreshes every five minutes and runs `SELECT * FROM shop.events WHERE DATE(event_time) = CURRENT_DATE()` for each of them. The bill explodes. Name four improvements in order of effect.

### Solution

1. Do not read the raw events. A scheduled query or a materialized view keeps a small table with sums per hour, and the dashboard reads this one.
2. Name the columns in place of `*`.
3. Let all viewers share one result: the dashboard asks once and caches it, or uses **BI Engine**, which keeps data in memory.
4. Refresh every 15 or 30 minutes if nobody decides anything within five.

Afterwards, set `maximum_bytes_billed` for the account of the dashboard, so that a mistake cannot get expensive again.

### Key points

- On demand, you pay for the bytes that are read, so name columns and filter by partition.
- Clustering works from the first column on.
- `LIMIT` does not lower the cost of an ordinary query, and a dry run shows it in advance.
- A user needs rights on the data and the right to run jobs.

### Questions

Question: A colleague adds LIMIT 100 to an on-demand query over a large table to save money, and the cost stays the same. Why, and what would help?
Answer: LIMIT cuts the result after the data was read, and the price depends on the bytes read. Selecting only the needed columns, filtering on the partition column and clustering by common filter columns reduces them. A dry run shows the effect before the query runs.

Question: What is the difference between partitioning and clustering?
Answer: Partitioning divides a table into parts by one date, time or integer column, and a filter skips whole parts, with an exact estimate in advance. Clustering sorts the data by up to four columns and skips blocks, and its effect depends on the data. They are often used together: partition by day, cluster by customer.

Question: Why is BigQuery not a good database behind a web shop?
Answer: It is made for reading many rows, not for thousands of small reads and writes per second. Each query has a start time of some hundred milliseconds or more, and frequent changes of single rows are slow. The shop writes to Cloud SQL, and the data is copied to BigQuery for reports.

Question: Someone deleted rows from a BigQuery table by mistake yesterday. What can you do?
Answer: Use time travel. I select the table with FOR SYSTEM_TIME AS OF a moment before the mistake and write the rows to a new table or merge them back. This works for up to seven days by default. For longer protection, I create table snapshots.
