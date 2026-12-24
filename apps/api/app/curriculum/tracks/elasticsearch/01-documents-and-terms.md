---
title: Documents, terms and mappings
level: basic
---

## What a search engine does differently
A shop has a million products, and a visitor types "red running shoes". In a relational database you could write `WHERE name LIKE '%running%'`. That reads every row, compares letters and not words, misses "Runner", and returns the rows in no useful order. A search engine solves these problems. **Elasticsearch** is a server that stores JSON documents, prepares their text for search, and answers questions over HTTP. The same engine is also used for logs and for counting and grouping large amounts of data.

### The inverted index

The speed comes from the **inverted index**. A normal table goes from a document to its words. An inverted index goes the other way: for each word it keeps the list of documents that contain it, like the index on the last pages of a printed book. One entry is called a **term**, and the list behind it is a **postings list**.

This small program builds one.

```python
from collections import defaultdict

docs = {
    1: "Red running shoes",
    2: "Blue shoes for running",
    3: "Red rain jacket",
}
index = defaultdict(list)
for doc_id, text in docs.items():
    for term in text.lower().split():
        index[term].append(doc_id)

for term in ["red", "running", "shoes", "jacket"]:
    print(term, index[term])


def search(text):
    lists = [set(index.get(t, [])) for t in text.lower().split()]
    return sorted(set.intersection(*lists))


print(search("Red shoes"))
```

Output:
```text
red [1, 3]
running [1, 2]
shoes [1, 2]
jacket [3]
[1]
```

The search for "Red shoes" never looks at the texts. It fetches two short lists and compares them. With a million documents the lists are longer, but the search still skips every document that holds none of the words.

Two details in the program matter for the whole course. First, the text was changed before it was stored: it became lower case and was split into words. This step is called **analysis**. Second, the search text went through the same step. If only one side were changed, `Red` would not find `red`.

### Ranking

A database answers yes or no for each row. A search engine also asks how well a document fits, and gives it a **score**. Rare words count more than common ones, and a match in a short text counts more than one in a long text. The results come back with the highest score first. You can influence this, and a later lesson shows how.

### The words you will meet

| Term | Meaning |
|---|---|
| document | one JSON object, for example one product |
| field | one key of the document, such as `name` |
| index | a named collection of documents, similar to a table |
| mapping | the list of fields and their types, similar to a schema |
| node | one running Elasticsearch process |
| cluster | one or more nodes that work together |
| shard | a part of an index that lives on one node |

Inside each shard works **Lucene**, a Java library that builds and reads the inverted index. Elasticsearch adds the HTTP interface, the distribution over many nodes, and most of the query language. **OpenSearch** is a separate project that started as a copy of Elasticsearch 7.10. The basics in this course are the same in both, while newer features differ.

### What it is not

Elasticsearch is not a good only home for important data. It has no transactions over several documents and no foreign keys, and joins are limited. The usual design keeps the truth in a relational database and copies what people search to Elasticsearch. If the search index is lost or its design changes, you build it again from the database.

It also costs memory, disk and care. For a few thousand rows, or for one simple search field, the text search of your database is often enough. Choose a search engine when you need good ranking, spelling tolerance, several languages, counts by category beside the results, or search over many millions of documents.

### Key points

- An inverted index goes from a term to the documents that contain it, so a search does not read every document.
- Text is analyzed before it is stored, and the search text goes through the same steps.
- Results are ranked by a score and not only filtered.
- Keep the original data in a database and treat the search index as a copy that you can rebuild.

### Questions

Question: Why is a word search in Elasticsearch fast even with millions of documents?
Answer: It looks up the word in an inverted index, which already lists the documents that contain it. It combines a few such lists and never reads the text of documents that cannot match.

Question: Why is Elasticsearch usually not the main database of an application?
Answer: It has no transactions over several documents, no foreign keys and only limited joins, and changes become searchable with a small delay. Teams keep the truth in a database and copy the searchable part, so the index can be rebuilt at any time.

Question: When would you not add Elasticsearch to a project?
Answer: When the data is small and the search is simple. The database's own text search is then good enough, and you avoid running a second system and keeping two copies in step.

## Running a node and storing documents
You need a server to practice with. The quickest way is a container. Elasticsearch listens on port 9200 and speaks HTTP with JSON, so any HTTP client works.

```bash
docker run --name es -p 127.0.0.1:9200:9200 \
  -e discovery.type=single-node \
  -e xpack.security.enabled=false \
  -m 2g elasticsearch:9.1.0

curl http://localhost:9200
```

