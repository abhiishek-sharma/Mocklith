---
title: Queries, relevance and aggregations
level: intermediate
---

## Full text queries and exact queries
Elasticsearch has dozens of query types, but they fall into two groups. **Full text queries** analyze the search text first and then look for the terms. **Term level queries** look for exactly the value that you give. Mixing them up is the most common beginner mistake.

```http
GET /products/_search
{ "query": { "match": { "name": "Running Shoes" } } }

GET /products/_search
{ "query": { "term": { "sku": "RS-100" } } }
```

`match` turns "Running Shoes" into `running` and `shoes`. By default a document needs only one of them, and a document with both gets a higher score. `term` does no analysis. On a `text` field, `term` with "Running" finds nothing, because the index holds `running`. So use `term` on keyword fields, numbers, dates and booleans.

### Controlling match

```http
GET /products/_search
{
  "query": {
    "match": {
      "name": {
        "query": "red runing shoes",
        "minimum_should_match": "2<75%",
        "fuzziness": "AUTO"
      }
    }
  }
}
```

- `"operator": "and"` demands all terms. It is strict: one extra word gives zero results.
- `minimum_should_match` is a compromise. `"2<75%"` means: up to two terms, all must match; with more, 75 percent, rounded down.
- `fuzziness` accepts small spelling errors. The number of errors is the **edit distance**: how many letters are inserted, removed, replaced or swapped with a neighbor. `AUTO` allows none for one or two letters, one for three to five letters, and two for longer terms.

Fuzzy search costs more and can bring odd results, because "shoes" is close to "shops". A good way is to search exactly first and to use fuzziness when little is found, or to give exact matches a higher weight.

### Phrases and several fields

`match_phrase` wants the words next to each other in the same order. With `slop: 1`, one other word may stand between them. It works because the index also stores the position of each term.

```http
GET /products/_search
{
  "query": {
    "multi_match": {
      "query": "rain jacket",
      "fields": ["name^3", "description", "brand"],
      "type": "best_fields",
      "tie_breaker": 0.2
    }
  }
}
```

`multi_match` searches several fields, and `^3` multiplies the score of the name by three. The `type` says how the fields work together.

| Type | Idea | Use |
|---|---|---|
| `best_fields` | the best single field gives the score; the default | words that belong together in one field |
| `most_fields` | the scores of all fields are added | one text indexed in several ways |
| `cross_fields` | all fields act like one big field | "Mira Stone" over first and last name |
| `phrase` | runs `match_phrase` on each field | exact wording |

### Exact and structured queries

| Query | Finds |
|---|---|
| `term`, `terms` | one value, or any value of a list |
| `range` | `gte`, `gt`, `lte`, `lt` on numbers, dates and keywords |
| `exists` | documents that have a value in the field |
| `ids` | documents by id |
| `prefix`, `wildcard`, `regexp` | patterns on whole terms |

Date ranges can use math: `"gte": "now-7d/d"` means seven days ago, rounded to the start of that day. In UTC, unless you give `time_zone`.

A `wildcard` that starts with `*` must walk through every term of the field. For search inside codes or log lines, map the field as the type `wildcard`, or store n-grams.

> The `query_string` query reads operators such as `AND` and `field:value` from its text and fails on wrong syntax. Never pass user input to it. `simple_query_string` ignores errors and lets you limit which operators work.

### Exercise

Find articles where the title has the words "city garden" next to each other, and give a request that finds articles with either word in the title or body, with the title counting double.

### Solution

```http
GET /articles/_search
{ "query": { "match_phrase": { "title": "city garden" } } }

GET /articles/_search
{
  "query": {
    "multi_match": {
      "query": "city garden",
      "fields": ["title^2", "body"]
    }
  }
}
```

The phrase query checks positions. The second request uses `best_fields`, so the better of the two fields decides the score.

### Key points

- `match` analyzes the text, and `term` does not, so use `term` on keyword fields and not on text fields.
- `minimum_should_match` stands between "any word" and "all words".
- `multi_match` searches several fields with weights.
- Do not give user input to `query_string`, and avoid wildcards at the start of a pattern.

### Questions

