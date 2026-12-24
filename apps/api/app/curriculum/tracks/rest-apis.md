---
title: REST APIs
group: tools
summary: Design and use HTTP APIs that are predictable, safe to retry and easy to change.
aliases: RESTful API, RESTful services, HTTP API, web API
---

# Basic

## Resources and URLs
A REST API gives access to resources, which are the things your system knows about, such as orders or users. Each resource has a URL, and the client works with it by sending standard HTTP requests. Use nouns in the path, because the HTTP method already says what to do: `GET /orders/17` rather than `/getOrder?id=17`. Plural names for collections and the same style everywhere make an API easy to guess. The server sends a representation of the resource, usually JSON, and that need not look like your database table. Copying tables straight into the API is a trap, since every change in the database then breaks clients.

```http
GET /orders/17 HTTP/1.1
Host: api.example.com
Accept: application/json

HTTP/1.1 200 OK
Content-Type: application/json

{"id": 17, "status": "paid", "total": "24.90"}
```

Question: Why do REST paths use nouns such as /orders instead of verbs such as /createOrder?
Answer: The path names the resource and the HTTP method says what to do with it. One path then supports several actions in a way that every client, cache and tool already understands.

## Methods, safe and idempotent
Each HTTP method makes a promise. `GET` reads and must not change data, so it is called safe. `POST` creates something or starts an action. `PUT` replaces a resource, `PATCH` changes part of it, and `DELETE` removes it. A method is idempotent if sending the same request several times leaves the server in the same state as sending it once. `GET`, `PUT` and `DELETE` are idempotent, while `POST` is not. This matters because networks fail: a client can repeat an idempotent request without fear. The trap is a `GET` link that deletes or changes something, because browsers, crawlers and caches may call it at any time.

```http
GET /orders/17          read it
POST /orders            create a new one
PUT /orders/17          replace it
PATCH /orders/17        change some fields
DELETE /orders/17       remove it
```

Question: A request timed out and you do not know if it reached the server. Why does it matter whether it was a PUT or a POST?
Answer: PUT is idempotent, so repeating it leaves the same result as one call. Repeating a POST may create a second order or payment, unless the API has its own protection against duplicates.

## Status codes that tell the truth
The status code says how a request ended, so programs can react without reading the body. Codes from 200 mean success: 200 with a result, 201 for something created, 204 for success with no body. Codes from 400 mean the client must change something: 400 for a bad request, 401 for not signed in, 403 for not allowed, 404 for not found, 409 for a conflict. Codes from 500 mean the server failed, and trying again later may work. Do not answer 200 with an error message inside. Monitoring, caches and client libraries will then treat the failure as success. Add a small, consistent error body that says what was wrong and with which field.

```http
HTTP/1.1 400 Bad Request
Content-Type: application/problem+json

{
  "title": "Invalid order",
  "status": 400,
  "detail": "quantity must be at least 1"
}
```

Question: What goes wrong when an API returns status 200 with an error message in the body?
Answer: Clients, caches and monitoring decide by the status code, so they treat the failure as success. Errors stay hidden, wrong responses may be cached, and each client needs special code to detect problems.

# Intermediate

## Pagination for long lists
Never return a whole table in one response. With offset pagination the client asks for a limit and a number of rows to skip. It is simple and lets users jump to a page, but the database still has to walk over the skipped rows, so far pages get slow. It also goes wrong when data changes: if a new row appears at the top, an item can show up twice or be missed. Cursor pagination instead asks for the items after a given position, usually the last sort value and id. That stays fast with an index and stable while rows are added. Its cost is that you cannot jump straight to page 50. The sort order must be unique, so add the id as a tie breaker.

```python
rows = [{"id": n} for n in range(9, 0, -1)]


def page(after=None, limit=3):
    left = [r for r in rows if after is None or r["id"] < after]
    items = left[:limit]
    more = len(left) > limit
    return [r["id"] for r in items], items[-1]["id"] if more else None


items, cursor = page()
print(items, cursor)
rows.insert(0, {"id": 10})
print(page(after=cursor))
```

Output:
```text
[9, 8, 7] 7
([6, 5, 4], 4)
```

Question: New items are added to the top of a list while a user pages through it. How do offset and cursor pagination behave?
Answer: With an offset every row moves down by one, so the user sees an item twice. A cursor continues after the last item seen, so new rows at the top do not affect the next page.

## Full and partial updates
`PUT` sends the complete new version of a resource, and what the client leaves out is meant to be gone. `PATCH` sends only the change. With the common JSON merge patch format, a field you leave out stays as it is, and a field set to `null` is removed. The server must therefore tell "not sent" apart from "sent as null", which some JSON libraries hide by turning both into the same empty value. Another trap is to save every field the client sends. If a user can add `"role": "admin"` to the body and the server stores it, you have a security hole. Accept only a list of fields that this user may change.

