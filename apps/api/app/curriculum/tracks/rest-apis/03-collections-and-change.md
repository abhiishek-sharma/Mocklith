---
title: Collections, long work and change
level: intermediate
---

## Filtering, sorting and choosing fields
`GET /orders` is easy with ten orders. With ten million, clients need to say which ones, in which order, and how much of each. All of this lives in the query string, because it shapes the answer and does not name another thing.

### Filters

The simplest form is one parameter per field: `GET /orders?status=paid&customer_id=5`. Different parameters are joined with AND. For several values of one field, choose one style and keep it: a repeated name, `status=paid&status=sent`, or a list with commas, `status=paid,sent`. Both mean OR.

For ranges, you need a comparison. Common styles are:

| Style | Example |
|---|---|
| suffix | `created_after=2026-05-01&created_before=2026-06-01` |
| suffix with operator | `total_gte=100` |
| brackets | `total[gte]=100` |

Whether the ends belong to the range must be documented. A good rule for times is "from included, until excluded": then May is `from=2026-05-01` and `until=2026-06-01`, and no order at midnight is counted twice or lost.

Text search is not a filter on one field but a question of its own: `q=salt`.

Do not invent a small query language on the first day. `filter=(status eq 'paid') or (total gt 100)` looks strong, but you must parse it, protect it, document it and support it for years. If clients really need this, look at standards such as OData, or at GraphQL.

### Unknown filters

A client writes `?stauts=paid`. If you ignore the unknown name, it gets **all** orders and takes them for paid ones. For filters, this is worse than an error. Answer 400 with the names that are allowed.

### Sorting

`sort=created_at` sorts upwards, and a minus sign, `sort=-created_at`, downwards. Several fields are joined with commas: `sort=-total,created_at`. Allow only fields that have an index. Never put the value from the client into the SQL text. Look it up in a list of your own:

```python
COLUMNS = {"created_at": "o.created_at", "total": "o.total_cents"}


def order_by(sort: str) -> str:
    parts = []
    for name in sort.split(","):
        direction = "DESC" if name.startswith("-") else "ASC"
        column = COLUMNS.get(name.lstrip("-"))
        if column is None:
            raise ValueError(f"cannot sort by {name.lstrip('-')!r}")
        parts.append(f"{column} {direction}")
    return ", ".join([*parts, "o.id ASC"])


print(order_by("-total,created_at"))
try:
    order_by("total; DROP TABLE orders")
except ValueError as error:
    print(error)
```

Output:
```text
o.total_cents DESC, o.created_at ASC, o.id ASC
cannot sort by 'total; DROP TABLE orders'
```

The id at the end makes the order complete. Two orders with the same total would otherwise appear in any order, and that breaks paging, as the next lesson shows. Document the default order too, since clients will rely on it anyway.

### Choosing fields

A list on a phone needs three fields of forty. Two ways help.

- **Sparse fields**: `GET /orders?fields=id,status,total`. The client names what it wants.
- **Two representations**: the list gives a summary of each order, and `/orders/17` gives everything. This is simpler and covers most cases. Say it in the documentation, so nobody wonders why `lines` is missing in the list.

### Adding related data

`GET /orders/17?include=customer,lines` puts related objects into the answer and saves requests. Limit it to a fixed list, and to one level. Each include costs database work, and `include=customer.orders.lines` on a list can bring the server down.

This is the known tension of REST. Too little data in one answer means many requests, called **under-fetching**. Too much is **over-fetching**. A fixed small set of includes solves most of it. If each screen of each client needs another cut, look at GraphQL, or at a small API for each kind of client.

### Totals

"1 to 20 of 48 211" looks nice, but counting all matches can cost more than the page itself. Offer it on request, `?with_total=true`, or give only `has_more`. Large search engines show an estimate for the same reason.

### Performance is part of the design

Each filter and each sort that you offer is a promise that you can answer it quickly, also together with the others. Offer few, look at what clients use, and add more. Taking one away later breaks somebody. Set a limit for the page size and for the time that a query may take.

