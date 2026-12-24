---
title: Running the stack in production
level: advanced
---

## Lifecycle, tiers and shard sizes
Logs grow every day, and disks do not. Without a plan, a log cluster ends in one of two ways: the disk is full, or thousands of tiny indexes make it slow. This lesson shows how to plan the life of the data.

### Shards in one minute

An index is divided into **shards**. A shard is a complete small search engine that lives on one node. A **primary shard** receives writes. A **replica** is a copy on another node, which answers searches and takes over if the node fails. With one primary and one replica, every document is stored twice.

Every shard costs memory and work, even if it is nearly empty. So the number of shards matters more than most people expect. A common target is 10 to 50 GB per primary shard. Elasticsearch refuses new indexes when the cluster would have more than 1,000 normal shards per data node (`cluster.max_shards_per_node`), and a healthy cluster stays well below it.

```python
services, days, copies = 40, 90, 2
gb_per_day = 60

daily_index_shards = services * days * copies
print("one index per service and day:", daily_index_shards, "shards")
print("average size:", round(gb_per_day / services, 1), "GB")

primaries = gb_per_day * days / 40
print("rollover at 40 GB:", round(primaries * copies), "shards")
```

Output:
```text
one index per service and day: 7200 shards
average size: 1.5 GB
rollover at 40 GB: 270 shards
```

The data is the same. Only the division is different.

### Index lifecycle management

**ILM**, index lifecycle management, moves the backing indexes of a data stream through phases without your help.

```json
PUT _ilm/policy/shop-logs
{
  "policy": {
    "phases": {
      "hot": { "actions": {
        "rollover": { "max_primary_shard_size": "40gb", "max_age": "7d" } } },
      "warm": { "min_age": "3d", "actions": {
        "forcemerge": { "max_num_segments": 1 } } },
      "delete": { "min_age": "30d", "actions": { "delete": {} } }
    }
  }
}
```

- **Rollover** starts a new index at 40 GB or after 7 days, whichever comes first.
- `min_age` in later phases is counted **from the rollover**, not from the creation. An index that was filled for 7 days and is deleted 30 days after rollover holds events that are up to 37 days old. Remember this when a rule says "at most 30 days".
- **Forcemerge** joins the internal files of an index, called segments. Do it only when nothing is written any more.

You connect the policy in the index template with `"index.lifecycle.name": "shop-logs"`. For simple needs there is the **data stream lifecycle**: you give only a retention, such as `"data_retention": "30d"`, and Elasticsearch handles rollover itself.

If an index does not move on, ask `GET logs-shop.api-prod/_ilm/explain`. It shows the phase, the step and the error.

### Tiers

Yesterday's logs are read often, last month's hardly ever. **Data tiers** put them on different machines.

| Tier | Data | Machines |
|---|---|---|
| hot | being written, searched often | fast disks, much processor |
| warm | some days old, no writes | larger, cheaper disks |
| cold | rarely searched | cheap, may work without replicas |
| frozen | hardly ever searched | reads from object storage, small local cache |

A node gets its tier through its role, for example `data_hot`. ILM moves the indexes. Cold and frozen data can come from **searchable snapshots**: the data lies in object storage, and only the parts that a search needs are loaded. This is cheap and slower, and it needs a paid license.

Why not simply delete single old documents? A delete only marks a document, and the space comes back later when segments are merged. Millions of deletes are heavy work. Deleting a whole index is only the removal of files.

### How much disk?

Start from the raw volume per day. The stored size is often near the raw size, but it depends on the fields, so **measure it with your own data**. Then: daily size x days x (1 + replicas), plus about 25 percent of free space, because Elasticsearch stops filling a disk long before it is full.

### Exercise

You receive 100 GB of logs a day, and the stored size is the same. They must stay for 30 days with one replica. Calculate the disk space with 25 percent added, and the number of primary shards of 40 GB.

### Solution

```python
stored = 100 * 30 * 2
print("data:", stored, "GB, with reserve:", round(stored * 1.25), "GB")
print("primary shards:", round(100 * 30 / 40))
```

Output:
```text
data: 6000 GB, with reserve: 7500 GB
primary shards: 75
```

With the replicas these are 150 shards, which three data nodes handle easily. If only the last three days are searched often, 600 GB need fast disks, and the rest can go to a warm tier.

### Key points

