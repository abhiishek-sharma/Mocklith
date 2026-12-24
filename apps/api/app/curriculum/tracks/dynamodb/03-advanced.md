---
title: In depth
level: advanced
---

## Hot partitions and throttling
Capacity is not one shared pool. Each physical partition can serve about 3,000 read units and 1,000 write units per second. If one key value gets most of the traffic, its requests are refused, even while the table as a whole looks quiet. DynamoDB shifts capacity toward busy partitions and can split them, but one single item cannot be split. Choose partition keys with many values and even use. For a busy counter or a day's events, add a small random or computed suffix to the key and write to several keys. The price is that a reader must ask all of them and combine the results. For hot reads, use a cache.

```python
from zlib import crc32

SHARDS = 4


def write_key(day, event_id):
    return f"{day}#{crc32(event_id.encode()) % SHARDS}"


def read_keys(day):
    return [f"{day}#{n}" for n in range(SHARDS)]


print(write_key("2026-03-01", "e1") in read_keys("2026-03-01"))
print(read_keys("2026-03-01"))
```

Output:
```text
True
['2026-03-01#0', '2026-03-01#1', '2026-03-01#2', '2026-03-01#3']
```

### Key points

- One partition key value gets most of the traffic and reaches the limit of a single partition.

### Questions

Question: Requests are throttled although the table uses only a tenth of its capacity. What is the likely cause, and what is one fix?
Answer: One partition key value gets most of the traffic and reaches the limit of a single partition. Spread the writes over several keys, for example with a suffix, or put a cache in front of hot reads.

## Single table design and its price
There are no joins, so data that you read together should share a partition key. In single table design, different kinds of item live in one table with general key names such as `PK` and `SK`. A customer's profile and orders then come back from one query. You must list your access patterns first, because the keys are built for exactly those questions. A new question later may need a new index and a rewrite of old items. The table is also hard to read and to use for reports, so many teams export data to a warehouse for analysis. If your services never read these things together, separate tables are simpler and just as good.

```python
items = [
    {"PK": "CUST#42", "SK": "PROFILE", "name": "Mina"},
    {"PK": "CUST#42", "SK": "ORDER#2026-02-11", "total": 20},
    {"PK": "CUST#42", "SK": "ORDER#2026-03-01", "total": 55},
    {"PK": "CUST#57", "SK": "PROFILE", "name": "Omar"},
]


def query(pk, prefix=""):
    found = [i for i in items if i["PK"] == pk and i["SK"].startswith(prefix)]
    return sorted(found, key=lambda i: i["SK"])


print([i["SK"] for i in query("CUST#42")])
print(sum(i["total"] for i in query("CUST#42", "ORDER#")))
```

Output:
```text
['ORDER#2026-02-11', 'ORDER#2026-03-01', 'PROFILE']
75
```

### Key points

- When the access patterns are still unknown or change often, or when the different items are never read together.

### Questions

Question: When is a single table a poor choice?
Answer: When the access patterns are still unknown or change often, or when the different items are never read together. The keys fit only the questions you planned, so new questions can mean new indexes and rewritten items.
