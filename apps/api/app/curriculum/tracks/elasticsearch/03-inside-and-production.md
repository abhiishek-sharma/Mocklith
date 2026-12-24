---
title: How it works and how to run it
level: advanced
---

## The life of a write
You saved a product, and the search does not show it. You changed it twice at the same moment from two servers, and one change is gone. Both become clear when you know what a write does.

### From request to disk

1. The node that receives the request computes the shard from the document id and forwards the write to the **primary shard**.
2. The primary checks the document against the mapping, adds it to a memory buffer, and writes the operation to the **translog**, a log file on disk.
3. It sends the operation to all replica shards that are in sync and waits for them.
4. You get the answer. By default the translog is flushed safely to disk before that, so a crash does not lose the write.

At this point `GET` by id works, but a search does not see the document. Searches read **segments**, small finished index files. A **refresh** turns the buffer into a new segment. It happens about once a second, but only on indexes that were searched in the last 30 seconds. This is why people call the search near real time.

A segment never changes after it was written. An update writes a new version and marks the old one as deleted. A delete only marks. Background **merges** join small segments to larger ones and leave out the deleted documents.

```python
class Index:
    def __init__(self):
        self.buffer, self.segments, self.latest = {}, [], {}

    def write(self, doc_id, text):
        self.buffer[doc_id] = text
        self.latest[doc_id] = text

    def refresh(self):
        if self.buffer:
            for segment in self.segments:
                for doc_id in self.buffer:
                    segment.pop(doc_id, None)      # mark the old version
            self.segments.append(self.buffer)
            self.buffer = {}

    def search(self, word):
        return [i for s in self.segments for i, t in s.items() if word in t]


index = Index()
index.write(1, "red shoe")
print(index.latest[1], index.search("red"))
index.refresh()
print(index.search("red"), len(index.segments))
index.write(1, "blue shoe")
index.refresh()
print(index.search("red"), index.search("blue"), len(index.segments))
```

Output:
```text
red shoe []
[1] 1
[] [1] 2
```

### Refresh options

| Parameter on a write | Effect |
|---|---|
| none | visible after the next normal refresh |
| `refresh=wait_for` | the answer comes after a refresh made it visible |
| `refresh=true` | forces a refresh now; for tests, not for every write |

If a user must see an own change in a list at once, use `wait_for` for that write. Forcing a refresh each time creates many tiny segments and slows down everything.

### Two writers

Two servers read stock 5, both compute 4 and save. One sale is lost. Each document has `_seq_no` and `_primary_term`, which change with every write. Send back the values that you read, and the write is refused with 409 if somebody was faster.

```http
PUT /products/_doc/1?if_seq_no=362&if_primary_term=2
{ "name": "Red running shoes", "stock": 4 }

POST /products/_update/1?retry_on_conflict=3
{
  "script": {
    "source": "ctx._source.stock -= params.sold",
    "params": { "sold": 1 }
  }
}
```

This is **optimistic concurrency control**. The second form runs a small script, in a language called Painless, on the shard itself, so there is no gap between reading and writing. Use `params` for values and keep the source text the same. Then the script is compiled once. For data that comes from a database, send the row's version number with `version_type=external`. Older changes that arrive late are then refused.

### Preparing documents on the way in

An **ingest pipeline** changes documents before they are stored. It has a list of processors, such as `rename`, `date`, `grok` for parsing text lines, `set` and `remove`.

```http
PUT /_ingest/pipeline/clean_logs
{
  "processors": [
    { "grok": {
        "field": "message",
        "patterns": ["%{IP:client} %{WORD:method} %{URIPATH:path}"] } },
    { "remove": { "field": "message" } }
  ],
  "on_failure": [
    { "set": { "field": "error", "value": "{{ _ingest.on_failure_message }}" } }
  ]
}
```

Test it with `POST /_ingest/pipeline/clean_logs/_simulate` before use. Set it for an index with `index.default_pipeline`.

