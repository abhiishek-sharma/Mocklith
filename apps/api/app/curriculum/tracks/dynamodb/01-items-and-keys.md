---
title: Tables, items, keys and queries
level: basic
---

## What DynamoDB is and how to try it
A shop runs a sale. On normal days its database answers 200 requests per second. For two hours it must answer 50,000. With a relational server you would have to buy the size of the sale and pay for it all year. **DynamoDB** is a database service of AWS that is made for this case. You create a table, and AWS runs the servers, copies the data to three zones, replaces broken disks and adds partitions as you grow. There is no version to upgrade and no connection limit to tune.

### The model in one minute

A **table** holds **items**. An item is a set of **attributes**, similar to a JSON object. Each item is found by its **primary key**, and access by key takes a few milliseconds, whether the table has a thousand items or a billion. Only the key attributes are fixed. Everything else may differ from item to item.

You talk to it through API calls over HTTPS, not through an open connection with SQL. The calls are few:

| Call | Does |
|---|---|
| `PutItem` | writes a whole item, replacing an old one with the same key |
| `GetItem` | reads one item by its full key |
| `UpdateItem` | changes some attributes of one item |
| `DeleteItem` | removes one item |
| `Query` | reads items with the same partition key, in order |
| `Scan` | reads the whole table |

There is also PartiQL, which lets you write some of these calls as SQL text. It adds no new abilities: there are still no joins, and a `SELECT` without the key is a full scan.

### What it does not do

There are no joins, no `GROUP BY`, no search inside text, and no free choice of conditions. You must know how you will read the data before you design the keys. For reports, copy the data to an analytics system. For changing questions, or for small internal tools, a relational database is easier. DynamoDB is strong when the ways of access are known and the load is large or uneven, and in serverless systems, where thousands of short-lived functions would use up the connections of a relational database.

### Trying it without an account

AWS offers a local version for development.

```bash
docker run -d --name ddb -p 127.0.0.1:8000:8000 amazon/dynamodb-local

export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local
export AWS_DEFAULT_REGION=eu-central-1

aws dynamodb create-table --endpoint-url http://localhost:8000 \
  --table-name orders \
  --attribute-definitions \
    AttributeName=customer_id,AttributeType=S \
    AttributeName=order_key,AttributeType=S \
  --key-schema \
    AttributeName=customer_id,KeyType=HASH \
    AttributeName=order_key,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST
```

The local version accepts any key values. `HASH` is the old name for the partition key and `RANGE` for the sort key. You list only the attributes that are part of a key. Listing others is an error, since the table does not know or care about them. With `PAY_PER_REQUEST` there is no capacity to plan.

### First steps in Python

```python
import boto3

resource = boto3.resource("dynamodb", endpoint_url="http://localhost:8000")
orders = resource.Table("orders")

orders.put_item(Item={
    "customer_id": "c42",
    "order_key": "2026-03-01#1007",
    "status": "paid",
    "total": 55,
})
answer = orders.get_item(
    Key={"customer_id": "c42", "order_key": "2026-03-01#1007"}
)
print(answer.get("Item"))
```

`get_item` for a key that does not exist is not an error. The answer simply has no `Item`. Code that writes `answer["Item"]` fails with a `KeyError` in that case, so use `.get`.

In AWS itself, remove `endpoint_url` and the made up keys. Your program then uses the role of the machine or function on which it runs. Never write access keys into code.

The local version is good for tests of your logic. It does not show limits of throughput, and it does not check rights.

### Key points

- DynamoDB is a managed store of items that are found by key in a few milliseconds at any size.
- There are few operations, no joins, and no free filtering, so you design for known questions.
- Only key attributes are declared in the table.
- Use the local version for learning and tests, and roles instead of access keys in AWS.

### Questions

Question: When would you choose DynamoDB and when a relational database?
Answer: DynamoDB when the ways of reading are known, access is by key, and the load is high or changes strongly, or when many serverless functions need the data. A relational database when questions change, when joins, reports and constraints matter, or when the data is small and the team wants flexibility.

Question: What does "schemaless" mean in DynamoDB, and what is its limit?
Answer: Only the primary key is defined. Other attributes can differ for each item and need no migration. But the application still expects a shape, so code must check items and handle old forms, and the key design is even stricter than a relational schema.

Question: Why does DynamoDB fit well with serverless functions?
Answer: It is called over HTTPS, so thousands of functions can use it at the same time without a pool of database connections. Its capacity can follow the number of requests, and access is controlled by the role of the function.

## Data types and changing items
An item can hold more than text and numbers, and there are several ways to change it. The choice between `PutItem` and `UpdateItem` decides whether you lose data.

### Types

