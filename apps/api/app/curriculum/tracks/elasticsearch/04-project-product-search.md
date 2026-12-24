---
title: Project: a product search
level: advanced
---

## Building the search of a small shop
This project puts the parts together. A shop has a table of products in a database. The search page needs a text field with tolerance for spelling errors, filters for category and price, numbers beside each category, suggestions while typing, and pages.

### Step 1: write down the searches

Begin with the questions and not with the data. The page needs: find by words in the name, brand and description; filter by category, price and stock; count by category; sort by relevance or price; suggest names from the first letters. From this follows what each field needs.

| Field | Searched | Filtered, counted, sorted |
|---|---|---|
| name | text, prefix | sorted by raw value |
| brand | text | keyword |
| category | no | keyword |
| price, in_stock | no | number, boolean |
| description | text | no |

### Step 2: the index

```http
PUT /catalog_v1
{
  "settings": { "number_of_shards": 1, "number_of_replicas": 1 },
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "name": {
        "type": "text", "analyzer": "english",
        "fields": {
          "raw":    { "type": "keyword" },
          "typing": { "type": "search_as_you_type" }
        }
      },
      "brand": {
        "type": "text",
        "fields": { "raw": { "type": "keyword" } }
      },
      "category":    { "type": "keyword" },
      "description": { "type": "text", "analyzer": "english" },
      "price":       { "type": "scaled_float", "scaling_factor": 100 },
      "in_stock":    { "type": "boolean" },
      "sales":       { "type": "integer" }
    }
  }
}

POST /_aliases
{ "actions": [{ "add": { "index": "catalog_v1", "alias": "catalog" } }] }
```

### Step 3: build the query in code

The page sends plain parameters. One function turns them into a query. It has no network access, so it is easy to test.

```python
MAX_SIZE = 50


def build_search(text="", category=None, max_price=None, page=1, size=20):
    size = min(max(size, 1), MAX_SIZE)
    page = min(max(page, 1), 100)
    filters = [{"term": {"in_stock": True}}]
    if max_price is not None:
        filters.append({"range": {"price": {"lte": max_price}}})
    must = {"match_all": {}}
    if text.strip():
        must = {
            "multi_match": {
                "query": text.strip()[:100],
                "fields": ["name^3", "brand^2", "description"],
                "fuzziness": "AUTO",
                "prefix_length": 1,
            }
        }
    body = {
        "query": {"bool": {"must": [must], "filter": filters}},
        "aggs": {"categories": {"terms": {"field": "category", "size": 20}}},
        "from": (page - 1) * size,
        "size": size,
        "_source": ["name", "brand", "price"],
    }
    if category:
        body["post_filter"] = {"term": {"category": category}}
    return body


body = build_search("rain jaket", category="outdoor", max_price=90, page=2)
print(body["query"]["bool"]["filter"])
print(body["from"], body["size"], body["post_filter"])
print(build_search(size=5000)["size"])
```

Output:
```text
[{'term': {'in_stock': True}}, {'range': {'price': {'lte': 90}}}]
20 20 {'term': {'category': 'outdoor'}}
50
```

The limits protect the cluster: a visitor cannot ask for 5,000 results or send a text of a megabyte. `prefix_length: 1` says that the first letter must be right, which makes fuzzy search cheaper and its results better. The category is a `post_filter`, so the counts of the other categories stay visible.

### Step 4: run it from a program

```python
from elasticsearch import Elasticsearch, helpers

client = Elasticsearch("http://localhost:9200", request_timeout=5)


def load(rows):
    actions = (
        {"_index": "catalog", "_id": row["sku"], "_source": row["doc"]}
        for row in rows
    )
    done, errors = helpers.bulk(client, actions, raise_on_error=False)
    for error in errors:
        print("not stored:", error)
    return done


def search(**params):
    answer = client.search(index="catalog", **to_client(build_search(**params)))
    return [hit["_source"] for hit in answer["hits"]["hits"]]


def to_client(body):
    body = dict(body)
    body["from_"] = body.pop("from")
    body["source"] = body.pop("_source")
    return body
```

The Python client is a separate package with the same major version as the server. It names two parameters differently, because `from` is a reserved word in Python. The id is the product number, so loading twice overwrites and does not create copies.

### Step 5: suggestions while typing

```http
GET /catalog/_search
{
  "size": 5,
  "_source": ["name"],
  "query": {
    "multi_match": {
      "query": "rain ja",
      "type": "bool_prefix",
      "fields": ["name.typing", "name.typing._2gram", "name.typing._3gram"]
    }
  }
}
```

`bool_prefix` treats the last word as a beginning and the others as whole words. In the browser, wait about 200 milliseconds after the last key before you send a request, and ignore answers that arrive late for an older text.

### Step 6: keep it in step with the database

Do not write to both systems in one request handler. If the second write fails, they differ from then on. Instead, write a row into an **outbox** table in the same database transaction as the product change. A worker reads the outbox and sends the current product to Elasticsearch, with retries. A job each night compares the number of products and repairs differences.

### Step 7: test

Test the function above without a server. Then start a container in your test run, create the index, load ten documents, call `refresh`, and check real searches: a spelling error, a filter, an empty text, a page after the end. Keep a file with 30 real searches and the product that must be in the first three results.

### Exercise

Users complain: they type "jacket" and get a cheap phone case whose description says "fits in every jacket". Which change would you make?

### Solution

Raise the difference between the fields, for example `name^6`, or add a `should` clause that rewards documents with the word in the name or category. Do not remove the description, since rare words are found only there. Check your 30 searches before and after. A boost that fixes this case can harm another.

### Key points

- Derive the mapping from the searches that the page needs.
- Build queries in one tested function, with limits for size, page and text length.
- Send changes through an outbox and a worker, not with two writes in one request.
- Judge relevance with a list of real searches.

### Questions

Question: How do you keep a search index in step with a relational database?
Answer: The change and an outbox row are written in one database transaction. A worker sends the current state of the row to the index and repeats on failure, using the database id so that repeats do no harm. A regular comparison finds what was missed. Writing to both systems from the request leaves differences when one write fails.

Question: Why is the category filter a post_filter in this design?
Answer: Aggregations are computed on the documents that match the query. With the category in the query, all other categories would show no count. A post_filter reduces only the hits after the counts are done.

Question: How would you test search quality?
Answer: With a fixed list of real searches and the documents that must appear near the top, run after each change to mapping or query. I also watch searches without results and searches without a click in production, and add those to the list.