### Caching

`?a=1&b=2` and `?b=2&a=1` mean the same, but a cache sees two addresses. If caching matters, ask clients for a fixed order, or let the server write the canonical address in the links that it returns.

### Exercise

Design the query for a flat search: city, price range, at least some number of rooms, pets allowed or not, newest first or cheapest first. Which requests do you refuse?

### Solution

```text
GET /flats?city=oslo&price_min=900&price_max=1500&rooms_min=2
          &pets=true&sort=-listed_at&limit=20
```

Refuse with 400: an unknown parameter, `price_min` greater than `price_max`, a sort field that is not `listed_at` or `price`, and a limit of more than 100. Require `city`, or at least one filter, if a search over all flats is too slow. Leave `pets` out for "no matter", because `pets=false` should mean flats without pets.

### Key points

- Filters, sorting and field choice belong in the query string.
- Refuse unknown filters, since ignoring them gives a wrong result that looks right.
- Allow only listed sort fields, and end every order with a unique field.
- Each filter is a promise about speed. Start with few.

### Questions

Question: A client misspells a filter name. Should the API ignore it?
Answer: No. The client would get unfiltered data and believe that it is filtered. Answer 400 and list the allowed names. For unknown fields in answers it is the other way round: clients should ignore them.

Question: How do you prevent SQL injection through a sort parameter?
Answer: Column names cannot be sent as bound parameters, so compare the value with a fixed list and use your own text for the column and the direction. Everything else gets a 400.

Question: What are over-fetching and under-fetching?
Answer: Over-fetching means that an answer has more fields than the client needs. Under-fetching means that it has too few, so more requests follow. Summaries in lists, a small set of includes and sparse fields reduce both.

Question: Why might you leave out the total number of results?
Answer: Counting all matches can be slower than reading one page, above all in large tables with filters. Most clients only need to know whether there is a next page. Offer the total on request or as an estimate.

## Pagination
No list should be returned as a whole. It would load the database, fill the memory and make a phone wait. So lists are cut into pages. There are two main ways, and the difference between them is a favorite interview question.

### Offset pagination

```text
GET /orders?limit=20&offset=40
```

The client says how many rows to skip. Some APIs write `page=3&per_page=20`, which is the same thing. It is easy to build, and a user can jump to page 7.

It has two weaknesses.

**It gets slow.** For `OFFSET 100000`, the database reads 100 000 rows, throws them away and returns twenty.

**It shifts.** Suppose the newest order comes first. The client reads page 1. Then a new order arrives. All rows move down by one, and the last of page 1 appears again at the top of page 2. If a row is deleted, one is skipped, and nobody notices.

### Cursor pagination

The client says after which row to continue. The server gives it a **cursor**, a text that marks the position.

```python
import base64
import json

orders = [{"id": n, "day": n // 3} for n in range(9)]


def encode(row):
    return base64.urlsafe_b64encode(json.dumps([row["day"], row["id"]]).encode())


def page(limit, cursor=None):
    rows = sorted(orders, key=lambda row: (-row["day"], -row["id"]))
    if cursor:
        day, last_id = json.loads(base64.urlsafe_b64decode(cursor))
        rows = [r for r in rows if (r["day"], r["id"]) < (day, last_id)]
    items = rows[:limit]
    following = encode(items[-1]) if len(rows) > limit else None
    return [row["id"] for row in items], following


items, cursor = page(4)
print(items)
orders.append({"id": 99, "day": 3})
items, cursor = page(4, cursor)
print(items)
print(page(4, cursor))
```

Output:
```text
[8, 7, 6, 5]
[4, 3, 2, 1]
([0], None)
```

A new order arrived between page 1 and page 2, and nothing was repeated or lost. The new one is seen when the client starts again from the front.

In SQL, the condition is:

```sql
SELECT id, day FROM orders
WHERE (day, id) < (1, 5)
ORDER BY day DESC, id DESC
LIMIT 5;
```

With an index on `(day, id)`, the database goes straight to the position. Page 5000 is as quick as page 1. This is also called **keyset** or seek pagination.

