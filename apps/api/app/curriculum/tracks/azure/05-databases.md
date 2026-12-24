---
title: Databases and caches
level: intermediate
---

## Azure SQL, PostgreSQL and other relational databases
You could install a database on a virtual machine. Then backups, patches, failover and disk space are your work, also at night. A **managed database** gives you the same engine and takes this work away. You keep the tables, the queries, the access rules and the bill.

### The choices

| Service | What it is | Take it when |
|---|---|---|
| Azure SQL Database | one database, SQL Server engine | new apps |
| Azure SQL Managed Instance | nearly a whole SQL Server | you move an old system that uses jobs or queries across databases |
| SQL Server on a VM | everything is yours | you need a feature or version that the others lack |
| Azure Database for PostgreSQL | community PostgreSQL | new or moved PostgreSQL apps |
| Azure Database for MySQL | community MySQL | MySQL apps |

The current deployment of PostgreSQL and MySQL is called **Flexible Server**.

### Sizes of Azure SQL Database

You buy it in one of two ways. **DTU** is a mix of processor, memory and disk in one number, and simple. **vCore** lets you choose the processors yourself. With vCore there are three tiers:

- **General Purpose**: data lies on remote storage. Good for most systems.
- **Business Critical**: data lies on fast local disks on several copies. Low delay, quick failover, and one copy that you can read from.
- **Hyperscale**: storage is separate from computing and grows very large. Backups and restores are fast, because they work with snapshots.

**Serverless** is a way to run a database that adapts its processors to the load, and it can pause when nobody uses it. The first connection after a pause fails or waits up to about a minute, so it is good for tests and rare use.

An **elastic pool** shares resources between many databases. It fits software for many customers, each with their own small database and busy at different times.

```bash
az sql server create --name sql-orders-prod \
  --resource-group rg-orders-prod --location westeurope \
  --enable-ad-only-auth --external-admin-principal-type Group \
  --external-admin-name "sql-admins" --external-admin-sid "$GROUP_ID"
az sql db create --name orders --server sql-orders-prod \
  --resource-group rg-orders-prod --edition GeneralPurpose \
  --family Gen5 --capacity 4 --zone-redundant true \
  --backup-storage-redundancy Geo
```

The **logical server** is only a name with sign-in and firewall settings. It has no machine that you could reach. `--enable-ad-only-auth` switches passwords off, so only Entra identities may sign in.

### Access without a password

A managed identity becomes a user in the database. An administrator connects with an Entra account and runs:

```sql
CREATE USER [app-orders-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [app-orders-prod];
ALTER ROLE db_datawriter ADD MEMBER [app-orders-prod];
```

The role `SQL DB Contributor` in Azure RBAC only manages the resource. It does not open the tables. That is the control plane and the data plane again.

### Staying available

- **Zone redundancy** keeps a second copy ready in another zone. A failover takes seconds, and open connections break.
- A **failover group** copies databases to another region, asynchronously, and gives you two names that stay the same: one for writing and one for reading. After a failover, the names point to the other side, and the app needs no change.
- For PostgreSQL, **high availability** keeps a standby in the same or another zone. The standby cannot be read. For reading, create **read replicas**.

### Your code must expect breaks

During a failover or a patch, connections are cut for a moment. This is normal, and error 40613 from Azure SQL ("database is not currently available") is an example. Try again a few times with growing pauses:

```python
import random


def pauses(tries, base=0.5, limit=8.0, rng=random.Random(7)):
    for attempt in range(tries):
        full = min(limit, base * 2 ** attempt)
        yield round(full / 2 + rng.random() * full / 2, 2)


print([min(8.0, 0.5 * 2 ** n) for n in range(6)])
print(all(0.25 <= pause <= 8.0 for pause in pauses(6)))
```

Output:
```text
[0.5, 1.0, 2.0, 4.0, 8.0, 8.0]
True
```

The random part, called **jitter**, keeps a hundred copies of your app from knocking at the same moment. Repeat only whole transactions, and think about a commit whose answer was lost: it may have worked.

### Too many connections

PostgreSQL starts a process for each connection. Fifty app copies with pools of 20 make 1,000 connections, and a small server gives up. Flexible Server has **PgBouncer** built in. It listens on port 6432 and shares few real connections among many clients. In its transaction mode, features that live in the session, such as session variables and `LISTEN`, do not work.

