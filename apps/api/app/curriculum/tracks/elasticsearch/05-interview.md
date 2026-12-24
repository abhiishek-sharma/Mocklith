---
title: Interview preparation
level: advanced
---

## Core questions, answered short and exactly
Most interviews about Elasticsearch begin with "how does it work?" and then follow one of your words. This lesson gives a frame for the first answer, the pairs that people confuse, and the small traps. Say the answers aloud. Reading them is not enough.

### The two minute answer

Asked "What is Elasticsearch?", go from the outside to the inside:

1. It stores JSON documents and makes them searchable over HTTP.
2. Text is analyzed into terms, and an inverted index maps each term to its documents.
3. Results are ranked with BM25. Exact values, sorting and grouping use keyword fields and doc values.
4. An index is split into primary shards with replicas over the nodes of a cluster.
5. It is near real time and not transactional, so it stands beside a main database.

Stop there. Each sentence invites a question that you can answer.

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| `text` and `keyword` | analyzed into terms; one exact term |
| `match` and `term` | analyzes the search text; does not |
| query and filter context | scores; only yes or no, can be cached |
| `object` and `nested` | values are mixed; each object stays separate |
| refresh and flush | makes data searchable; writes segments safely to disk and starts a new translog |
| inverted index and doc values | term to documents, for search; document to value, for sorting and grouping |
| replica and snapshot | against a lost node; against mistakes and total loss |
| `from` and `search_after` | page numbers, limited depth; continue after the last hit |
| alias and data stream | a second name for indexes; one name for a growing row of time indexes |

Doc values and the inverted index are a favorite. The inverted index answers "which documents contain this term?". Sorting asks the reverse, "which value has this document?", and that is what the column in doc values gives.

### Traps in short questions

- "How do I change a field type?" Not at all in the same index. Reindex and move an alias.
- "Does a refresh make data safe?" No. Safety comes from the translog and the replicas. Refresh is about visibility.
- "Does more replicas make writing faster?" No, slower, since each copy does the work. It helps reading and safety.
- "Is the total number of hits exact?" By default only up to 10,000.
- "Can I search part of a word with match?" No. Use n-grams, `search_as_you_type` or the `wildcard` field type.
- "Does a delete free space at once?" No. Merges do that later.

### Numbers to know

| Number | Meaning |
|---|---|
| 1 second | default refresh interval |
| 1 and 1 | default primaries and replicas |
| 10,000 | limit of `from + size`, and of the exact total |
| 1,000 | default limit of fields in an index, and of shards for each data node |
| 10 to 50 GB | usual size of a shard |
| half the memory, below about 30 GB | heap |
| 85, 90, 95 percent | disk watermarks |

### Reading a query aloud

You may get a query and the question "what does this return?". Read from the inside: which fields, of which type, analyzed or not, which parts are required. Then name one weakness.

```http
GET /articles/_search
{
  "query": {
    "bool": {
      "should": [
        { "match": { "title": "Solar Power" } },
        { "term":  { "title": "Solar Power" } }
      ],
      "filter": [{ "term": { "lang": "en" } }]
    }
  }
}
```

### Exercise

Say what this query returns if `title` is a text field with the standard analyzer, and correct it.

### Solution

The filter makes both `should` clauses optional. So every English article is returned, even without "solar" or "power". Those with the words come first. The `term` clause never matches, since the index holds only `solar` and `power` as single lower case terms.

The corrected form puts `match` into `must`. For a bonus on the exact title, use a keyword sub-field, as in `{"term": {"title.raw": "Solar Power"}}`, or a `match_phrase`, in `should`.

### Key points

- Explain from document to term, to score, to shard, to cluster.
- Refresh is about visibility, the translog about safety, replicas about lost nodes, snapshots about mistakes.
- With a filter, `should` becomes optional. This is the most common trick in query questions.

### Questions

Question: Explain what happens from the moment a user searches until the results appear.
Answer: A node takes the request and becomes the coordinator. It analyzes nothing itself but sends the query to one copy of each shard. Each shard analyzes the text, finds and scores matches in its segments, and returns the best ids and scores. The coordinator merges them, fetches the source of the final hits from their shards, and answers.

Question: What are doc values?
Answer: A column store on disk that maps each document to the value of a field. It is used for sorting, aggregations and scripts, while the inverted index is used to find documents. Text fields have no doc values, which is why you cannot sort by them.

Question: What is the difference between refresh and flush?
Answer: A refresh makes recent writes visible for searches by creating a new segment, which may still live only in the file cache. A flush commits segments safely to disk and starts a new translog. Refresh happens often and matters to users. Flush runs automatically and matters for recovery.

Question: How does Elasticsearch compare with the text search of a relational database?
Answer: The database keeps search in the same transaction and needs no second system, which is enough for many applications. Elasticsearch gives better ranking control, analysis for many languages, spelling tolerance, fast aggregations next to the hits, and it scales over many nodes. The price is another cluster and data that is slightly behind.

## Longer scenarios with full answers
Scenario questions have no single right answer. The interviewer wants to see an order: ask, measure, explain, fix, prevent. Try each one alone before you read on.

### How to structure an answer

1. **Ask** for the facts that change the answer: size of the data, number of searches and writes, what users see, what changed.
2. **Name what you look at**: the API, the setting or the graph.
3. **Give the likely cause** and why it fits.
4. **Fix it** with the smallest safe step.
5. **Prevent it** with an alert, a limit or a test.