| Type | Code | Example |
|---|---|---|
| text | `S` | `"Mina"` |
| number | `N` | `19.5`, up to 38 digits, exact |
| binary | `B` | bytes |
| boolean, null | `BOOL`, `NULL` | `true` |
| list | `L` | `["a", 1, true]`, mixed types allowed |
| map | `M` | `{"city": "Pune"}` |
| sets | `SS`, `NS`, `BS` | different values of one type, never empty |

There is no date type. Store dates as ISO text, `2026-03-01T10:15:00Z`, which sorts correctly as text if all values are in UTC and have the same form. Or store seconds since 1970 as a number, which automatic deletion needs.

An item may be at most 400 KB, and this includes the names of the attributes. Put pictures and long documents into object storage and keep only the address.

> The Python library refuses `float`, because it cannot hold every decimal exactly. Use `Decimal("19.50")`, or store money as whole cents. Numbers also come back as `Decimal`.

At the level of the API, each value carries its type, as in `{"total": {"N": "55"}}`. You see this form in the AWS command line and in stream events. The Python `resource` interface hides it, and the `client` interface shows it.

### Put, update, delete

`put_item` replaces the whole item. If you read an item, change one field in memory and put it back, you overwrite whatever another program changed in between. `update_item` sends only the change:

```python
from decimal import Decimal


def add_payment(orders, customer_id, order_key, amount):
    answer = orders.update_item(
        Key={"customer_id": customer_id, "order_key": order_key},
        UpdateExpression=(
            "SET #status = :paid, paid_total = "
            "if_not_exists(paid_total, :zero) + :amount "
            "REMOVE reminder_at ADD payment_count :one"
        ),
        ExpressionAttributeNames={"#status": "status"},
        ExpressionAttributeValues={
            ":paid": "paid",
            ":amount": Decimal(amount),
            ":zero": 0,
            ":one": 1,
        },
        ReturnValues="ALL_NEW",
    )
    return answer["Attributes"]
```

An **update expression** has up to four parts:

| Part | Does |
|---|---|
| `SET` | writes a value, computes `a + :b`, or appends with `list_append` |
| `REMOVE` | deletes an attribute, or an element of a list |
| `ADD` | adds to a number, or adds elements to a set |
| `DELETE` | removes elements from a set |

`:amount` is a placeholder for a value. `#status` is a placeholder for a name. You need it because `status` is one of several hundred reserved words, like `name`, `date`, `total` and `size`. An error about a reserved keyword means that you should use a `#` name. Many teams use them everywhere.

`if_not_exists` gives a start value. An arithmetic update of an attribute that does not exist would fail. `ADD` treats a missing number as 0.

`update_item` creates the item if the key does not exist. This is an **upsert**. If the item must exist, add a condition, which a later lesson explains.

`ReturnValues` can give the old or new item, so you save a read. The key attributes cannot be changed. To move an item to another key, write a new one and delete the old one.

### Changing nested values

```text
SET address.city = :city
SET lines[0].quantity = :n
SET lines = list_append(lines, :new_lines)
```

A path into a map fails if the map itself does not exist yet. Create it empty when you create the item.

### Exercise

An item for an article has a number `views`, which may be missing, and a string set `tags`. Write the update expression that adds one view, adds the tag "garden", and stores the time in `last_viewed`.

### Solution

```text
SET last_viewed = :now ADD views :one, tags :new_tags
```

The values are `:now` as text, `:one` as 1, and `:new_tags` as a set, in Python `{"garden"}`. `ADD` creates both attributes if they are missing. Adding a tag that is already in the set changes nothing.

### Key points

- PutItem replaces the whole item, and UpdateItem changes only what you name.
- Use `#name` for reserved words and `:value` for all values.
- Store dates as sortable text or as seconds, and money as whole cents or Decimal.
- An item is limited to 400 KB including attribute names.

### Questions

Question: What is the difference between PutItem and UpdateItem?
Answer: PutItem writes the full item and replaces an existing one, so attributes that are not sent are lost. UpdateItem changes the named attributes and leaves the others. Both create the item if the key does not exist, unless a condition forbids it.

Question: Two programs add to the same counter at the same moment. Is a value lost?
Answer: Not with an update expression such as SET views = views + :one or ADD, because the addition runs on the server and changes to one item happen one after another. It is lost if each program reads the number, adds in memory and writes it back.

Question: How do you store a file of 5 MB that belongs to an item?
Answer: Not in DynamoDB, since the limit is 400 KB, and large items make every read and write more expensive. The file goes to object storage, and the item holds its key, size and checksum.

## Partition keys, sort keys and queries
The key is the only thing that you design in advance, and it decides which questions the table can answer.

### Two kinds of primary key