Question: A term query for "Paid" finds nothing on a text field, though documents contain that word. Why?
Answer: The field was analyzed, so the stored term is the lower case paid. A term query looks for exactly the value it was given. Use a keyword field for exact values, or a match query for text.

Question: What does fuzziness AUTO do?
Answer: It allows spelling errors depending on the length of the term: none for one or two characters, one edit for three to five, and two edits above that. An edit is an inserted, removed, replaced or swapped character.

Question: Users type a first name and a last name, stored in two fields. Which query fits?
Answer: A multi_match of the type cross_fields with the operator and. It treats both fields as one, so each word may be found in either field. With best_fields, one field would have to contain all the words.

## Combining conditions, sorting and paging
A real search has words, filters, an order and pages. The `bool` query combines other queries, and it is the one you will write most.

```http
GET /products/_search
{
  "query": {
    "bool": {
      "must":     [{ "match": { "name": "running shoes" } }],
      "should":   [{ "term": { "brand": "Northway" } }],
      "must_not": [{ "term": { "status": "hidden" } }],
      "filter": [
        { "term":  { "in_stock": true } },
        { "range": { "price": { "lte": 80 } } }
      ]
    }
  }
}
```

| Part | Must match? | Changes the score? |
|---|---|---|
| `must` | yes | yes |
| `should` | no, if there is a `must` or `filter` | yes, a match raises it |
| `filter` | yes | no |
| `must_not` | must not match | no |

If a `bool` query has only `should` clauses, at least one of them has to match. You can set the number with `minimum_should_match`. This surprises people: when they add a filter to such a query, the `should` clauses become optional, and suddenly everything that passes the filter is returned. Set `"minimum_should_match": 1` to keep the old meaning.

### Query context and filter context

In `must` and `should` a clause asks "how well does this match?". That is **query context**. In `filter` and `must_not` it asks only "does this match?", which is **filter context**. It needs no score, and Elasticsearch can cache the result of filters that are used often. So put words that a person typed into `must`, and put status, dates, categories and permissions into `filter`. If they are all in `must`, you pay for scores that you do not want, and a rare status can push a document up.

### Sorting

```http
GET /products/_search
{
  "query": { "term": { "category": "shoes" } },
  "sort": [
    { "price": "asc" },
    { "_score": "desc" },
    { "sku": "asc" }
  ]
}
```

You can sort by numbers, dates and keyword fields. A `text` field gives an error, because its original value was cut into terms. Values for sorting come from **doc values**, a second structure that stores each field as a column: from the document to its value. When you sort by something other than the score, `_score` is not computed unless you ask for it.

### Pages

`from` and `size` give page numbers. They work for the first pages and get expensive later. For results 10,000 to 10,010 each shard must find its best 10,010 and send them, and one node must merge all lists and throw nearly everything away. For this reason `from + size` may not pass 10,000 by default.

For deeper lists use `search_after`. You send the sort values of the last result and get the next ones.

```http
POST /products/_pit?keep_alive=1m

GET /_search
{
  "size": 100,
  "pit": { "id": "PIT_ID_FROM_THE_ANSWER", "keep_alive": "1m" },
  "sort": [{ "price": "asc" }],
  "search_after": [59.9, 1042]
}
```

The first request opens a **point in time**. It is a fixed view of the index, so documents that arrive between two pages do not shift the results. When you search with it, Elasticsearch adds a hidden last sort value, `_shard_doc`, which breaks ties. That is the second number. Take both from the `sort` list of the last hit. Without a point in time, add a unique field as the last sort yourself.

Close it with `DELETE /_pit` when you are done. The older `scroll` API also reads whole indexes, but is no longer recommended for deep paging. For a user interface, first ask whether anybody needs page 500. "Next" and better filters are usually more useful.

### Exercise

Write the query part for: articles that contain "garden", not archived, published since 1 March 2026, and articles with the tag "featured" should come higher.

### Solution

```json
{
  "bool": {
    "must": [{ "match": { "body": "garden" } }],
    "should": [{ "term": { "tags": "featured" } }],
    "must_not": [{ "term": { "archived": true } }],
    "filter": [{ "range": { "published_at": { "gte": "2026-03-01" } } }]
  }
}
```

