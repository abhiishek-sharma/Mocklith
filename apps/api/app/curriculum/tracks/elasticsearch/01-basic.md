---
title: The basics
level: basic
---

## The inverted index
Elasticsearch is a search engine that stores JSON documents in an index. For text, it builds an inverted index: a list of every term with the documents that contain it, like the index at the back of a book. A search looks up the terms and does not read every document. Before that, an analyzer turns text into terms, for example by splitting it into words and making them lower case. The same steps usually run on the search text, so `Running Shoes` can find `running shoes`. By default, results are ranked by score, which favors rare terms and shorter fields. Do not use it as the only copy of important data.

```http
PUT /products/_doc/1
{ "name": "Running Shoes", "price": 60 }

GET /products/_search
{ "query": { "match": { "name": "running" } } }
```

### Key points

- It looks up the word in an inverted index, which already lists the documents that contain it.

### Questions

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

### Key points

- The text field was analyzed, so the stored term is probably the lower case "paid".

### Questions

Question: A term query for "Paid" finds nothing on a text field, though documents contain that word. Why?
Answer: The text field was analyzed, so the stored term is probably the lower case "paid". A term query looks for the exact value it was given. Use a keyword field for exact matches or a match query for text.