### Rules for cursors

- The order must be **unique**. Many orders have the same day. If the cursor held only the day, rows with that day would be skipped. The id breaks the tie.
- Read `limit + 1` rows. If the extra one exists, there is a next page. This saves a count.
- The cursor is **opaque**: the client must not look inside or build one. Say so, and you can change its content later. Base64 is not a protection, so put nothing secret in it, and check it like any other input.
- A cursor fits only the filter and the sorting that it was made for. Put them into the cursor, or refuse a mix.

### Comparison

| Question | Offset | Cursor |
|---|---|---|
| Jump to page 50 | yes | no |
| Speed far behind | slow | the same as at the front |
| Rows added meanwhile | repeats and gaps | stable |
| Sort by any field | easy | needs a fitting index |
| Total and number of pages | natural | unusual |
| Good for | admin tables, small data | feeds, exports, large data |

Is the data small and does a person click through pages? Offset is fine. Does a program read everything, or is the list long and alive? Take cursors.

### The form of the answer

```json
{
  "items": [{"id": "8"}, {"id": "7"}],
  "next_cursor": "WzgsIDdd",
  "has_more": true
}
```

Better still is a complete link: `"next": "/orders?limit=20&cursor=WzgsIDdd"`. The client only follows it. The standard header `Link: </orders?cursor=...>; rel="next"` does the same outside of the body.

Clients must not guess the end from the number of items. A page may be shorter for other reasons, for example when rows are removed that this caller may not see. Only a missing next link means the end.

### Limits

Give `limit` a default, such as 20, and an upper bound, such as 100. If a client asks for 5000, either refuse it with 400 or cut it to 100. Say in the documentation which one you do. Without the bound, one curious client can stop your database.

### Reading everything

A partner copies all orders each night. Paging through millions of rows is a waste when 200 have changed. Offer `updated_since=...` with a cursor over `(updated_at, id)`. Two details: deleted orders must appear as deleted, or the copy keeps them forever. And transactions that began earlier may commit later with an older time, so let clients overlap the ranges a little.

### Exercise

A feed sorts by `likes`, highest first, with a cursor over `(likes, id)`. Likes change all the time. What can a reader see, and is there a repair?

### Solution

A post that gains likes while you read can jump over the cursor to the front, and you never see it. One that loses likes can fall behind and appear twice. The cursor protects against new rows, not against changed sort values. For a feed, let the client drop posts with an id that it has already shown, and accept small gaps. If the list must be exact, calculate the ranking every few minutes, store it as a snapshot with a number, and put this number into the cursor.

### Key points

- Offset is simple and can jump, but far pages are slow, and new rows shift the pages.
- A cursor continues after the last row seen. It is quick and stable.
- The sort order must end with a unique field.
- Cursors are opaque, limits have an upper bound, and only a missing next link means the end.

### Questions

Question: New rows are added at the top while a user pages through a list. How do offset and cursor behave?
Answer: With an offset all rows move down, so the user sees some twice. A cursor continues after the last row that was seen, so new rows at the top do not disturb the following pages.

Question: Why is a large OFFSET slow, and why is a cursor not?
Answer: The database must read and drop all skipped rows. A cursor becomes a condition on the sort columns, and an index leads directly to the position, no matter how far back it is.

Question: Why must the sort order of a paged list be unique?
Answer: Rows with equal sort values have no fixed order, so they can change places between two requests, and a cursor on that value alone would skip some. Adding the id at the end removes the doubt.

Question: What are the drawbacks of cursor pagination?
Answer: Users cannot jump to a certain page, a total is not included, and each allowed sort order needs a fitting index. For small tables with page numbers, offset is the better choice.

## Actions, long-running work and bulk requests
Not everything is "create, read, change, delete". Orders are cancelled, videos are converted, and a thousand prices change at once. This lesson shows how such cases fit into a REST API without bending it.

### Actions

"Cancel order 17." There are three good ways to express it.

