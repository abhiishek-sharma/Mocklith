---
title: Designing APIs
level: basic
---

## Designing an HTTP API that lasts
An **API** (application programming interface) is a promise: send this, and you get that. Other teams, mobile apps and partners build on it. You can rewrite the code behind it in a week, but a promise that ten thousand installed apps depend on may stay for years. So spend time on it, both in real work and in an interview.

### Resources and methods

**REST** is a style that uses HTTP as it was meant. The address names a thing, a **resource**, and the method says what to do with it.

| Call | Meaning | Safe | Idempotent |
|---|---|---|---|
| `GET /orders/7` | read one order | yes | yes |
| `GET /orders?status=open` | read a list | yes | yes |
| `POST /orders` | create an order | no | no |
| `PUT /orders/7` | replace the order | no | yes |
| `PATCH /orders/7` | change some fields | no | depends |
| `DELETE /orders/7` | remove it | no | yes |

**Safe** means that it changes nothing. **Idempotent** means that doing it twice has the same effect as doing it once. This matters because networks lose answers. A client can repeat a `PUT` without fear. For `POST` it needs help, which a later lesson on idempotency keys gives.

Use nouns in plural for collections, and nest only one level: `/orders/7/items`. Some actions are not a natural change of a field, such as cancelling an order with a refund. Then a named action is clearer: `POST /orders/7/cancel`.

### Status codes that tell the truth

| Code | Use it when |
|---|---|
| 200, 201, 204 | success, created, success with no body |
| 202 | accepted, the work runs later |
| 400, 422 | the input is wrong |
| 401 | not logged in |
| 403 | logged in, but not allowed |
| 404 | does not exist, or you must not know that it does |
| 409 | conflicts with the current state |
| 429 | too many requests |
| 500 | a bug on the server |
| 503 | not available now, try later |

The first digit decides what the client does. After most 4xx codes, sending the same request again is useless, with 429 as the main exception. After a 5xx code, a retry may help. If you answer 200 with an error text inside, all monitoring and all retry code is blind.

Give errors one form, with a code for programs and a text for people:

```json
{
  "error": {
    "code": "out_of_stock",
    "message": "Only 2 pieces are left.",
    "field": "quantity"
  }
}
```

### Lists need pages

Never return a whole table. There are two ways to divide a list.

**Offset**: `?limit=20&offset=40` skips 40 rows. It is simple and allows a jump to page 9. But the database reads and throws away all skipped rows, so page 5,000 is slow. And when a new row appears at the top while the user reads, everything moves by one, and an item is shown twice.

**Cursor**: the answer contains a mark for the last item, and the next request asks for items after it. With an index the database starts at the right place at once, and new rows do not disturb.

```sql
CREATE TABLE posts (id INTEGER PRIMARY KEY, created INTEGER, title TEXT);
INSERT INTO posts VALUES
  (1, 100, 'first'), (2, 200, 'second'), (3, 200, 'third'),
  (4, 300, 'fourth'), (5, 400, 'fifth');

SELECT id, created, title FROM posts
ORDER BY created DESC, id DESC LIMIT 2;

SELECT id, created, title FROM posts
WHERE (created, id) < (300, 4)
ORDER BY created DESC, id DESC LIMIT 2;
```

Output:
```text
id | created | title
5 | 400 | fifth
4 | 300 | fourth
id | created | title
3 | 200 | third
2 | 200 | second
```

The cursor holds `created` and `id` together. With `created` alone, two posts from the same second could be skipped or repeated. Encode the cursor into one opaque string, so that clients do not build it themselves and you can change it later.

### Changing without breaking

You may add an optional field to a request or a new field to an answer. Clients must ignore fields that they do not know. You must not remove a field, rename it, change its type or make an optional input required. For such changes you need a new version, most often in the path: `/v2/orders`. Then both versions run for a long time. Tell clients the end date, measure who still uses the old one, and turn it off when nobody does. Versions are expensive, so design the first with care.

> Do not return your database rows as they are. A column that you rename then breaks clients, and a new secret column is suddenly public. Write down the answer as its own structure.

### Exercise

Design calls for a library: search books, borrow a book, return it, and list the loans of the current user. Give the method, the path, the success code and one error for each.