### Exercise

A price import updates 50,000 products each minute, although most prices did not change. The cluster is busy with merges. What do you change in the import?

### Solution

Send only real changes. Compare the new price with the last one in the database, or use `_update` with `doc`, which by default does nothing if the document would stay the same. Collect the updates in bulk requests, do not set `refresh=true`, and raise `refresh_interval` to 30 seconds if users can accept that delay. Each avoided write is one document less that a merge must clean up later.

### Key points

- A write goes to a buffer and the translog, then to the replicas; a refresh makes it searchable.
- Segments never change, so updates write a new version and merges clean up later.
- Use `if_seq_no` and `if_primary_term`, or a script, against lost updates.
- Do not force a refresh on each write.

### Questions

Question: A user saves a product and does not see it in search for a second. Is data lost? What can you do?
Answer: No, the write is safe in the translog, but it becomes searchable only at the next refresh. If the user must see it at once, send that write with refresh=wait_for, and avoid forcing a refresh on every write.

Question: What happens inside when you update one field of a document?
Answer: Elasticsearch reads the old source, merges the change, writes a whole new document into a new segment, and marks the old one as deleted. The space comes back when segments are merged. So very frequent updates of large documents are expensive.

Question: How do you stop two processes from overwriting each other?
Answer: With optimistic concurrency control. The write carries the _seq_no and _primary_term that were read, and it fails with status 409 if the document changed since then. The program reads again and repeats its work.

## Aliases, templates and data streams
The type of a field cannot be changed, yet the needs of an application change all the time. Log data grows without end, yet nobody wants to keep it forever. Both problems are solved by not depending on one fixed index name.

### Changing a mapping without downtime

An **alias** is a second name that points at one or more indexes. The application uses only the alias `products`. The real index is `products_v1`.

```http
PUT /products_v2
{ "mappings": { "properties": { "zip": { "type": "keyword" } } } }

POST /_reindex?wait_for_completion=false
{ "source": { "index": "products_v1" }, "dest": { "index": "products_v2" } }

POST /_aliases
{
  "actions": [
    { "remove": { "index": "products_v1", "alias": "products" } },
    { "add": { "index": "products_v2", "alias": "products",
               "is_write_index": true } }
  ]
}
```

`_reindex` reads every document from `_source` and stores it again under the new mapping. It runs as a background task, and you can follow it with `GET /_tasks/<id>`. The change of the alias happens in one atomic step, so no request sees a gap. Keep the old index for some days. Going back is one more alias call.

Writes that arrive during the copy are the difficult part. Common ways are to write to both indexes during the change, or to note the start time and copy everything that changed since then. If the data comes from a database, fill the new index from there. For speed, set `"number_of_replicas": 0` and `"refresh_interval": "-1"` on the new index during the copy, and set them back afterwards.

### Index templates

When new indexes are created automatically, they need the right mapping. An **index template** applies to all new indexes whose name matches a pattern.

```http
PUT /_index_template/app_logs
{
  "index_patterns": ["logs-app-*"],
  "data_stream": {},
  "priority": 200,
  "template": {
    "settings": {
      "number_of_shards": 1,
      "index.lifecycle.name": "logs_30_days"
    },
    "mappings": {
      "properties": {
        "@timestamp": { "type": "date" },
        "level":      { "type": "keyword" },
        "message":    { "type": "text" }
      }
    }
  }
}
```

Parts that several templates share can be kept in component templates and listed under `composed_of`. A changed template affects only indexes that are created later.

### Data streams

Logs, metrics and events are only added, never changed, and each has a time. A **data stream** is made for them. You write to one name, `logs-app-shop`, and behind it is a row of hidden indexes. Only the newest one receives writes. When it is large or old enough, a **rollover** creates the next one.

```http
POST /logs-app-shop/_doc
{
  "@timestamp": "2026-03-01T10:15:00Z",
  "level": "error",
  "message": "payment timed out"
}
```