- Plan for shards of 10 to 50 GB, with rollover by size instead of an index per day.
- `min_age` counts from the rollover, so data lives longer than the number suggests.
- Tiers keep fresh data on fast machines and old data on cheap ones.
- Deleting whole indexes is cheap, deleting documents is not.

### Questions

Question: Why are many small indexes a problem, even if the total data is small?
Answer: Each index has at least one shard, and each shard costs memory, file handles and management in the cluster state. Every search over a pattern must ask all of them. A few larger shards hold the same data at much lower cost, so I use rollover by size.

Question: A policy says delete after 30 days, but you find events that are 36 days old. Is ILM broken?
Answer: Probably not. The age counts from the rollover. If an index was written for a week before the rollover, its first events are already a week old when counting starts. For a strict limit I lower max_age for rollover and the delete age, so that the sum fits.

Question: What is the difference between a primary and a replica shard?
Answer: The primary receives a write first and passes it to its replicas. A replica is a full copy on another node. It answers searches and is promoted if the primary's node fails. The number of primaries is fixed when the index is created, the number of replicas can be changed at any time.

Question: How do you estimate the size of a cluster for logs?
Answer: I measure the stored size per day with real data and multiply it by days and copies, and add about a quarter of free space. Then I check that shards are between 10 and 50 GB and that hot nodes can handle the peak of writes. At last I test with the expected peak load.

## Lost, late and refused logs
"The line is on the server, but not in Kibana." This sentence is the daily work of whoever runs the stack. The event left a file and did not arrive. You need the places where it can stop, in order.

### Four different reasons

| Reason | Sign | Where to look |
|---|---|---|
| Late | everything is there, some minutes later | queues, answers with status 429 |
| Refused | single events are missing, always of one kind | shipper log, answers with status 400 |
| Wrong time | the event is there under another date | search without time limit |
| Never sent | whole files or hosts are missing | path, rights, registry |

### Late: the cluster is overloaded

Every node has a queue for writes. When it is full, the node answers with **429**, "too many requests". This is not an error to fear. It is the protection of the cluster. Shippers wait and send again, with growing pauses. So 429 means delay, and it becomes loss only if the source cannot wait.

If 429 comes every day, reduce the work: drop debug lines in the shipper, use larger batches (some megabytes per request), and raise `index.refresh_interval` from one second to 30 seconds for logs. A **refresh** makes new documents searchable, and each one creates a small segment that costs work. More nodes in the hot tier or more primary shards spread the writes. A write load on a single shard is bound to one node, no matter how many nodes you have.

### Refused: the document does not fit

A bulk request can succeed as a whole while single documents fail. The answer has `"errors": true` and a reason for each. The two classics are:

- **Type conflict.** `user` is a number, and a service sends an object. The reason says `document_parsing_exception`, or `mapper_parsing_exception` in older versions.
- **Too many fields.** An index allows 1,000 fields by default. If a program uses changing values as **keys**, every document brings new fields until the limit is reached. This is a **mapping explosion**.

```python
import json


def fields(value, path=""):
    if not isinstance(value, dict):
        return {path}
    found = set()
    for key, inner in value.items():
        found |= fields(inner, f"{path}.{key}".strip("."))
    return found


bad, good = set(), set()
for customer in range(500):
    bad |= fields({"visits": {f"customer-{customer}": 1}})
    good |= fields({"visit": {"customer": f"customer-{customer}", "count": 1}})
print(len(bad), len(good))
print(json.dumps({"visit": {"customer": "customer-7", "count": 1}}))
```

Output:
```text
500 2
{"visit": {"customer": "customer-7", "count": 1}}
```

The good form has a fixed set of keys, and the changing part is a value. If you cannot change the program, map the object as `flattened`, or set `"dynamic": false` for the index. Then unknown fields are kept in the original document, but they cannot be searched. Raising the limit only delays the problem, and a huge mapping slows the whole cluster, because every node keeps it in memory.

### Keeping the refused ones

A refused event is lost if nobody holds it. Logstash can write it to its dead letter queue. Ingest pipelines have `on_failure`. Newer versions of Elasticsearch offer a **failure store** for data streams, a separate place next to the stream that takes events which could not be processed. Whichever you use, count these events and set an alert on the number.

### Wrong time and never sent