**Change the state.** `PATCH /orders/17` with `{"status": "cancelled"}`. It is simple. But cancelling is more than a new word in a column: money goes back, the stock grows, a reason is needed. If any state can be written, the server must check which steps are allowed and what each one triggers.

**Make the action a thing.** `POST /orders/17/cancellation` or `/orders/17/refunds` with `{"reason": "damaged"}`. A refund is a real thing, with an id, an amount and a state. It can be read later, and an order can have several. This is the strongest way when the action has data or a history.

**A verb below the resource.** `POST /orders/17/cancel`. It breaks the rule of nouns, but everybody understands it at once, and many well-known APIs do it for steps that fit nowhere else. Always use POST. If you do this, do it in the same way everywhere.

The state should also say what is possible. An answer with `"allowed_actions": ["cancel", "refund"]` keeps the rules on the server. The client shows only the buttons that are on the list and need not repeat your logic.

If the step is not allowed now, answer 409 with a code such as `already_shipped`.

### Work that takes long

Converting a video takes minutes. A request that stays open so long is cut by some proxy, and the client does not know what happened. So split asking and getting.

```http
POST /v1/exports HTTP/1.1
Content-Type: application/json

{"format": "csv", "from": "2026-01-01"}

HTTP/1.1 202 Accepted
Location: /v1/exports/91
Retry-After: 5

{"id": "91", "status": "queued", "progress": 0}
```

The client then asks `GET /v1/exports/91` from time to time:

```json
{
  "id": "91",
  "status": "done",
  "progress": 100,
  "result_url": "/v1/exports/91/file",
  "expires_at": "2026-05-05T09:30:00Z"
}
```

- 202 means "accepted", not "done". It promises nothing about success.
- The job is a resource, so it can also be listed, and cancelled with DELETE.
- States are few and fixed: `queued`, `running`, `done`, `failed`, `cancelled`. For `failed`, add an `error` in the usual form. The GET itself still answers 200, because reading the job worked.
- `Retry-After` tells how long to wait between two questions.
- Say how long the result is kept.

Asking again and again is called **polling**. It is simple and works through every firewall. To avoid it, the client can give an address that the server calls at the end, a **webhook**, which a later lesson covers.

Do not make everything asynchronous. If the work usually takes 300 milliseconds, a direct answer is much easier for everybody.

### Many things at once

A thousand price changes in a thousand requests are slow. A bulk request does them together:

```http
POST /v1/price-updates HTTP/1.1
Content-Type: application/json

{"items": [
  {"sku": "A7", "price": "12.00"},
  {"sku": "ZZ", "price": "9.00"},
  {"sku": "B2", "price": "-1"}
]}
```

The first question is: **all or nothing, or each on its own?** Both are right in different cases, so decide and write it down.

All or nothing is easy for the client: one status for everything, and after an error nothing has changed. It suits things that belong together, such as the lines of an order. For a thousand unrelated prices, one mistake would stop all of them.

If each stands alone, the answer must tell the result of each:

```python
prices = {"A7": "10.00", "B2": "5.00"}


def update_prices(items):
    results = []
    for index, item in enumerate(items):
        if item["sku"] not in prices:
            result = {"status": 404, "code": "unknown_sku"}
        elif float(item["price"]) < 0:
            result = {"status": 422, "code": "price_too_low"}
        else:
            prices[item["sku"]] = item["price"]
            result = {"status": 200}
        results.append({"index": index, "sku": item["sku"], **result})
    failed = sum(result["status"] >= 400 for result in results)
    done = len(results) - failed
    return {"succeeded": done, "failed": failed, "results": results}


items = [
    {"sku": "A7", "price": "12.00"},
    {"sku": "ZZ", "price": "9.00"},
    {"sku": "B2", "price": "-1"},
]
answer = update_prices(items)
print(answer["succeeded"], answer["failed"])
for result in answer["results"]:
    print(result)
```

Output:
```text
1 2
{'index': 0, 'sku': 'A7', 'status': 200}
{'index': 1, 'sku': 'ZZ', 'status': 404, 'code': 'unknown_sku'}
{'index': 2, 'sku': 'B2', 'status': 422, 'code': 'price_too_low'}
```

