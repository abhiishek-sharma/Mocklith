---
title: In depth
level: advanced
---

## Shards and the life of an index
An index is split into shards, and each shard is a separate search engine with its own cost in memory and files. For logs, a new small index every day for every service soon gives thousands of shards, and the cluster gets slow or unstable even with little data. Use a data stream with a lifecycle policy instead. It starts a new backing index when the current one reaches a size or an age, moves old ones to cheaper machines and deletes them in the end. A common target is primary shards of some tens of gigabytes. Deleting a whole old index is cheap, while deleting many single documents is slow, because they are only marked and must be merged away later.

```json
{
  "policy": {
    "phases": {
      "hot": { "actions": {
        "rollover": { "max_primary_shard_size": "50gb", "max_age": "7d" } } },
      "warm": { "min_age": "7d", "actions": {
        "forcemerge": { "max_num_segments": 1 } } },
      "delete": { "min_age": "30d", "actions": { "delete": {} } }
    }
  }
}
```

### Key points

- Every index has at least one shard, and each shard costs memory, files and coordination.

### Questions

Question: Why is it a problem to create one small index per service per day, even if the total data is small?
Answer: Every index has at least one shard, and each shard costs memory, files and coordination. Thousands of tiny shards load the cluster more than a few large ones with the same data.

## Too many fields and lost logs
With dynamic mapping, every new key in a JSON log becomes a field. If a program uses ids as keys, the number of fields grows without end. This is called mapping explosion. It makes the cluster state large and hits the limit on fields, and then new documents are refused. A second reason for refusal is a type conflict: one service sends `user` as text and another as an object. Refused logs are lost if nobody looks, so count rejected documents and keep them in a separate index. Use a fixed mapping, `flattened` for free-form objects, and put changing ids in values. When Elasticsearch is overloaded it answers 429. Shippers must then wait and retry, and a durable queue in front can hold a long peak.

```json
{
  "mappings": {
    "dynamic": false,
    "properties": {
      "@timestamp": { "type": "date" },
      "service": { "type": "keyword" },
      "message": { "type": "text" },
      "labels": { "type": "flattened" }
    }
  }
}
```

### Key points

- Each id becomes a new field, so the mapping grows until the field limit refuses documents and the cluster slows down.

### Questions

Question: A service logs objects that use customer ids as keys. What happens in Elasticsearch, and how do you fix it?
Answer: Each id becomes a new field, so the mapping grows until the field limit refuses documents and the cluster slows down. Put the id in a value of one fixed field, or map the object as flattened.