- **Partition key alone.** Each item has a different value, for example `user_id`. You can only get single items.
- **Partition key and sort key.** Several items share a partition key and differ in the sort key. DynamoDB stores them together, sorted by the sort key.

A hash of the partition key decides on which internal **partition** the item lives. All items with the same partition key form an **item collection**. The full key must be unique. A put with an existing key replaces the item without a warning.

### Query

`Query` needs exactly one value of the partition key. For the sort key it can take a range. It reads only matching items, in order.

```python
from boto3.dynamodb.conditions import Key


def latest_orders(orders, customer_id, count=10):
    answer = orders.query(
        KeyConditionExpression=Key("customer_id").eq(customer_id),
        ScanIndexForward=False,
        Limit=count,
    )
    return answer["Items"]


def orders_in_march(orders, customer_id):
    condition = (
        Key("customer_id").eq(customer_id)
        & Key("order_key").begins_with("2026-03")
    )
    return orders.query(KeyConditionExpression=condition)["Items"]
```

`ScanIndexForward=False` reads from the end, so with a date at the start of the sort key you get the newest first. The conditions for a sort key are `=`, `<`, `<=`, `>`, `>=`, `between` and `begins_with`. There is no "contains" or "ends with", because sorted data has only ranges in one piece.

Text is compared letter by letter. That has consequences:

```python
print(sorted(["9", "10", "100", "2"]))
print(sorted(["0009", "0010", "0100", "0002"]))
print(sorted(["2026-03-01#1007", "2026-02-11#0950", "2026-03-01#1002"]))
```

Output:
```text
['10', '100', '2', '9']
['0002', '0009', '0010', '0100']
['2026-02-11#0950', '2026-03-01#1002', '2026-03-01#1007']
```

Fill numbers in text keys with zeros, or use a number as the sort key. A combined key such as `date#order` gives order by date and stays unique when there are two orders on one day.

### Pages

One call returns at most 1 MB. If there is more, the answer has a `LastEvaluatedKey`. Send it as `ExclusiveStartKey` to go on.

```python
def fake_query(items, start=None, page_size=2):
    begin = 0 if start is None else items.index(start) + 1
    page = items[begin:begin + page_size]
    answer = {"Items": page}
    if begin + page_size < len(items):
        answer["LastEvaluatedKey"] = page[-1]
    return answer


def read_all(items):
    found, start = [], None
    while True:
        page = fake_query(items, start)
        found += page["Items"]
        start = page.get("LastEvaluatedKey")
        if start is None:
            return found


print(read_all(["a", "b", "c", "d", "e"]))
```

Output:
```text
['a', 'b', 'c', 'd', 'e']
```

Code that ignores `LastEvaluatedKey` works in tests with little data and silently loses rows later. Only the missing key means the end. A page can be empty and still have a next one.

### Scan

`Scan` reads every item of the table. It is right for an export, a migration or a tiny table. In a request of a user it is a design mistake: it gets slower and more expensive with every new item. If a page of your app needs a scan, you need another key or an index.

### Exercise

A table stores measurements of machines. The questions are: all values of a machine for one day, and its latest value. Give the key and the two conditions.

### Solution

Partition key `machine_id`, sort key `measured_at` as ISO text in UTC. The day: `machine_id = "m7"` and `measured_at` begins with `"2026-03-01"`. The latest: the same partition key, `ScanIndexForward=False` and `Limit=1`. If a machine can send two values in the same millisecond, add a number to the end of the sort key.

### Key points

- The partition key finds the place, and the sort key orders items and allows ranges.
- Query reads one item collection, and Scan reads the whole table.
- Always follow LastEvaluatedKey until it is missing.
- Text keys sort letter by letter, so use ISO dates and leading zeros.

### Questions

Question: What does each of the two parts of a DynamoDB key do?
Answer: The partition key is hashed and decides which partition stores the item. The sort key orders items that share the partition key, so you can read a range of them together. Both together must be unique.

Question: A list in the app misses older entries for customers with many orders. What is the likely bug?
Answer: A query returns at most 1 MB for each call, and the code ignores LastEvaluatedKey. For small customers one page is enough, so tests passed. The code must continue with ExclusiveStartKey until no key is returned.

Question: Can you query for all orders whose sort key ends with a certain number?
Answer: No. Items are sorted, so only an exact value, a range or a beginning can be found directly. For another part of the key I would add a secondary index with that attribute as its key.

## Filters, projections and what a read costs
You query the orders of a customer and add a filter for `status = "open"`. The answer has 3 orders, but the bill shows that 4,000 were read. To understand this, you need to know when a filter runs.

### Filters run after reading