### Backups

Backups are automatic. You can restore to any second in the last days, 7 by default and up to 35. This is **point in time restore**, and it always creates a **new** database. You then change the name or copy the missing rows back. For Azure SQL, **long-term retention** keeps weekly, monthly and yearly backups for up to ten years. If you delete the logical server, its normal backups go with it.

### Finding slow queries

**Query Store** in Azure SQL remembers the queries, their plans and their times. "Query Performance Insight" shows the heaviest ones. For PostgreSQL there is a similar store, and the extension `pg_stat_statements`. A bigger machine is the second step. A missing index is the first.

### Exercise

At 14:20 somebody runs a wrong `UPDATE` on the table `prices`, and at 15:00 it is noticed. Orders continue to arrive. How do you repair it?

### Solution

Do not restore over the running database, since the orders after 14:20 would be lost. Restore to 14:19 as a **new** database, `orders-restore`. Compare the table `prices` in both, copy the correct values back in one transaction, and keep changes that people made on purpose since then. Then check which orders used wrong prices between 14:20 and 15:00. Delete the restored database at the end. For the future, remove direct write access for people in production.

### Key points

- Azure SQL Database is for new apps, and Managed Instance is for moving old SQL Servers.
- Zone redundancy protects in the region, and a failover group protects against the loss of a region.
- A restore always creates a new database.
- Apps must repeat work after short breaks and limit their connections.

### Questions

Question: When do you choose Azure SQL Managed Instance over Azure SQL Database?
Answer: When an existing SQL Server system uses features of the whole server, such as SQL Agent jobs, queries across databases or CLR code, and should move with few changes. For new apps, SQL Database is simpler, offers serverless and Hyperscale, and needs less management.

Question: What does a failover group add to geo-replication?
Answer: It groups databases and gives a read-write name and a read-only name that follow the primary. After a failover, the app keeps its connection string. The copying is asynchronous, so the last few transactions can be lost in an unplanned failover.

Question: Your app shows short database errors a few times per month at night. What is it, and what do you do?
Answer: Probably planned maintenance or a failover, which cuts connections for some seconds. The app needs retries with growing, random pauses around whole transactions. I can also choose a maintenance window, and zone redundancy shortens the break.

Question: How does an app sign in to Azure SQL without a password?
Answer: Turn on a managed identity, create a database user for it with CREATE USER ... FROM EXTERNAL PROVIDER, and give it only the needed database roles. The driver gets an Entra token. Then Entra-only authentication can be switched on for the server.

## Cosmos DB: partitions, consistency and caching with Redis
A relational database usually writes on one machine. That is enough for most systems. Some need more: millions of small reads and writes, answers in a few milliseconds, users on several continents. **Azure Cosmos DB** is made for this. It stores JSON documents and spreads them over many machines. It pays for this with less freedom in queries.

### Items, containers and partitions

An **item** is a JSON document of up to 2 MB. Items live in a **container**. When you create the container, you choose a **partition key**, a field whose value decides where the item is stored. All items with the same value form one **logical partition**, which can hold up to 20 GB.

```json
{
  "id": "order-1042",
  "customerId": "c-77",
  "status": "paid",
  "lines": [{ "sku": "tea-01", "quantity": 2 }],
  "total": 18.4
}
```

Here `/customerId` is a good key. It has many different values, and the most frequent question, "all orders of this customer", needs only one partition. You cannot change the key later without copying the data into a new container.

This model shows why the choice matters:

```python
from collections import Counter


def place(key, machines=4):
    return sum(key.encode()) % machines


orders = [("2026-03-01", f"c-{number}") for number in range(1000)]
by_date = Counter(place(date) for date, _ in orders)
by_customer = Counter(place(customer) for _, customer in orders)
print(sorted(by_date.values()))
print(sorted(by_customer.values()))
```

Output:
```text
[1000]
[249, 249, 251, 251]
```

With the date as the key, all writes of a day hit one machine, and three are idle. This is a **hot partition**. If no single field is good, build one, such as `customerId` plus the month, or use **hierarchical keys** with up to three levels.

### Request units