Each document needs `@timestamp`. In a bulk request, only the action `create` is allowed. Deleting old data means deleting a whole index, which takes a moment. A delete by query over billions of documents would only mark them and cause heavy merges.

### Index lifecycle management

A **lifecycle policy** says what happens to each index with age.

```http
PUT /_ilm/policy/logs_30_days
{
  "policy": {
    "phases": {
      "hot": {
        "actions": {
          "rollover": { "max_primary_shard_size": "50gb", "max_age": "7d" }
        }
      },
      "warm": {
        "min_age": "7d",
        "actions": { "forcemerge": { "max_num_segments": 1 } }
      },
      "delete": { "min_age": "30d", "actions": { "delete": {} } }
    }
  }
}
```

| Phase | Idea |
|---|---|
| hot | receives writes, on the fastest machines |
| warm | still searched, no longer written |
| cold, frozen | rarely searched; can be kept as a searchable snapshot on object storage |
| delete | removed |

`min_age` counts from the rollover. The policy is checked every ten minutes by default. If an index is stuck, `GET /logs-app-shop/_ilm/explain` names the step and the error.

### Key points

- Let the application use an alias from the first day, so you can change the index behind it.
- `_reindex` copies into the new mapping, and moving the alias is atomic.
- Data streams with rollover and a lifecycle policy are the design for logs.
- Old time data is removed by deleting whole indexes and not single documents.

### Questions

Question: You need to change a field from text to keyword on a live index. How?
Answer: Create a new index with the right mapping, copy the data with _reindex, handle the writes that arrive meanwhile, compare counts and samples, and move the alias in one atomic call. The old index stays for a while as a way back.

Question: Why should an app search through an alias and not the real index name?
Answer: Some mapping changes need a new index. With an alias you can build the new one and then switch the name in one step, so the app needs no change and users see no gap.

Question: How do you delete log data after 30 days efficiently?
Answer: Write to a data stream with rollover, and let a lifecycle policy delete whole indexes after 30 days. That only removes files. A delete by query marks each document and makes the cluster rewrite its segments.

## Shards, replicas and cluster nodes
One server has limits of disk, memory and processor, and it can fail. Elasticsearch spreads an index over several nodes in pieces.

### Primaries and replicas

An index has a number of **primary shards**. Each document lives in exactly one of them. The shard is computed from a hash of the id, or of a `routing` value that you give:

```python
from zlib import crc32


def shard_for(doc_id, primaries):
    return crc32(doc_id.encode()) % primaries


ids = [f"order-{n}" for n in range(1000)]
three = {i: shard_for(i, 3) for i in ids}
four = {i: shard_for(i, 4) for i in ids}
print([list(three.values()).count(s) for s in range(3)])
print("would move:", sum(three[i] != four[i] for i in ids) > 600)
```

Output:
```text
[349, 333, 318]
would move: True
```

The program shows why the number of primaries is fixed when the index is created. With another number, most documents would belong somewhere else. You can only build a new index, with `_reindex`, `_split` or `_shrink`.

A **replica** is a copy of a primary on another node. Replicas serve searches too, and one of them becomes the primary when a node dies. Their number can change at any time. The default is one primary and one replica.

### Health

| Color | Meaning |
|---|---|
| green | all primaries and replicas are assigned |
| yellow | all primaries work, but at least one replica is missing |
| red | at least one primary is missing; part of the data is not available |

One node with the default settings is always yellow, because a replica is never placed on the same node as its primary. `GET /_cluster/health` shows the color, and `GET /_cluster/allocation/explain` says why a shard has no place.

### How many shards?

Every shard costs memory and work, and a search must ask one copy of each. Thousands of tiny shards are the most common design mistake. Very large ones are slow to move and to recover. A common aim is 10 to 50 GB for each shard. An index with 5 GB needs one primary. An index of 200 GB needs about five. Test with your own data and queries.