### Solution

| Action | Call | Success | Error |
|---|---|---|---|
| Search | `GET /books?query=sea&limit=20` | 200 with a cursor | 400 for a limit over 100 |
| Borrow | `POST /loans` with `book_id` | 201 | 409, no copy is free |
| Return | `POST /loans/31/return` | 200 | 404, no such loan of yours |
| My loans | `GET /me/loans` | 200 | 401, not logged in |

A loan is a resource of its own, because it has a start, an end and a history. "Borrow" as a change of the book would lose that.

### Key points

- Addresses name resources, and methods say what happens to them.
- Status codes drive retries and monitoring, so they must be true.
- Cursors stay fast and stable, and offsets get slow and shift when data changes.
- Adding optional fields is safe. Removing or renaming needs a new version.

### Questions

Question: What does idempotent mean, and which HTTP methods are idempotent?
Answer: Running the operation several times has the same effect as running it once. GET, PUT and DELETE are meant to be idempotent, and POST is not. It matters because a client that got no answer can then repeat the call safely.

Question: Why is cursor pagination better than offset for a feed?
Answer: An offset makes the database read and discard all earlier rows, so deep pages are slow. New items also move the pages, so users see repeats. A cursor starts directly after the last seen item with the help of an index, and new items at the top do not matter.

Question: What is the difference between 401 and 403?
Answer: 401 means that the server does not know who you are, so log in. 403 means that it knows you, but you may not do this. For data whose existence is secret, some APIs return 404 instead of 403.

Question: Which API changes are safe for existing clients?
Answer: Adding a new endpoint, a new optional input, or a new field in an answer is safe if clients ignore unknown fields. Removing or renaming a field, changing its type or meaning, or requiring a new input breaks clients and needs a new version.

## REST, GraphQL and gRPC compared
A mobile app shows a profile: the name, the last three posts, and the number of followers. With a plain REST API, that may be three calls, and the answer of each contains many fields that the screen does not need. On a slow phone network, each extra round trip hurts. Two other styles answer such problems in different ways.

### GraphQL: the client writes the question

With **GraphQL**, the server publishes a **schema**, a description of all types and their connections. The client sends a query that has the shape of the answer it wants.

```graphql
query {
  user(id: "7") {
    name
    followerCount
    posts(first: 3) { title }
  }
}
```

One request brings exactly these fields. Apps with many different screens can move fast, because a new screen needs no new endpoint.

The price is on the server:

- **The N+1 problem.** A query for 50 posts with their authors can cause one database query for the posts and 50 for the authors. You need a loader that collects the ids during one step and gets all authors in one query.
- **Cost control.** A client can ask for friends of friends of friends. You need limits for depth, a cost per field, or a list of allowed queries.
- **Caching.** Most queries are POST requests to one address, so HTTP caches and CDNs do not help without extra work.
- **Errors.** An answer usually has status 200 and may contain both data and errors, so monitoring must look inside.

The loader idea is worth seeing in code:

```python
AUTHORS = {1: "Ada", 2: "Ben", 3: "Cleo"}
queries = []


def find_authors(ids):
    queries.append(sorted(ids))
    return {author_id: AUTHORS[author_id] for author_id in ids}


posts = [("p1", 1), ("p2", 2), ("p3", 1), ("p4", 3)]

for title, author_id in posts:
    find_authors({author_id})
print("one by one:", len(queries), "queries")

queries.clear()
authors = find_authors({author_id for _, author_id in posts})
print("together:", queries)
print([(title, authors[author_id]) for title, author_id in posts])
```

Output:
```text
one by one: 4 queries
together: [[1, 2, 3]]
[('p1', 'Ada'), ('p2', 'Ben'), ('p3', 'Ada'), ('p4', 'Cleo')]
```

### gRPC: calling a function on another machine

**gRPC** is made for calls between services. You write the functions and messages in a file, and a tool generates client and server code for many languages. Messages are packed in a binary format, **Protocol Buffers**, which is small and quick to read. It runs over HTTP/2, so one connection carries many calls at once, and it supports streams in both directions and deadlines.