The tag only raises the score, so it is in `should`. The date and the archive flag are plain yes or no questions.

### Key points

- `must` and `should` change the score, while `filter` and `must_not` do not and can be cached.
- Without `must` or `filter`, one `should` clause has to match; with them, `should` is optional.
- Sort by keyword, number or date fields, and end with a unique value.
- Use `search_after` with a point in time for deep lists.

### Questions

Question: Why should a condition such as in_stock go in filter and not in must?
Answer: It is a yes or no question, so a score for it has no meaning and could change the ranking. Filters skip scoring and can be cached, so they are also cheaper.

Question: You add a filter to a bool query that had only should clauses, and now unrelated documents appear. Why?
Answer: Without must or filter, at least one should clause must match. As soon as a filter is there, the should clauses become optional and only raise the score. Setting minimum_should_match to 1 brings back the condition.

Question: Why does asking for page 1000 cost much more than asking for page 1?
Answer: Each shard must collect all its best results up to that depth, and one node must merge them, only to throw most away. With search_after, each request continues from the last result and stays cheap.

## How scoring works and how to tune it
Two products match the word "garden". Which one comes first? Elasticsearch computes a score for each with a formula called **BM25**. You do not need to calculate it by hand at work, but you must know what goes in, or tuning becomes guessing.

### The three parts

- **Inverse document frequency**: a term that few documents contain is worth more. In "the blue lantern", the word "lantern" decides.
- **Term frequency**: a document where the term occurs more often scores higher, but each further occurrence adds less than the one before.
- **Field length**: a match in a short field counts more than one in a long field.

```python
from math import log


def bm25(freq, length, avg_length, docs_with_term, docs, k1=1.2, b=0.75):
    idf = log(1 + (docs - docs_with_term + 0.5) / (docs_with_term + 0.5))
    norm = k1 * (1 - b + b * length / avg_length)
    return (k1 + 1) * idf * freq / (freq + norm)


print("rare term  ", round(bm25(1, 10, 10, 5, 1000), 2))
print("common term", round(bm25(1, 10, 10, 500, 1000), 2))
for freq in (1, 2, 5, 20):
    print("times", freq, round(bm25(freq, 10, 10, 5, 1000), 2))
print("short field", round(bm25(1, 4, 10, 5, 1000), 2))
print("long field ", round(bm25(1, 40, 10, 5, 1000), 2))
```

Output:
```text
rare term   5.2
common term 0.69
times 1 5.2
times 2 7.16
times 5 9.23
times 20 10.8
short field 6.9
long field  2.34
```

`k1` controls how fast repeated words stop helping, and `b` how much the length matters. The defaults are good for most texts. The score of a document is the sum over its matching terms.

Scores have no fixed scale. A score of 7 in one search says nothing about a score of 7 in another. So never write a rule such as "hide everything below 3".

### Seeing the reasons

Add `"explain": true` to a search, or ask for one document with `GET /products/_explain/42` and the query. The answer is a tree with every factor. Use it when somebody asks "why is this one on top?".

### Tools for tuning

1. Give fields weights, as in `name^3`.
2. Add `should` clauses for signals, such as an exact phrase match.
3. Use `function_score` or `script_score` to mix in numbers such as sales or age.

```http
GET /products/_search
{
  "query": {
    "function_score": {
      "query": { "match": { "name": "lantern" } },
      "functions": [
        {
          "field_value_factor": {
            "field": "sales", "modifier": "log1p", "missing": 0
          }
        },
        {
          "gauss": {
            "created_at": { "origin": "now", "scale": "30d", "decay": 0.5 }
          }
        }
      ],
      "score_mode": "sum",
      "boost_mode": "multiply"
    }
  }
}
```

`log1p` takes the logarithm, so a product with 10,000 sales does not beat every better match. The `gauss` function gives full value to new products and half after 30 days. `score_mode` joins the functions, and `boost_mode` joins their result with the text score.

Change one thing at a time, and test with a list of real searches and the documents that should be on top. The `_rank_eval` API computes quality numbers for such a list. Without it, a fix for one query breaks ten others and nobody notices.