If a parser reads the date wrongly, the event may lie in the future or in the year 1970. Search for a unique word over a very wide time range, including the future. For files that were never sent, check on the host: does the pattern in `paths` fit, may the user of the shipper read the file, and does its log say "Harvester started" or a similar line for this file?

### A test with a known line

The fastest way is to follow one line. Write a line with a unique word into the log file. Look into the log of the shipper with debug output, then into the statistics of Logstash (`GET localhost:9600/_node/stats`), then search in Elasticsearch directly, and only then in Kibana. The place where the word disappears is the place of the problem.

### Exercise

Since yesterday, all events of the new version of `search` are missing. The older version on other hosts works. The shipper's log contains `object mapping for [query] tried to parse field [query] as object, but found a concrete value`. Explain it and repair it.

### Solution

The mapping has `query` as an object, because the old version sent something like `{"query": {"text": "tea"}}`. The new version sends plain text in `query`. A field cannot be both, so each event is refused with status 400. Quick repair: in the ingest pipeline, rename the text value to `query.text`. Lasting repair: agree on one shape in the program. The refused events can be sent again if the log files or a dead letter queue still hold them.

### Key points

- 429 means wait and repeat, 400 means this document will never fit.
- A bulk answer must be checked for errors of single documents.
- Changing values belong in values, never in keys.
- Follow one known line through each station to find where it stops.

### Questions

Question: What does status 429 from Elasticsearch mean, and is data lost?
Answer: A write queue is full, and the node refuses more work for now. A correct client waits and repeats, so the data is late but not lost. If it happens regularly, I reduce the volume, use bigger batches and a longer refresh interval, or add capacity to the hot nodes.

Question: What is a mapping explosion, and how do you prevent it?
Answer: The number of fields grows without end, usually because ids or user input are used as JSON keys. Documents are then refused at the field limit, and the large cluster state slows all nodes. I use fixed keys, flattened for free objects, and switch dynamic mapping off for log indexes.

Question: Some log events are missing, and the bulk requests return status 200. How can that be?
Answer: Bulk returns 200 for the request even if single items failed. Each item has its own status in the answer, and the field errors is true. The client must read it, repeat items with 429 and store items with 400 for inspection.

Question: How do you find out where a missing log line got lost?
Answer: I write a line with a unique word at the source and check each station in order: shipper log, Logstash statistics and failure tags, the Elasticsearch index without a time filter, then the data view and time range in Kibana. The first station without the word shows the cause.

## Security, snapshots and upgrades
A log cluster knows a lot about your company: names of machines, addresses of customers, errors with internal details. It is also a system that must survive a mistake by its own administrators. This lesson covers the three duties of the operator: who may do what, how data is saved, and how versions change.

### Users, roles and API keys

A **role** is a list of rights on the cluster, on indexes and in Kibana. Users get roles, often through single sign-on or a company directory. Programs should not use a person's password. They get an **API key**, which can be limited and removed on its own.

```json
POST _security/api_key
{
  "name": "filebeat-web-01",
  "expiration": "180d",
  "role_descriptors": {
    "write_shop_logs": {
      "cluster": ["monitor"],
      "index": [
        { "names": ["logs-shop.*-*"], "privileges": ["auto_configure", "create_doc"] }
      ]
    }
  }
}
```

`create_doc` allows adding documents, but not reading, changing or deleting them. If an attacker takes over a web server and finds the key, they cannot erase their traces in the logs or read other services. Give people read rights by pattern, for example `logs-shop.*-prod` for the shop team. Some editions can also hide single fields or documents from a role.

Never use the user `elastic`, the built-in administrator, in a shipper or in daily work.

### Encryption

There are two connections. The HTTP layer on port 9200 is for clients, and the **transport layer** on port 9300 is for nodes among each other. Both need TLS in production. Since version 8, a new cluster creates certificates at the first start. Do not solve a certificate error in a client by switching off the check. Give the client the certificate authority with `ssl.certificate_authorities`.

### Replicas are no backup

A replica protects you when a machine fails. It does not protect you when somebody deletes an index, because the deletion happens on all copies at once. For this you need a **snapshot**, a copy in a separate **repository**, usually object storage.

```json
PUT _slm/policy/nightly
{
  "schedule": "0 30 1 * * ?",
  "name": "<shop-{now/d}>",
  "repository": "backups",
  "config": { "indices": ["logs-shop.*"], "include_global_state": true },
  "retention": { "expire_after": "30d", "min_count": 7 }
}
```

