---
title: First steps with nodes, keys and CQL
level: basic
---

## A database without a main node
Most relational databases have one main server that takes all writes. If it fails, somebody or some program must promote a copy, and writes stop for that time. If the load outgrows that server, you buy a larger one, until there is no larger one. **Apache Cassandra** was built for the case where neither is acceptable: very many writes, data on many servers, and no pause when one of them dies.

### Every node is equal

A Cassandra **cluster** is a group of nodes that all do the same work. There is no leader. Your program can send a request to any node, and that node becomes the **coordinator** for this request: it finds the nodes that hold the data, asks them, and answers you. The nodes tell each other once a second who is alive, with a protocol called **gossip**.

Each piece of data is kept on several nodes, usually three. These copies are **replicas**. When one node is down, the other two answer. More nodes give more space and more throughput in nearly equal steps, because the data is spread again over all of them.

### What you give up

This design has a price, and you should know it before you choose Cassandra.

| You get | You give up |
|---|---|
| writes continue when a node or data center fails | joins between tables |
| more nodes give more throughput | free filtering on any column |
| fast writes, fast reads by key | transactions over any rows, foreign keys |
| copies in several regions | always seeing the newest value, unless you ask for it |

The most important line is the second. In a relational database you design tables first and write queries later. In Cassandra you must know the queries first, since a table answers only the questions that its key allows. If your questions are not known yet, begin with a relational database.

Good uses are messages, sensor values, activity feeds, session data, order history and time series with a known way of reading. Poor uses are reports with changing conditions, small data sets, work queues, and money transfers over many accounts.

### Starting one node

```bash
docker run --name cass -p 127.0.0.1:9042:9042 -d cassandra:5.0
docker logs -f cass
docker exec -it cass cqlsh
```

The start takes a minute or so. Wait until the log says that the server is listening for CQL clients. **cqlsh** is the command line client, and **CQL**, the Cassandra Query Language, looks like SQL. Port 9042 is for clients, and nodes talk to each other on port 7000.

```sql
CREATE KEYSPACE shop WITH replication = {
  'class': 'NetworkTopologyStrategy', 'datacenter1': 1
};
USE shop;

CREATE TABLE users (
  user_id uuid PRIMARY KEY,
  name    text,
  city    text
);

INSERT INTO users (user_id, name, city)
VALUES (7b1c2f5e-0000-4000-8000-000000000001, 'Mina', 'Pune');

SELECT * FROM users;
```

The result is:

```text
 user_id                              | city | name
--------------------------------------+------+------
 7b1c2f5e-0000-4000-8000-000000000001 | Pune | Mina
```

A **keyspace** is a container for tables, and it sets how many replicas each piece of data has. With one node the number can only be 1. In production you write 3 for each data center. The strategy `SimpleStrategy` also exists, but it does not know about data centers, so use `NetworkTopologyStrategy` everywhere.

`SELECT *` without a condition reads the whole cluster. It is fine in an exercise and wrong in an application.

### Looking around

In cqlsh, `DESCRIBE KEYSPACES`, `DESCRIBE TABLES` and `DESCRIBE TABLE users` show what exists. `nodetool` is the tool for operators. `docker exec cass nodetool status` prints one line for each node. `UN` at the start means **up** and **normal**.

### Key points

- All nodes are equal, and any of them can coordinate a request.
- Data has several replicas, so the cluster keeps working when a node dies.
- There are no joins and no free filtering, so you must know your queries first.
- A keyspace holds tables and sets the number of replicas for each data center.

### Questions

Question: What does it mean that Cassandra has no single point of failure?
Answer: No node has a special role. Each piece of data is on several nodes, and any node can coordinate a request. If one fails, the others answer, and no new leader has to be elected before writes can go on.

Question: When is Cassandra a poor choice?
Answer: When the questions change often, when you need joins, reports or transactions over many rows, or when the data fits easily on one server. A relational database is then simpler and more flexible.

Question: What is a coordinator?
Answer: The node that received the client's request. It works out which replicas hold the data, sends them the request, waits for as many answers as the consistency level asks for, and replies. The next request may use another coordinator.

## Writing and reading with CQL
CQL looks so much like SQL that people expect it to behave like SQL. It does not, and the differences cause the first bugs.

### Insert and update do the same

```sql
CREATE TABLE products (
  sku        text PRIMARY KEY,
  name       text,
  price      decimal,
  updated_at timestamp
);

INSERT INTO products (sku, name, price) VALUES ('A1', 'Lamp', 20);
INSERT INTO products (sku, price) VALUES ('A1', 18);
UPDATE products SET name = 'Desk lamp' WHERE sku = 'B7';
SELECT sku, name, price FROM products;
```

The result is:

