---
title: Elasticsearch
group: data
summary: Index text for fast search, write good queries and plan shards.
aliases: Elastic Search, OpenSearch
---

# Basic

## The inverted index
Elasticsearch is a search engine that stores JSON documents in an index. For text, it builds an inverted index: a list of every term with the documents that contain it, like the index at the back of a book. A search looks up the terms and does not read every document. Before that, an analyzer turns text into terms, for example by splitting it into words and making them lower case. The same steps usually run on the search text, so `Running Shoes` can find `running shoes`. By default, results are ranked by score, which favors rare terms and shorter fields. Do not use it as the only copy of important data.

```http
PUT /products/_doc/1
{ "name": "Running Shoes", "price": 60 }

GET /products/_search
{ "query": { "match": { "name": "running" } } }
```

Question: Why is a word search in Elasticsearch fast even with millions of documents?
Answer: It looks up the word in an inverted index, which already lists the documents that contain it. It does not have to read every document.

## Text fields and keyword fields
A mapping tells Elasticsearch the type of each field. A `text` field is analyzed into terms, so it suits full text search. A `keyword` field is kept whole, so it suits exact filters, sorting and grouping, for example a status or an email. If you send documents without a mapping, Elasticsearch guesses, and by default a string gets both forms: `status` as text and `status.keyword` as keyword. The common trap is a `term` query on a text field. A `term` query is not analyzed, so it looks for `Paid` while the index holds `paid`, and finds nothing.

```http
PUT /orders
{
  "mappings": {
    "properties": {
      "note":   { "type": "text" },
      "status": { "type": "keyword" },
      "total":  { "type": "scaled_float", "scaling_factor": 100 }
    }
  }
}

GET /orders/_search
{ "query": { "term": { "status": "Paid" } } }
```

Question: A term query for "Paid" finds nothing on a text field, though documents contain that word. Why?
Answer: The text field was analyzed, so the stored term is probably the lower case "paid". A term query looks for the exact value it was given. Use a keyword field for exact matches or a match query for text.

# Intermediate

## Query context and filter context
A clause can answer two questions. In query context it asks "how well does this match?" and adds to the score. In filter context it asks "does this match, yes or no?", which costs less and can be cached. In a `bool` query, put full text in `must` or `should`, and put exact conditions such as status, dates and permissions in `filter`. If you put everything in `must`, you pay for scores you do not want, and a match on a status can change the ranking. When a query has `should` but no `must` or `filter`, at least one `should` clause has to match. Otherwise those clauses only raise the score.

```http
GET /products/_search
{
  "query": {
    "bool": {
      "must":   [ { "match": { "name": "running shoes" } } ],
      "filter": [
        { "term":  { "in_stock": true } },
        { "range": { "price": { "lte": 80 } } }
      ]
    }
  }
}
```

Question: Why should a condition such as in_stock go in filter and not in must?
Answer: It is a yes or no question, so a score for it has no meaning and could change the ranking. Filters skip scoring and can be cached, so they are also cheaper.

## Changing a mapping with an alias
You can add new fields to a mapping, but you cannot change the type or analyzer of an existing field, because the stored terms were already built with the old rules. The fix is a new index and a copy of the data with `_reindex`. To do this without downtime, let your app use an alias, which is a second name that points at an index. Fill the new index, compare it, then move the alias in one atomic call. Writes that arrive during the copy need a plan, for example writing to both indexes or copying changed documents again. An alias from the first day makes this easy.

```http
POST /_reindex
{ "source": { "index": "products_v1" }, "dest": { "index": "products_v2" } }

POST /_aliases
{
  "actions": [
    { "remove": { "index": "products_v1", "alias": "products" } },
    { "add":    { "index": "products_v2", "alias": "products" } }
  ]
}
```

Question: Why should an app search through an alias and not the real index name?
Answer: Some mapping changes need a new index. With an alias you can build the new one, then switch the name in one step, so the app needs no change and users see no gap.

# Advanced

## How a write becomes searchable
A new document goes into a memory buffer and into the translog, a log on disk that protects it if the node crashes. A refresh, by default about once a second on an index that is being searched, turns the buffer into a new segment that searches can see. That is why search is called near real time: a document you just saved may be missing from results, although fetching it by id works. Segments never change. An update writes a new document and marks the old one as deleted, and background merges later remove it. Many small segments and frequent refreshes slow heavy loading, so raise the refresh interval during a bulk import.

```http
PUT /logs/_settings
{ "index": { "refresh_interval": "30s" } }

PUT /products/_doc/2?refresh=wait_for
{ "name": "Trail Shoes", "price": 75 }
```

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

Question: Why does asking for page 1000 cost much more than asking for page 1?
Answer: Each shard must collect all its best results up to that depth, and one node must merge them, only to throw most away. With search_after, each request continues from the last result and stays cheap.