```python
from boto3.dynamodb.conditions import Attr, Key


def open_orders(orders, customer_id):
    return orders.query(
        KeyConditionExpression=Key("customer_id").eq(customer_id),
        FilterExpression=Attr("status").eq("open"),
        ProjectionExpression="order_key, #total",
        ExpressionAttributeNames={"#total": "total"},
        ReturnConsumedCapacity="TOTAL",
    )
```

1. The key condition selects the items that are read.
2. DynamoDB reads up to 1 MB, or `Limit` items.
3. The filter removes some of them.
4. The projection removes attributes.
5. You get the rest.

You pay for step 2. A filter saves network traffic and code, not capacity. The same holds for a **projection expression**: it makes the answer smaller but not cheaper.

`Limit` counts the items that are read, not the ones that pass the filter. So `Limit=10` with a filter may return 0 items and a `LastEvaluatedKey`. This program shows it.

```python
orders = [{"key": n, "status": "open" if n % 40 == 0 else "done"}
          for n in range(1, 101)]


def query(start, limit, status):
    read = orders[start:start + limit]
    found = [o["key"] for o in read if o["status"] == status]
    more = start + limit < len(orders)
    return {"read": len(read), "found": found, "more": more}


print(query(0, 10, "open"))
print(query(0, 100, "open"))
```

Output:
```text
{'read': 10, 'found': [], 'more': True}
{'read': 100, 'found': [40, 80], 'more': False}
```

If a filter throws away a small part, it is fine. If it throws away most of what is read, put the condition into a key.

### Capacity units

The cost of requests is measured in units.

| Unit | Covers |
|---|---|
| 1 read unit | one strongly consistent read of up to 4 KB, or two eventually consistent ones |
| 1 write unit | one write of up to 1 KB |

Transactions need double. Sizes are rounded up: for each item with `GetItem`, and for the sum of all items with `Query` and `Scan`.

```python
from math import ceil


def read_units(item_kb, items=1, strong=False, query=False):
    if query:
        units = ceil(item_kb * items / 4)
    else:
        units = ceil(item_kb / 4) * items
    return units if strong else units / 2


print("get 1 item, 6 KB, strong:  ", read_units(6, strong=True))
print("get 1 item, 6 KB, eventual:", read_units(6))
print("get 100 items of 1 KB:     ", read_units(1, items=100))
print("query 100 items of 1 KB:   ", read_units(1, items=100, query=True))
print("write 1 item of 2.5 KB:    ", ceil(2.5))
```

Output:
```text
get 1 item, 6 KB, strong:   2
get 1 item, 6 KB, eventual: 1.0
get 100 items of 1 KB:      50.0
query 100 items of 1 KB:    12.5
write 1 item of 2.5 KB:     3
```

Items that are read together should therefore be in one item collection: one query is cheaper than a hundred single reads. An update of one small attribute costs as much as writing the whole item, since the size of the item counts. So do not keep a counter that changes all the time inside a 50 KB item. Split it off into an own small item.

### Strong and eventual reads

Data is stored in three zones. A normal read may hit a copy that does not have the last change yet, usually for less than a second. This is **eventually consistent**. With `ConsistentRead=True` you see every write that was confirmed before, for double the units. Use it where an old value does harm, for example right after a change by the same user. A condition on a write is always checked against the newest value, so you do not need a strong read before it.

### Exercise

A customer has 2,000 orders of 1 KB. A page shows the 5 open ones with a query and a filter. How many units does one view cost with eventual reads? What would you change?

### Solution

The query reads 2,000 KB, so 500 units strongly or 250 eventually consistent, in two pages because of the limit of 1 MB. With a secondary index that has an attribute only open orders carry, the query reads 5 items, 5 KB, which is 1 unit. The next chapter shows this index.

### Key points

- A filter runs after the items are read, so it does not lower the cost.
- Limit counts items before the filter, so follow LastEvaluatedKey.
- One read unit covers 4 KB, one write unit 1 KB, and eventual reads cost half.
- An update is charged by the size of the whole item.

### Questions

Question: A scan with a filter returns 5 items but uses a lot of read capacity. Why?
Answer: The filter is applied after the items are read. DynamoDB read the whole table and you pay for all of it, not only for the 5 items that passed. A query on a key or an index with the right condition reads only what is needed.

Question: When do you use strongly consistent reads?
Answer: When an old value would cause a wrong result, such as showing a user the change they just made or making a decision that no condition protects. They cost twice as much and are not available on global secondary indexes. For most lists, eventual reads are fine.

Question: Why is it a bad idea to keep a view counter in a large article item?
Answer: Each increment is charged for the size of the whole item, not for the one number. A 20 KB article costs 20 write units for every view. A separate small item for the counter costs one.