```text
 sku | name      | price
-----+-----------+-------
  A1 |      Lamp |    18
  B7 | Desk lamp |  null
```

The rows may come in another order, since nothing sorts them. No statement failed. The second `INSERT` did not complain about the existing key. It changed the price and left the name as it was. The `UPDATE` created a row that did not exist. Both are an **upsert**: write these column values for this key. Cassandra does not read before it writes, which makes writes fast, but it cannot tell you that a row already exists. If you need that check, add `IF NOT EXISTS`, which costs more and gets its own lesson.

### How a conflict is decided

Every value is stored with a **write timestamp** in microseconds. If two writes hit the same column, the one with the later timestamp wins. This rule is called **last write wins**. It works for each column alone:

```python
def merge(*versions):
    row = {}
    for version in versions:
        for column, (value, written_at) in version.items():
            if column not in row or written_at > row[column][1]:
                row[column] = (value, written_at)
    return {column: value for column, (value, _) in row.items()}


on_node_1 = {"name": ("Lamp", 100), "price": (20, 100)}
on_node_2 = {"price": (18, 250)}
on_node_3 = {"name": ("Old lamp", 90)}
print(merge(on_node_1, on_node_2, on_node_3))
```

Output:
```text
{'name': 'Lamp', 'price': 18}
```

The order in which the versions arrive does not matter. Replicas that saw the same writes end with the same row. The danger is wrong clocks: a server whose clock runs ahead wins against later writes. All nodes and clients need time synchronization. `SELECT WRITETIME(price) FROM products` shows the stored time.

### Types

| Type | Use |
|---|---|
| `text`, `int`, `bigint`, `boolean`, `double` | as in other databases |
| `decimal` | exact numbers, such as money |
| `timestamp`, `date`, `time` | points in time, stored in UTC |
| `uuid` | a unique id that needs no central counter |
| `timeuuid` | a unique id that contains a time and sorts by it |
| `blob`, `inet` | bytes, network addresses |
| `list`, `set`, `map` | small collections |

There is no automatic number for ids, because all nodes would have to agree on the next one. Programs use uuids. `uuid()` and `now()` create them in CQL, where `now()` gives a `timeuuid` and not a timestamp.

### Values that expire

```sql
INSERT INTO products (sku, name) VALUES ('T1', 'Test item') USING TTL 3600;
SELECT TTL(name) FROM products WHERE sku = 'T1';
ALTER TABLE products WITH default_time_to_live = 2592000;
```

A **TTL**, time to live, is a number of seconds after which the value disappears. It belongs to the values that were written and not to the row. If you update one column later without a TTL, that column stays, and the row remains with only that column.

### Deleting

```sql
DELETE price FROM products WHERE sku = 'A1';
DELETE FROM products WHERE sku = 'A1';
```

A delete does not remove data at once. It writes a marker called a **tombstone**, and the data goes later. Writing `null` into a column also creates one. So do not send `null` for columns that you do not know. Leave them out. This matters for speed, as you will see in the advanced part.

### Exercise

A row in `products` was written with `INSERT ... USING TTL 60` for all columns. After 30 seconds, `UPDATE products SET price = 5 WHERE sku = 'X'` runs. What does `SELECT * FROM products WHERE sku = 'X'` return after two minutes?

### Solution

The name has expired. The price was written without a TTL, so it stays, and the query returns one row with the price 5 and `null` for the other columns. If the whole row should live on or expire together, write all columns again with the same TTL.

### Key points

- INSERT and UPDATE are both upserts, and neither tells you whether the row existed.
- The latest timestamp wins for each column, so clocks must be right.
- A TTL belongs to the written values and not to the row.
- Deletes and nulls write tombstones.

### Questions

Question: What happens in Cassandra if you insert a row with a key that already exists?
Answer: There is no error. The given columns overwrite the old values, and other columns stay. Insert and update are the same operation, because Cassandra writes without reading first.

Question: Two clients update the same column at nearly the same time on different nodes. Which value stays?
Answer: The one with the higher write timestamp. Each replica keeps the timestamp with the value, so they all come to the same result. If the clocks are wrong, an older change can win.

Question: Why does Cassandra not offer auto increment ids?
Answer: All nodes would have to agree on the next number for each insert, which is slow and stops when nodes cannot reach each other. A uuid can be created anywhere without asking, so programs use those.

## The partition key and the token ring
A cluster has 30 nodes, and you ask for one user. How does Cassandra know which three nodes have it, without a central list? The answer is the **partition key**, the most important idea in this course.

### From key to node

The first part of the primary key is the partition key. Cassandra runs it through a hash function, called the **partitioner**, and gets a number, the **token**. The possible tokens form a ring, and each node owns some ranges of it. The row is stored on the node that owns the token, and on the next nodes along the ring for the other replicas.