### Search by meaning

BM25 matches words. A search for "sofa" does not find "couch" without a synonym. **Vector search** compares meanings: a machine learning model turns each text into a list of numbers, and texts with similar meaning get similar numbers. You store them in a `dense_vector` field and ask for the nearest neighbors:

```http
GET /products/_search
{
  "knn": {
    "field": "name_vector",
    "query_vector": [0.12, -0.48, 0.31],
    "k": 10,
    "num_candidates": 100,
    "filter": { "term": { "in_stock": true } }
  }
}
```

The search uses a graph called HNSW and is approximate: more `num_candidates` finds better neighbors and takes longer. The filter runs during the search, so you still get ten results. Vectors are weak at exact codes and names. For this reason good systems run both searches and merge the two lists by rank. This is called **hybrid search**.

### Exercise

In a recipe search, "chicken soup" shows a long article about kitchens first, in which both words occur many times in the body. The recipe with the title "Chicken soup" is on page two. The query is a `match` on one field `all_text`. Improve it.

### Solution

```json
{
  "bool": {
    "must": [{
      "multi_match": {
        "query": "chicken soup",
        "fields": ["title^4", "body"],
        "minimum_should_match": "2<75%"
      }
    }],
    "should": [{ "match_phrase": { "title": "chicken soup" } }]
  }
}
```

With separate fields, a match in the short title can weigh more than many matches in a long body. The phrase in `should` adds a bonus for the exact title and does not exclude other recipes. Check the change with a list of other searches.

### Key points

- BM25 combines how rare a term is, how often it occurs, and how long the field is.
- Scores can be compared only within one search.
- Tune with field weights and signals, dampen numbers with a logarithm, and check against a list of real searches.
- Vectors find meaning, words find exact names, and hybrid search uses both.

### Questions

Question: Which factors make a document score higher for a term in BM25?
Answer: The term is rare in the index, it occurs often in the document, and the field is short. Repeating a term helps less each time, so a text full of the same word does not win without limit.

Question: Product managers want popular products higher. How do you do that without ruining relevance?
Answer: Combine the text score with the number of sales in a function_score, using a logarithm so that large numbers do not dominate. Then check a list of real searches with known good results before and after the change.

Question: Why should you not cut off results below a fixed score?
Answer: Scores have no absolute scale. They depend on the terms, the number of documents and the statistics of the index, so the same number means different things in two searches. Use minimum_should_match or stricter clauses.

## Aggregations: counting and grouping
Beside the search results, a shop shows "Shoes (120), Jackets (45)" and a price range. A log tool draws errors per hour. These numbers come from **aggregations**. They are the `GROUP BY` of Elasticsearch, and they run on the documents that match the query.

```http
GET /orders/_search
{
  "size": 0,
  "query": { "range": { "ordered_at": { "gte": "2026-03-01" } } },
  "aggs": {
    "by_country": {
      "terms": { "field": "country", "size": 5 },
      "aggs": {
        "revenue": { "sum": { "field": "total" } },
        "average": { "avg": { "field": "total" } }
      }
    }
  }
}
```

`by_country`, `revenue` and `average` are names that you choose. `"size": 0` leaves out the documents. The answer has one **bucket** for each country:

```json
{
  "aggregations": {
    "by_country": {
      "doc_count_error_upper_bound": 0,
      "sum_other_doc_count": 310,
      "buckets": [
        { "key": "DE", "doc_count": 820,
          "revenue": { "value": 40180.0 }, "average": { "value": 49.0 } },
        { "key": "IN", "doc_count": 640,
          "revenue": { "value": 25600.0 }, "average": { "value": 40.0 } }
      ]
    }
  }
}
```

### Three families

| Family | What it does | Examples |
|---|---|---|
| bucket | puts documents into groups | `terms`, `date_histogram`, `range`, `filters` |
| metric | computes a number for a group | `sum`, `avg`, `min`, `max`, `cardinality`, `percentiles` |
| pipeline | works on the results of others | `derivative`, `cumulative_sum`, `bucket_sort` |

