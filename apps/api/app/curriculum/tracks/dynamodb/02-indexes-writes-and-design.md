---
title: Indexes, safe writes and key design
level: intermediate
---

## Secondary indexes
The table `orders` answers "orders of a customer". Now support staff ask for an order by its number, and the warehouse wants all open orders. Both would need a scan. A **secondary index** is a second view of the same items under another key. DynamoDB keeps it up to date.

### Global and local

| Property | Global, GSI | Local, LSI |
|---|---|---|
| partition key | any attribute | same as the table |
| sort key | any attribute, optional | another attribute |
| can be added later | yes | no, only with the table |
| consistency | eventual only | eventual or strong |
| capacity | its own | shared with the table |
| limit for each partition key value | none | 10 GB for table items and index together |
| number | 20 by default | 5 |

Take a GSI in nearly all cases. A local index is useful only when you need another order inside the same item collection with strong reads, and when the collections stay small.

```python
def find_by_number(orders, number):
    answer = orders.query(
        IndexName="by-number",
        KeyConditionExpression="order_number = :n",
        ExpressionAttributeValues={":n": number},
    )
    items = answer["Items"]
    return items[0] if items else None
```

`GetItem` does not work on an index, only `Query` and `Scan`, because the key of an index does not have to be unique. If two orders have the same number, you get both.

### What goes into an index

For each index you choose a **projection**: only the keys (`KEYS_ONLY`), the keys and some attributes (`INCLUDE`), or everything (`ALL`). A GSI cannot return attributes that were not projected. You would have to read the item from the table with its key. Everything projected is stored again and written again with each change. Project what the list on the screen shows.

The cost of writes: a new item is one write to the table and one to each index that contains it. If the index key of an item changes, the index needs two writes, a delete and a put. If a change does not touch a projected attribute, the index costs nothing.

> A GSI with too little write capacity slows down the **table**. DynamoDB must copy every change, so when the index cannot follow, writes to the table are refused. With provisioned capacity, give the index at least as much write capacity as it receives.

### Sparse indexes

An item appears in an index only if it has the key attributes of that index. This is useful. Give only open orders an attribute `open_since`, and use it as the key.

```python
def table_index(items, key):
    return sorted((i[key], i["id"]) for i in items if key in i)


orders = [
    {"id": 1, "status": "done"},
    {"id": 2, "status": "open", "open_since": "2026-03-02"},
    {"id": 3, "status": "done"},
    {"id": 4, "status": "open", "open_since": "2026-03-01"},
]
print(table_index(orders, "open_since"))
orders[3]["status"] = "done"
del orders[3]["open_since"]
print(table_index(orders, "open_since"))
```

Output:
```text
[('2026-03-01', 4), ('2026-03-02', 2)]
[('2026-03-02', 2)]
```

With 10 million orders and 300 open ones, this **sparse index** has 300 entries. When the order is finished, `UpdateItem` sets the status and removes `open_since` in one step.

### Choosing the index key

An index has the same rules as a table: its partition key should have many values with even use. `status` alone as a partition key puts nearly all orders under "done", and every new order under "open". For the warehouse, `warehouse_id` as partition key and `open_since` as sort key is better.

An index is built from existing data in the background when you add it to a large table. That can take hours. The table stays usable.

### Exercise

A table of tickets has the key `ticket_id`. Agents need "my open tickets, most urgent first". Design an index.

### Solution

Create a GSI with partition key `open_agent` and sort key `urgency_created`, for example `"1#2026-03-01T10:15:00Z"`, where 1 is the highest urgency. Both attributes exist only while the ticket is open. A query for the agent returns the tickets sorted by urgency and then by age. Closing a ticket removes both attributes, and the ticket leaves the index.

### Key points

- A GSI has its own key and can be added at any time, but its reads are always eventually consistent.
- Items without the index key are not in the index, which keeps sparse indexes small.
- Every index adds storage and write cost for what it projects.
- An index that cannot keep up slows down writes to the table.