If each customer searches only own data, `?routing=customer_42` on writes and searches puts that customer into one shard, and the search asks only that one. A very large customer then makes one shard too big.

### What the nodes do

| Role | Work |
|---|---|
| master eligible | can be elected to manage the cluster: indexes, mappings, places of shards |
| data | stores shards and runs searches |
| ingest | runs ingest pipelines |
| coordinating only | takes requests, asks the shards, joins the answers |

Any node can take a request and coordinate it. The elected **master** holds the cluster state. An election needs more than half of the votes, which prevents a **split brain**, where two halves of a cut network both accept changes. With two master eligible nodes, the loss of one can stop the cluster. So use three, in three different zones.

### What a search does

A search has two phases. In the **query phase** the coordinating node asks one copy of each shard for its best ids and scores. In the **fetch phase** it loads the documents only for the final results. If a shard fails, you may still get an answer with fewer hits. Check `_shards.failed` and `timed_out` in the response.

Scores use the statistics of each shard alone. With little data on several shards the same text can get different scores. In tests, use one primary shard, or `search_type=dfs_query_then_fetch`.

### Exercise

A cluster has three data nodes. An index has 3 primaries and 1 replica and holds 90 GB without replicas. How much disk is used in total, how many shards does each node hold, and what is the health after one node fails?

### Solution

Six shards of 30 GB make 180 GB, so two shards on each node. When a node fails, two shards are gone. If one was a primary, its replica takes over. All primaries exist again, so the state is yellow. After a delay of one minute by default, the two remaining nodes build the missing copies, and the cluster becomes green if they have enough disk space.

### Key points

- The number of primary shards is fixed at creation, and the number of replicas is not.
- Yellow means a missing copy, and red means missing data.
- Few shards of 10 to 50 GB are better than many small ones.
- Three master eligible nodes give a safe majority.

### Questions

Question: Why can you not change the number of primary shards?
Answer: The place of a document is computed from the hash of its id and the number of shards. With another number, existing documents would be looked for in the wrong place. A new index is needed, by reindexing, splitting or shrinking.

Question: The cluster is yellow. How serious is that?
Answer: All data is available, but some replicas are missing, so another failure could lose data or make it unavailable. The allocation explain API gives the reason, for example too few nodes, a full disk, or a node that just left.

Question: Why three master eligible nodes and not two?
Answer: A decision needs a majority. With two nodes the majority is two, so losing one stops the cluster. With three, one can fail and the other two still agree.

## Finding out why a search is slow
"The search is slow" is not a diagnosis. The time can go into one bad query, too many shards, a lack of memory, or a busy cluster. Measure in this order.

### One query

Every answer has `took`, the milliseconds inside the cluster. If `took` is small and the user waits, look at the network, the size of the answer or your application.

`"profile": true` shows the time for each part of a query on each shard. Kibana draws it as a tree. The **slow log** collects queries above a limit in normal operation:

```http
PUT /products/_settings
{
  "index.search.slowlog.threshold.query.warn": "1s",
  "index.search.slowlog.threshold.query.info": "300ms"
}
```

### Usual causes

| Cause | Better |
|---|---|
| wildcard at the start, `*shoe` | n-grams, or the field type `wildcard` |
| conditions in `must` that need no score | `filter` |
| `now` in a filter | `now/m` or `now/h`, so the result can be cached |
| deep pages with `from` | `search_after` |
| many fields in `multi_match` | `copy_to` one combined field |
| large `_source` | ask only for the needed fields |
| scripts for each document | compute the value when you store the document |
| hundreds of small shards | larger shards, fewer indexes |

`copy_to` in a mapping collects the values of several fields in one field for searching.

### Caches

The **filter cache** keeps the results of filters that are used often. The **shard request cache** keeps whole answers for requests with `size: 0`, which means aggregations of dashboards, until a refresh brings new data. The most important cache is the **file system cache** of the operating system, because segments are read from files.