```python
from bisect import bisect_left
from zlib import crc32

ring = [(1000, "n1"), (2000, "n2"), (3000, "n3"), (4000, "n4")]
tokens = [token for token, _ in ring]


def replicas(key, copies=3):
    token = crc32(key.encode()) % 4000
    start = bisect_left(tokens, token) % len(ring)
    return token, [ring[(start + i) % len(ring)][1] for i in range(copies)]


for user in ["mina", "omar", "lea"]:
    print(user, *replicas(user))
```

Output:
```text
mina 2378 ['n3', 'n4', 'n1']
omar 1100 ['n2', 'n3', 'n4']
lea 2234 ['n3', 'n4', 'n1']
```

Every node knows the ring, so any coordinator can do this calculation. A read by key therefore goes straight to the right nodes, whether there are 3 or 300. All rows with the same partition key have the same token, so they live together on the same nodes. Such a group of rows is a **partition**.

In a real cluster each node owns many small ranges, called **virtual nodes**, 16 by default since version 4.0. When a node joins, it takes a little from many others, and the work is spread.

### Why other conditions are refused

```sql
SELECT * FROM users WHERE city = 'Pune';
```

The answer is an error: "Cannot execute this query as it might involve data filtering and thus may have unpredictable performance." The hash of the partition key says nothing about the city. Matching rows can be anywhere, so every node would have to read all of its data. You can force it with `ALLOW FILTERING`. With 100 rows in a test it is fast. With 100 million rows it stops the cluster. Treat it as a sign that a table for this question is missing. The one harmless use is filtering inside a single partition that you also name.

The partition key takes only `=` and `IN`. A range such as `user_id > ...` is not possible, because the hash destroys the order. `IN` with many values makes one coordinator collect data from many nodes, so send separate queries in parallel from your program.

### Choosing a good partition key

A good key fulfills three wishes at the same time:

1. **It is known in the query.** You must have the value when you ask.
2. **It spreads the load.** There are many different values, and none gets most of the traffic. A country is bad: a few countries have nearly all rows. The nodes with those partitions work hard while others wait. This is a **hot partition**.
3. **It keeps partitions small.** A partition must not grow forever.

The partition key can have several columns, in inner brackets:

```sql
CREATE TABLE logins (
  user_id uuid,
  month   text,
  at      timestamp,
  ip      inet,
  PRIMARY KEY ((user_id, month), at)
);
```

The hash is computed from both columns, so you must give both in every query. `WHERE user_id = ...` alone is refused.

`SELECT token(user_id) FROM users` shows the token of a row. `nodetool getendpoints shop users <key>` lists the nodes that hold a key.

### Exercise

A game stores scores. There are 5 servers, 2 million players and 300 levels. The main question is "all scores of one player". Judge these partition keys: `server_id`, `player_id`, `(server_id, level)`.

### Solution

`player_id` fits. It is known in the question, there are millions of values, and one player has a limited number of scores. `server_id` gives five gigantic partitions. `(server_id, level)` gives 1,500 partitions that still grow with all players, and the query by player could not use them.

### Key points

- The hash of the partition key decides which nodes store a row, so a query needs the partition key.
- Rows with the same partition key form one partition and live on the same nodes.
- A good key is known in the query, has many values with even use, and keeps partitions limited.
- ALLOW FILTERING in application code means that a table is missing.

### Questions

Question: Why does Cassandra refuse a query that filters only by a normal column?
Answer: The column is not part of the partition key, so nothing tells the coordinator which nodes hold matching rows. It would have to scan the whole cluster. ALLOW FILTERING forces that, and an extra table or an index is the right solution.

Question: What are virtual nodes good for?
Answer: Each server owns many small token ranges and not one large one. When a server joins or fails, its ranges come from or go to many others, so the data and the work are spread evenly and the change is faster.

Question: A table uses the country as partition key. What problems do you expect?
Answer: There are few values, and some of them hold most of the rows. These partitions become huge and their replicas get most of the traffic, while other nodes have little to do. I would use a key with many values, such as the user, or add a bucket.

## Clustering columns and sorted rows
The partition key finds the place. The **clustering columns** come after it in the primary key and sort the rows inside the partition. They decide which ranges you can read, and in which order.

```sql
CREATE TABLE readings (
  sensor_id text,
  day       date,
  at        timestamp,
  value     double,
  PRIMARY KEY ((sensor_id, day), at)
) WITH CLUSTERING ORDER BY (at DESC);

SELECT at, value FROM readings
WHERE sensor_id = 'tank-4' AND day = '2026-03-01'
  AND at >= '2026-03-01 08:00+0000' AND at < '2026-03-01 09:00+0000';

SELECT at, value FROM readings
WHERE sensor_id = 'tank-4' AND day = '2026-03-01'
LIMIT 10;
```