The status of the whole answer is 200, since the bulk request itself was handled. Some APIs use 207 for "look at each part". Clients then must not stop at the first digit, so put the numbers of successes and failures at the top, where nobody can miss them.

Limit the number of items, for example 500, and the size of the body. For large files, combine both ideas: upload the file, get a job, and read a report at the end.

A bulk request can also break in the middle and be repeated. Setting a price is idempotent. Creating is not, so give each item a key of its own.

### Exercise

A school wants to move 800 pupils into new classes on one evening. Afterwards, a report must show what happened. Design the requests.

### Solution

```text
POST   /v1/class-changes          the list of pupils and classes -> 202
GET    /v1/class-changes/12       status, progress, numbers
GET    /v1/class-changes/12/results?status=failed    the problems
```

The job is a resource, so the report exists by itself. Check the whole list first and refuse it with 422 if pupils or classes are unknown, before anything is changed. Then change each pupil on its own, since one problem should not hold up 799 others. Setting a class is idempotent, so the school can correct the failed ones and send them again.

### Key points

- Express actions as a state change, as a thing of its own, or, at the end of the list, as a verb with POST.
- Long work: 202, a job resource with a state, and a result to fetch.
- For bulk requests, decide between all or nothing and one result for each item.
- Limit the number of items and make repetition safe.

### Questions

Question: How do you model "cancel an order" in a REST API?
Answer: If it is only a state, a PATCH on the order. If it has its own data or a history, a resource such as a cancellation or refund, created with POST. Some teams accept POST /orders/17/cancel for clarity. If the order was already sent, the answer is 409.

Question: What does 202 mean, and what must come with it?
Answer: The request was accepted, but the work is not finished and may still fail. The answer needs an address where the client can follow the state, and best also a hint how often to ask.

Question: An export job has failed. Which status does GET /exports/91 return?
Answer: 200, because reading the job worked. The body says that the state is failed and why. A 500 would mean that the job could not be read.

Question: Three of a hundred items in a bulk request are wrong. What do you answer?
Answer: That depends on the contract. For all or nothing, 422 with the three problems and no change. For independent items, 200 or 207 with a result per item and the numbers of successes and failures at the top.

## Versions and compatible change
As soon as others use your API, each field is a promise. You will want to change things anyway. The art is to change without breaking clients, and to have a plan for the rare case when you must.

### What breaks a client?

| Change | Safe? |
|---|---|
| a new endpoint | yes |
| a new optional parameter or request field | yes |
| a new field in an answer | yes, if clients ignore unknown fields |
| a new value in a list of states | often not |
| a new required field in a request | no |
| removing or renaming a field | no |
| another type, unit or format | no |
| a new meaning for an old field | no, and the worst of all |
| a stricter check | no for those who sent such data |
| another default order or page size | no for those who relied on it |
| a field that may now be null | no for typed clients |

A new state is a trap. A client has code for `new`, `paid` and `sent`. When `returned` arrives, it shows nothing or crashes. So write from the first day: "New values may be added. Treat unknown ones as ...".

The most dangerous change is the quiet one. If `price` was without tax and now includes it, no client fails. They all just calculate wrongly.

There is a saying that with enough users, somebody depends on everything your system does, documented or not. Look at how clients really use the API before you decide that a change is harmless.

### Add, do not change

You nearly always can avoid a new version. To rename `name` to `full_name`:

1. Send both fields with the same content. Accept both in requests.
2. Mark the old one as deprecated in the documentation.
3. Measure who still uses it, and write to them.
4. Remove it after the announced date.

This is **expand and contract**, the same idea as with database migrations.

### When a version is needed

If the basic model changes, for example one city per customer becomes several, run two versions side by side. How does the client choose?