Bucket aggregations can hold others, as above. A `date_histogram` with `"calendar_interval": "day"` groups by day. Give `time_zone`, or the days start at midnight UTC.

Aggregations use doc values, so the field must be a keyword, a number or a date. On a `text` field you get an error that suggests turning on `fielddata`. Do not do it: it loads all terms into memory. Use a keyword sub-field.

### Why counts can be approximate

An index is split into shards, and each one works alone. For the top 5 countries, every shard sends its own best list, by default a bit more than was asked for (`size * 1.5 + 10`). If a country is just below the cut on one shard, its count there is missing.

```python
from collections import Counter

shards = [
    Counter(DE=50, IN=40, FR=39, IT=5),
    Counter(DE=45, IT=30, IN=28, FR=27),
]


def top(shard_size, size=2):
    merged = Counter()
    for shard in shards:
        merged.update(dict(shard.most_common(shard_size)))
    return merged.most_common(size)


print("shard_size 2:", top(2))
print("shard_size 4:", top(4))
```

Output:
```text
shard_size 2: [('DE', 95), ('IN', 40)]
shard_size 4: [('DE', 95), ('IN', 68)]
```

With the small list, India lost its 28 orders from the second shard. A larger `shard_size` fixes this and costs memory. `doc_count_error_upper_bound` tells you how large the error can be, and `sum_other_doc_count` how many documents are in groups that were not returned.

`cardinality`, the number of different values, and `percentiles` are also estimates. An exact count of millions of different users would need too much memory. For small numbers the result is close to exact.

### Every group, not only the top

`terms` is for the largest groups. If you need all groups, for an export for example, use `composite`. It returns them in pages, and you continue with the `after_key` of the answer. Asking `terms` for a million buckets fails, because a request may create at most 65,536 buckets by default.

### Filters beside facets

When the user picks the color red, the results must be red, but the list of colors should still show the counts of the others. Put the color into `post_filter`. It is applied to the hits after the aggregations were computed. All other conditions stay in the query.

> **ES|QL** is a newer language with pipes, for the same kind of question: `FROM orders | WHERE total > 100 | STATS sum = SUM(total) BY country | SORT sum DESC | LIMIT 5`. You send it to `POST /_query`. It suits analysis and dashboards.

### Exercise

Give the request that counts orders per day in March 2026 and shows the number of different customers for each day.

### Solution

```http
GET /orders/_search
{
  "size": 0,
  "query": {
    "range": { "ordered_at": { "gte": "2026-03-01", "lt": "2026-04-01" } }
  },
  "aggs": {
    "per_day": {
      "date_histogram": { "field": "ordered_at", "calendar_interval": "day" },
      "aggs": {
        "customers": { "cardinality": { "field": "customer_id" } }
      }
    }
  }
}
```

The metric is inside the bucket aggregation, so it is computed once for each day.

### Key points

- Bucket aggregations group documents, metric aggregations compute numbers, and they can be nested.
- Aggregate on keyword, number and date fields, never on text with fielddata.
- Counts of `terms` over several shards can be approximate, and `shard_size` improves them.
- Use `composite` to walk through all groups.

### Questions

Question: Why can the counts of a terms aggregation be wrong?
Answer: Every shard returns only its own top values. A value that is just below the cut on one shard is missing in the merged count. A larger shard_size reduces the error, and the answer reports an upper bound for it.

Question: How do you get the number of unique visitors over a billion log lines?
Answer: With the cardinality aggregation. It gives an estimate with fixed memory. An exact number would need every id in memory, and a small error is normally acceptable for this question.

Question: You try to aggregate on a text field and get an error about fielddata. What do you do?
Answer: I aggregate on a keyword sub-field of the same value. Turning on fielddata would load the terms into heap memory, and the buckets would be single analyzed words and not whole values.

## Objects, lists and relations
Relational data is spread over tables. Elasticsearch has no general join at search time, so you decide when storing how related data is kept. A wrong choice gives wrong results without any error.

### Objects are flattened

A JSON object inside a document works without extra effort. `{"address": {"city": "Pune"}}` is indexed as a field `address.city`. The problem begins with a list of objects.