`discovery.type=single-node` tells the node not to look for others. The second setting turns off passwords and encryption. Do this only on your own machine: since version 8 security is on by default, and it must stay on wherever other people can reach the server. The port is bound to `127.0.0.1` for the same reason.

> If the container stops at once on Linux with a message about `vm.max_map_count`, the kernel limit is too low. Raise it with `sudo sysctl -w vm.max_map_count=262144`.

**Kibana** is the web interface. Its page Dev Tools has a console where you write the method, the path and the body. This course uses that short form.

### Create, read, change, delete

```http
PUT /products/_doc/1
{ "name": "Red running shoes", "price": 60, "in_stock": true }

GET /products/_doc/1

POST /products/_update/1
{ "doc": { "price": 55 } }

DELETE /products/_doc/1
```

The path has the index, the word `_doc` and the id. If the index does not exist, it is created. `PUT` with an existing id replaces the whole document, so fields that you leave out are gone. `_update` merges the fields under `doc` into the existing document. `POST /products/_doc` without an id lets Elasticsearch choose one.

Reading a document gives it back under `_source`, together with some metadata:

```json
{
  "_index": "products",
  "_id": "1",
  "_version": 1,
  "_seq_no": 0,
  "_primary_term": 1,
  "found": true,
  "_source": { "name": "Red running shoes", "price": 60, "in_stock": true }
}
```

Use `PUT /products/_create/1` when a second attempt must fail and not replace. It returns status 409 if the id exists.

### A first search

```http
GET /products/_search
{
  "query": { "match": { "name": "running" } },
  "_source": ["name", "price"],
  "size": 5
}
```

The answer has a part `hits`. `hits.total.value` is the number of matches, and `hits.hits` is the list with `_id`, `_score` and `_source`. Without `size` you get 10 results. By default the total is counted exactly only up to 10,000. Above that, `relation` says `gte`, which means "at least". Set `track_total_hits` to true if you need the exact number.

A document that you just saved may be missing from a search for about a second, though `GET` by id finds it. New documents become searchable at the next **refresh**. In a test, add `?refresh=true` to the write.

### Many documents at once

One HTTP request per document is slow. The **bulk** API takes many actions in one request. Its body is not one JSON object but lines: an action, then its document, and a line break at the very end.

```http
POST /products/_bulk
{ "index": { "_id": "1" } }
{ "name": "Red running shoes", "price": 60 }
{ "index": { "_id": "2" } }
{ "name": "Blue rain jacket", "price": 90 }
{ "delete": { "_id": "7" } }
```

A bulk request can partly fail and still return status 200. Always read `errors` in the answer and then the entries in `items`.

### Status codes

| Code | Usual meaning |
|---|---|
| 200, 201 | done, created |
| 400 | wrong query, or a value that does not fit the field type |
| 404 | no such index or document |
| 409 | the document exists, or somebody else changed it first |
| 429 | the cluster is too busy; wait and try again |

### Exercise

Write the requests that store a book with id 10 in the index `books` only if it does not exist, then change its price to 12 without touching other fields, and then delete it.

### Solution

```http
PUT /books/_create/10
{ "title": "Growing Herbs", "price": 15 }

POST /books/_update/10
{ "doc": { "price": 12 } }

DELETE /books/_doc/10
```

`_create` protects against overwriting. `PUT /books/_doc/10` with only the price would remove the title.

### Key points

- `PUT _doc` replaces the whole document, and `_update` with `doc` merges fields.
- Use the bulk API for many documents, and check `errors`, since status 200 does not mean that every action worked.
- A new document is searchable after the next refresh, by default about a second later.
- Never expose a node without security.

### Questions

Question: You sent PUT with only one field to change a price, and now the name is missing. What happened?
Answer: PUT on _doc replaces the whole document with the body that was sent. To change some fields, use the _update endpoint with a doc object, which merges them into the existing document.

Question: A bulk request returned 200, but some documents are missing. How is that possible?
Answer: Each action in a bulk request succeeds or fails on its own. The status code describes only the request as a whole. The code must check the errors flag and read the status of each item.

Question: Why is a new document found by id but not by a search?
Answer: Reading by id is served in real time, while searches see only documents that were part of the last refresh. By default that happens about once a second on an index that is in use.

## Mappings and field types
Every field in an index has a type, and the type decides what you can do with it. The **mapping** is the list of these types. If you store documents without one, Elasticsearch guesses from the first value that it sees. This is **dynamic mapping**. It is handy for a first try and causes many problems later, because a type cannot be changed once it is set.

### Text and keyword

This is the most important choice. A `text` field is analyzed into terms. It suits full text search: names, descriptions, messages. A `keyword` field is kept whole as one term. It suits exact filters, sorting and grouping: a status, a country code, an email address, a tag.