**SLM**, snapshot lifecycle management, runs this every night at 01:30 UTC and removes old ones. Snapshots are incremental: only new segments are copied, so the second one is fast. Copying the data directory of a running node by hand is not a backup, because the files change during the copy.

A backup that was never restored is only a hope. Practice it: restore one index under another name with `rename_pattern`, open it, compare the number of documents. Ask also whether you need backups of all logs. Many teams save only the logs that a law requires, plus the configuration: templates, policies, pipelines and Kibana objects.

### Upgrades

Within one major version you can do a **rolling upgrade**: one node after the other is stopped, updated and started, while the cluster keeps working.

1. Read the notes on breaking changes and run the Upgrade Assistant in Kibana.
2. Take a snapshot. Going back to an older version is not possible in place, so the snapshot is your only way back.
3. Set `cluster.routing.allocation.enable` to `primaries`, so that the cluster does not start to copy shards because of a short stop.
4. Update one node, wait until it has joined, set the option back, and wait for `green`. Then take the next one.
5. Update the nodes that can become master last.
6. After Elasticsearch, update Kibana, then Logstash and the shippers.

For a jump to the next major version, first go to the last minor version of the current one. An index can be read in the next major version, but not in the one after it. So very old indexes must be copied with `_reindex` or deleted first.

### Exercise

A colleague suggests: "Three replicas are safer than snapshots, and we save the storage bucket." Answer with two situations.

### Solution

First: somebody runs `DELETE` on the wrong data stream, or a wrong lifecycle policy removes it. All replicas are gone in the same second. Second: a software error or an attacker damages the whole cluster, or the data center fails. The replicas are inside the same cluster. A snapshot lies outside and can be restored into a new cluster. Replicas are for running on without a break, and snapshots are for coming back.

### Key points

- Shippers get an API key with `create_doc` only.
- TLS protects both the client port and the traffic between nodes.
- Replicas help against failing machines, snapshots against deletion and disasters.
- Upgrade order: Elasticsearch, Kibana, Logstash, shippers. There is no way back without a snapshot.

### Questions

Question: Why does a shipper need only the right create_doc?
Answer: It only adds events. If its key is stolen, the attacker cannot read, change or delete logs, so they cannot hide their traces or see data of other systems. An expiry date and one key per host or group also limit the damage.

Question: Do replicas replace backups?
Answer: No. Every deletion or wrong change is copied to the replicas at once, and they live in the same cluster. A snapshot in a separate repository allows restoring an earlier state, also into a new cluster. Restoring should be practiced regularly.

Question: Describe a rolling upgrade of a three node cluster.
Answer: After checking breaking changes and taking a snapshot, I limit shard allocation, stop one node, update it, start it, allow allocation again and wait for green. I repeat this for each node, with the master-eligible ones last. Then follow Kibana, Logstash and the shippers.

Question: A client reports an unknown certificate authority. Why not simply turn off verification?
Answer: Then the client would accept any server that pretends to be Elasticsearch, and an attacker in the network could read the logs and the credentials. The right way is to give the client the certificate of our own authority.

## Cluster health: yellow, red and slow
At three in the morning the message says "cluster status red". Panic leads to restarts, and restarts make it worse, because the cluster must move data again. With four requests you can find most causes.

### What the colors mean

| Status | Meaning | Searches | Danger |
|---|---|---|---|
| green | all shards are assigned | complete | none |
| yellow | all primaries are there, a replica is missing | complete | a second failure can lose data |
| red | at least one primary is missing | incomplete | some data cannot be read or written |

A cluster with a single node and one replica per index is always yellow. A replica is never placed on the node of its primary, because it would not protect anything there. On your laptop this is fine. In production it is a warning.

### The four requests

```json
GET _cluster/health?filter_path=status,number_of_nodes,unassigned_shards
GET _cat/nodes?v&h=name,node.role,heap.percent,cpu,disk.used_percent
GET _cat/shards?v&h=index,shard,prirep,state,node&s=state
GET _cluster/allocation/explain
```

The first tells you how bad it is and whether a node is missing. The second shows nodes under pressure. The third lists shards, with the unassigned ones among them. The fourth is the most useful: it explains in words **why** a shard cannot be placed. Typical answers:

