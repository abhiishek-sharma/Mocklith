---
title: Going further
level: intermediate
---

## One table per query
Cassandra has no joins, so you design from the questions your app asks and not from the entities. If you need orders by customer and orders by status, make two tables that hold the same facts with different keys, and write to both. Writes are cheap, and duplicate data is normal here. You must then keep the copies in step: a logged batch makes sure all its writes happen in the end, but it is slower, and readers may see one copy change before the other. Keep partitions limited in size, with about 100 MB as a common guide. A partition that grows forever needs a time bucket, such as the month, in its key.

```sql
CREATE TABLE orders_by_customer (
  customer_id uuid, ordered_at timestamp, order_id uuid, total decimal,
  PRIMARY KEY (customer_id, ordered_at, order_id)
);

CREATE TABLE orders_by_status (
  status text, day date, order_id uuid, customer_id uuid,
  PRIMARY KEY ((status, day), order_id)
);
```

### Key points

- There are few statuses, so without the day all paid orders ever made would sit in one partition that keeps growing on the same nodes.

### Questions

Question: Why does orders_by_status include the day in its partition key?
Answer: There are few statuses, so without the day all paid orders ever made would sit in one partition that keeps growing on the same nodes. The day limits the size of each partition and spreads the load.

## Tunable consistency
Each partition is stored on several nodes, set by the replication factor. For each read or write you choose how many of them must answer. `ONE` is fast and survives more failures but can return old data. `QUORUM` means more than half. If the replicas that answer a read and the replicas that confirmed the write add up to more than the replication factor, they share at least one node, so the read sees the write. With a factor of 3, quorum on both sides gives 2 + 2 > 3 and still works with one node down. With several data centers, `LOCAL_QUORUM` avoids waiting for the far one.

```python
def overlaps(replicas, write, read):
    return write + read > replicas


print("ONE and ONE:", overlaps(3, 1, 1))
print("QUORUM and QUORUM:", overlaps(3, 2, 2))
print("ALL and ONE:", overlaps(3, 3, 1))
```

Output:
```text
ONE and ONE: False
QUORUM and QUORUM: True
ALL and ONE: True
```

### Key points

- Both make reads see the latest confirmed write.

### Questions

Question: With three replicas, why are quorum writes and quorum reads often better than writing to all and reading from one?
Answer: Both make reads see the latest confirmed write. But writing to all fails as soon as one node is down, while quorum needs only two of three and keeps working.
