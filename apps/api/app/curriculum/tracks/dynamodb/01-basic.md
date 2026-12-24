---
title: The basics
level: basic
---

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

### Key points

- The partition key decides which partition stores the item.

### Questions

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

### Key points

- The filter is applied after the items are read.

### Questions

Question: A scan with a filter returns 5 items but uses a lot of read capacity. Why?
Answer: The filter is applied after the items are read. DynamoDB read the whole table and you pay for all of it, not only for the 5 items that passed.