```json
{
  "name": "Trail shirt",
  "variants": [
    { "color": "red",  "size": "S" },
    { "color": "blue", "size": "L" }
  ]
}
```

Lucene knows no lists of objects, so this becomes `variants.color: [red, blue]` and `variants.size: [S, L]`. The connection between a color and its size is lost.

```python
variants = [("red", "S"), ("blue", "L")]

colors = {color for color, _ in variants}
sizes = {size for _, size in variants}
print("as object:", "red" in colors and "L" in sizes)
print("as nested:", any(v == ("red", "L") for v in variants))
```

Output:
```text
as object: True
as nested: False
```

A search for a red shirt in size L finds this product, though it does not exist.

### Nested fields

The type `nested` stores each object as a small hidden document next to its parent, so the values stay together.

```http
PUT /shirts
{
  "mappings": {
    "properties": {
      "name": { "type": "text" },
      "variants": {
        "type": "nested",
        "properties": {
          "color": { "type": "keyword" },
          "size":  { "type": "keyword" }
        }
      }
    }
  }
}

GET /shirts/_search
{
  "query": {
    "nested": {
      "path": "variants",
      "query": {
        "bool": {
          "filter": [
            { "term": { "variants.color": "red" } },
            { "term": { "variants.size": "L" } }
          ]
        }
      },
      "inner_hits": {}
    }
  }
}
```

You must use the `nested` query with its `path`. A normal `term` on `variants.color` finds nothing. `inner_hits` shows which variant matched. For counts, there is a `nested` aggregation.

The price: a product with 50 variants is 51 documents inside Lucene, and a change to one variant writes all of them again.

### Copying data into the document

The most common answer to relations is **denormalization**: copy what you need into the document. An order in the index holds the name of the customer, so a search by name needs no join.

If the name changes, you must update every order that holds it. `_update_by_query` does this in the background. Ask before you copy: does the search or the list need this field, how often does it change, and is an old value wrong at all? The address on an old invoice should not change.

### Parent and child

The `join` type puts parents and children into one index as separate documents, for example questions and answers. A child can then change without touching its parent. `has_child` and `has_parent` queries connect them at search time. They are slow, both must be on the same shard, and each index allows only one such relation field. Use it only when children change all the time and there are very many of them.

### Choosing

| Situation | Choice |
|---|---|
| one object, or lists of plain values | `object`, the default |
| list of objects, conditions on one element | `nested` |
| unknown keys | `flattened` |
| data from another table, needed for search or display | copy it into the document |
| many children that change often | `join`, or two searches in the application |

Two searches are also a fair design. First find the ids in one index, then use a `terms` query on the other. This works well for a few hundred ids and badly for a hundred thousand.

### Exercise

An index of recipes has a list of ingredients, each with a name and an amount in grams. You need: "recipes with more than 200 grams of flour". Which mapping, and which query?

### Solution

```http
GET /recipes/_search
{
  "query": {
    "nested": {
      "path": "ingredients",
      "query": {
        "bool": {
          "filter": [
            { "term":  { "ingredients.name": "flour" } },
            { "range": { "ingredients.grams": { "gt": 200 } } }
          ]
        }
      }
    }
  }
}
```

`ingredients` must have the type `nested`, with `name` as keyword and `grams` as a number. As a plain object list, a recipe with 50 grams of flour and 300 grams of sugar would match too.

### Key points

- A list of plain objects loses the connection between the values of one object.
- `nested` keeps them together and needs the `nested` query and more work on updates.
- Copying related data into the document is the normal design.
- `join` exists for special cases and is slow.

### Questions

Question: What goes wrong when you store a list of objects without the nested type?
Answer: The fields are flattened into separate lists of values. A query with two conditions can then match values from two different objects, so you get results that do not really exist.

Question: What does nested cost?
Answer: Each nested object is a hidden document of its own. The index gets larger, queries need an extra step to join with the parent, and changing one object writes the parent and all its objects again.

Question: Orders contain the customer name, and a customer renames their company. What happens in the index?
Answer: The copies in the orders are now old. If the new name must be visible, update the orders with an update by query or from the main database. If the order should show the name at the time of the purchase, nothing has to change.