- **"node left"**: a node has gone. Bring it back first. After one minute the cluster begins to build new replicas elsewhere.
- **"the node is above the low watermark"**: the disk is too full.
- **"cannot allocate because all found copies are stale or corrupt"**: the good copy lies on a node that is away. Get this node back. Forcing an old copy means accepting lost data.
- **"node does not match index setting"**: a lifecycle policy asks for a tier that has no node.

### The disk watermarks

| Disk used | What Elasticsearch does |
|---|---|
| 85 percent | places no more shards here, apart from primaries of new indexes |
| 90 percent | moves shards away from this node |
| 95 percent | makes all indexes with a shard there read-only, deleting is allowed |

At 95 percent, writing stops with the error `index read-only / allow delete`. Free space by deleting the oldest indexes or by adding a node. Current versions remove the block when the usage falls below the high mark. Shippers go on where they stopped. Set your own alert at 75 percent, so that you never see this. On very large disks, newer versions use an amount of free space instead of these percentages.

### Losing the majority

One node is the **elected master**. It manages the cluster state, that is, which indexes exist and where shards are. To elect one, more than half of the master-eligible nodes must agree. This prevents two halves of a broken network from both thinking they are in charge.

```python
for nodes in (1, 2, 3, 5):
    majority = nodes // 2 + 1
    print(nodes, "master-eligible, majority", majority, "can lose", nodes - majority)
```

Output:
```text
1 master-eligible, majority 1 can lose 0
2 master-eligible, majority 2 can lose 0
3 master-eligible, majority 2 can lose 1
5 master-eligible, majority 3 can lose 2
```

Two nodes are no better than one here. So a cluster for production has three, in three different zones if possible. The third can be a small node with the roles `master` and `voting_only`, which holds no data.

### Slow searches

1. Is one search guilty? `GET _tasks?actions=*search&detailed` shows running ones, and you can cancel a task. Typical guilty ones: a dashboard over 90 days that refreshes every ten seconds, or a leading star.
2. Is the **heap** full? The Java memory should be at most half of the machine's memory and below about 31 GB. The other half is needed by the operating system to cache files. If the heap stays above 85 percent, look for too many shards and huge aggregations. A **circuit breaker** then refuses requests with "Data too large" to save the node from a crash.
3. Is one node hotter than the others? `GET _nodes/hot_threads` shows what it is doing. Often all new writes go to a single shard.
4. Are there too many shards? See the lesson on lifecycle.

### Exercise

`_cat/nodes` shows three nodes with 96, 71 and 70 percent disk use. Writing fails. Explain the situation, name the immediate step and one cause for the difference.

### Solution

The first node passed 95 percent, so every index with a shard on it became read-only, and the current log index is one of them. Immediately: delete the oldest backing indexes or lower the retention, then check that the block is gone. The difference often comes from a few very large shards that ended up on one node, because Elasticsearch moves whole shards and cannot place them evenly if there are few. Smaller shards by an earlier rollover help. Also check whether something else fills this disk.

### Key points

- Yellow means a missing copy, red means missing data.
- `_cluster/allocation/explain` tells you the reason in words.
- 95 percent disk use stops writing; alert much earlier.
- Three master-eligible nodes are the minimum for surviving the loss of one.

### Questions

Question: What is the difference between a yellow and a red cluster?
Answer: Yellow means all primary shards work, but at least one replica is not assigned, so searches are complete and redundancy is missing. Red means that at least one primary shard is missing, so part of the data cannot be searched or written. Red needs action at once.

Question: Writing fails with an error about a read-only index. What happened?
Answer: A node went over the flood-stage watermark of 95 percent disk use, so Elasticsearch blocked writing for indexes on that node. I free space by deleting old indexes or adding capacity. Current versions lift the block by themselves when usage falls below the high watermark.

Question: Why do you need three master-eligible nodes and not two?
Answer: Electing a master needs a majority. With two nodes the majority is two, so losing one stops the cluster, just as with a single node. With three, two remain and can still decide. The rule prevents two separate halves from both accepting changes.

Question: Why should you not give all memory of the machine to the Java heap?
Answer: Elasticsearch reads its index files through the file cache of the operating system, and this cache needs free memory. So the heap gets at most half. Above about 31 GB, Java also loses compressed pointers, so a slightly larger heap can hold less.