```python
def merge(current, patch, allowed):
    result = dict(current)
    for key, value in patch.items():
        if key not in allowed:
            continue
        if value is None:
            result.pop(key, None)
        else:
            result[key] = value
    return result


user = {"name": "Mina", "phone": "555-0100", "role": "member"}
patch = {"phone": None, "role": "admin"}
print(merge(user, patch, {"name", "phone"}))
```

Output:
```text
{'name': 'Mina', 'role': 'member'}
```

Question: In a merge patch, why must the server tell a missing field apart from a field set to null?
Answer: A missing field means leave it unchanged, while null means remove it. If the code treats both the same way, it either deletes data the client never mentioned or cannot clear a field at all.

## Who you are and what you may do
Authentication finds out who is calling. Authorization decides what that caller may do. REST requests are stateless, so each one carries its proof, often a token in the `Authorization` header, sent only over HTTPS. Answer 401 when the proof is missing or invalid, and 403 when the caller is known but not allowed. The most common serious mistake is to check only that someone is signed in. If `/orders/17` returns any order to any user, a person can change the number and read the orders of others. Check on the server, for each object, that it belongs to the caller. Do not put tokens in the URL, because URLs end up in logs and browser history.

```python
orders = {17: {"owner": "mina", "total": 25}}


def get_order(user, order_id):
    if user is None:
        return 401
    order = orders.get(order_id)
    if order is None or order["owner"] != user:
        return 404
    return 200


print(get_order(None, 17), get_order("omar", 17), get_order("mina", 17))
```

Output:
```text
401 404 200
```

Question: The example returns 404 when Omar asks for Mina's order. Why might you prefer that to 403?
Answer: A 403 confirms that the order exists, which gives Omar information he should not have. A 404 hides it, and the important part, the check that the order belongs to the caller, is the same.

# Advanced

## Safe retries with idempotency keys
A client sends a payment, the connection drops, and it does not know whether the payment happened. To make `POST` safe to repeat, the client creates a unique key for the action and sends the same key with each retry, often in an `Idempotency-Key` header. The server stores the key together with the result. If it sees the key again, it returns the stored result and does no work. Two details matter. Save the key and the effect in one transaction, or enforce uniqueness in the database, so two retries at the same moment cannot both win. And refuse a key that returns with a different body.

Clients should wait longer after each failure and add some random delay, so that thousands of them do not retry together. They should respect the `Retry-After` header on 429 and 503 answers.

```python
results = {}
charges = []


def pay(key, amount):
    if key in results:
        saved_amount, response = results[key]
        return response if saved_amount == amount else "key reused"
    charges.append(amount)
    results[key] = (amount, f"payment {len(charges)}")
    return results[key][1]


print(pay("k-1", 30), pay("k-1", 30), pay("k-1", 99), pay("k-2", 30))
print("charges:", len(charges))
```

Output:
```text
payment 1 payment 1 key reused payment 2
charges: 2
```

Question: Why must the server save the idempotency key and the payment in the same transaction?
Answer: If they are saved separately, a crash between the two leaves a payment without its key, and the retry charges again. Two retries at the same time could also both pass the check. One transaction with a unique key prevents both.

## Caching and conflicts with ETags
An `ETag` is a short label for one version of a resource. The client stores it and later asks with `If-None-Match`. If nothing changed, the server answers 304 with no body, which saves bandwidth. The same label prevents lost updates. Suppose two people load version 7 and both save. Without a check, the second save silently removes the first. If the client sends `If-Match` with the label it read, the server updates only when the version is still the same, and otherwise answers 412. The comparison and the write must be one atomic step on the server.

`Cache-Control` says who may store a response and for how long. Mark personal data `private` or `no-store`. Note that `no-cache` does not mean "do not store". It means "check with the server before each use".

```python
doc = {"version": 7, "text": "draft"}


def save(text, if_match):
    if if_match != doc["version"]:
        return 412
    doc.update(version=doc["version"] + 1, text=text)
    return 200


print(save("Mina's edit", 7))
print(save("Omar's edit", 7))
print(doc)
```

Output:
```text
200
412
{'version': 8, 'text': "Mina's edit"}
```

Question: Two people edit the same record and the later save wipes out the earlier one. How do ETags prevent this?
Answer: Each client sends the version it read in an If-Match header. The server writes only if that is still the current version, so the second save gets 412 and must load the new version before trying again.

## Changing an API without breaking clients
Once others use your API, each field is a promise. Adding an optional request field or a new response field is normally safe, as long as clients ignore fields they do not know. Removing or renaming a field, changing its type or meaning, or requiring a new one breaks people. A new value in a list of statuses can break clients too, if their code handles only the old ones. When you must break something, run the new version next to the old one, for example under `/v2` or behind a version header, and announce an end date. Measure who still calls the old version before you turn it off.

For a rename you often need no new version. Send both the old and the new field for a while, move the clients over, then remove the old one. Contract tests in your build can compare the API description with the last release and stop an accidental break.

Question: Which changes to a JSON response are usually safe for existing clients, and which are not?
Answer: Adding a new optional field is usually safe, because clients should ignore unknown fields. Removing or renaming a field, or changing its type or meaning, breaks them, and even a new status value can surprise code that expects only the old ones.
