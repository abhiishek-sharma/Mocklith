---
title: Amazon DynamoDB
group: data
summary: Design keys for your queries, use indexes and avoid hot partitions.
aliases: DynamoDB, Dynamo DB, AWS DynamoDB
---

# Basic

## Items and keys
DynamoDB is a managed key and value database. A table holds items, and each item is a set of attributes. Only the key is fixed. The partition key decides where an item is stored, through a hash. An optional sort key orders items that share a partition key, so you can keep a customer's orders together and read them in order. The full key must be unique, and `put_item` with an existing key replaces the whole item without a warning. An item can be at most 400 KB, so put large files in object storage and keep only their address here.

```python
import boto3

table = boto3.resource("dynamodb").Table("shop")
table.put_item(
    Item={
        "customer_id": "c42",
        "order_date": "2026-03-01#1007",
        "total": 55,
        "status": "paid",
    }
)
```

Question: What does each of the two parts of a DynamoDB key do?
Answer: The partition key decides which partition stores the item. The sort key orders items that share the partition key, so you can read a range of them together.

## Query, not scan
`Query` needs one partition key value and can narrow the sort key by range or prefix. It reads only the matching items. `Scan` reads the whole table. A filter expression looks like a cheaper search, but it runs after the items are read, so you pay for every item it throws away. That holds for both calls. Each call returns at most 1 MB of data before the filter. If the answer has a `LastEvaluatedKey`, there is more, and code that ignores it silently loses rows. If a page of your app needs a scan, you need a better key or an index.

```python
from boto3.dynamodb.conditions import Key


def orders_in_march(table, customer_id):
    condition = Key("customer_id").eq(customer_id) & Key("order_date").begins_with("2026-03")
    page = table.query(KeyConditionExpression=condition)
    yield from page["Items"]
    while "LastEvaluatedKey" in page:
        page = table.query(
            KeyConditionExpression=condition,
            ExclusiveStartKey=page["LastEvaluatedKey"],
        )
        yield from page["Items"]
```

Question: A scan with a filter returns 5 items but uses a lot of read capacity. Why?
Answer: The filter is applied after the items are read. DynamoDB read the whole table and you pay for all of it, not only for the 5 items that passed.

# Intermediate

## Global and local secondary indexes
A table answers questions about its own key. For other questions, add an index. A global secondary index has its own partition key and sort key and can be added at any time. DynamoDB copies changes to it a little later, so its reads are always eventually consistent. A local secondary index keeps the table's partition key with another sort key. It must be created with the table, supports strongly consistent reads and limits each partition key value to 10 GB. Items without the index key are left out of the index. This is useful: an index on an attribute that only open tickets have stays small.

```python
def open_tickets(table, team):
    return table.query(
        IndexName="open-by-team",
        KeyConditionExpression="open_team = :team",
        ExpressionAttributeValues={":team": team},
    )["Items"]


def close_ticket(table, ticket_id):
    table.update_item(
        Key={"ticket_id": ticket_id},
        UpdateExpression="SET is_closed = :yes REMOVE open_team",
        ExpressionAttributeValues={":yes": True},
    )
```

Question: Why does removing the open_team attribute take a ticket out of the index?
Answer: An index only holds items that have its key attributes. Once open_team is gone, the item no longer belongs in the index, so the index stays small and holds only open tickets.

## Conditional writes
Two clients can read the same item, change it and write it back, and the last one wins. A condition expression prevents this: DynamoDB checks the condition and writes in one atomic step, or refuses with an error. Use `attribute_not_exists` to create something only once, a comparison to stop a balance from going below zero, and a version number to detect that someone else changed the item since you read it. When the check fails, read again and decide what to do. For all-or-nothing changes to several items, use a transaction, which costs about twice as much capacity.

```python
def take_one(table, sku):
    try:
        table.update_item(
            Key={"sku": sku},
            UpdateExpression="SET stock = stock - :one",
            ConditionExpression="stock >= :one",
            ExpressionAttributeValues={":one": 1},
        )
        return True
    except table.meta.client.exceptions.ConditionalCheckFailedException:
        return False
```

Question: Two buyers try to take the last item at the same moment. How does the condition keep the stock correct?
Answer: The check and the update are one atomic step on the server. The first write makes the stock zero, so the second fails its condition and changes nothing.

# Advanced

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

Question: When is a single table a poor choice?
Answer: When the access patterns are still unknown or change often, or when the different items are never read together. The keys fit only the questions you planned, so new questions can mean new indexes and rewritten items.