Everything you do costs **request units** (RU). Reading one item of 1 KB by its ID and key costs 1 RU, the cheapest action there is. Writing it costs about five times as much. A query that must ask all partitions can cost hundreds.

You give the container a number of RU per second, and it is divided evenly among the machines behind it. If one partition uses more than its share, you get status **429**, although the whole container is half idle.

| Mode | Fits |
|---|---|
| Provisioned | steady load |
| Autoscale | changing load, moves between 10 percent and the maximum |
| Serverless | small and rare use |

The client libraries wait and repeat after a 429. A few are fine. Many mean a hot partition, expensive queries, or too few RU, in this order of likelihood. Each answer carries its price in the header `x-ms-request-charge`, so look at it while you develop.

Cosmos DB indexes every field by default. If you write much and query by few fields, limit the **indexing policy** and save RU on each write.

### Five levels of consistency

When data has copies, a reader may see an old one. You choose how much:

| Level | A reader sees |
|---|---|
| Strong | always the newest write |
| Bounded staleness | at most some versions or seconds behind |
| Session | its own writes at once, others a little later |
| Consistent prefix | no wrong order of writes, but maybe old data |
| Eventual | anything that existed, in any order |

**Session** is the default and right for most apps: a user who saves a form sees the change. Strong and bounded staleness cost twice the RU for reads, and strong adds waiting for writes between regions. Strong is not possible when several regions accept writes.

The session is tied to a token. If two copies of your web server serve one user, pass the token along, or the second copy may show old data.

### Safe changes

- **ETag**: send `If-Match` with your update, and it fails with 412 if somebody changed the item.
- **Transactional batch**: several changes, all or nothing, but only inside **one** logical partition.
- **Change feed**: a log of all new and changed items. A function can read it and fill a second container with another key, a search index or a cache.
- **Time to live** deletes items after a number of seconds.

For relations across many items, reports or free questions, use a relational database, or copy the data to an analysis system.

### Redis in front

A **cache** keeps answers in memory. **Azure Managed Redis** is the current service, and the older Azure Cache for Redis is on its way out. The common pattern is **cache-aside**: look in the cache, on a miss read the database and store the result with an expiry.

Think about three questions. How old may the data be? That gives the expiry. What happens when the cache is empty or down? The app must still work, more slowly. And what happens when a popular entry expires and a thousand requests go to the database at once? Let one of them load it while the others wait, and add a random part to the expiry.

Do not put a cache in front of a slow query that only lacks an index.

### Exercise

A chat app stores messages. The most frequent request is "the last 50 messages of this room". A few rooms are very busy, and rooms live for years. Choose a partition key and say what could go wrong.

### Solution

`/roomId` fits the question, since one partition has the answer. Two dangers: a busy room could pass 20 GB in some years, or more requests than one machine serves. So use a hierarchical key of `roomId` and `month`, or a built value such as `room-9|2026-03`. Then "the last 50" reads the current month, and sometimes the month before. A time to live removes old messages if the product allows it.

### Key points

- The partition key decides how data and load are spread, and it cannot be changed.
- 429 with free capacity means a hot partition.
- Session consistency lets a client read its own writes and is right for most apps.
- Transactions work only inside one logical partition.

### Questions

Question: Why is the current date a poor partition key for an orders container that receives constant writes?
Answer: All writes of a day go to one partition, so it reaches its limit and returns 429 while the others are idle. A key with many values that common queries also use, such as the customer ID, spreads the load.

Question: Which consistency level does Cosmos DB use by default, and when would you change it?
Answer: Session. A client sees its own writes in order, which is what users expect. I would choose strong only for data where any reader must see the newest value, and accept double read cost and slower writes. For counters or feeds where old data is harmless, eventual is cheaper.

Question: A container uses 40 percent of its request units but returns many 429 errors. What is going on?
Answer: Throughput is divided over the physical partitions, and one of them receives most of the requests. The metric for normalized RU consumption per partition shows it. I would find the hot key value and spread it with a better or hierarchical key, or cache the hot item, since only adding RU is expensive.

Question: How do you keep a second view of the data, for example orders by product, up to date in Cosmos DB?
Answer: Read the change feed with a function and write the items to a second container with the product as the partition key. The view is slightly behind, and the function must be idempotent, because it can see a change twice.