### Questions

Question: What is the difference between a global and a local secondary index?
Answer: A global index has its own partition and sort key, can be added at any time, and is eventually consistent. A local index keeps the table's partition key with another sort key, must be created with the table, supports strong reads, and limits each item collection to 10 GB.

Question: Why does removing the open_since attribute take an order out of the index?
Answer: An index holds only items that have its key attributes. Once the attribute is gone, the item no longer belongs in the index, so the index stays small and holds only open orders.

Question: A user saves an item, and the next page, which reads a GSI, does not show it. What do you do?
Answer: The index is updated a moment after the table, and strong reads are not possible there. I return the saved item from the write and show it directly, or read the table by key for this one item. Waiting a fixed time is not a reliable fix.

## Conditional writes and optimistic locking
Two buyers want the last item in stock. Both programs read `stock = 1`, both write `stock = 0`, and both send a confirmation. DynamoDB has no locks that you hold between calls. Instead, a write can carry a condition, and the check and the write happen in one step on the server.

```python
def take_one(table, sku):
    errors = table.meta.client.exceptions
    try:
        table.update_item(
            Key={"sku": sku},
            UpdateExpression="SET stock = stock - :one",
            ConditionExpression="stock >= :one",
            ExpressionAttributeValues={":one": 1},
        )
        return True
    except errors.ConditionalCheckFailedException:
        return False
```

If the condition is false, nothing changes and you get an error of its own type. Treat it as a normal answer, "sold out", and not as a failure of the system. A refused write still costs write units.

### Useful conditions

| Condition | Use |
|---|---|
| `attribute_not_exists(pk)` | create only if there is no such item |
| `attribute_exists(pk)` | change only an item that exists |
| `stock >= :n` | a limit |
| `#status = :from` | a state change that is allowed only from one state |
| `version = :seen` | nobody changed the item since I read it |

`attribute_not_exists(pk)` with the name of the partition key works for tables with a sort key too. The condition looks at the one item that has the full key that you are writing. If there is none, no attribute exists.

An `UpdateItem` without a condition creates the item if the key is wrong. A typing error in an id then gives a ghost item with one attribute. So add `attribute_exists(pk)` to updates of things that must exist.

### Optimistic locking with a version

Sometimes the new value cannot be computed in an expression, for example when a person edits a text for five minutes. Read the item with its version number, and write with the condition that the version is still the same.

```python
class Conflict(Exception):
    pass


class Table:
    def __init__(self):
        self.items = {}

    def save(self, key, text, seen):
        current = self.items.get(key, {"version": 0})
        if current["version"] != seen:
            raise Conflict(f"now at version {current['version']}")
        self.items[key] = {"text": text, "version": seen + 1}


page = Table()
page.save("p1", "first draft", seen=0)
seen_by_ana = seen_by_ben = page.items["p1"]["version"]
page.save("p1", "Ana's text", seen_by_ana)
try:
    page.save("p1", "Ben's text", seen_by_ben)
except Conflict as error:
    print("Ben must look again:", error)
print(page.items["p1"])
```

Output:
```text
Ben must look again: now at version 2
{'text': "Ana's text", 'version': 2}
```

This is **optimistic locking**: you hope that nobody else is changing the item, and you check at the end. In a program, on a conflict you read again, apply the change to the new state, and try again a few times. For a person, show both versions.

With real calls the condition is `version = :seen`, and the update contains `SET version = :next`.

### Making a request safe to repeat

A client sends "create order", the network breaks, and it sends it again. Let the client create an id for the request and use it as the key of the order, with `attribute_not_exists`. The second attempt fails with the condition error. Now read the item: if it has the same content, answer "created" as before. This is **idempotency**, and it is asked in nearly every interview about payment or orders.

You can ask for the existing item together with the error, with the parameter `ReturnValuesOnConditionCheckFailure="ALL_OLD"`. That saves the extra read.

### Exercise