That explains the main rule for memory: give the Java heap at most half of the memory, and stay below about 30 GB of heap. The rest is not wasted. It holds the index files. Above that limit, Java also needs larger pointers, so more heap can give less room.

### Loading a lot of data

1. Use the bulk API. Begin with requests of 5 to 15 MB and measure.
2. Send from several threads until you see status 429, then use fewer.
3. For a first load, set `refresh_interval` to `-1` and replicas to 0. Set both back afterwards.
4. Let Elasticsearch choose ids if you do not need your own. It then skips the check for an existing document.

Status **429** means that a queue is full, or that a **circuit breaker** stopped a request that would need too much memory. Wait and try again, with a longer pause each time. Do not answer it by making the queues longer.

### Looking at the cluster

```http
GET /_cat/nodes?v&h=name,heap.percent,cpu,load_1m,disk.used_percent
GET /_cat/shards/products?v&s=store:desc
GET /_cat/thread_pool/search,write?v&h=node_name,name,active,queue,rejected
GET /_nodes/hot_threads
GET /_tasks?actions=*search&detailed
```

Watch these numbers: heap that stays above 75 percent, rejected requests, search latency, pending tasks of the master, unassigned shards and disk use. A single node with much more load than the others often holds more shards of the busiest index.

`POST /_tasks/<id>/_cancel` stops a running search. Give your searches a `timeout`, so that one bad query cannot run for minutes.

### Exercise

A dashboard sends the same aggregation every few seconds, with the filter `"gte": "now-24h"`. It is slow each time. What would you change?

### Solution

`now` changes every millisecond, so each request differs and nothing can be cached. Rounding with `"gte": "now-24h/m"` gives the same request for a whole minute, and `size: 0` lets the shard request cache keep the answer. If it is still slow, aggregate in advance: a `transform` job writes hourly numbers into a small index, and the dashboard reads that.

### Key points

- Compare `took` with the time that the user sees, then use the profile and the slow log.
- Give the heap at most half of the memory, since the file cache does the main work.
- Round `now` in filters so that results can be cached.
- 429 means slow down and retry, not raise the limits.

### Questions

Question: Search became slow for everybody at once. What do you check first?
Answer: The state of the cluster: health, heap, processor load, rejected searches, running tasks and hot threads. One heavy query, a large import, merges, or a node that left and causes shard copies can take the resources. I then look at the slow log to see which query it is.

Question: Why should the heap not get all of the memory?
Answer: Lucene reads its segments through the file system cache of the operating system, which uses the memory that is left. If the heap takes everything, searches read from disk. A very large heap also makes garbage collection pauses longer.

Question: How do you speed up the first load of 200 million documents?
Answer: Bulk requests of moderate size from several workers, no replicas and no refresh during the load, and generated ids if possible. Afterwards I turn both settings back on, and I watch for rejected writes to find the right number of workers.

## Security, backups and daily operations
Search clusters hold copies of customer data and logs with personal details. Open clusters on the internet are found by scanners within hours. This lesson covers what must be in place before real data goes in.

### Access

Since version 8 a new node starts with security on: it creates a password for the user `elastic`, certificates, and encrypted connections. `elastic` may do everything. Use it to set up others, not in applications.

A **role** lists rights on the cluster and on indexes. An application gets an **API key** with only the rights that it needs.

```http
POST /_security/api_key
{
  "name": "shop-search",
  "expiration": "90d",
  "role_descriptors": {
    "read_products": {
      "indices": [
        { "names": ["products*"], "privileges": ["read"] }
      ]
    }
  }
}
```

The program sends the encoded key in the header `Authorization: ApiKey ...`. Create one key for each service, so you can take back one without stopping the others.

- Never let a browser talk to Elasticsearch directly. Your server builds the query and accepts only a search text and known filters.
- Never put user text into query JSON by joining strings, and never into a script source. Use the client library and `params`.
- For customers that share an index, add the customer filter in your server code for every query. Rights on single documents and fields exist too, depending on the license.
- Encrypt both the traffic between nodes and the HTTP traffic, and keep the nodes in a private network.