```protobuf
syntax = "proto3";

service Stock {
  rpc Reserve(ReserveRequest) returns (ReserveReply);
}

message ReserveRequest {
  string product_id = 1;
  int32 quantity = 2;
}

message ReserveReply {
  bool reserved = 1;
}
```

The numbers identify the fields on the wire, not the names. So you can rename a field, but you must never use an old number again for another meaning. Old readers skip numbers that they do not know. This gives a clear rule for changes.

Browsers cannot use plain gRPC directly, because they do not give scripts enough control over HTTP/2. A proxy must translate. You also cannot read the messages with simple tools.

### Choosing

| Point | REST | GraphQL | gRPC |
|---|---|---|---|
| Best for | public APIs | many screens, mixed data | service to service |
| Format | usually JSON | JSON | binary |
| HTTP caching | very good | hard | not usual |
| Contract | optional description | schema required | file required |
| Streaming | limited | subscriptions | both directions |
| Main risk | many calls, extra data | expensive queries | tools, browsers |

A common mix is REST or GraphQL at the outside and gRPC inside. Do not choose by fashion. A small team with one web page is well served by REST. If the mobile app suffers from many calls, you can also add one endpoint made for that screen. This is called a **backend for frontend**: a thin server part that belongs to one client, collects the data and returns one fitting answer.

> A remote call looks like a local function in gRPC, but it is not one. It can be slow, fail, or succeed without an answer. Every call needs a deadline and a plan for failure.

### Exercise

Choose a style for each case and give one reason: a public weather API for thousands of unknown developers, 40 internal services that call each other very often, and one product with a web app, two mobile apps and very different screens.

### Solution

- Weather: REST. Every language and tool can use it, and answers can be cached by CDNs.
- Internal services: gRPC. The contract is strict, messages are small, and one team group controls both sides.
- Many screens: GraphQL, or a backend for frontend per client. Both reduce round trips and extra fields. GraphQL pays off when screens change often.

### Key points

- REST is the safe choice for public APIs and works well with HTTP caches.
- GraphQL lets clients choose fields, and the server must handle N+1 queries and expensive questions.
- gRPC is compact and strict, and fits calls between services.
- In Protocol Buffers, field numbers are the contract. Never reuse one.

### Questions

Question: What is the N+1 problem in GraphQL, and how do you solve it?
Answer: One query loads a list of N items, and then a field of each item causes its own query, so N more follow. A data loader collects all needed ids of one step and loads them with a single query, then hands each item its result.

Question: Why is gRPC popular between services but rare in browsers?
Answer: Between services, its generated code, binary messages, streams and deadlines are useful, and both sides can agree on the contract file. Browsers do not give scripts the control over HTTP/2 that gRPC needs, so a translating proxy is required, and JSON is easier to inspect there.

Question: A mobile screen needs five REST calls and is slow. What are your options?
Answer: Offer one endpoint made for this screen, a backend for frontend that collects the data, or GraphQL. First check whether the calls can run in parallel over one connection. The goal is fewer round trips one after the other and less unused data.

Question: How do you change a Protocol Buffers message without breaking old programs?
Answer: Add new fields with new numbers and leave existing numbers and types alone. Old programs skip unknown numbers. If you remove a field, reserve its number so that nobody uses it again with another meaning.

## Polling, long polling, server-sent events, WebSockets and webhooks
HTTP starts with the client. But often the server learns something first: a new message, a finished export, a changed price. How does the client hear about it? There are five common ways, and choosing the right one is a frequent interview question.

### Polling

The client asks every few seconds: "anything new?" It is simple, works everywhere, and needs nothing special on the server. The price is waste and delay. With 100,000 open clients and one question every 5 seconds, you get 20,000 requests per second, and most answers are "no". On average, news waits half an interval.

Polling is still right when news is slow, such as the state of an export that takes minutes. Let the client wait longer after each empty answer.

### Long polling

The client asks, and the server does not answer until it has news or about 30 seconds have passed. Then the client asks again at once. News arrives quickly and there are far fewer empty answers. The server must be able to hold many waiting requests cheaply. An event-based server can, and a server with one thread per request cannot hold very many.

### Server-sent events