An order may go from `paid` to `shipped`, but only once, and never from `cancelled`. Write the update expression and the condition.

### Solution

```text
UpdateExpression:    SET #status = :shipped, shipped_at = :now
ConditionExpression: #status = :paid
```

With `#status` for `status`. If two workers do this at the same time, the first wins and the second gets the condition error, since the state is no longer `paid`. A cancelled order is refused by the same condition.

### Key points

- A condition is checked and the write is done in one atomic step.
- A failed condition is a normal result and must be handled, not logged as a crash.
- A version number protects changes that a program or person prepares over time.
- A client-made id with attribute_not_exists makes a request safe to repeat.

### Questions

Question: Two buyers try to take the last item at the same moment. How does the condition keep the stock correct?
Answer: The check and the update are one atomic step on the server, and changes to one item run one after another. The first write makes the stock zero, so the second fails its condition and changes nothing.

Question: How do you make sure that an order is not created twice when the client repeats the request?
Answer: The client sends a unique id with the request, and it becomes the key or part of it. The put has the condition attribute_not_exists. If it fails, the order exists already, and the service returns the stored result.

Question: What is optimistic locking, and when is it a poor choice?
Answer: Each item has a version. A write succeeds only if the version is the one that was read, and it raises the version. It works well when conflicts are rare. If many writers change the same item all the time, most attempts fail, so an update that is computed on the server or a different design is better.

## Batches and transactions
Sometimes you need many items at once, or several changes that must all happen or none. DynamoDB has separate calls for these two needs, and people often confuse them.

### Batch calls: fewer round trips

| Call | Limit | Notes |
|---|---|---|
| `BatchGetItem` | 100 items, 16 MB | the order of results is not fixed |
| `BatchWriteItem` | 25 puts or deletes, 16 MB | no updates and no conditions |

A batch is only a way to send many independent requests together. It costs the same units. Some may succeed while others do not. The call then returns without an error and lists the rest under `UnprocessedItems` or `UnprocessedKeys`. If you do not look there, you lose data.

```python
def send_batch(items, capacity):
    """A stand-in for BatchWriteItem that accepts only some items."""
    return {"UnprocessedItems": items[capacity:]}


def write_all(items, capacity=3, max_tries=5):
    waiting, calls = list(items), 0
    while waiting:
        if calls == max_tries:
            raise RuntimeError(f"{len(waiting)} items not written")
        batch, rest = waiting[:25], waiting[25:]
        answer = send_batch(batch, capacity)
        waiting = answer["UnprocessedItems"] + rest
        calls += 1
        # a real program waits here: 50 ms, 100 ms, 200 ms, with some chance
    return calls


print(write_all(range(8)))
```

Output:
```text
3
```

In Python, `table.batch_writer()` does all this for you: it collects 25 items, sends them, and repeats what was not processed.

### Transactions: all or nothing

```python
def place_order(client, order_id, sku, customer_id):
    client.transact_write_items(
        ClientRequestToken=order_id,
        TransactItems=[
            {"Update": {
                "TableName": "stock",
                "Key": {"sku": {"S": sku}},
                "UpdateExpression": "SET available = available - :one",
                "ConditionExpression": "available >= :one",
                "ExpressionAttributeValues": {":one": {"N": "1"}},
            }},
            {"Put": {
                "TableName": "orders",
                "Item": {"order_id": {"S": order_id},
                         "customer_id": {"S": customer_id}},
                "ConditionExpression": "attribute_not_exists(order_id)",
            }},
        ],
    )
```

`TransactWriteItems` takes up to 100 actions over several tables of one account and region, with 4 MB in total. The actions are `Put`, `Update`, `Delete` and `ConditionCheck`, which only checks an item that you do not change. If one condition fails, nothing is written, and you get a `TransactionCanceledException`. Its list of reasons has one entry for each action, in the same order, so you can see which one failed.

`ClientRequestToken` makes the call idempotent for ten minutes: a repeat with the same token and content does not apply it twice.

