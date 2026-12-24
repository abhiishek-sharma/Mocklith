---
title: Going further
level: intermediate
---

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

### Key points

- It is a yes or no question, so a score for it has no meaning and could change the ranking.

### Questions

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

### Key points

- Some mapping changes need a new index.

### Questions

Question: Why should an app search through an alias and not the real index name?
Answer: Some mapping changes need a new index. With an alias you can build the new one, then switch the name in one step, so the app needs no change and users see no gap.