With **server-sent events** (SSE), the client opens one HTTP request, and the server keeps the answer open and writes events into it as text.

```text
id: 41
event: price
data: {"item": 7, "price": 19}

id: 42
event: price
data: {"item": 7, "price": 18}
```

The direction is only from server to client. The browser connects again by itself after a loss and sends the last id that it saw, so the server can continue from there. It is plain HTTP, so most existing tools understand it. It fits live scores, progress bars, notifications and texts that appear word by word.

### WebSockets

A **WebSocket** starts as an HTTP request and then becomes an open connection on which both sides can send at any time, with very little extra data per message. Use it when the client also sends often: chat, games, shared editing.

It costs more to operate:

- Each connection belongs to one server, so your servers are no longer stateless. To reach a user, you must know which server holds the connection.
- A connection can be dead without a sign. Both sides send small **heartbeat** messages to notice.
- After a server restart, all its clients connect again at the same time. Clients must wait a random moment before they do.
- Messages can be lost during a gap. The client needs a way to ask "what came after message 812?"

### Webhooks

The first four are for a user interface. A **webhook** is for server to server. Your partner gives you an address, and you send a POST request there when something happens, for example "payment 55 succeeded". The receiver should do three things. First, check a signature, because anybody can call a public address. Second, save the event and answer 200 at once, and work later. Third, accept that events come twice or in another order. The sender repeats after a failure, with growing pauses.

A signature is made with a secret that both sides know:

```python
import hashlib
import hmac

SECRET = b"demo-only"


def sign(body):
    return hmac.new(SECRET, body, hashlib.sha256).hexdigest()


def accept(body, signature):
    return hmac.compare_digest(sign(body), signature)


event = b'{"id": "evt-1", "type": "payment.succeeded"}'
signature = sign(event)
print(accept(event, signature))
print(accept(event.replace(b"succeeded", b"failed"), signature))
```

Output:
```text
True
False
```

`compare_digest` takes the same time for every wrong value, so an attacker cannot guess the signature character by character.

### Comparing them

| Way | Delay | Direction | Cost on the server |
|---|---|---|---|
| Polling | half the interval | client asks | many empty requests |
| Long polling | short | client asks | open requests |
| SSE | short | server to client | open connections |
| WebSocket | short | both | open connections plus state |
| Webhook | short | server to server | retries and a log |

> Do not begin with WebSockets because the task says "live". A dashboard that updates every ten seconds is fine with polling. SSE is often enough when only the server has news.

### Exercise

A user starts a video export that takes 2 to 10 minutes. Design how the web page learns that it is finished. The user may close the page.

### Solution

`POST /exports` answers 202 with an id at once. While the page is open, it asks `GET /exports/9` with growing pauses, for example after 2, 4, 8 and then every 15 seconds. A delay of a few seconds does not matter for a task of minutes, so polling is enough. When the export is finished, the server also sends an email or a push message, because the page may be closed. The state is stored in a database, so any server can answer.

### Key points

- Choose by direction and by how fresh the news must be.
- SSE is the light choice for news from server to client. WebSockets fit when both sides talk often.
- Open connections make servers stateful, and need heartbeats and a random pause before a new connection.
- Webhook receivers check a signature, answer fast, and handle repeats.

### Questions

Question: When would you choose server-sent events over WebSockets?
Answer: When only the server sends news, such as scores, progress or notifications. SSE is plain HTTP, connects again by itself and can continue from the last event id. WebSockets are worth their extra work when the client also sends many messages.

Question: What problems do a million open WebSocket connections bring?
Answer: You need many servers that hold them, a directory that says which server has which user, heartbeats to find dead connections, and a way to deliver missed messages after a gap. After a restart, many clients connect at once, so they must wait random times.

Question: How do you make a webhook receiver safe and reliable?
Answer: Check the signature with a shared secret, reject old timestamps, store the event with its unique id, and answer with success quickly. Process it later in a worker, and ignore ids that you have already handled, because the sender repeats events.

Question: Is polling always bad?
Answer: No. For slow changes or few clients it is the simplest solution, works through every proxy, and keeps servers stateless. It becomes bad when many clients ask often and most answers are empty.