| Way | Example | For | Against |
|---|---|---|---|
| path | `/v2/orders` | visible, easy to test and to route | the same order has two addresses |
| header | `Api-Version: 2026-05-01` | clean addresses, small steps | easy to forget, invisible in a browser |
| media type | `Accept: application/vnd.shop.v2+json` | the purest form | hard to use, rarely worth it |
| query | `?version=2` | easy | mixes with filters, gets lost in links |

The path is the most common choice, and it is a good default. What matters more is to have a version from the beginning. What does a request without a version get? A clear error, or the oldest version. Never the newest, because then old clients break on the day of a release.

Large APIs with dates as versions keep one modern version inside. Small functions translate each answer step by step back to the older forms. Then the main code knows only one version.

### Inside the server

Do not copy the whole program for `/v2`. Let both versions share the business code, and give each its own layer that reads requests and writes answers:

```python
def load_customer():
    return {
        "id": "5",
        "full_name": "Mina Larsen",
        "cities": ["Oslo", "Bergen"],
    }


def v2(customer):
    return customer


def v1(customer):
    return {
        "id": customer["id"],
        "name": customer["full_name"],
        "city": customer["cities"][0],
    }


print(v1(load_customer()))
print(v2(load_customer()))
```

Output:
```text
{'id': '5', 'name': 'Mina Larsen', 'city': 'Oslo'}
{'id': '5', 'full_name': 'Mina Larsen', 'cities': ['Oslo', 'Bergen']}
```

Each version costs work: tests, documentation, support, security repairs. Two are bearable, and five are a burden.

### Ending a version

Announce early, 6 to 12 months for a public API. Send the standard headers with each old answer:

```http
Deprecation: @1767225600
Sunset: Thu, 31 Dec 2026 23:59:59 GMT
Link: <https://api.example.com/docs/v2>; rel="successor-version"
```

`Deprecation` says since when the thing should not be used any more, as a Unix time after an `@`. `Sunset` says when it will stop. Few people read headers, so write mails to the owners of the keys that still call. Your logs tell you who they are, if each client has its own key.

Before the end, switch the old version off for an hour, announced beforehand. Those who did not read anything notice now, while you can still switch it back on. After the end, answer 410 with a link to the guide.

### Contracts in the build

A person overlooks a removed field in a review. A tool does not. Keep the OpenAPI description in the repository, and compare it with the one of the last release in every build. The build fails when something was removed or became required. The lesson about OpenAPI shows this.

### Exercise

The field `"phone": "555-0100"` must become a list, since customers have several numbers. Mobile apps that people rarely update read the old field. Plan the change without `/v2`.

### Solution

Add `"phones": ["555-0100", "555-0101"]` next to `phone`, and keep `phone` as the first of the list, or `null` if there is none. For writing, accept either field. If only `phone` arrives, change the first number and leave the others, so that an old app does not delete them. Both fields in one request with different content give a 422. Mark `phone` as deprecated. Look at the app version in the requests, and remove the old field when hardly anyone needs it, or never. One spare field costs less than angry users.

### Key points

- Adding is mostly safe. Removing, renaming, new meanings and stricter checks break clients.
- Tell clients from the first day to ignore unknown fields and expect new values.
- Prefer expand and contract to a new version.
- If you need versions, use one clear way, share the business code, and announce the end.

### Questions

Question: Which changes to a JSON answer are safe for existing clients?
Answer: Adding a field, if clients ignore what they do not know. Removing or renaming a field, changing its type, unit or meaning, or making it null breaks them. Even a new value in a list of states can break code that expects only the old ones.

Question: What are the arguments for a version in the path and in a header?
Answer: In the path it is visible, easy to try and easy to route and cache. In a header, addresses stay stable and small steps by date are possible, but people forget it and it is harder to test in a browser. For most teams the path is the practical choice.

Question: How do you rename a field without a new version?
Answer: Send the old and the new field together, accept both, announce the old one as deprecated, watch who still uses it, and remove it after the announced date.

Question: How do you find out whether an old version can be switched off?
Answer: By logging the version together with the client's key, so you see who still calls and can write to them. A short planned interruption before the final date wakes up those who missed the messages.