| Question | `text` | `keyword` |
|---|---|---|
| "Running Shoes" is stored as | `running`, `shoes` | `Running Shoes` |
| search for one word | yes | no |
| exact filter, sort, group | no | yes |
| typical fields | title, description | status, sku, city |

With dynamic mapping, a string gets both: `name` as text and `name.keyword` as keyword. The second one ignores values longer than 256 characters. This is why you often see `.keyword` in queries on other people's indexes.

### Writing a mapping

```http
PUT /products
{
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "name": {
        "type": "text",
        "fields": { "raw": { "type": "keyword", "ignore_above": 256 } }
      },
      "description": { "type": "text" },
      "sku":         { "type": "keyword" },
      "price":       { "type": "scaled_float", "scaling_factor": 100 },
      "stock":       { "type": "integer" },
      "active":      { "type": "boolean" },
      "created_at":  { "type": "date" }
    }
  }
}
```

`name` is a **multi-field**: one value in the document, indexed in two ways. You search `name` and sort by `name.raw`. With `"dynamic": "strict"`, a document with an unknown field is refused. `false` stores such a field in `_source` without making it searchable, and `true`, the default, adds it to the mapping.

### Other types that you will use

| Type | Use |
|---|---|
| `long`, `integer`, `double`, `scaled_float` | numbers for ranges and calculations |
| `date` | ISO text or milliseconds; stored in UTC |
| `boolean`, `ip` | true or false; network addresses with ranges |
| `object` | a JSON object, flattened into dotted names |
| `nested` | a list of objects that must stay separate |
| `flattened` | one object with many unknown keys |
| `geo_point` | a place, for distance queries |
| `dense_vector` | a list of numbers for search by meaning |

An identifier made of digits, such as an order number, is usually better as a `keyword`. You look it up exactly and never add it to another number.

There is no array type. Any field may hold one value or a list of values of the same type, and `"tags": ["sale", "new"]` works with a plain `keyword` mapping.

### What cannot be changed

You can add a new field at any time. You cannot change the type or the analyzer of an existing field, because the terms on disk were already built with the old rules. You need a new index and must copy the data. A later lesson shows how to do that without downtime.

Dynamic mapping makes this painful in two ways. If the first document has `"zip": 10115`, the field becomes a number, and a later `"zip": "SW1A"` is refused with status 400. And if keys come from user data, such as `{"user_8123": 5}`, each key becomes a field. This is a **mapping explosion**. It fills the memory of the cluster, so an index stops at 1,000 fields by default. Put such data into a `flattened` field or into a list of `{key, value}` objects.

### Exercise

A document describes a support ticket: a subject that people search, a status, a customer email, a creation time and a list of tags. Choose the types. People also sort by subject.

### Solution

```http
PUT /tickets
{
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "subject": {
        "type": "text",
        "fields": { "raw": { "type": "keyword" } }
      },
      "status":     { "type": "keyword" },
      "email":      { "type": "keyword" },
      "created_at": { "type": "date" },
      "tags":       { "type": "keyword" }
    }
  }
}
```

Only the subject needs analysis. Sorting needs the whole value, so it has a keyword sub-field. The list of tags needs no special type.

### Key points

- `text` is analyzed for full text search, and `keyword` is kept whole for filters, sorting and grouping.
- A multi-field indexes one value in two ways.
- Write the mapping yourself, because the type of a field cannot be changed later.
- Do not let user data create field names.

### Questions

Question: What is the difference between a text field and a keyword field?
Answer: A text field is split into terms by an analyzer, so single words can be found and scored. A keyword field stores the whole value as one term, so it suits exact filters, sorting and aggregations.

Question: What is dynamic mapping, and why do teams turn it off in production?
Answer: Elasticsearch adds unknown fields and guesses their type from the first value. A wrong guess cannot be corrected without a new index, and uncontrolled keys can create thousands of fields. With dynamic set to strict or false you decide what is indexed.

Question: A product code is always digits. Would you map it as a number?
Answer: Usually as a keyword. It is looked up exactly and never used in calculations or ranges, and leading zeros would be lost as a number. Keyword lookups are also what the engine does best.

## Analyzers: how text becomes terms
A user searches for "shoe" and expects to find "Running Shoes". The index must therefore not hold the text as written. An **analyzer** turns text into terms in three steps:

1. **Character filters** change the raw text, for example they remove HTML tags.
2. One **tokenizer** cuts the text into pieces called tokens.
3. **Token filters** change, drop or add tokens: lower case, stop words, stems, synonyms.

You can watch it work. The `_analyze` endpoint is the first tool to use when a search does not find what it should.

