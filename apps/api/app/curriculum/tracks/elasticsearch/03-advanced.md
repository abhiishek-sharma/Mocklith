---
title: In depth
level: advanced
---

## How a write becomes searchable
A new document goes into a memory buffer and into the translog, a log on disk that protects it if the node crashes. A refresh, by default about once a second on an index that is being searched, turns the buffer into a new segment that searches can see. That is why search is called near real time: a document you just saved may be missing from results, although fetching it by id works. Segments never change. An update writes a new document and marks the old one as deleted, and background merges later remove it. Many small segments and frequent refreshes slow heavy loading, so raise the refresh interval during a bulk import.

```http
PUT /logs/_settings
{ "index": { "refresh_interval": "30s" } }

PUT /products/_doc/2?refresh=wait_for
{ "name": "Trail Shoes", "price": 75 }
```

### Key points

- No, the write is safe in the translog, but it becomes searchable only at the next refresh.

### Questions

Question: A user saves a product and does not see it in search for a second. Is data lost? What can you do?
Answer: No, the write is safe in the translog, but it becomes searchable only at the next refresh. If the user must see it at once, send that write with refresh=wait_for, and avoid forcing a refresh on every write.

## Choosing shards and paging deeply
An index is split into primary shards, each a separate search engine, and replicas are copies that add safety and read capacity. The number of primaries is fixed when you create the index, so changing it means a split, a shrink or a reindex. Too many small shards waste memory and make each search ask more places. Very large ones are slow to move and recover. A common target is some tens of gigabytes per shard. Deep paging is costly for the same reason: for page 1000, every shard must return all its top results up to that point. By default `from` plus `size` may not pass 10,000. Use `search_after` with a stable sort.

```http
GET /orders/_search
{
  "size": 50,
  "sort": [ { "created_at": "desc" }, { "order_id": "asc" } ],
  "search_after": [ "2026-02-01T10:15:00Z", "A-1042" ]
}
```

### Key points

- Each shard must collect all its best results up to that depth, and one node must merge them, only to throw most away.

### Questions

Question: Why does asking for page 1000 cost much more than asking for page 1?
Answer: Each shard must collect all its best results up to that depth, and one node must merge them, only to throw most away. With search_after, each request continues from the last result and stays cheap.