### From symptom to first look

| Symptom | First look | Usual cause |
|---|---|---|
| no results for a word that exists | `_analyze`, the mapping | term on text, different analyzers |
| wrong combinations in results | the mapping | list of objects without `nested` |
| writes rejected with 429 | thread pools, bulk size | too many parallel loads |
| writes blocked | disk use | flood stage watermark |
| cluster red | `_cluster/allocation/explain` | lost nodes, no replica |
| master slow, long pending tasks | number of shards and fields | too many tiny shards, mapping explosion |
| node leaves again and again | heap, garbage collection logs | large aggregations, heap too small |

### Exercise

"We store logs of 40 services, 200 GB a day, and must keep them for 60 days. Design it."

### Solution

I first ask how the logs are searched. Usually nearly all searches touch the last two days. I use data streams, one for each group of services with the same fields and not one for each service, since 40 streams with small daily indexes give too many shards. An index template sets `keyword` for service, level and host, `text` for the message, and strict or limited dynamic fields.

A lifecycle policy rolls over at 50 GB for each primary shard. 200 GB a day are about four primaries of data each day, and with one replica 400 GB on disk each day before compression settings. The hot phase stays on fast disks for some days, then warm nodes with one segment for each shard, then searchable snapshots if the license allows it, and deletion at 60 days. That is about 24 TB in total with replicas, so I would ask whether old data needs a replica at all if it is in a snapshot, and whether debug logs are needed.

Shippers write in bulk with retries, with a queue such as Kafka in front if bursts are large. I alert on disk use, rejected writes and the delay between the event time and now.

### Exercise

"After a release, the search returns nothing for some products that clearly exist." How do you proceed?

### Solution

I take one product and one search text. `GET` by id shows whether the document is in the index at all. If not, the synchronization failed, so I look at the bulk errors. A strict mapping may refuse documents with a new field from the release. If the document exists, I check the mapping and run `_analyze` on both texts. Then I use `_explain` with the id, which says why the document does not match. A new filter, such as `in_stock`, also hides documents that do not have the field yet: `term` on a missing field never matches. The fix is to fill the field for old documents with `_update_by_query`, or to reindex. To prevent it, I add these cases to the search tests and an alert on bulk errors.

### Exercise

"Your e-commerce search is good for English. Now add German and Hindi." What changes?

### Solution

Each language needs its own analyzer, because stems and word borders differ. German has long compound words, so it may need a decompounding filter. I would use a field for each language, such as `name.de` and `name.hi`, or one index for each language if the catalogs differ. A single field with mixed languages would mix the statistics and use the wrong stemmer. The search asks the field of the user's language with a high weight and a field with the standard analyzer with a low one, since brand names are the same everywhere. I collect real searches in each language with native speakers and test with them. Vector search with a model for many languages can help as a second way.

### Exercise

"The bill for the cluster doubled in six months. What do you check?"

### Solution

I list indexes by size with `_cat/indices?v&s=store.size:desc` and compare growth with the number of users. Typical finds are logs without a lifecycle policy, old reindex copies such as `products_v1`, two replicas where one is enough, dynamic fields that nobody searches, and the same text indexed in five ways. I delete what is unused, shorten retention where the owners agree, move old data to cheaper nodes, and turn off indexing for fields that are only shown. Then I look at processor and heap use. If both are low, the machines are too large. A monthly report for each team keeps it that way.

### A story of your own

Prepare one real case. With no job experience, use the project of this course: a search that returned a phone case for "jacket", a list of 30 searches, a changed weight, and what happened to the other 29. That shows that you tune with evidence. Know the versions, the size of the data and one thing that you would do differently.

### Key points

- Ask, measure, explain, fix, prevent, in this order.
- For "no results", check the document, the mapping, the analyzer and `_explain`.
- For logs, speak about data streams, shard size, lifecycle and what can be thrown away.
- Name the exact API that you would call.

### Questions

Question: The cluster is red after two nodes died. What do you do?
Answer: I check with the health and allocation explain APIs which primaries are missing. If the nodes can come back with their disks, I bring them back, since that restores the data. If not, I restore the affected indexes from the last snapshot or rebuild them from the source. Then I add replicas and spread nodes over zones.

Question: A team wants one index per customer, with 5,000 customers. What do you say?
Answer: That gives at least 10,000 shards, most of them tiny, and the cluster state becomes heavy. I would put small customers into shared indexes with a customer field, a filter in the server code and routing by customer, and give an own index only to the largest ones.

Question: Your autocomplete finds "shirt" when users type "shoe". Why?
Answer: The edge n-gram filter probably runs on the search text too, so shoe is also searched as sh. The search analyzer must be a normal one, so that only the stored text is cut into beginnings.

Question: When would you add vector search?
Answer: When users describe things in other words than the documents do, and synonyms do not cover it. I would keep word search beside it, because vectors are weak at product codes and names, and merge both result lists by rank. I would measure on real searches first, since vectors cost memory and need a model for each new document and query.

Question: How would you reindex 2 TB without hurting users?
Answer: Into a new index with no replicas and no refresh, in slices with a limit on requests per second, at quiet hours, while watching search latency. New writes go to both indexes or are copied afterwards. I compare counts and test searches, add replicas, move the alias, and keep the old index for some days.