`TransactGetItems` reads up to 100 items as one consistent picture.

Rules and costs:

- Every item costs double units, because DynamoDB prepares and then commits.
- The same item may appear only once in a transaction. So one action cannot check an item that another action changes. Put the condition on the change itself.
- Two transactions that touch the same item at the same time conflict, and one is cancelled. Repeat it after a short wait.
- You cannot read, think and write inside one transaction. All actions are sent together. For a decision, read first and then protect it with conditions.

### Unique values

DynamoDB has no unique constraint except the key. To keep emails unique, write a second item whose key is the email, in one transaction with the user:

```text
Put  PK = USER#u42              condition: attribute_not_exists(PK)
Put  PK = EMAIL#mina@example.com condition: attribute_not_exists(PK)
```

If the email is taken, the second condition fails and no user is created. When the email changes, a transaction deletes the old item, creates the new one and updates the user. A secondary index on the email cannot do this. It allows duplicates and is a moment behind.

### Exercise

A user moves 10 points to a friend. Both items have an attribute `points`. Describe the transaction and what makes it safe.

### Solution

Two `Update` actions in one `TransactWriteItems`. The first subtracts 10 from the sender with the condition `points >= :ten`. The second adds 10 to the friend with `attribute_exists(user_id)`, so that a wrong id does not create a ghost item. The request id is the `ClientRequestToken`. For a record that lasts longer than ten minutes, add a third action that puts a transfer item with the request id as key and `attribute_not_exists`.

### Key points

- A batch saves round trips and can succeed in parts, so always handle the unprocessed items.
- A transaction is all or nothing for up to 100 items and costs double.
- An item can appear only once in a transaction, so its condition belongs to its own action.
- Unique values need an own item with the value as key.

### Questions

Question: What is the difference between BatchWriteItem and TransactWriteItems?
Answer: A batch sends independent puts and deletes together. Some may fail and come back as unprocessed, and there are no conditions. A transaction applies all actions or none, supports updates and conditions, and costs twice as many units.

Question: How do you guarantee that an email address is used only once?
Answer: With a second item whose key is the email. User and email item are written in one transaction, both with attribute_not_exists. If the email exists, everything is refused. Checking an index first is not safe, since another request can come in between.

Question: A batch write returned without an exception, but items are missing. Why?
Answer: The answer contained UnprocessedItems, for example because of throttling, and the program did not send them again. The code must repeat them with growing pauses, or use a helper such as the batch writer of the SDK.

## From access patterns to keys
In a relational database you draw the entities first. Here you begin with a list of all reads and writes, the **access patterns**. The keys follow from the list. This lesson does it for a small forum.

### Step 1: the list

| No. | Pattern | How often |
|---|---|---|
| 1 | read a user by id | very often |
| 2 | newest posts of a forum | very often |
| 3 | one post with its comments, oldest first | very often |
| 4 | newest posts of a user | sometimes |
| 5 | forums that a user follows, followers of a forum | sometimes |

### Step 2: relations as item collections

**One to many** is the natural case: the parent's id is the partition key, and the children are sorted under it. For pattern 3, the post and its comments share a partition key:

```text
PK          SK                              attributes
POST#p7     #META                           title, body, author, forum
POST#p7     COMMENT#2026-03-01T10:15#c1     author, text
POST#p7     COMMENT#2026-03-01T11:02#c2     author, text
```

One query returns the post and the first comments. `#META` sorts before `COMMENT`, since `#` comes before the letters. Reading the post alone is a `GetItem` with both keys.

For pattern 2, the item of the post gets two more attributes, `GSI1PK = FORUM#garden` and `GSI1SK = 2026-03-01T10:15#p7`. The index over them gives the posts of a forum by time. For pattern 4, a second index has the author as partition key.

**Many to many** needs one item for each pair, called an **adjacency list**. Pattern 5:

```python
follows = [
    {"PK": "USER#mina", "SK": "FORUM#garden"},
    {"PK": "USER#mina", "SK": "FORUM#chess"},
    {"PK": "USER#omar", "SK": "FORUM#garden"},
]


def query_table(pk, prefix):
    return sorted(i["SK"] for i in follows
                  if i["PK"] == pk and i["SK"].startswith(prefix))


def query_inverted(sk, prefix):
    return sorted(i["PK"] for i in follows
                  if i["SK"] == sk and i["PK"].startswith(prefix))


print(query_table("USER#mina", "FORUM#"))
print(query_inverted("FORUM#garden", "USER#"))
```

Output:
```text
['FORUM#chess', 'FORUM#garden']
['USER#mina', 'USER#omar']
```

The second function stands for an **inverted index**: a GSI with the sort key of the table as its partition key and the partition key as its sort key. So one item answers both directions.

### Step 3: copy what the lists show

A list of posts shows the author's name. There is no join, so store `author_name` in the post. If the name changes, a background job updates the posts, or you accept old names. Decide this for each copy, and write the decision down.

Counts, such as the number of comments, are kept in the post and changed in the same transaction as the new comment, or later by a stream. Counting at reading time would mean reading all comments.

### Step 4: hierarchy in the sort key

A sort key can hold several levels, from large to small:

```text
PK = COUNTRY#IN    SK = Maharashtra#Pune#411001#shop-7
```

`begins_with("Maharashtra#")` gives all shops of the state, and `begins_with("Maharashtra#Pune#")` those of the city. You cannot ask for a zip code without the levels before it. End each prefix with the separator, or "Pune" also finds a longer name that begins with the same letters.

### Step 5: check the list

Write behind each pattern the table or index, the key condition, and the units. A pattern without a key condition is a scan in disguise. Look for collections that grow without limit: a forum with millions of posts is fine for the storage, because an item collection without a local index can be split over partitions, but all its traffic goes to one key value. The advanced part returns to this.

### Exercise

A library: members borrow copies of books. Patterns: loans of a member that are still open; the history of one copy, newest first; all copies of a book. Give the items and keys.

### Solution

| Item | PK | SK | Index 1 |
|---|---|---|---|
| copy | `BOOK#b1` | `COPY#k9` | none |
| loan | `COPY#k9` | `LOAN#2026-03-01` | PK `MEMBER#m4`, SK due date, only while open |

The copies of a book are one collection. The history of a copy is a collection with the date as sort key, read backward. Open loans use a sparse index: the index attributes are removed when the book comes back.

### Key points

- Write down all access patterns with their frequency before you choose keys.
- One to many is an item collection, and many to many is one item for each pair with an inverted index.
- A sort key can hold levels from large to small, read with begins_with.
- Decide for each copied value how it is updated.

### Questions

Question: How do you model a many to many relation?
Answer: With one item for each pair, for example the user as partition key and the forum as sort key. The table answers one direction. A global index with both keys swapped answers the other one.

Question: Why do you need the access patterns before the table design?
Answer: Only conditions on keys are efficient, so the keys must be built for the questions. A question that was forgotten needs a new index or a rewrite of all items. In a relational database an index and another SELECT would do.

Question: You see the condition begins_with(SK, "Pune") and get shops of another city. What went wrong?
Answer: The prefix has no separator at the end, so it also matches longer names that start with the same letters. The condition should be begins_with(SK, "Pune#").

## Single table design and when to avoid it
You will hear "in DynamoDB you use one table for everything". It is a technique with a clear purpose, and also with a price. In an interview you should be able to argue for both sides.

### The idea

DynamoDB has no joins, but a query returns a whole item collection. If different kinds of items share a partition key, one query returns them together, as if they had been joined in advance. So the key attributes get neutral names, `PK` and `SK`, and prefixes say what an item is.