```http
POST /_analyze
{ "analyzer": "english", "text": "The Runners' new Shoes!" }
```

The answer lists the tokens `runner`, `new` and `shoe`. The English analyzer made everything lower case, dropped the common word "the", and cut endings to a common **stem**. The default analyzer is `standard`. It splits at word borders and makes tokens lower case, but it does not stem and removes no stop words. With it the tokens are `the`, `runners`, `new` and `shoes`.

This program imitates the steps.

```python
import re

STOP = {"the", "a", "for", "and"}


def analyze(text, stem=False):
    text = re.sub(r"<[^>]+>", " ", text)          # character filter
    tokens = re.findall(r"\w+", text)             # tokenizer
    tokens = [t.lower() for t in tokens]          # token filters
    tokens = [t for t in tokens if t not in STOP]
    if stem:
        tokens = [re.sub(r"(ing|s)$", "", t) for t in tokens]
    return tokens


print(analyze("<b>The</b> Walking Shoes"))
print(analyze("<b>The</b> Walking Shoes", stem=True))
print(analyze("shoe for walks", stem=True))
```

Output:
```text
['walking', 'shoes']
['walk', 'shoe']
['shoe', 'walk']
```

With stems, "Walking Shoes" and "shoe for walks" give the same terms, so each finds the other. Real stemmers follow many more rules and still make mistakes: they work on letters and do not know meanings.

### Building your own

```http
PUT /articles
{
  "settings": {
    "analysis": {
      "filter": {
        "shop_synonyms": {
          "type": "synonym_graph",
          "synonyms": ["sneaker, trainer", "tv => television"]
        }
      },
      "analyzer": {
        "article_index": {
          "tokenizer": "standard",
          "filter": ["lowercase", "asciifolding", "porter_stem"]
        },
        "article_search": {
          "tokenizer": "standard",
          "filter": ["lowercase", "asciifolding", "shop_synonyms", "porter_stem"]
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "body": {
        "type": "text",
        "analyzer": "article_index",
        "search_analyzer": "article_search"
      }
    }
  }
}
```

`asciifolding` turns letters with accents into plain ones, so "cafe" finds the word with an accent too. The order of the filters matters, because each one receives the output of the one before.

The field has two analyzers. `analyzer` runs when a document is stored, and `search_analyzer` runs on the search text. Synonyms are applied only at search time here. So you can change the list without building the whole index again. In all other steps both sides must agree, or terms will not meet.

### Common choices

| Need | Choice |
|---|---|
| normal text in one language | the analyzer of that language |
| names and mixed languages | `standard` with `asciifolding` |
| part of a word while typing | an `edge_ngram` filter, or the type `search_as_you_type` |
| exact value without case | a `keyword` field with a `normalizer` |
| paths, codes with signs | a `pattern` or `path_hierarchy` tokenizer |

An `edge_ngram` filter stores the beginnings of each word: `sh`, `sho`, `shoe`. Use it only when storing. If it also ran on the search text, the search for "shoe" would look for `sh` too, and find "shirt".

A keyword field cannot have an analyzer, but it can have a **normalizer**, which changes the whole value without splitting it. With `lowercase` in it, `Berlin` and `berlin` become equal.

### Exercise

A search for "e-mail" finds documents with "e-mail" but not with "email", and the field uses the standard analyzer. Explain why, and name a fix.

### Solution

The standard tokenizer splits "e-mail" at the hyphen into `e` and `mail`. The document with "email" has the single term `email`, so nothing matches. A synonym rule would come too late, because the word was already cut. Use a character filter of the type `mapping` that changes `e-mail` to `email` before the tokenizer runs, on both sides, and index the documents again. Check the result with `_analyze`.

### Key points

- An analyzer has character filters, one tokenizer and token filters, in that order.
- The same rules must fit both the stored text and the search text, or the terms do not meet.
- Synonyms at search time can change without a new index.
- When a search finds nothing, look at the tokens with `_analyze` first.

### Questions

Question: What are the parts of an analyzer?
Answer: Character filters that change the raw text, one tokenizer that cuts it into tokens, and token filters that change, drop or add tokens, such as lowercase, stemming and synonyms. They run in this order.

Question: Why would a field have a different analyzer for indexing and for searching?
Answer: For autocomplete you store the beginnings of words but search for exactly what was typed. For synonyms, applying them only at search time lets you change the list without indexing all documents again.

Question: A search for "running" does not find "runs". Where do you look?
Answer: I send both texts to the _analyze endpoint with the analyzer of the field. With the standard analyzer they stay different terms. A language analyzer reduces both to the same stem, but changing it needs a new index, because the stored terms were built with the old rules.