The inner brackets hold the partition key, and `at` is the clustering column. On disk the rows of one sensor and day lie next to each other, sorted by time. So a range of one hour is one short piece to read. With the order `DESC`, the newest rows come first, and "the last 10 values" is the start of the partition.

### Uniqueness, and the silent overwrite

The whole primary key identifies a row. If two readings of a sensor have the same time in milliseconds, the second replaces the first without an error. If both must be kept, add a column that makes them different, such as a `timeuuid`:

```sql
PRIMARY KEY ((sensor_id, day), at, reading_id)
```

### The rule for conditions

With several clustering columns, the rows are sorted by the first, then by the second, and so on, like words in a dictionary. You may give conditions only from left to right, without a gap, and a range ends the list.

Take `PRIMARY KEY (customer_id, year, month, order_id)`:

| Condition besides `customer_id = ?` | Allowed? |
|---|---|
| `year = 2026` | yes |
| `year = 2026 AND month >= 3` | yes |
| `year = 2026 AND month = 3 AND order_id = 7` | yes |
| `month = 3` | no, the year is missing |
| `year >= 2025 AND month = 3` | no, a range came before the month |

The program shows the reason. Sorted data has a range in one piece only for the allowed forms.

```python
rows = sorted([(2025, 3), (2025, 7), (2026, 1), (2026, 3), (2026, 9)])


def positions(test):
    return [i for i, row in enumerate(rows) if test(*row)]


print("year = 2026:            ", positions(lambda y, m: y == 2026))
print("year = 2026, month >= 3:", positions(lambda y, m: y == 2026 and m >= 3))
print("month = 3:              ", positions(lambda y, m: m == 3))
```

Output:
```text
year = 2026:             [2, 3, 4]
year = 2026, month >= 3: [3, 4]
month = 3:               [0, 3]
```

The first two results are neighbors. The last one is scattered, and Cassandra would have to read the whole partition.

### Order

`ORDER BY` works only inside a partition and only with the clustering columns, in the defined order or in exactly the reverse. `ORDER BY value` is not possible. If you need another order, you need another table. Between partitions there is no useful order: rows come back by token.

### Groups and totals

`GROUP BY` works on the partition key and on clustering columns from left to right, with `COUNT`, `MIN`, `MAX`, `SUM` and `AVG`. Use it inside one partition. A `COUNT(*)` over a whole table reads everything and usually ends in a timeout.

### Static columns

A **static column** has one value for the whole partition. It suits facts about the partition key.

```sql
CREATE TABLE orders_by_customer (
  customer_id uuid,
  ordered_at  timestamp,
  order_id    uuid,
  name        text STATIC,
  total       decimal,
  PRIMARY KEY (customer_id, ordered_at, order_id)
) WITH CLUSTERING ORDER BY (ordered_at DESC, order_id ASC);
```

The name is stored once and is returned with every order of that customer.

### Exercise

Comments belong to an article. The page shows the newest 20 comments of one article, and people can delete one of their comments. Write the table and both statements.

### Solution

```sql
CREATE TABLE comments_by_article (
  article_id uuid,
  comment_id timeuuid,
  author     text,
  body       text,
  PRIMARY KEY (article_id, comment_id)
) WITH CLUSTERING ORDER BY (comment_id DESC);

SELECT comment_id, author, body FROM comments_by_article
WHERE article_id = ? LIMIT 20;

DELETE FROM comments_by_article WHERE article_id = ? AND comment_id = ?;
```

A `timeuuid` sorts by time and is unique, so two comments in the same millisecond do not overwrite each other. The question marks are places for values that the program sends.

### Key points

- Clustering columns sort the rows inside a partition, so ranges in that order are fast.
- Conditions go from left to right without gaps, and a range must be the last one.
- The full primary key must be unique, or rows silently replace each other.
- Another sort order needs another table.

### Questions

Question: What is the difference between a partition key and a clustering column?
Answer: The partition key is hashed and decides which nodes store the row. Clustering columns sort the rows inside that partition and allow range conditions. Together they form the primary key, which must be unique.

Question: Two readings arrive with the same sensor, day and timestamp. What does the table hold afterwards?
Answer: Only one row. The primary key is the same, so the second insert silently replaces the first. Add another column, such as a timeuuid, to the key if both must be kept.

Question: The key is (customer_id, year, month). Why is a condition on customer and month alone refused?
Answer: Rows are sorted by year first and then by month. The rows of one month in all years are not next to each other, so the partition would have to be filtered. The query must also give the year, or a table with another key is needed.