```python
items = [
    {"PK": "CUST#42", "SK": "PROFILE", "name": "Mina"},
    {"PK": "CUST#42", "SK": "ORDER#2026-02-11", "total": 20},
    {"PK": "CUST#42", "SK": "ORDER#2026-03-01", "total": 55},
    {"PK": "CUST#42", "SK": "ADDRESS#home", "city": "Pune"},
    {"PK": "CUST#57", "SK": "PROFILE", "name": "Omar"},
]


def query(pk, prefix="", newest_first=False):
    found = [i for i in items if i["PK"] == pk and i["SK"].startswith(prefix)]
    return sorted(found, key=lambda i: i["SK"], reverse=newest_first)


print([i["SK"] for i in query("CUST#42")])
print([i["total"] for i in query("CUST#42", "ORDER#", newest_first=True)])
```

Output:
```text
['ADDRESS#home', 'ORDER#2026-02-11', 'ORDER#2026-03-01', 'PROFILE']
[55, 20]
```

The account page needs one request and not three. The indexes are also shared: `GSI1PK` and `GSI1SK` mean something different for each kind of item. This is called **index overloading**, and it keeps the number of indexes small.

Each item should have an attribute with its kind, such as `type = "ORDER"`. Code that reads the collection uses it to build the right objects. It also helps in exports and in stream handlers.

### What it costs

- **It is hard to read.** Nobody understands the table in the console without a document that lists all kinds of items and keys. Keep this document in the repository.
- **It is stiff.** A new way of access may need new attributes in millions of old items.
- **All share one fate.** Backup, time to live, stream, encryption key and rights belong to the table. Restoring only the orders is not possible.
- **Analytics is harder**, because each kind must be separated after the export.
- **Mistakes are easy**: a query without a prefix returns kinds of items that the code does not expect.

### When it is worth it

Use it for data of one service that is read together and belongs to the same parent: a customer with addresses and recent orders, an order with its lines and payments. Do not put unrelated things into one table only to have one table. Two tables cost the same as one with on-demand capacity, since you pay for requests and storage.

| Situation | Recommendation |
|---|---|
| parent and children are read in one screen | one item collection |
| kinds that are never read together | separate tables |
| many services | a table for each service, never shared |
| questions still unknown | relational database first |
| GraphQL, each field loaded alone | several tables are simpler |

A middle way is common: a few tables, each with the kinds that belong together.

### Alternatives to an own item

Small lists that are always read with the parent can live inside the item as a list or map, such as the lines of an order with at most 50 entries. One read, one write, and an atomic change without a transaction. Take own items when the list can grow without limit, when parts are changed at the same time by different users, or when you need one part alone.

### Changing the design later

1. Let the code write the new attributes for all new and changed items.
2. Create the index.
3. Fill old items with a parallel scan that updates only items without the attribute, with limited speed and a condition so that newer changes are not overwritten.
4. Switch the reads.

The program should accept both old and new items during this time. An attribute `schema_version` helps.

### Exercise

A service has products, customers with orders, and a log of admin actions. A colleague puts all of it into one table. Which of these would you separate, and why?

### Solution

Customers and their orders stay together, because the account page reads them in one query. Products are read alone, change rarely and could be cached, so they get their own table. The admin log is never read with other data, has other rights and another retention time, so it is a separate table with automatic deletion.

### Key points

- Items that are read together share a partition key, so one query replaces a join.
- Neutral key names and prefixes let different kinds share a table and its indexes.
- The price is a table that is hard to read and hard to change.
- Kinds of items that are never read together belong in separate tables.

### Questions

Question: What problem does single table design solve?
Answer: The missing join. Related items of different kinds share a partition key, so one query returns them in one round trip. It also lets several kinds share an index.

Question: When is a single table a poor choice?
Answer: When the access patterns are still unknown or change often, or when the items are never read together. The keys fit only the planned questions, and one table also means shared backups, streams and rights. Separate tables are then simpler and cost the same.

Question: When do you store a list inside an item and when as separate items?
Answer: Inside, if it is small, limited and always read with the parent, because one write is atomic and cheap. As separate items if it can grow without limit, if parts change independently, or if single parts are queried. The limit of 400 KB for each item also decides.