### Backups

A replica is not a backup. When somebody deletes an index, all copies are deleted. Copying the data directory of a running node gives a broken result. The only right way is a **snapshot** into a repository, for example object storage or a shared file system.

```http
PUT /_snapshot/nightly
{ "type": "s3", "settings": { "bucket": "example-search-backups" } }

PUT /_slm/policy/every_night
{
  "schedule": "0 30 1 * * ?",
  "name": "<nightly-{now/d}>",
  "repository": "nightly",
  "config": { "indices": ["products*"], "include_global_state": false },
  "retention": { "expire_after": "30d", "min_count": 7 }
}

POST /_snapshot/nightly/nightly-2026.03.01-abc/_restore
{
  "indices": "products_v2",
  "rename_pattern": "(.+)", "rename_replacement": "restored_$1"
}
```

Snapshots are **incremental**: only segments that are not in the repository yet are copied. Each one can still be restored alone. The restore above uses a new name, so you can compare before you switch an alias. Practice a restore regularly. If you can fill the index again from a database, measure how long that takes. It may be your backup.

### Disk limits

Elasticsearch protects itself when disks fill up.

| Watermark | Default | Effect |
|---|---|---|
| low | 85 percent | no new replica shards on this node |
| high | 90 percent | shards are moved away |
| flood stage | 95 percent | indexes with a shard on this node become read only |

If writes suddenly fail with a message about a `read-only-allow-delete` block, a disk is full. Delete old indexes or add space. The block goes away by itself once use falls below the high mark. On large disks these defaults also have an upper limit in free space.

### Upgrades and restarts

Within a major version you upgrade node by node without downtime. Take a snapshot first, read the list of breaking changes, and for a major upgrade go to the last minor version of the old line and check the upgrade assistant in Kibana. For each node: stop new shard copies by setting `cluster.routing.allocation.enable` to `primaries`, restart the node, set it back, and wait for green before the next one. You cannot go back to an older version on the same data, only restore a snapshot.

### What costs money

Without any price list, these choices decide the bill: the number of replicas, how long data is kept on fast disks, fields that are indexed but never searched, and oversized machines. Set `"index": false` for fields that you only show, leave out debug logs, move old data to cheaper nodes, and store hourly summaries in place of raw metrics after some weeks.

### Exercise

At 10:00 a script deletes the index `products_v2`, which is behind the alias `products`. A snapshot from 1:30 exists, and the products come from a database. What do you do?

### Solution

Stop the script first. Restore `products_v2` from the snapshot, which is usually the fastest way to a working search, and point the alias at it again if it was not restored with it. The changes since 1:30 are missing, so copy all products from the database that were changed after 1:00. Compare the counts. Then ask why the script had the right to delete an index, and give it a key without it.

### Key points

- Give each application its own API key with the smallest rights, and keep the cluster in a private network.
- A replica protects against a dead node, and only a snapshot protects against a deleted index.
- At 95 percent disk use, indexes become read only.
- Upgrade node by node, with a snapshot first.

### Questions

Question: Is an index with two replicas backed up?
Answer: No. Replicas copy every change at once, including a wrong delete or a bad update. They protect against lost machines. For mistakes you need snapshots in a separate repository, or the original data to rebuild from.

Question: All writes fail, and the error speaks of a read only block. What happened?
Answer: A node passed the flood stage limit of disk use, 95 percent by default. I free space by deleting old indexes or adding disk, and the block is removed once use is below the high mark. Then I look for the reason, such as a missing lifecycle policy.

Question: May the web page send its queries to Elasticsearch directly?
Answer: No. A visitor could change the query, read other indexes or send very expensive searches. The server should hold the key, accept only simple parameters, build the query itself and limit page size and time.
