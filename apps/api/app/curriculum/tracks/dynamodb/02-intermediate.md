---
title: Going further
level: intermediate
---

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

### Key points

- An index only holds items that have its key attributes.

### Questions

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

### Key points

- The check and the update are one atomic step on the server.

### Questions

Question: Two buyers try to take the last item at the same moment. How does the condition keep the stock correct?
Answer: The check and the update are one atomic step on the server. The first write makes the stock zero, so the second fails its condition and changes nothing.
